import copy
import unittest

from python_core import interdep as ID


class InterdependencyTests(unittest.TestCase):
    def test_sector_health_cascades_through_supplier_chain(self):
        country = {"gdp": 1000}
        self.assertTrue(all(value == 100 for value in ID.solve(ID.of(country)).values()))
        ID.strike(country, "energy", 3, 1, 0)
        effective = ID.solve(country["idp"])
        for sector in ("fuel", "steel", "industry", "defense", "transport"):
            self.assertLess(effective[sector], 100, sector)
        self.assertLess(effective["energy"], effective["fuel"])

    def test_repeated_strikes_have_diminishing_returns_and_defense_helps(self):
        undefended, defended = {}, {}
        ID.strike(undefended, "ind", 3, 1, 0)
        ID.strike(defended, "ind", 3, 1, .5)
        self.assertLess(100 - defended["idp"]["h"]["industry"], 100 - undefended["idp"]["h"]["industry"])
        target = {}
        damages = [ID.strike(target, "energy", 3, 1, 0)["pts"] for _ in range(5)]
        self.assertLess(damages[-1], damages[0])

    def test_peacetime_repairs_faster_than_wartime(self):
        peace = {"gdp": 1000, "food": 60, "fuel": 60, "energy": 60, "steel": 60, "stability": 60, "power": 50}
        ID.strike(peace, "energy", 3, 1, 0)
        for _ in range(4):
            ID.strike(peace, "energy", 3, 1, 0)
        war = copy.deepcopy(peace)
        for _ in range(6):
            ID.tick_nation(peace, False)
            ID.tick_nation(war, True)
        self.assertGreater(ID.gdp_factor(peace["idp"]), ID.gdp_factor(war["idp"]))
        self.assertLess(ID.gdp_factor(peace["idp"]), .98)
        self.assertLess(peace["gdp"], 1000)
        self.assertLess(peace["energy"], 60)

    def test_player_tick_updates_resources_and_repair_boost(self):
        player = {
            "gdp": 1000, "food": 60, "fuel": 60, "energy": 60, "steel": 60,
            "equipment": 60, "ammo": 60, "inflation": 5, "employment": 90,
            "stability": 60, "approval": 60, "pop": 8_000_000,
        }
        for _ in range(3):
            ID.strike(player, "ind", 4, 1, 0)
        ID.strike(player, "bank", 4, 1, 0)
        for _ in range(3):
            ID.tick_player(player, True)
        self.assertLess(player["gdp"], 1000)
        self.assertLess(player["equipment"], 60)
        self.assertGreater(player["inflation"], 5)
        self.assertLess(player["stability"], 60)
        before = ID.gdp_factor(player["idp"])
        player["_idRepairLeft"] = 3
        ID.tick_player(player, True)
        self.assertGreaterEqual(ID.gdp_factor(player["idp"]), before - .02)

    def test_heavy_strikes_reduce_gdp_and_arms_capacity(self):
        country = {"gdp": 1000}
        for _ in range(6):
            ID.strike(country, "energy", 3, 1, 0)
        self.assertLess(ID.gdp_factor(country["idp"]), .65)
        self.assertLess(ID.effects(country)["arms"], .6)

    def test_infrastructure_splash_hits_energy_and_transport(self):
        country = {"gdp": 1000}
        result = ID.infra_splash(country, 3)
        self.assertEqual(result["t"], "port")
        self.assertLess(country["idp"]["h"]["energy"], 100)
        self.assertLess(country["idp"]["h"]["transport"], 100)

    def test_invalid_target_does_not_mutate_state(self):
        state = {"gdp": 500}
        self.assertIsNone(ID.strike(state, "unknown", 5))
        self.assertNotIn("idp", state)

    def test_ai_target_scores_are_finite(self):
        state = {"gdp": 1000}
        scores = ID.best_target(state)
        self.assertEqual(set(scores), set(ID.TKEYS))
        self.assertTrue(all(value > 0 for value in scores.values()))


if __name__ == "__main__":
    unittest.main()
