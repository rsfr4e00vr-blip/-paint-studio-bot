"""Monthly production and stability simulation ported from systemic_sim.js.

The functions mutate the supplied state in place to preserve the legacy JSON schema.
"""
from __future__ import annotations

from math import cos, log, pi, sqrt
from random import random
from typing import Any, Callable, MutableMapping

from .economy import _number

DRAG = 0.0028
CYCLE_SD = 0.0009
EMPLOYMENT_MAX = 95.5


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _gaussian(rng: Callable[[], float]) -> float:
    u = 0.0
    v = 0.0
    while u <= 0.0:
        u = rng()
    while v <= 0.0:
        v = rng()
    return sqrt(-2.0 * log(u)) * cos(2.0 * pi * v)


def tick_player(state: MutableMapping[str, Any], rng: Callable[[], float] = random) -> None:
    """Advance the player's economy by one month; mutates state and regions."""
    population = max(1.0, _number(state.get("pop"), 1.0))
    regions = state.get("regions") if isinstance(state.get("regions"), list) else []
    war = bool(state.get("war")) or any(isinstance(item, dict) and not item.get("ended") for item in (state.get("wars") or []))
    army = max(0.0, _number(state.get("army")))
    labor_force = population * 0.47
    _workforce = max(0.0, labor_force - min(labor_force * 0.22, army * (0.22 if war else 0.08)))
    employment = _clamp(_number(state.get("employment"), 90.0) - (1.0 if war else 0.0) + (_number(state.get("industry"), 50.0) - 50.0) * 0.012, 35.0, 99.0)
    labor_factor = _clamp(0.55 + employment / 200.0, 0.65, 1.04)
    industrial_capacity = max(0.0, _number(state.get("civ"), 3.0) * 1.8 + _number(state.get("mil"), 1.0) * 1.15 + _number(state.get("industry"), 50.0) * 0.035)
    food, fuel = _number(state.get("food"), 50.0), _number(state.get("fuel"), 50.0)
    energy, steel = _number(state.get("energy"), 50.0), _number(state.get("steel"), 50.0)
    resource_factor = _clamp(min(food / 55.0, fuel / 48.0, energy / 50.0, steel / 42.0), 0.18, 1.15)
    output_factor = _clamp((0.62 + industrial_capacity / 35.0) * labor_factor * (0.72 + resource_factor * 0.28), 0.55, 1.35)
    base_gdp = max(100.0, _number(state.get("gdp"), 100.0))
    production = base_gdp * output_factor * 0.012
    population_multiplier = 40.0 * _clamp((population / 40_000_000.0) ** 0.35, 0.5, 1.6)
    food_use = population_multiplier * (2.25 if war else 1.75)
    fuel_use = (industrial_capacity * 0.11 + population_multiplier * 0.18) * (1.35 if war else 1.0)
    energy_use = industrial_capacity * 0.10 + population_multiplier * 0.22
    steel_use = industrial_capacity * 0.075 + (_number(state.get("mil"), 1.0) * 0.08 if war else 0.0)
    shortages = {"food": max(0.0, 1.0 - food / 55.0), "fuel": max(0.0, 1.0 - fuel / 48.0), "energy": max(0.0, 1.0 - energy / 50.0), "steel": max(0.0, 1.0 - steel / 42.0)}
    shortage = sum(shortages.values())
    output = production * _clamp(1.0 - shortage / 4.0 * 0.28, 0.72, 1.0)
    wages = output * 0.34
    household_income = wages + base_gdp * 0.002
    consumption = household_income * _clamp(0.68 + _number(state.get("approval"), 50.0) / 500.0, 0.65, 0.88)
    tax_rate = _clamp(_number(state.get("tax"), 20.0) / 100.0, 0.05, 0.45)
    tax_revenue = base_gdp * tax_rate / 12.0 * 1.12
    military_cost = (army * 0.0018 + _number(state.get("air")) * 0.012 + _number(state.get("aa")) * 0.8) if war else (army * 0.00055 + _number(state.get("air")) * 0.004)
    resource_penalty = shortage * 8.0
    weighted_productivity = 0.0
    total_region_population = 0.0
    regional_rows = []
    for region in regions:
        if not isinstance(region, dict):
            continue
        region_pop = max(1.0, _number(region.get("pop"), 1.0))
        infrastructure = _clamp(_number(region.get("infra"), 50.0) / 100.0, 0.2, 1.2)
        industry = _clamp(_number(region.get("industry"), 40.0) / 100.0, 0.1, 1.2)
        unrest = _clamp(_number(region.get("unrest"), 10.0) / 100.0, 0.0, 1.0)
        loyalty = _clamp(_number(region.get("loyalty"), 50.0) / 100.0, 0.0, 1.0)
        local_output = output * (region_pop / population) * _clamp(0.55 + infrastructure * 0.24 + industry * 0.28 - unrest * 0.18, 0.25, 1.25)
        region["regionalGDP"] = round(local_output)
        productivity = _clamp(_number(region.get("productivity"), 0.75) + (infrastructure - 0.5) * 0.0015 + (industry - 0.5) * 0.0018 - unrest * 0.0012, 0.3, 1.4)
        region["productivity"] = productivity
        region["employment"] = _clamp(employment + (industry - 0.5) * 12.0 - unrest * 8.0, 20.0, 99.0)
        weighted_productivity += productivity * region_pop
        total_region_population += region_pop
        regional_rows.append({"name": region.get("name"), "gdp": region["regionalGDP"], "employment": region["employment"]})
    regional_productivity = weighted_productivity / total_region_population if total_region_population else 0.75
    debt_pressure = _clamp(_number(state.get("debt")) / max(1.0, base_gdp * 12.0), 0.0, 3.0)
    lowest_resource = min(food, fuel, energy, steel)
    neglect = max(0.0, (28.0 - lowest_resource) / 28.0) * 0.007 + max(0.0, _number(state.get("debt")) / base_gdp - 1.0) * 0.004
    growth = _clamp((output / base_gdp) * 0.55 - 0.006 - resource_penalty * 0.0007 - (0.004 if war else 0.0) - debt_pressure * 0.0005 + (regional_productivity - 0.75) * 0.006 - neglect, -0.035, 0.025)
    cycle = _clamp(0.93 * _number(state.get("_cyc")) + _gaussian(rng) * CYCLE_SD, -0.012, 0.012)
    state["_cyc"] = cycle
    state["gdp"] = max(100.0, base_gdp * (1.0 + growth - DRAG + cycle))
    state["employment"] = _clamp(employment + (output_factor - 1.0) * 1.4 - (1.0 if war else 0.0) + (resource_factor - 0.8) * 0.35 + min(0.0, cycle) * 25.0, 35.0, EMPLOYMENT_MAX)
    state["food"] = _clamp(food - food_use * 0.025 + (0.3 if food < 35.0 else 0.0), 0.0, 100.0)
    state["fuel"] = _clamp(fuel - fuel_use * 0.03 + (0.2 if fuel < 30.0 else 0.0), 0.0, 100.0)
    state["energy"] = _clamp(energy - energy_use * 0.025, 0.0, 100.0)
    state["steel"] = _clamp(steel - steel_use * 0.03, 0.0, 100.0)
    systemic = state.setdefault("_systemic", {"months": 0, "cumulativeOutput": 0.0, "cumulativeTaxes": 0.0, "cumulativeConsumption": 0.0, "last": {}})
    systemic["months"] = int(_number(systemic.get("months"))) + 1
    systemic["cumulativeOutput"] = _number(systemic.get("cumulativeOutput")) + output
    systemic["cumulativeTaxes"] = _number(systemic.get("cumulativeTaxes")) + tax_revenue
    systemic["cumulativeConsumption"] = _number(systemic.get("cumulativeConsumption")) + consumption
    systemic["last"] = {"output": round(output), "wages": round(wages), "consumption": round(consumption), "taxRevenue": round(tax_revenue), "militaryCost": round(military_cost), "shortages": shortages, "growth": round(growth * 100.0, 3), "resourceFactor": round(resource_factor, 2), "regionalProductivity": round(regional_productivity, 2), "regions": regional_rows}
    unrest_delta = (0.45 if _number(state.get("inflation"), 5.0) > 15.0 else 0.0) + (0.55 if _number(state.get("employment"), 90.0) < 75.0 else 0.0) + (0.25 if war else 0.0) + (0.35 if shortage > 0.15 else 0.0) - (0.18 if _number(state.get("approval"), 50.0) > 60.0 else 0.0)
    state["approval"] = _clamp(_number(state.get("approval"), 50.0) - unrest_delta * 0.32 + (_number(state.get("employment"), 90.0) - 85.0) * 0.008, 0.0, 100.0)
    state["stability"] = _clamp(_number(state.get("stability"), 50.0) - unrest_delta * 0.2 + (_number(state.get("employment"), 90.0) - 85.0) * 0.006, 0.0, 100.0)
    state["coupRisk"] = _clamp(_number(state.get("coupRisk"), 10.0) + unrest_delta * 0.22 + (0.2 if _number(state.get("debt")) > base_gdp * 3.0 else 0.0), 0.0, 100.0)
    for region in regions:
        if isinstance(region, dict):
            region["unrest"] = _clamp(_number(region.get("unrest"), 10.0) + unrest_delta * 0.12 - (0.08 if _number(region.get("loyalty"), 50.0) > 65.0 else 0.0), 0.0, 100.0)


def tick_nation(nation: MutableMapping[str, Any]) -> None:
    """Advance one AI nation's monthly economy using the legacy nation formulas."""
    gdp = max(1.0, _number(nation.get("gdp"), 1.0))
    population = max(0.01, _number(nation.get("pop"), 1.0))
    war = bool(nation.get("war"))
    industry = _clamp(_number(nation.get("industry"), 1.0), 0.2, 2.0)
    infrastructure = _clamp(_number(nation.get("infrastructure"), 1.0), 0.2, 2.0)
    food = _clamp(_number(nation.get("food"), 55.0), 0.0, 100.0)
    fuel = _clamp(_number(nation.get("fuel"), 55.0), 0.0, 100.0)
    energy = _clamp(_number(nation.get("energy"), 55.0), 0.0, 100.0)
    steel = _clamp(_number(nation.get("steel"), 55.0), 0.0, 100.0)
    resource_factor = _clamp(min(food / 55.0, fuel / 48.0, energy / 50.0, steel / 42.0), 0.18, 1.15)
    labor = _clamp(1.0 - _number(nation.get("exhaustion")) / 180.0 - (0.07 if war else 0.0), 0.55, 1.05)
    output = gdp * 0.010 * _clamp(0.68 + industry * 0.20 + infrastructure * 0.12, 0.65, 1.15) * labor * _clamp(0.78 + resource_factor * 0.22, 0.72, 1.0)
    consumption = gdp * 0.0035 * population
    taxes = consumption * 0.18 + output * 0.1
    upkeep = (gdp * (0.0038 if war else 0.0014)) + max(0.0, _number(nation.get("debt"))) * 0.0008
    shortage = sum(value < 25.0 for value in (food, fuel, energy, steel))
    growth = _clamp(output / gdp * 0.45 - 0.004 - (0.004 if war else 0.0) - shortage * 0.0015, -0.04, 0.022)
    nation["gdp"] = max(1.0, gdp * (1.0 + growth))
    treasury = _clamp(_number(nation.get("treasury")) + taxes - upkeep, -gdp * 0.5, gdp * 0.2)
    if treasury < 0.0:
        nation["debt"] = _number(nation.get("debt")) + abs(treasury)
        treasury = 0.0
    nation["treasury"] = treasury
    nation["food"] = _clamp(food - population * 0.012 + (0.15 if food < 30.0 else 0.0), 0.0, 100.0)
    nation["fuel"] = _clamp(fuel - (industry * 0.20 + (0.8 if war else 0.35)), 0.0, 100.0)
    nation["energy"] = _clamp(energy - industry * 0.15, 0.0, 100.0)
    nation["steel"] = _clamp(steel - industry * (0.22 if war else 0.10), 0.0, 100.0)
    nation["stability"] = _clamp(_number(nation.get("stability"), 55.0) - shortage * 0.45 - (0.25 if war else 0.0) + (0.08 if growth > 0.0 else 0.0), 0.0, 100.0)
    nation["exhaustion"] = _clamp(_number(nation.get("exhaustion")) + (1.1 if war else -0.35), 0.0, 100.0)
    nation["_systemic"] = {"output": round(output), "taxes": round(taxes), "consumption": round(consumption), "growth": round(growth * 100.0, 3), "resourceFactor": round(resource_factor, 2), "shortage": shortage}
