"""Import the headshot displayed in each public IPL profile's image metadata."""
import concurrent.futures
import html
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'player-portraits'
MANIFEST = OUT / 'credits.json'
ALIASES = {'varunchakaravarthy': 'varunchakravarthy', 'vaibhavsuryavanshi': 'vaibhavsooryavanshi',
           'kuldeepsinghyadav': 'kuldeepyadav', 'williamorourke': 'willorourke',
           'adamgilchrist': 'adamcraigilchrist'}


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def normalize(name):
    return re.sub('[^a-z]', '', name.lower())


def request(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'VITBPL-Auction/1.0'}), timeout=30) as response:
        return response.read(6_000_000)


def fetch(item):
    name, profile = item
    try:
        page = request(profile).decode('utf-8', errors='replace')
        match = re.search(r'<meta\s+property="og:image"\s+content="([^"]+)"', page)
        if not match:
            return None
        image = html.unescape(match.group(1))
        parsed = urllib.parse.urlparse(image)
        path = urllib.parse.parse_qs(parsed.query).get('pathname', [''])[0]
        if parsed.hostname != 'www.iplt20.com' or not path.startswith('player/'):
            return None
        content = request(image)
        ext = '.png' if content.startswith(b'\x89PNG') else '.jpg' if content.startswith(b'\xff\xd8\xff') else None
        return (content, ext) if ext else None
    except OSError as exc:
        print(name, str(exc)[:90], flush=True)
        return None


def main():
    credits = read(MANIFEST)
    profiles = {**read(ROOT / 'data' / 'ipl-profile-links.json'), **read(ROOT / 'data' / 'ipl-profile-extra.json')}
    profiles = {normalize(n): u for n, u in profiles.items()}
    refs = read(ROOT / 'data' / 'reference-player-list.json')
    pending = {}
    for pool, filename, rows in [('ipl', 'players-2023-2025.json', refs[0]), ('leg', 'legends.json', refs[1])]:
        existing = {normalize(p['name']): p['id'] for p in read(ROOT / 'data' / filename)}
        existing['kuldeepsinghyadav'] = existing.get('kuldepyadav')
        for row in rows[1:]:
            key = normalize(row[0]); player_id = existing.get(key) or f'{pool}_ref_{key}'
            profile = profiles.get(ALIASES.get(key, key))
            if player_id not in credits and profile:
                pending.setdefault((row[0], profile), []).append(player_id)
    count = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor:
        for (name, profile), result in zip(pending, executor.map(fetch, pending)):
            if not result:
                continue
            content, ext = result
            filename = 'iplphoto_' + normalize(name) + ext
            (OUT / filename).write_bytes(content)
            for player_id in pending[(name, profile)]:
                credits[player_id] = {'src': '/player-portraits/' + filename, 'source': profile,
                    'author': 'IPL', 'license': 'Rights reserved by source', 'licenseUrl': '', 'changes': 'Original image'}
                count += 1
    MANIFEST.write_text(json.dumps(credits, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print('Added', count, 'IPL profile photos', flush=True)


if __name__ == '__main__':
    main()
