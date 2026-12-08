# Usage: pagemap.py manual.pdf headings.json out.json
import sys, json, subprocess
pdf, hj, out = sys.argv[1:4]
heads = json.load(open(hj))
n = int([l for l in subprocess.run(['pdfinfo', pdf], capture_output=True, text=True).stdout.splitlines() if l.startswith('Pages')][0].split()[1])
texts = [subprocess.run(['pdftotext', '-layout', '-f', str(i), '-l', str(i), pdf, '-'], capture_output=True, text=True).stdout for i in range(1, n + 1)]
res, start, missing = {}, 3, []
for h in heads:
    if h['text'] == 'Document information': continue
    found = None
    for i in range(start, n):
        lines = [l.strip() for l in texts[i].splitlines()]
        if h['text'] in lines: found = i + 1; break
    if found: res[h['id']] = found; start = found - 1
    else: missing.append(h['text'])
json.dump(res, open(out, 'w')); print('mapped', len(res), 'missing', missing)
