import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'python'))
from voca_core import check, read_score, coach_reply
v = json.load(open(os.path.join(os.path.dirname(__file__), 'vectors.json')))
bad = 0
for c in v['check']:
    if check(c['in']) != c['out']:
        bad += 1; print('CHECK MISMATCH', repr(c['in'])); print(' got', check(c['in'])); print(' exp', c['out'])
for r in v['read']:
    if read_score(*r['in']) != r['out']:
        bad += 1; print('READ MISMATCH', r['in'])
for c in v['coach']:
    if coach_reply(*c['in']) != c['out']:
        bad += 1; print('COACH MISMATCH', c['in'], coach_reply(*c['in']), '|', c['out'])
n = len(v['check']) + len(v['read']) + len(v['coach'])
print('python: %d/%d vectors pass' % (n - bad, n)); sys.exit(1 if bad else 0)
