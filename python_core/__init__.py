"""Python implementation of Novaria's authoritative game systems."""

from .economy import EconomyConfig, debt_rate, debt_service, settle_gdp
from .interdep import (
    DEPS,
    KEYS,
    TARGETS,
    arms_mult,
    best_target,
    effects,
    gdp_factor,
    infra_splash,
    make as make_interdependencies,
    of as get_interdependencies,
    recover as recover_interdependencies,
    solve as solve_interdependencies,
    strike as strike_interdependencies,
    tick_nation as tick_nation_interdependencies,
    tick_player as tick_player_interdependencies,
)
from .systemic import tick_nation, tick_player
from .military import normalize_unit_snapshot, set_region_owner, transfer_country_regions

__all__ = [
    "EconomyConfig", "debt_rate", "debt_service", "settle_gdp",
    "tick_player", "tick_nation", "normalize_unit_snapshot", "set_region_owner", "transfer_country_regions", "KEYS", "DEPS", "TARGETS",
    "make_interdependencies", "get_interdependencies", "solve_interdependencies",
    "gdp_factor", "effects", "strike_interdependencies", "infra_splash",
    "recover_interdependencies", "tick_player_interdependencies",
    "tick_nation_interdependencies", "arms_mult", "best_target",
]
