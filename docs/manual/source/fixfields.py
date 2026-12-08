# Usage: fixfields.py in.docx out.docx [pagemap.json]
import sys, re, json, zipfile
src, dst = sys.argv[1], sys.argv[2]
pages = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else {}
zin = zipfile.ZipFile(src)
xml = zin.read('word/document.xml').decode('utf8')
pat = re.compile(r'<w:r>(<w:rPr>(?:(?!</w:rPr>).)*</w:rPr>)<w:t xml:space="preserve">\{\{PG:(toc_\d+)\}\}</w:t></w:r>')
def rep(m):
    rpr, bid = m.group(1), m.group(2)
    n = str(pages.get(bid, 0))
    r = lambda inner: f'<w:r>{rpr}{inner}</w:r>'
    return (r('<w:fldChar w:fldCharType="begin"/>') + r(f'<w:instrText xml:space="preserve"> PAGEREF {bid} \\h </w:instrText>')
            + r('<w:fldChar w:fldCharType="separate"/>') + r(f'<w:t>{n}</w:t>') + r('<w:fldChar w:fldCharType="end"/>'))
xml, k = pat.subn(rep, xml)
# docx-js gives every bookmark w:id=1; renumber the (non-overlapping) start/end pairs
cnt = [0]
def bm(m):
    if m.group(1) == 'Start': cnt[0] += 1
    return m.group(0).replace('w:id="1"', f'w:id="{cnt[0]}"')
xml = re.sub(r'<w:bookmark(Start|End) [^>]*w:id="1"[^>]*/>', bm, xml)
assert '{{PG:' not in xml, 'unreplaced placeholder'
zout = zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED)
for it in zin.infolist():
    if it.filename.endswith('/'): continue
    data = xml.encode('utf8') if it.filename == 'word/document.xml' else zin.read(it.filename)
    zout.writestr(it, data)
zout.close(); print('fields', k)
