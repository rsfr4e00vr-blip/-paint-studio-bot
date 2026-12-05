"""Python implementation of Novaria's authoritative game systems."""

from .economy import EconomyConfig, debt_rate, debt_service, settle_gdp
from .systemic import tick_nation, tick_player

__all__ = ["EconomyConfig", "debt_rate", "debt_service", "settle_gdp", "tick_player", "tick_nation"]
