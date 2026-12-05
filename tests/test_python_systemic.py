import unittest

from python_core.systemic import tick_nation, tick_player


class SystemicSimulationTests(unittest.TestCase):
    def test_player_tick_updates_economy_and_history(self):
        state = {"gdp": 42000, "pop": 40_000_000, "employment": 90, "industry": 50,
                 "civ": 3, "mil": 1, "food": 80, "fuel": 80, "energy": 80,
                 "steel": 80, "approval": 65, "stability": 70, "tax": 20,
                 "debt": 1000, "regions": [{"name": "Region", "pop": 40_000_000,
                 "infra": 50, "industry": 40, "unrest": 10, "loyalty": 70}]}
        tick_player(state, rng=lambda: 0.5)
        self.assertGreater(state["gdp"], 0)
        self.assertEqual(state["_systemic"]["months"], 1)
        self.assertEqual(len(state["_systemic"]["last"]["regions"]), 1)
        self.assertTrue(0 <= state["food"] <= 100)
        self.assertTrue(0 <= state["stability"] <= 100)

    def test_ai_nation_tick_updates_treasury_and_exhaustion(self):
        nation = {"gdp": 10000, "pop": 1.0, "industry": 1.0, "infrastructure": 1.0,
                  "food": 70, "fuel": 70, "energy": 70, "steel": 70,
                  "treasury": 100, "stability": 60, "exhaustion": 10, "debt": 0}
        tick_nation(nation)
        self.assertGreater(nation["gdp"], 0)
        self.assertGreaterEqual(nation["treasury"], 0)
        self.assertIn("output", nation["_systemic"])

    def test_war_increases_ai_exhaustion_faster(self):
        peaceful = {"gdp": 10000, "pop": 1, "industry": 1, "infrastructure": 1, "war": False}
        wartime = dict(peaceful, war=True)
        tick_nation(peaceful)
        tick_nation(wartime)
        self.assertGreater(wartime["exhaustion"], peaceful["exhaustion"])


if __name__ == "__main__":
    unittest.main()
