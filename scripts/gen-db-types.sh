#!/usr/bin/env bash
# Regenerates packages/core/src/database.types.ts from the local database, then restores the
# hand-tuned RPC argument lines (nullable args that the generator types as non-null).
set -euo pipefail
OUT=packages/core/src/database.types.ts
git show HEAD:$OUT > /tmp/db-types-head.ts 2>/dev/null || cp $OUT /tmp/db-types-head.ts
npx supabase gen types typescript --local > $OUT
python3 - "$OUT" /tmp/db-types-head.ts <<'PY'
import re, sys
out, head = sys.argv[1], sys.argv[2]
def argmap(t):
    L = t.splitlines(); d = {}
    for i, l in enumerate(L):
        m = re.match(r'\s*"(\w+)":\s*$', l)
        if m and i + 1 < len(L) and 'Args:' in L[i + 1]: d[m.group(1)] = L[i + 1]
    return d
hd = argmap(open(head).read()); cl = open(out).read().splitlines()
for i, l in enumerate(cl):
    m = re.match(r'\s*"(\w+)":\s*$', l)
    if m and i + 1 < len(cl) and 'Args:' in cl[i + 1] and m.group(1) in hd and cl[i + 1] != hd[m.group(1)] and 'null' in hd[m.group(1)]:
        cl[i + 1] = hd[m.group(1)]
open(out, 'w').write("\n".join(cl) + "\n")
PY
