"""Import selected public photos found for remaining players, preserving source credits."""
import concurrent.futures
import io
import json
import re
import urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'player-portraits'
MANIFEST = OUT / 'credits.json'


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def normalize(name):
    key = re.sub('[^a-z]', '', name.lower())
    return 'kuldeepyadav' if key == 'kuldeepsinghyadav' else key


def fetch(link):
    try:
        req = urllib.request.Request(link['image'], headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=25) as response:
            data = response.read(8_000_001)
        if len(data) > 8_000_000:
            return None
        image = Image.open(io.BytesIO(data))
        if min(image.size) < 60:
            return None
        image.thumbnail((600, 600))
        out = io.BytesIO()
        image.convert('RGB').save(out, 'JPEG', quality=88, optimize=True)
        return out.getvalue()
    except Exception as exc:
        print(link['image'][:70], str(exc)[:70], flush=True)
        return None


def main():
    credits = read(MANIFEST)
    links = {normalize(n): link for n, link in read(ROOT / 'data' / 'last-photo-links.json').items()}
    refs = read(ROOT / 'data' / 'reference-player-list.json')
    pending = {}
    for pool, filename, rows in [('ipl', 'players-2023-2025.json', refs[0]), ('leg', 'legends.json', refs[1])]:
        existing = {normalize(p['name']): p['id'] for p in read(ROOT / 'data' / filename)}
        for row in rows[1:]:
            key = normalize(row[0]); player_id = existing.get(key) or f'{pool}_ref_{key}'
            if player_id not in credits and key in links:
                pending.setdefault(key, []).append(player_id)
    count = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
        for key, data in zip(pending, executor.map(fetch, (links[k] for k in pending))):
            if not data:
                continue
            filename = f'searchphoto_{key}.jpg'; (OUT / filename).write_bytes(data)
            for player_id in pending[key]:
                credits[player_id] = {'src': '/player-portraits/' + filename, 'source': links[key]['source'],
                    'author': 'Photo source', 'license': 'Rights reserved by source', 'licenseUrl': '',
                    'changes': 'Resized thumbnail'}
                count += 1
    MANIFEST.write_text(json.dumps(credits, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print('Added', count, 'photos', flush=True)


if __name__ == '__main__':
    main()
