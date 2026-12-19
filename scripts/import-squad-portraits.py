"""Import real player photos from the curated public photo-link list.

Existing Wikimedia portraits are preserved. Other images retain their source
credit and may require permission for redistribution.
"""
import concurrent.futures
import json
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'player-portraits'
MANIFEST = OUT / 'credits.json'


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def normalize(name):
    key = re.sub('[^a-z]', '', name.lower())
    return 'kuldepyadav' if key == 'kuldeepsinghyadav' else key


def fetch(link):
    request = urllib.request.Request(link['image'], headers={'User-Agent': 'VITBPL-Auction/1.0'})
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            content = response.read(5_000_001)
        if len(content) > 5_000_000:
            return None
        extension = '.png' if content.startswith(b'\x89PNG') else '.jpg' if content.startswith(b'\xff\xd8') else '.webp' if content.startswith(b'RIFF') and content[8:12] == b'WEBP' else None
        return (content, extension) if extension else None
    except (OSError, urllib.error.URLError) as exc:
        print(link['name'], str(exc)[:90], flush=True)
        return None


def main():
    credits = read(MANIFEST)
    links = {normalize(x['name']): x for x in read(ROOT / 'data' / 'player-photo-links.json')}
    references = read(ROOT / 'data' / 'reference-player-list.json')
    targets = {}
    for pool, filename, rows in [('ipl', 'players-2023-2025.json', references[0]), ('leg', 'legends.json', references[1])]:
        existing = {normalize(p['name']): p['id'] for p in read(ROOT / 'data' / filename)}
        for row in rows[1:]:
            key = normalize(row[0])
            player_id = existing.get(key, f'{pool}_ref_{key}')
            if player_id not in credits and key in links:
                targets.setdefault(key, []).append(player_id)

    added = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
        for key, result in zip(targets, executor.map(fetch, (links[k] for k in targets))):
            if not result:
                continue
            content, extension = result
            filename = f'photo_{key}{extension}'
            (OUT / filename).write_bytes(content)
            link = links[key]
            for player_id in targets[key]:
                credits[player_id] = {'src': '/player-portraits/' + filename, 'source': link['source'],
                    'author': link['provider'], 'license': 'Rights reserved by source', 'licenseUrl': '',
                    'changes': 'Original image'}
                added += 1
    MANIFEST.write_text(json.dumps(credits, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print('Added photos to', added, 'player entries', flush=True)


if __name__ == '__main__':
    main()
