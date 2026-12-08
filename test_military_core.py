import math
import unittest

from python_core.military import normalize_unit_snapshot


class MilitarySnapshotTests(unittest.TestCase):
    def test_normalizes_valid_units_and_clamps_visual_values(self):
        result = normalize_unit_snapshot([{
            "id": "army:1", "sub": "tank", "x": 1000, "y": 575,
            "hp": 140, "ang": 99, "fuel": 450, "mission": "move",
            "name": "  Tank Group  ",
        }])

        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["id"], "army:1")
        self.assertEqual(result[0]["hp"], 100)
        self.assertEqual(result[0]["fuel"], 300)
        self.assertEqual(result[0]["mission"], "move")
        self.assertEqual(result[0]["name"], "Tank Group")
        self.assertLessEqual(result[0]["ang"], math.tau)

    def test_rejects_invalid_packet_shape_and_oversized_snapshot(self):
        self.assertIsNone(normalize_unit_snapshot(None))
        self.assertIsNone(normalize_unit_snapshot({}))
        self.assertIsNone(normalize_unit_snapshot([{}] * 121))

    def test_skips_unknown_types_non_finite_and_out_of_map_units(self):
        result = normalize_unit_snapshot([
            {"id": "unknown", "sub": "missile", "x": 10, "y": 10},
            {"id": "nan", "sub": "inf", "x": float("nan"), "y": 10},
            {"id": "outside", "sub": "inf", "x": 1001, "y": 10},
            {"id": "valid", "sub": "inf", "x": 10, "y": 10},
        ])

        self.assertEqual([unit["id"] for unit in result], ["valid"])

    def test_deduplicates_ids_and_sanitizes_untrusted_strings(self):
        result = normalize_unit_snapshot([
            {"id": "same<script>", "sub": "inf", "x": 1, "y": 2,
             "name": "  <Army>\n", "mission": "javascript:alert(1)"},
            {"id": "same<script>", "sub": "tank", "x": 3, "y": 4},
        ])

        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["id"], "samescript")
        self.assertEqual(result[0]["name"], "<Army>")
        self.assertEqual(result[0]["mission"], "idle")

    def test_empty_army_is_a_valid_snapshot(self):
        self.assertEqual(normalize_unit_snapshot([]), [])


if __name__ == "__main__":
    unittest.main()
