"""docs_index.py splits the index: INDEX.md (core) + INDEX-SPECS.md (specs/decisions/missions); --check covers both."""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


class Split(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.d, True)
        os.makedirs(os.path.join(self.d, "scripts"))
        os.makedirs(os.path.join(self.d, "docs", "specs"))
        shutil.copy(os.path.join(ROOT, "scripts", "docs_index.py"), os.path.join(self.d, "scripts"))
        self.w("docs/a.md", "# A\n\n> Core doc A.\n")
        self.w("docs/specs/s.md", "# Spec S\n\n> Spec doc S.\n")
        self.env = dict(os.environ, GIT_CEILING_DIRECTORIES=os.path.dirname(self.d))

    def w(self, rel, text):
        with open(os.path.join(self.d, rel), "w") as fh:
            fh.write(text)

    def run_idx(self, *a):
        return subprocess.run([sys.executable, "-B", os.path.join(self.d, "scripts", "docs_index.py"), *a],
                              cwd=self.d, capture_output=True, text=True, env=self.env)

    def read(self, rel):
        return open(os.path.join(self.d, rel)).read()

    def test_rows_split_and_check_covers_both(self):
        self.assertEqual(self.run_idx().returncode, 0)
        main, specs = self.read("docs/INDEX.md"), self.read("docs/INDEX-SPECS.md")
        self.assertIn("docs/a.md", main)
        self.assertNotIn("specs/", main.split("## Documents")[1])
        self.assertIn("docs/INDEX-SPECS.md", main)
        self.assertIn("docs/specs/ (1)", specs)
        self.assertEqual(self.run_idx("--check").returncode, 0)
        self.w("docs/INDEX-SPECS.md", specs + "stale\n")  # second file out of date -> check fails
        self.assertEqual(self.run_idx("--check").returncode, 1)
        self.assertEqual(self.run_idx().returncode, 0)
        self.assertEqual(self.run_idx("--check").returncode, 0)

    def test_widths_shrink_to_fit_budget(self):
        for i in range(100):
            self.w("docs/specs/spec-%03d.md" % i, "# Spec %d\n\n> %s\n\n%s\n" % (i, "long summary words " * 8, "filler " * 2000))
        self.assertEqual(self.run_idx().returncode, 0)
        self.assertEqual(self.run_idx("--check").returncode, 0)
        specs = self.read("docs/INDEX-SPECS.md")
        self.assertIn("docs/specs/spec-000.md", specs)
        self.assertLess(len(specs) // 4, 2000)

    def test_repo_indexes_current_and_under_budget(self):
        self.assertEqual(subprocess.run([sys.executable, "-B", os.path.join(ROOT, "scripts", "docs_index.py"), "--check"]).returncode, 0)
        for f in ("INDEX.md", "INDEX-SPECS.md"):
            self.assertLess(len(open(os.path.join(ROOT, "docs", f)).read()) // 4, 2000, f)


if __name__ == "__main__":
    unittest.main()
