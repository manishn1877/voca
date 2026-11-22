import json
import sys
from . import check, read_score, coach_reply

a = sys.argv[1:]
if a and a[0] == 'check':
    print(json.dumps(check(a[1]), ensure_ascii=False))
elif a and a[0] == 'read':
    print(json.dumps(read_score(a[1], a[2]), ensure_ascii=False))
elif a and a[0] == 'coach':
    print(json.dumps(coach_reply(a[1], a[2] if len(a) > 2 else 'talk', int(a[3]) if len(a) > 3 else 0, a[4] if len(a) > 4 else ''), ensure_ascii=False))
else:
    print('usage: python -m voca_core check "text" | read "page" "heard" | coach topic mode turn text')
