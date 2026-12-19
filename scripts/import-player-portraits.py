"""Import freely licensed Wikipedia/Commons cricket portraits and attribution.

Exact article titles only. Unmatched or unverified images are skipped.
"""
import html
import json
import re
import time
import urllib.parse
import urllib.request
import urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "player-portraits"
OUT.mkdir(parents=True, exist_ok=True)
API = "https://en.wikipedia.org/w/api.php"
HEADERS = {"User-Agent": "CricPremierPortraitImporter/1.0 (cricket game development)"}


def fetch(url):
    req = urllib.request.Request(url, headers=HEADERS)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=25) as response:
                return response.read()
        except urllib.error.HTTPError as exc:
            if exc.code != 429 or attempt == 2:
                raise
            delay = max(60, int(exc.headers.get("Retry-After", "60")))
            print("Rate limited; waiting", delay, "seconds", flush=True)
            time.sleep(delay)


def query(**params):
    params.update(action="query", format="json", formatversion="2")
    return json.loads(fetch(API + "?" + urllib.parse.urlencode(params)))["query"]


def plain(value):
    return html.unescape(re.sub(r"<[^>]*>", "", value or "")).strip()


def normalize(name):
    key = re.sub(r"[^a-z]", "", name.lower())
    return "kuldepyadav" if key == "kuldeepsinghyadav" else key

# Match the same IDs used by the two auction pools, including new list entries.
players = []
reference = json.loads((ROOT / "data" / "reference-player-list.json").read_text(encoding="utf-8"))
for pool, filename, rows in (("ipl", "players-2023-2025.json", reference[0]),
                             ("leg", "legends.json", reference[1])):
    existing = json.loads((ROOT / "data" / filename).read_text(encoding="utf-8"))
    by_name = {normalize(p["name"]): p for p in existing}
    for row in rows[1:]:
        name = row[0]
        previous = by_name.get(normalize(name))
        players.append({"name": name, "id": previous["id"] if previous else
                        f"{pool}_ref_{re.sub(r'[^a-z]', '', name.lower())}"})
manifest_path = OUT / "credits.json"
credits = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
pending = list({p["id"]: p for p in players if p["id"] not in credits}.values())
for start in range(0, len(pending), 20):
    batch = pending[start:start + 20]
    try:
        result = query(titles="|".join(p["name"] for p in batch), redirects=1,
                      prop="pageimages|extracts", piprop="name|thumbnail",
                      pithumbsize=400, exintro=1, explaintext=1, exsentences=2,
                      exlimit="max")
        pages = result.get("pages", [])
        by_title = {p["title"].casefold(): p for p in pages}
        for redirect in result.get("normalized", []) + result.get("redirects", []):
            if redirect["to"].casefold() in by_title:
                by_title[redirect["from"].casefold()] = by_title[redirect["to"].casefold()]
        candidates = []
        for player in batch:
            page = by_title.get(player["name"].casefold(), {})
            thumb = page.get("thumbnail", {}).get("source", "")
            if "cricket" in page.get("extract", "").lower() and "/commons/" in thumb and page.get("pageimage"):
                candidates.append((player, page, thumb))
        if not candidates:
            continue
        files = query(titles="|".join("File:" + p["pageimage"] for _, p, _ in candidates),
                      prop="imageinfo", iiprop="extmetadata|url").get("pages", [])
        info = {p["title"].replace("_", " ").casefold(): p.get("imageinfo", [{}])[0] for p in files}
        for player, page, thumb in candidates:
            key = ("File:" + page["pageimage"]).replace("_", " ").casefold()
            image = info.get(key, {})
            meta = image.get("extmetadata", {})
            license_name = plain(meta.get("LicenseShortName", {}).get("value"))
            if not re.search(r"CC BY|CC0|public domain|GFDL", license_name, re.I):
                continue
            try:
                content = fetch(thumb)
                if not content.startswith((b"\xff\xd8", b"\x89PNG", b"RIFF")):
                    continue
                extension = ".jpg" if content.startswith(b"\xff\xd8") else ".png" if content.startswith(b"\x89PNG") else ".webp"
                filename = player["id"] + extension
                (OUT / filename).write_bytes(content)
                credits[player["id"]] = {
                    "src": "/player-portraits/" + filename,
                    "source": image.get("descriptionurl", ""),
                    "author": plain(meta.get("Artist", {}).get("value")),
                    "license": license_name,
                    "licenseUrl": plain(meta.get("LicenseUrl", {}).get("value")),
                    "changes": "Resized thumbnail",
                }
            except Exception as exc:
                print(player["name"], str(exc)[:100], flush=True)
            time.sleep(0.2)
    except urllib.error.HTTPError as exc:
        if exc.code == 429:
            print("Rate limit persists; saved progress. Run again later.", flush=True)
            break
        print("Batch", start, str(exc)[:120], flush=True)
    except Exception as exc:
        print("Batch", start, str(exc)[:120], flush=True)
    manifest_path.write_text(json.dumps(credits, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Processed", min(start + 20, len(pending)), "portraits", len(credits), flush=True)
    time.sleep(0.5)
manifest_path.write_text(json.dumps(credits, indent=2, ensure_ascii=False), encoding="utf-8")
print("Total portraits:", len(credits))
