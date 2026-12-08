"""Python-owned military state boundaries for the Novaria simulation.

This module validates client army snapshots and applies canonical multiplayer
territory transfers. The browser still owns local rendering and movement; a
client cannot assign its country or directly change war/economy outcomes.
"""
from __future__ import annotations

import math
import re
from typing import Any

MAP_WIDTH = 1000.0
MAP_HEIGHT = 575.0
MAX_UNITS_PER_PLAYER = 120

ALLOWED_UNIT_TYPES = frozenset({
    "inf", "tank", "destroyer", "frigate", "carrier", "submarine",
    "fighter", "bomber",
})
ALLOWED_MISSIONS = frozenset({
    "idle", "move", "patrol", "support", "bomb", "rtb", "blockade",
})
_ID_PATTERN = re.compile(r"[^A-Za-z0-9_.:-]")


def _finite_number(value: Any, default: float) -> float:
    try:
        result = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    return result if math.isfinite(result) else default


def _clean_text(value: Any, fallback: str, limit: int) -> str:
    text = "".join(char for char in str(value or "") if char.isprintable()).strip()
    return (text or fallback)[:limit]


def normalize_unit_snapshot(raw_units: Any) -> list[dict[str, Any]] | None:
    """Validate and normalize a player's visual unit snapshot.

    None means the packet shape or size is invalid. Invalid individual units
    are skipped so one corrupt marker cannot discard the rest of the army.
    """
    if not isinstance(raw_units, list) or len(raw_units) > MAX_UNITS_PER_PLAYER:
        return None

    clean: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for index, unit in enumerate(raw_units):
        if not isinstance(unit, dict):
            continue

        unit_type = unit.get("sub")
        if not isinstance(unit_type, str) or unit_type not in ALLOWED_UNIT_TYPES:
            continue

        x = _finite_number(unit.get("x"), math.nan)
        y = _finite_number(unit.get("y"), math.nan)
        hp = _finite_number(unit.get("hp", 100), 100)
        angle = _finite_number(unit.get("ang", 0), 0)
        fuel = _finite_number(unit.get("fuel", 0), 0)

        if not all(math.isfinite(value) for value in (x, y, hp, angle, fuel)):
            continue
        if not (0.0 <= x <= MAP_WIDTH and 0.0 <= y <= MAP_HEIGHT):
            continue

        raw_id = _clean_text(unit.get("id"), f"unit-{index}", 32)
        unit_id = _ID_PATTERN.sub("", raw_id)
        if not unit_id:
            unit_id = f"unit-{index}"
        if unit_id in seen_ids:
            continue
        seen_ids.add(unit_id)

        mission = str(unit.get("mission", "idle")).strip().lower()
        if mission not in ALLOWED_MISSIONS:
            mission = "idle"

        clean.append({
            "id": unit_id,
            "sub": unit_type,
            "x": x,
            "y": y,
            "hp": max(0.0, min(100.0, hp)),
            "ang": max(-math.tau, min(math.tau, angle)),
            "name": _clean_text(unit.get("name"), "Соединение", 32),
            "mission": mission,
            "fuel": max(0.0, min(300.0, fuel)),
        })

    return clean


def _territory_component(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = "".join(char for char in value if char.isprintable()).strip()
    if not cleaned or "|" in cleaned or len(cleaned) > 80:
        return None
    return cleaned


def set_region_owner(
    territories: Any,
    source_country: Any,
    region_name: Any,
    owner_country: Any,
) -> bool:
    """Set the canonical owner of one source-country region.

    The source-country prefix is retained in the key for compatibility with
    existing map saves and the browser's territory synchronization contract.
    """
    if not isinstance(territories, dict):
        return False
    source = _territory_component(source_country)
    region = _territory_component(region_name)
    owner = _territory_component(owner_country)
    if not source or not region or not owner or source == owner:
        return False
    territories[f"{source}|{region}"] = owner
    return True


def transfer_country_regions(
    territories: Any,
    source_country: Any,
    owner_country: Any,
    region_names: Any,
) -> int:
    """Transfer all valid regions in an annexation without replacing the map."""
    if not isinstance(region_names, (list, tuple, set, frozenset)):
        return 0
    transferred = 0
    seen: set[str] = set()
    for region_name in region_names:
        region = _territory_component(region_name)
        if not region or region in seen:
            continue
        seen.add(region)
        if set_region_owner(territories, source_country, region, owner_country):
            transferred += 1
    return transferred
