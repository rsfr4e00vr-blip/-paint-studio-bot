"""Python implementation of Novaria's authoritative game systems."""

from .economy import EconomyConfig, debt_rate, debt_service, settle_gdp

__all__ = ["EconomyConfig", "debt_rate", "debt_service", "settle_gdp"]
