#!/usr/bin/env python3
"""Run the template's unittest suite in parallel worker processes (stdlib only).

Same tests as `python3 -m unittest discover -s .factory/tests`, same exit code; output is quiet unless a
task fails. Each task is one test class (or one known-slow test on its own) run in its own process, so
tests never share interpreter state. `--serial` runs the plain unittest discover. `--summary FILE`
appends a per-task timing table (markdown) for the CI step summary. `-j N` sets workers (default: CPUs).
`--reuse` (check.sh, HC-40): after a green full run store a hash of the inputs (template files, the tests, python
version, CHECK_VERSION) in a git-ignored file; a later run with the same hash skips the tests. `--full`, env CI, a
red run, a missing/corrupt store or any error in this logic: the tests run. Test overrides: RUN_TESTS_TESTS_DIR,
RUN_TESTS_LIST, RUN_TESTS_STORE.
"""
import argparse, hashlib, json, os, platform, shutil, subprocess, sys, tempfile, time, unittest
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TESTS = os.environ.get("RUN_TESTS_TESTS_DIR") or os.path.join(ROOT, ".factory", "tests")
DEFAULT_LIST = os.path.join(ROOT, ".factory", "template-files.txt")
LIST = os.environ.get("RUN_TESTS_LIST") or DEFAULT_LIST
STORE = os.environ.get("RUN_TESTS_STORE") or os.path.join(ROOT, ".factory", "cache", "selftests.json")
CHECK_VERSION = 2  # bump when the reuse logic or what feeds the hash changes
# Tests worth starting first (and alone): the longest ones, so the wall time is that of the slowest one.
SLOW_FIRST = ("test_bootstrap_without_pack_is_light_and_healthy", "Adopt.test_scan_then_apply", "test_cost_is_not_double_counted", "test_fixtures_build_and_graders",
              "test_round_robin_gives_even_coverage")
# Classes whose assertions depend on thread timing (parallel fixers racing on sleeps): run alone, after the pool is
# idle, so CPU load from other test processes cannot reorder them. Still run, still in full.
TIMING_SENSITIVE = ("test_runner.Parallel",)


def ids(suite):
    for t in suite:
        if isinstance(t, unittest.TestSuite):
            yield from ids(t)
        elif type(t).__name__ == "ModuleSkipped":  # whole module skipped itself (SkipTest at import)
            continue
        elif type(t).__name__ == "_FailedTest":  # a module that did not import
            yield "FAILED-IMPORT:" + t._testMethodName
        else:
            yield t.id()


def plan(only=()):
    sys.path.insert(0, TESTS)
    classes, solo = {}, []
    for i in ids(unittest.defaultTestLoader.discover(TESTS)):
        if only and not i.startswith(tuple(only)):
            continue
        if i.startswith("FAILED-IMPORT:"):  # import failure: a worker reports it with the real traceback
            solo.append(i.split(":", 1)[1])
        elif any(s in i for s in SLOW_FIRST):
            solo.append(i)
        else:
            classes.setdefault(i.rsplit(".", 1)[0], []).append(i)
    quiet = [v for k, v in sorted(classes.items()) if k.startswith(TIMING_SENSITIVE)]
    pool = [[i] for i in solo] + sorted((v for k, v in classes.items() if not k.startswith(TIMING_SENSITIVE)),
                                        key=len, reverse=True)
    return pool, quiet


# Paths whose content never decides a self-test verdict: run logs and the store itself.
HASH_SKIP = ("metrics/", ".factory/cache/", "node_modules/", ".claude/worktrees/")


def input_paths():
    """Every tracked and untracked (not ignored) file in the repo. Some self-tests check the project itself (file and doc
    sizes, CLAUDE.md, factory.json, docs commands; review HC-40), so a template-only list could give a false green."""
    p = subprocess.run(["git", "ls-files", "-co", "--exclude-standard", "-z"], cwd=ROOT, capture_output=True)
    if p.returncode != 0:
        raise RuntimeError("git ls-files failed")  # caller falls back to a full run
    return [x for x in p.stdout.decode("utf-8", "surrogateescape").split("\0") if x and not x.startswith(HASH_SKIP)]


def inputs_hash():
    """Hash of everything the self-tests can read: all repo files (by content), the tests, python, CHECK_VERSION."""
    h = hashlib.sha256(f"v{CHECK_VERSION}|py{platform.python_version()}\n".encode())
    paths = input_paths() if LIST == DEFAULT_LIST else []
    with open(LIST) as fh:
        paths += [l.split(None, 1)[1].strip() for l in fh if len(l.split(None, 1)) == 2]
    paths.append(os.path.relpath(LIST, ROOT))
    for dp, dn, fn in os.walk(TESTS):
        dn[:] = sorted(d for d in dn if d != "__pycache__")
        paths += [os.path.relpath(os.path.join(dp, f), ROOT) for f in fn if not f.endswith(".pyc")]
    for rel in sorted(set(paths)):
        h.update(rel.encode("utf-8", "surrogateescape") + b"\0")
        try:
            with open(os.path.join(ROOT, rel), "rb") as fh:
                h.update(hashlib.sha256(fh.read()).digest())
        except OSError:
            h.update(b"missing")
    return h.hexdigest()


def store_clear():
    try:
        os.remove(STORE)
    except OSError:
        pass


def reusable(digest):
    """Time string of the stored green run when it matches digest, else None. Never raises."""
    try:
        with open(STORE) as fh:
            d = json.load(fh)
        if d.get("hash") == digest and d.get("result") == "green":
            return str(d.get("time", "?"))
    except Exception:
        pass
    return None


def store_green(digest):
    try:
        os.makedirs(os.path.dirname(STORE), exist_ok=True)
        with open(STORE, "w") as fh:
            json.dump({"hash": digest, "result": "green", "time": time.strftime("%Y-%m-%d %H:%M:%S")}, fh)
    except Exception:
        pass


def git_config_path():
    p = subprocess.run(["git", "rev-parse", "--git-common-dir"], cwd=ROOT, capture_output=True, text=True)
    return os.path.join(ROOT, p.stdout.strip(), "config") if p.returncode == 0 and p.stdout.strip() else None


def read(path):
    try:
        with open(path, "rb") as fh:
            return fh.read()
    except OSError:
        return None


CFG = git_config_path()
CFG_BASE = read(CFG) if CFG else None
CHANGED = []  # sets that finished after the real repo's .git/config had changed (TD-021)


def run(task):
    t0 = time.time()
    # every task gets its own TMPDIR, removed afterwards: tests (and the code and subprocesses they start) leave nothing in /tmp
    tmp = tempfile.mkdtemp(prefix="rt-")
    try:
        res = _run(task, tmp, t0)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    if CFG and read(CFG) != CFG_BASE:  # a test touched the real repo's git config: name the set, put it back
        CHANGED.append(task[0].rsplit(".", 1)[0] if len(task) > 1 else task[0])
        with open(CFG, "wb") as fh:
            fh.write(CFG_BASE or b"")
    return res


def _run(task, tmp, t0):
    home = os.path.join(tmp, "home")  # throwaway HOME: nothing a test runs can read or write the real user config
    os.makedirs(home)
    p = subprocess.run([sys.executable, "-W", "ignore::ResourceWarning", "-m", "unittest", "-q", *task],
                       cwd=ROOT, capture_output=True, text=True,
                       env={**{k: v for k, v in os.environ.items() if k not in ("TEST_SUMMARY", "GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE")},
                            "RUN_TESTS_NESTED": "1", "TMPDIR": tmp, "HOME": home, "XDG_CONFIG_HOME": home,
                            "GIT_CONFIG_GLOBAL": os.devnull,  # hermetic: no signing or identity from ~/.gitconfig
                            "GIT_CONFIG_NOSYSTEM": "1",
                            "GIT_CEILING_DIRECTORIES": os.path.dirname(tmp),  # git run in a temp dir never finds a repo above /tmp
                            "PYTHONPATH": TESTS + os.pathsep + os.environ.get("PYTHONPATH", "")})
    return task, p.returncode, time.time() - t0, p.stdout + p.stderr


def main():
    ap = argparse.ArgumentParser()
    # a run started from inside a test (the bootstrapped or adopted project's check) runs beside the outer pool, which starts it first
    # (SLOW_FIRST); half the CPUs keep the two from starving each other
    ap.add_argument("-j", type=int, default=max(2, (os.cpu_count() or 2) // 2) if os.environ.get("RUN_TESTS_NESTED") else os.cpu_count() or 2)
    ap.add_argument("--serial", action="store_true")
    ap.add_argument("--summary")
    ap.add_argument("--reuse", action="store_true", help="skip the tests when the inputs are unchanged since the last green run")
    ap.add_argument("--full", action="store_true", help="always run everything and ignore the stored result")
    ap.add_argument("only", nargs="*", help="only tests whose id starts with one of these (module or module.Class)")
    a = ap.parse_args()
    os.chdir(ROOT)
    digest = None
    if a.reuse and not os.environ.get("CI") and not a.only and not a.serial:  # CI never reads or writes the store
        try:
            digest = inputs_hash()
            when = None if a.full else reusable(digest)
            if when:
                print(f"self-tests: reused (inputs unchanged since {when}); use --full to force")
                return 0
        except Exception:
            digest = None
    if a.serial:
        return subprocess.call([sys.executable, "-W", "ignore::ResourceWarning", "-m", "unittest", "discover",
                                "-s", TESTS, "-q"])
    t0 = time.time()
    pool, quiet = plan(a.only)
    tasks = pool + quiet
    with ThreadPoolExecutor(max_workers=max(1, a.j)) as ex:
        results = list(ex.map(run, pool))
    results += [run(t) for t in quiet]
    bad = [r for r in results if r[1]]
    if CHANGED:
        print("tests: FAILED - the real repo's .git/config changed (restored) while these sets ran or just before: "
              + ", ".join(CHANGED) + " (TD-021)", file=sys.stderr)
    for task, _, _, out in bad:
        print(f"--- FAILED: {task[0].rsplit('.', 1)[0]} ---\n{out}", file=sys.stderr)
    total = sum(len(t) for t in tasks)
    wall = time.time() - t0
    if a.summary:
        with open(a.summary, "a") as fh:
            fh.write(f"### Tests: {total} in {len(tasks)} sets, wall {wall:.0f}s, "
                     f"{'FAILED' if bad else 'ok'}\n\n| set | tests | seconds | result |\n|---|---|---|---|\n")
            for task, rc, dt, _ in sorted(results, key=lambda r: -r[2]):
                name = task[0] if len(task) == 1 else task[0].rsplit(".", 1)[0]
                fh.write(f"| {name} | {len(task)} | {dt:.1f} | {'FAIL' if rc else 'ok'} |\n")
    print(f"tests: {total} in {len(tasks)} sets, {wall:.0f}s, "
          + (f"FAILED sets: {len(bad)}" if bad else f"{total} passed"))
    if a.reuse:  # red is never stored and clears the store; green is stored only when it ran in full
        if bad or CHANGED:
            store_clear()
        elif digest:
            store_green(digest)
    return 1 if bad or CHANGED else 0


if __name__ == "__main__":
    sys.exit(main())
