"""HC-40: check.sh reuses the self-test result when inputs are unchanged (docs/specs/fast-check-and-debt-decisions.md)."""
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RUNNER = os.path.join(ROOT, "scripts", "run_tests.py")
PASS = "import unittest\nclass T(unittest.TestCase):\n    def test_a(self):\n        pass\n"
FAIL = "import unittest\nclass T(unittest.TestCase):\n    def test_a(self):\n        self.fail('x')\n"


class Reuse(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.d, True)
        self.tests = os.path.join(self.d, "tests")
        os.makedirs(self.tests)
        self.ok = os.path.join(self.tests, "test_fake.py")
        self.write(self.ok, PASS)
        self.store = os.path.join(self.d, "cache", "selftests.json")
        self.tfile = os.path.join(self.d, "template_file.py")  # stands in for a template file such as scripts/gate.py
        self.write(self.tfile, "x = 1\n")
        self.tpl = os.path.join(self.d, "list.txt")
        self.write(self.tpl, "0000 " + self.tfile + "\n")
        self.env = {**os.environ, "RUN_TESTS_TESTS_DIR": self.tests, "RUN_TESTS_LIST": self.tpl, "RUN_TESTS_STORE": self.store}
        self.env.pop("CI", None)

    def write(self, p, s):
        with open(p, "w") as fh:
            fh.write(s)

    def run_(self, *args, **env):
        p = subprocess.run([sys.executable, RUNNER, "--reuse", *args], capture_output=True, text=True, env={**self.env, **env})
        return p.returncode, p.stdout + p.stderr

    def assert_ran(self, out):
        self.assertIn("passed", out)
        self.assertNotIn("reused", out)

    def prime(self):
        rc, out = self.run_()
        self.assertEqual(rc, 0, out)
        self.assert_ran(out)
        self.assertTrue(os.path.exists(self.store))

    def test_second_run_is_reused(self):  # criterion 1 (logic; timing measured on the real check)
        self.prime()
        rc, out = self.run_()
        self.assertEqual(rc, 0)
        self.assertIn("self-tests: reused (inputs unchanged since", out)
        self.assertIn("use --full to force", out)

    def test_template_file_change_reruns_and_refreshes_only_if_green(self):  # criterion 2
        self.prime()
        self.write(self.tfile, "x = 2\n")
        self.assert_ran(self.run_()[1])
        self.assertIn("reused", self.run_()[1])  # refreshed after the green run
        self.write(self.tfile, "x = 3\n")
        self.write(self.ok, FAIL)
        rc, _ = self.run_()
        self.assertEqual(rc, 1)
        self.assertFalse(os.path.exists(self.store))

    def test_test_file_change_reruns(self):  # criterion 3
        self.prime()
        self.write(os.path.join(self.tests, "test_other.py"), PASS)
        self.assert_ran(self.run_()[1])

    def test_python_version_change_reruns(self):  # criterion 3: the stored hash includes the python version
        self.prime()
        with open(self.store) as fh:
            d = json.load(fh)
        d["hash"] = "hash-made-with-another-python-version"
        with open(self.store, "w") as fh:
            json.dump(d, fh)
        self.assert_ran(self.run_()[1])

    def test_ci_runs_all_and_ignores_store(self):  # criterion 4
        self.prime()
        self.assert_ran(self.run_(CI="true")[1])
        os.remove(self.store)
        self.run_(CI="true")
        self.assertFalse(os.path.exists(self.store))  # CI does not write it either

    def test_full_runs_all(self):  # criterion 5
        self.prime()
        self.assert_ran(self.run_("--full")[1])

    def test_red_is_never_stored_and_clears(self):  # criterion 6
        self.prime()
        self.write(self.ok, FAIL)
        rc, _ = self.run_()
        self.assertEqual(rc, 1)
        self.assertFalse(os.path.exists(self.store))
        self.write(self.ok, PASS)
        self.assert_ran(self.run_()[1])  # nothing stale to reuse

    def test_missing_or_corrupt_store(self):  # criterion 7
        rc, out = self.run_()
        self.assertEqual(rc, 0)
        self.assert_ran(out)
        for junk in ("{not json", "[]", ""):
            self.write(self.store, junk)
            rc, out = self.run_()
            self.assertEqual(rc, 0, out)
            self.assert_ran(out)

    def test_cache_logic_error_falls_back_to_running(self):  # criterion 7
        self.prime()
        rc, out = self.run_(RUN_TESTS_LIST=os.path.join(self.d, "does-not-exist.txt"))
        self.assertEqual(rc, 0, out)
        self.assert_ran(out)


class Wiring(unittest.TestCase):
    def test_check_sh_wording_store_ignored_and_flags(self):  # criterion 8
        sh = open(os.path.join(ROOT, "scripts", "check.sh")).read()
        pol = open(os.path.join(ROOT, "docs", "policies", "testing-and-metrics.md")).read()
        self.assertNotIn("Nothing is skipped locally or in CI", sh + pol)
        self.assertIn("reused locally when inputs are identical", sh)
        self.assertIn("CI always runs in full", sh)
        self.assertIn("eused locally when inputs are identical", pol)
        self.assertIn("CI always runs in full", pol)
        self.assertIn("--reuse", sh)
        self.assertIn("--full", sh)
        self.assertIn(".factory/cache/", open(os.path.join(ROOT, ".gitignore")).read())

    def test_scripts_imported_by_selftests_are_template_files(self):  # PRD risk: a missed file would make reuse stale
        with open(os.path.join(ROOT, ".factory", "template-files.txt")) as fh:
            listed = {l.split(None, 1)[1].strip() for l in fh if len(l.split(None, 1)) == 2}
        mods = {os.path.basename(p)[:-3] for p in glob.glob(os.path.join(ROOT, "scripts", "*.py"))}
        missing = set()
        for f in glob.glob(os.path.join(ROOT, ".factory", "tests", "*.py")):
            for m in re.finditer(r"^\s*(?:import|from)\s+(\w+)", open(f).read(), re.M):
                if m.group(1) in mods and f"scripts/{m.group(1)}.py" not in listed:
                    missing.add(m.group(1))
        self.assertEqual(missing, set(), "scripts imported by self-tests but not in .factory/template-files.txt")


if __name__ == "__main__":
    unittest.main()


class RepoWideInputs(unittest.TestCase):
    """Review HC-40: some self-tests read the project itself, so the real hash covers every repo file, not the list."""

    def test_project_files_feed_the_hash(self):
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "scripts"))
        import run_tests
        try:
            paths = set(run_tests.input_paths())
        except RuntimeError:
            self.skipTest("not a git checkout")
        for p in ("CLAUDE.md", "factory.json", "docs/BACKLOG.md", ".factory/template-files.txt"):
            if os.path.exists(os.path.join(run_tests.ROOT, p)):
                self.assertIn(p, paths)
        self.assertFalse(any(p.startswith("metrics/") or p.startswith(".factory/cache/") for p in paths))
