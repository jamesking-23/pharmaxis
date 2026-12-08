set -e
cd "$(dirname "$0")"
export NODE_PATH=/opt/node-tools/node_modules
V=$(grep -oP "const VERSION = '\K[^']+" build.cjs)
node build.cjs out/raw.docx
python3 fixfields.py out/raw.docx out/pass1.docx
timeout 240 python3 uno_toc.py out/pass1.docx out/lo1.docx out/pass1.pdf 2>&1 | grep -v javaldx
python3 pagemap.py out/pass1.pdf out/headings.json out/pages.json
python3 fixfields.py out/raw.docx out/PharmAxis-User-Manual-v$V.docx out/pages.json
timeout 240 python3 uno_toc.py out/PharmAxis-User-Manual-v$V.docx out/lo2.docx out/PharmAxis-User-Manual-v$V.pdf 2>&1 | grep -v javaldx
