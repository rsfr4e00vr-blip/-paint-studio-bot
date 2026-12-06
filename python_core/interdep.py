"""Python port of the sector interdependency simulation in ``interdep.js``.

This module deliberately preserves the legacy JSON field names and mutation
semantics. It is not wired into live turns until parity tests cover the full
server/client integration.
"""
from __future__ import annotations

from math import isfinite, sqrt
from typing import Any, MutableMapping

KEYS = ("energy", "fuel", "transport", "steel", "industry", "food", "finance", "defense")
NAMES = {
    "energy": "Энергосеть", "fuel": "Топливо и НПЗ", "transport": "Транспорт и порты",
    "steel": "Сталь и металл", "industry": "Заводы", "food": "Агро и склады",
    "finance": "Банки и финансы", "defense": "Оборонка",
}
ICON = {"energy": "⚡", "fuel": "🛢", "transport": "🚢", "steel": "⛓", "industry": "🏭", "food": "🌾", "finance": "🏦", "defense": "🛡"}
DEPS = {
    "energy": {"fuel": .12},
    "fuel": {"energy": .30, "transport": .10},
    "transport": {"fuel": .35, "energy": .10},
    "steel": {"energy": .35, "fuel": .12, "transport": .10},
    "industry": {"energy": .30, "steel": .22, "transport": .15, "fuel": .10, "finance": .08},
    "food": {"fuel": .20, "energy": .12, "transport": .18, "industry": .10},
    "finance": {"industry": .10, "energy": .05},
    "defense": {"industry": .30, "steel": .30, "energy": .15, "fuel": .12, "transport": .08},
}
TARGETS = {
    "energy": {"n": "⚡ Энергосеть", "main": "energy", "k": 9.0, "side": {}},
    "fuel": {"n": "🛢 НПЗ и топливо", "main": "fuel", "k": 8.5, "side": {"transport": .15}},
    "ind": {"n": "🏭 Заводы", "main": "industry", "k": 7.0, "side": {"defense": .5, "steel": .35}},
    "port": {"n": "🚢 Порты и транспорт", "main": "transport", "k": 8.0, "side": {"food": .2, "finance": .1}},
    "farm": {"n": "🌾 Агро и склады", "main": "food", "k": 8.0, "side": {}},
    "bank": {"n": "🏦 Финансовый сектор", "main": "finance", "k": 7.5, "side": {}},
}
TKEYS = tuple(TARGETS)
WEIGHT = {"energy": .16, "fuel": .06, "transport": .12, "steel": .06, "industry": .34, "food": .12, "finance": .14}


def _number(value: Any, default: float = 0.0) -> float:
    try:
        result = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    return result if isfinite(result) else default


def _clamp(value: Any, low: float, high: float) -> float:
    return max(low, min(high, _number(value)))


def make() -> dict[str, Any]:
    health = {key: 100.0 for key in KEYS}
    return {"h": health, "e": dict(health), "hits": 0, "dmgTotal": 0.0, "last": None, "m": 0, "log": []}


def of(owner: MutableMapping[str, Any]) -> MutableMapping[str, Any]:
    sector = owner.get("idp")
    if not isinstance(sector, dict) or not isinstance(sector.get("h"), dict):
        sector = make()
        owner["idp"] = sector
    health = sector["h"]
    for key in KEYS:
        if not isfinite(_number(health.get(key), float("nan"))):
            health[key] = 100.0
    if not isinstance(sector.get("e"), dict):
        sector["e"] = dict(health)
    return sector


def solve(sector: MutableMapping[str, Any]) -> dict[str, float]:
    health = sector.get("h") if isinstance(sector.get("h"), dict) else {}
    effective = {key: _clamp(health.get(key, 100), 0, 100) for key in KEYS}
    for _ in range(3):
        for key in KEYS:
            lack = sum(weight * (1.0 - effective[supplier] / 100.0) for supplier, weight in DEPS[key].items())
            effective[key] = _clamp(_number(health.get(key), 100) * (1.0 - _clamp(lack, 0, .9)), 0, 100)
    sector["e"] = effective
    return effective


def gdp_factor(sector: MutableMapping[str, Any]) -> float:
    effective = solve(sector)
    total_weight = sum(WEIGHT.values())
    return _clamp(sum(effective[key] * weight for key, weight in WEIGHT.items()) / total_weight / 100.0, .05, 1.0)


def effects(owner: MutableMapping[str, Any]) -> dict[str, float]:
    sector = of(owner)
    effective = solve(sector)
    gdp = gdp_factor(sector)
    return {
        "gdp": gdp, "arms": _clamp(effective["defense"] / 100, .05, 1),
        "food": _clamp(effective["food"] / 100, .05, 1), "fx": _clamp(effective["finance"] / 100, .05, 1),
        "energy": _clamp(effective["energy"] / 100, .05, 1), "fuel": _clamp(effective["fuel"] / 100, .05, 1),
        "steel": _clamp(effective["steel"] / 100, .05, 1), "transport": _clamp(effective["transport"] / 100, .05, 1),
        "stress": 1.0 - gdp,
    }


def strike(owner: MutableMapping[str, Any], target: str, force: float, weight: float = 1.0, defense: float = 0.0) -> dict[str, Any] | None:
    spec = TARGETS.get(target)
    if spec is None:
        return None
    sector = of(owner)
    before = gdp_factor(sector)
    main_key = spec["main"]
    saturation = max(.3, sqrt(max(.05, _number(sector["h"].get(main_key), 100) / 100)))
    damage: dict[str, float] = {}
    main_damage = _clamp(spec["k"] * _number(force, 1) * _number(weight, 1) * saturation * (1 - _clamp(defense, 0, .6)), 0, 60)
    sector["h"][main_key] = _clamp(_number(sector["h"].get(main_key), 100) - main_damage, 2, 100)
    damage[main_key] = main_damage
    for key, ratio in spec["side"].items():
        side_damage = main_damage * ratio
        sector["h"][key] = _clamp(_number(sector["h"].get(key), 100) - side_damage, 2, 100)
        damage[key] = damage.get(key, 0.0) + side_damage
    sector["hits"] = int(_number(sector.get("hits"))) + 1
    sector["dmgTotal"] = _number(sector.get("dmgTotal")) + main_damage
    after = gdp_factor(sector)
    sector["last"] = {"t": target, "main": main_key, "pts": round(main_damage, 1), "m": sector.get("m", 0)}
    return {"t": target, "main": main_key, "pts": main_damage, "dmg": damage, "gdpDrop": max(0.0, before - after), "h": sector["h"][main_key]}


def infra_splash(owner: MutableMapping[str, Any], force: float) -> dict[str, Any] | None:
    first = strike(owner, "energy", _number(force, 1) * .22, 1, 0)
    return strike(owner, "port", _number(force, 1) * .16, 1, 0) if first else None


def recover(owner: MutableMapping[str, Any], *, war: bool = False, boost: float = 0.0) -> float:
    sector = of(owner)
    effective = solve(sector)
    base = (.55 + .45 * effective["finance"] / 100 + .25 * effective["energy"] / 100) * (.55 if war else 1.0) + _number(boost)
    for key in KEYS:
        current = _number(sector["h"].get(key), 100)
        if current < 100:
            gap = 100 - current
            sector["h"][key] = _clamp(current + min(gap, base * (.5 + gap / 160)), 0, 100)
    return base


def follow_health(owner: MutableMapping[str, Any], factors: MutableMapping[str, float], floor: float) -> float:
    sector = of(owner)
    if _number(sector.get("gfx")) <= 0:
        sector["gfx"] = 1.0 if _number(sector.get("m")) <= 1 else factors["gdp"]
    ratio = _clamp(factors["gdp"] / max(.05, _number(sector["gfx"])), .88, 1.12)
    owner["gdp"] = max(floor, _number(owner.get("gdp"), floor) * ratio)
    sector["gfx"] = factors["gdp"]
    return ratio


def regen_stocks(owner: MutableMapping[str, Any], factors: MutableMapping[str, float], multiplier: float = 1.0) -> None:
    config = {"food": (factors["food"], .35, 72), "fuel": (factors["fuel"], .30, 70), "energy": (factors["energy"], .30, 72), "steel": (factors["steel"], .22, 62)}
    for key, (efficiency, rate, cap) in config.items():
        if key not in owner:
            continue
        current = _number(owner.get(key))
        if current < cap:
            owner[key] = _clamp(current + rate * efficiency * (1 + (cap - current) / 100) * _number(multiplier, 1), 0, 100)


def tick_player(state: MutableMapping[str, Any], war: bool = False) -> dict[str, Any]:
    sector = of(state)
    sector["m"] = int(_number(sector.get("m"))) + 1
    previous = effects(state)
    synced = state.get("_idpSync") is not None and (_number(state.get("year")) * 12 + _number(state.get("month")) - _number(state.get("_idpSync"))) <= 2
    repair_boost = 1.1 if _number(state.get("_idRepairLeft")) > 0 else 0.0
    if repair_boost and not synced:
        state["_idRepairLeft"] = _number(state.get("_idRepairLeft")) - 1
    if not synced:
        recover(state, war=war, boost=repair_boost)
    factors = effects(state)
    stress = factors["stress"]
    follow_health(state, factors, 100)
    regen_stocks(state, factors)
    if stress > .02:
        state["food"] = _clamp(_number(state.get("food"), 50) - stress * (1 - factors["food"]) * 1.6 - (1 - factors["transport"]) * .4, 0, 100)
        state["fuel"] = _clamp(_number(state.get("fuel"), 50) - (1 - factors["fuel"]) * 1.2, 0, 100)
        state["energy"] = _clamp(_number(state.get("energy"), 50) - (1 - factors["energy"]) * 1.4, 0, 100)
        state["steel"] = _clamp(_number(state.get("steel"), 50) - (1 - factors["steel"]) * .9, 0, 100)
        state["inflation"] = _clamp(_number(state.get("inflation"), 5) + (1 - factors["fx"]) * .35 + (1 - factors["transport"]) * .12, 0, 100)
        state["employment"] = _clamp(_number(state.get("employment"), 90) - stress * .7, 30, 99)
        state["stability"] = _clamp(_number(state.get("stability"), 50) - stress * .5, 0, 100)
        state["approval"] = _clamp(_number(state.get("approval"), 50) - stress * .45, 0, 100)
        state["trust"] = _clamp(_number(state.get("trust"), 70) - (1 - factors["fx"]) * .5, 0, 100)
    low = {key: _number(state.get(key), 50) < 25 for key in ("energy", "fuel", "steel", "food")}
    if low["energy"]: sector["h"]["energy"] = _clamp(sector["h"]["energy"] - .35, 2, 100)
    if low["fuel"]: sector["h"]["transport"] = _clamp(sector["h"]["transport"] - .3, 2, 100)
    if low["steel"]: sector["h"]["defense"] = _clamp(sector["h"]["defense"] - .25, 2, 100)
    if low["food"]: sector["h"]["industry"] = _clamp(sector["h"]["industry"] - .2, 2, 100)
    if _number(state.get("debt")) > _number(state.get("gdp"), 100) * 2:
        sector["h"]["finance"] = _clamp(sector["h"]["finance"] - .3, 2, 100)
    if factors["arms"] < .9:
        state["equipment"] = _clamp(_number(state.get("equipment"), 50) - (1 - factors["arms"]) * .25, 0, 100)
        state["ammo"] = _clamp(_number(state.get("ammo"), 50) - (1 - factors["arms"]) * .22, 0, 100)
    sector["log"].append(round(factors["gdp"] * 100, 1))
    del sector["log"][:-60]
    return {"prev": previous, "f": factors}


def tick_nation(nation: MutableMapping[str, Any], war: bool = False) -> dict[str, float]:
    sector = of(nation)
    sector["m"] = int(_number(sector.get("m"))) + 1
    recover(nation, war=war)
    factors = effects(nation)
    stress = factors["stress"]
    follow_health(nation, factors, 1)
    regen_stocks(nation, factors, .8)
    if stress > .02:
        nation["food"] = _clamp(_number(nation.get("food"), 55) - stress * (1 - factors["food"]) * 1.2, 0, 100)
        nation["fuel"] = _clamp(_number(nation.get("fuel"), 55) - (1 - factors["fuel"]), 0, 100)
        nation["energy"] = _clamp(_number(nation.get("energy"), 55) - (1 - factors["energy"]) * 1.2, 0, 100)
        nation["steel"] = _clamp(_number(nation.get("steel"), 55) - (1 - factors["steel"]) * .8, 0, 100)
        nation["stability"] = _clamp(_number(nation.get("stability"), 55) - stress * .45, 0, 100)
        if nation.get("power") is not None:
            nation["power"] = max(5, _number(nation.get("power")) - (1 - factors["arms"]) * .12)
    if _number(nation.get("energy"), 55) < 20: sector["h"]["energy"] = _clamp(sector["h"]["energy"] - .3, 2, 100)
    if _number(nation.get("fuel"), 55) < 20: sector["h"]["transport"] = _clamp(sector["h"]["transport"] - .25, 2, 100)
    if _number(nation.get("steel"), 55) < 20: sector["h"]["defense"] = _clamp(sector["h"]["defense"] - .2, 2, 100)
    if _number(nation.get("food"), 55) < 20: sector["h"]["industry"] = _clamp(sector["h"]["industry"] - .15, 2, 100)
    return factors


def arms_mult(owner: MutableMapping[str, Any]) -> float:
    return effects(owner)["arms"] if owner.get("idp") else 1.0


def best_target(owner: MutableMapping[str, Any]) -> dict[str, float]:
    sector = of(owner)
    effective = solve(sector)
    scores: dict[str, float] = {}
    for target in TKEYS:
        spec = TARGETS[target]
        score = effective[spec["main"]] / 100 * spec["k"]
        score += sum(effective[key] / 100 * spec["k"] * ratio * .5 for key, ratio in spec["side"].items())
        dependency = sum(DEPS[key].get(spec["main"], 0.0) for key in KEYS)
        scores[target] = score * (1 + dependency * .8)
    return scores
