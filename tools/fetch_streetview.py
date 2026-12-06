"""Fetch Google Street View Static images for comparing campus areas against reality.

Every billed image request goes through a local usage cap and an on-disk cache, so
the same view is never paid for twice and a runaway loop cannot rack up charges.
Metadata lookups (free) are used first to find the panorama and skip places with
no imagery.

Key: read from GOOGLE_MAPS_API_KEY (process env, or the Windows user env as a fallback).
Images: tools/.streetview_cache/<pano_id>_h<heading>_p<pitch>_f<fov>_<size>.jpg
Usage:  tools/.streetview_usage.json (billed requests per day and per month)

Usage:
  python tools/fetch_streetview.py 43.4723 -80.5449 --heading 90
  python tools/fetch_streetview.py 43.4723 -80.5449 --around 4          # 0/90/180/270
  python tools/fetch_streetview.py 43.4723 -80.5449 --look-at 43.4726,-80.5442
  python tools/fetch_streetview.py 43.4723 -80.5449 --metadata-only     # free
  python tools/fetch_streetview.py --usage                              # show counts
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import os
import sys
from pathlib import Path

import requests

TOOLS_DIR = Path(__file__).resolve().parent
CACHE_DIR = TOOLS_DIR / ".streetview_cache"
USAGE_FILE = TOOLS_DIR / ".streetview_usage.json"

# Hard caps on billed image requests. Google's free tier is far above these.
DAILY_CAP = 1000
MONTHLY_CAP = 2000

META_URL = "https://maps.googleapis.com/maps/api/streetview/metadata"
IMAGE_URL = "https://maps.googleapis.com/maps/api/streetview"


def get_api_key() -> str:
    key = os.environ.get("GOOGLE_MAPS_API_KEY")
    if not key and sys.platform == "win32":
        import winreg

        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as reg:
                key, _ = winreg.QueryValueEx(reg, "GOOGLE_MAPS_API_KEY")
        except OSError:
            key = None
    if not key:
        sys.exit("GOOGLE_MAPS_API_KEY is not set.")
    return key


def load_usage() -> dict:
    if USAGE_FILE.exists():
        return json.loads(USAGE_FILE.read_text())
    return {"days": {}, "months": {}}


def check_and_count(usage: dict) -> None:
    """Refuse if a cap is reached, otherwise count one billed request and save."""
    today = dt.date.today().isoformat()
    month = today[:7]
    day_n = usage["days"].get(today, 0)
    month_n = usage["months"].get(month, 0)
    if day_n >= DAILY_CAP:
        sys.exit(f"Daily cap reached ({day_n}/{DAILY_CAP}). Not requesting.")
    if month_n >= MONTHLY_CAP:
        sys.exit(f"Monthly cap reached ({month_n}/{MONTHLY_CAP}). Not requesting.")
    # Count before the request so a crash mid-request can't undercount.
    usage["days"][today] = day_n + 1
    usage["months"][month] = month_n + 1
    USAGE_FILE.write_text(json.dumps(usage, indent=2))


def print_usage(usage: dict) -> None:
    today = dt.date.today().isoformat()
    print(f"today: {usage['days'].get(today, 0)}/{DAILY_CAP}")
    print(f"month: {usage['months'].get(today[:7], 0)}/{MONTHLY_CAP}")


def bearing(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Initial compass bearing in degrees from point 1 to point 2."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lng2 - lng1)
    x = math.sin(dl) * math.cos(p2)
    y = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(x, y)) + 360.0) % 360.0


def fetch_metadata(key: str, lat: float, lng: float, radius: int, source: str) -> dict:
    params = {"location": f"{lat},{lng}", "radius": radius, "source": source, "key": key}
    r = requests.get(META_URL, params=params, timeout=20)
    r.raise_for_status()
    return r.json()


def fetch_image(key: str, pano: str, heading: float, pitch: float, fov: int, size: str) -> Path:
    name = f"{pano}_h{heading:05.1f}_p{pitch:+05.1f}_f{fov}_{size}.jpg"
    out = CACHE_DIR / name
    if out.exists():
        print(f"cached  {out}")
        return out
    check_and_count(load_usage())
    params = {
        "pano": pano,
        "heading": f"{heading:.1f}",
        "pitch": f"{pitch:.1f}",
        "fov": fov,
        "size": size,
        "return_error_code": "true",
        "key": key,
    }
    r = requests.get(IMAGE_URL, params=params, timeout=30)
    if r.status_code != 200:
        # Don't echo the URL: it contains the key.
        sys.exit(f"Image request failed: HTTP {r.status_code} {r.text[:200]}")
    CACHE_DIR.mkdir(exist_ok=True)
    out.write_bytes(r.content)
    print(f"fetched {out}")
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("lat", type=float, nargs="?")
    ap.add_argument("lng", type=float, nargs="?")
    ap.add_argument("--heading", type=float, action="append", help="compass degrees; repeatable")
    ap.add_argument("--around", type=int, help="N evenly spaced headings starting at 0")
    ap.add_argument("--look-at", help="lat,lng to aim the camera at from the panorama")
    ap.add_argument("--pitch", type=float, default=0.0)
    ap.add_argument("--fov", type=int, default=90, help="10-120")
    ap.add_argument("--size", default="640x640", help="max 640x640")
    ap.add_argument("--radius", type=int, default=30, help="metres to search for a panorama")
    ap.add_argument("--source", default="outdoor", choices=["outdoor", "default"])
    ap.add_argument("--metadata-only", action="store_true")
    ap.add_argument("--usage", action="store_true")
    args = ap.parse_args()

    if args.usage:
        print_usage(load_usage())
        return
    if args.lat is None or args.lng is None:
        ap.error("lat and lng are required")

    key = get_api_key()
    meta = fetch_metadata(key, args.lat, args.lng, args.radius, args.source)
    meta.pop("key", None)
    if meta.get("status") != "OK":
        sys.exit(f"No panorama: {meta.get('status')} (nothing billed)")
    loc = meta["location"]
    print(f"pano {meta['pano_id']}  date {meta.get('date', '?')}  at {loc['lat']:.6f},{loc['lng']:.6f}")
    if args.metadata_only:
        return

    headings = list(args.heading or [])
    if args.around:
        headings += [i * 360.0 / args.around for i in range(args.around)]
    if args.look_at:
        tlat, tlng = (float(v) for v in args.look_at.split(","))
        h = bearing(loc["lat"], loc["lng"], tlat, tlng)
        print(f"look-at heading {h:.1f}")
        headings.append(h)
    if not headings:
        ap.error("give --heading, --around or --look-at (or --metadata-only)")

    for h in headings:
        fetch_image(key, meta["pano_id"], h % 360.0, args.pitch, args.fov, args.size)
    print_usage(load_usage())


if __name__ == "__main__":
    main()
