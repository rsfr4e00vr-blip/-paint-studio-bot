"""Server-authoritative economy primitives ported from economy_core.js.

All monetary values use the same game units as the existing JavaScript engine.
"""
from __future__ import annotations

from dataclasses import dataclass
from math import isfinite
from typing import MutableMapping, Any


@dataclass(frozen=True, slots=True)
class EconomyConfig:
    start_gdp: float = 42_000.0
    gdp_month_max: float = 0.012
    gdp_month_min_peace: float = -0.025
    gdp_month_min_war: float = -0.06
    debt_base_rate: float = 0.015
    debt_rate_per_cb: float = 0.004
    debt_risk_premium: float = 0.03
    debt_repay_share: float = 0.0005


CONFIG = EconomyConfig()


def _number(value: Any, default: float = 0.0) -> float:
    try:
        result = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    return result if isfinite(result) else default


def debt_rate(state: MutableMapping[str, Any], config: EconomyConfig = CONFIG) -> float:
    """Return annual debt rate, including key-rate, debt and trust premiums."""
    gdp = max(1.0, _number(state.get("gdp"), 1.0))
    debt_ratio = _number(state.get("debt")) / gdp
    premium = max(0.0, debt_ratio - 1.0) * config.debt_risk_premium
    trust_penalty = max(0.0, 50.0 - _number(state.get("trust"), 70.0)) * 0.0004
    return config.debt_base_rate + _number(state.get("cbRate"), 5.0) * config.debt_rate_per_cb + premium + trust_penalty


def debt_service(state: MutableMapping[str, Any], config: EconomyConfig = CONFIG) -> dict[str, float]:
    """Charge affordable interest and repay principal when the treasury has a reserve."""
    debt = max(0.0, _number(state.get("debt")))
    if debt <= 0.0:
        return {"interest": 0.0, "repay": 0.0}

    gdp = max(0.0, _number(state.get("gdp")))
    money = _number(state.get("money"))
    interest_due = debt * debt_rate(state, config) / 12.0
    payment_cap = max(0.0, money) * 0.5 + gdp * config.gdp_month_max * 0.5
    interest_paid = min(interest_due, payment_cap)
    state["money"] = money - interest_paid
    if interest_due > interest_paid:
        state["debt"] = debt + (interest_due - interest_paid)
    else:
        state["debt"] = debt

    repay = 0.0
    reserve = gdp * 0.02
    money_after_interest = _number(state.get("money"))
    if money_after_interest > reserve:
        repay = min(_number(state.get("debt")), gdp * config.debt_repay_share, money_after_interest - reserve)
        state["money"] = money_after_interest - repay
        state["debt"] = max(0.0, _number(state.get("debt")) - repay)

    econ = state.setdefault("_econ", {})
    econ["interestPaid"] = _number(econ.get("interestPaid")) + interest_paid
    return {"interest": interest_paid, "repay": repay}


def settle_gdp(state: MutableMapping[str, Any], starting_gdp: float, at_war: bool = False,
               config: EconomyConfig = CONFIG) -> dict[str, float | str]:
    """Clamp monthly GDP movement to the original game balance corridor."""
    base = _number(starting_gdp)
    if base <= 0.0:
        raise ValueError("starting_gdp must be greater than zero")
    raw_gdp = _number(state.get("gdp"), base)
    raw_change = raw_gdp / base - 1.0
    lower = config.gdp_month_min_war if at_war else config.gdp_month_min_peace
    final_change = min(config.gdp_month_max, max(lower, raw_change))
    absorbed_up = max(0.0, raw_change - config.gdp_month_max) * base
    absorbed_down = max(0.0, lower - raw_change) * base
    state["gdp"] = max(100.0, base * (1.0 + final_change))
    econ = state.setdefault("_econ", {})
    econ["absorbedUp"] = _number(econ.get("absorbedUp")) + absorbed_up
    econ["absorbedDown"] = _number(econ.get("absorbedDown")) + absorbed_down
    return {"raw": raw_change, "final": final_change, "absorbed_up": absorbed_up, "absorbed_down": absorbed_down}
