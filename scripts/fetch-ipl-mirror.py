"""Download the public Cricsheet IPL mirror into a temporary import directory."""
import concurrent.futures
import json
import re
import tempfile
import time
import sys
import urllib.request
from pathlib import Path

BASE = "https://huggingface.co"
REPO = "jeyasuryaur/cricket-data-by-cricsheet"
FOLDER = sys.argv[2] if len(sys.argv) > 2 else "ipl_json"
if FOLDER not in ("ipl_json", "it20s_json", "sma_json", "bbl_json", "psl_json", "mlc_json"):
    raise ValueError("Unsupported competition folder")
TREE = f"{BASE}/api/datasets/{REPO}/tree/main/{FOLDER}?limit=1000"
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(tempfile.mkdtemp(prefix="cricpremier-ipl-mirror-"))
OUT.mkdir(parents=True, exist_ok=True)


def request(url):
    for attempt in range(5):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "CricPremier/1.0"}), timeout=45)
        except Exception:
            if attempt == 4:
                raise
            time.sleep(2 ** attempt)


paths = []
while TREE:
    with request(TREE) as response:
        paths.extend(p["path"] for p in json.load(response) if p["path"].endswith(".json"))
        link = response.headers.get("Link", "")
        match = re.search(r'<([^>]+)>;\s*rel="next"', link)
        TREE = match.group(1) if match else None


def download(path):
    target = OUT / Path(path).name
    if target.exists():
        return
    for attempt in range(4):
        try:
            with request(f"{BASE}/datasets/{REPO}/resolve/main/{path}") as response:
                content = response.read()
            json.loads(content)
            target.write_bytes(content)
            return
        except Exception:
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)


with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    list(pool.map(download, paths))
print(f"Downloaded {len(paths)} matches to {OUT}", flush=True)
