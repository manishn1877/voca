"""Run every vector through a language's CLI and compare with the TypeScript reference.
usage: python tests/run_cli.py <label> <cmd...>      e.g. python tests/run_cli.py rust rust/target/release/voca"""
import json, os, subprocess, sys
label, cmd = sys.argv[1], sys.argv[2:]
v = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vectors.json')))
def run(*a):
    r = subprocess.run(cmd + [str(x) for x in a], capture_output=True, text=True)
    if r.returncode: raise SystemExit('%s failed: %s' % (a, r.stderr))
    return json.loads(r.stdout)
bad = 0
for c in v['check']:
    got = run('check', c['in'])
    if got != c['out']: bad += 1; print('CHECK MISMATCH', repr(c['in'])); print(' got', got); print(' exp', c['out'])
for r in v['read']:
    got = run('read', *r['in'])
    if got != r['out']: bad += 1; print('READ MISMATCH', r['in'], got, r['out'])
for c in v['coach']:
    got = run('coach', *c['in'])
    if got != c['out']: bad += 1; print('COACH MISMATCH', c['in'], got, '|', c['out'])
n = len(v['check']) + len(v['read']) + len(v['coach'])
print('%s: %d/%d vectors pass' % (label, n - bad, n)); sys.exit(1 if bad else 0)
