"""Make a single-file version of the app (data embedded) for Claude artifacts / one-file sharing.

Usage: python3 scripts/make_single_file.py  →  dist-single/DraftWarRoom.single.jsx
"""
import json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
src = (root / 'src/DraftWarRoom.jsx').read_text()
data = json.loads((root / 'public/data/warroom.json').read_text())
marker = 'let WARROOM_DATA = null;'
assert marker in src, 'data marker not found'
out = src.replace(marker, 'let WARROOM_DATA = ' + json.dumps(data, separators=(',', ':')) + ';')
(root / 'dist-single').mkdir(exist_ok=True)
(root / 'dist-single/DraftWarRoom.single.jsx').write_text(out)
print('wrote dist-single/DraftWarRoom.single.jsx', len(out) // 1024, 'KB')
