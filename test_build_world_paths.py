"""Regression test for the world-data generator output directory."""
import ast
from pathlib import Path
import unittest


class WorldBuilderPathTests(unittest.TestCase):
    def test_generated_world_files_target_the_repository_root(self):
        source = Path(__file__).with_name("build_world.py").read_text(encoding="utf-8")
        tree = ast.parse(source)
        root_assignment = next(
            node for node in tree.body
            if isinstance(node, ast.Assign)
            and any(isinstance(target, ast.Name) and target.id == "ROOT" for target in node.targets)
        )
        self.assertEqual(
            ast.unparse(root_assignment.value),
            "os.path.dirname(os.path.abspath(__file__))",
        )
        requirements = Path(__file__).with_name("requirements-build.txt").read_text(encoding="utf-8")
        self.assertIn("Babel>=2.15,<3", requirements)


if __name__ == "__main__":
    unittest.main()
