import unittest

from python_core.economy import debt_rate, debt_service, settle_gdp


class EconomyPortTests(unittest.TestCase):
    def test_debt_rate_includes_risk_premium(self):
        state = {"gdp": 1000, "debt": 2000, "cbRate": 5, "trust": 70}
        self.assertAlmostEqual(debt_rate(state), 0.015 + 0.02 + 0.03)

    def test_debt_service_preserves_reserve(self):
        state = {"gdp": 42000, "debt": 1000, "money": 10000, "cbRate": 5, "trust": 70}
        result = debt_service(state)
        self.assertGreater(result["interest"], 0)
        self.assertGreaterEqual(state["money"], 840)
        self.assertLess(state["debt"], 1000)

    def test_settlement_caps_peacetime_growth(self):
        state = {"gdp": 50000}
        result = settle_gdp(state, 50000)
        self.assertAlmostEqual(result["final"], 0.012)
        self.assertAlmostEqual(state["gdp"], 50600)

    def test_war_allows_larger_decline(self):
        state = {"gdp": 40000}
        result = settle_gdp(state, 50000, at_war=True)
        self.assertAlmostEqual(result["final"], -0.06)
        self.assertAlmostEqual(state["gdp"], 47000)

    def test_invalid_base_is_rejected(self):
        with self.assertRaises(ValueError):
            settle_gdp({"gdp": 1}, 0)


if __name__ == "__main__":
    unittest.main()
