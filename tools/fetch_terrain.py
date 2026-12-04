"""Fetch bare-earth 1 m LiDAR DTM for University of Waterloo main campus and write
client/public/data/terrain.bin (Uint16 heightmap) + terrain.json (metadata).

Default source: Natural Resources Canada (NRCan) HRDEM 1 m LiDAR DTM Cloud-Optimized
GeoTIFF (COG) discovered via the NRCan STAC API and streamed via HTTP Range requests
(only the ~20 512x512 tiles covering campus are downloaded).
Data: Open Government Licence - Canada (NRCan CanElevation / HRDEM).

Also accepts a local GeoTIFF via `--geotiff` (e.g. Ontario GeoHub 0.5 m DTM).

Usage:
  python tools/fetch_terrain.py                      # stream 1 m LiDAR COG tiles and cache
  python tools/fetch_terrain.py --cached             # rebuild from tools/.dtm_cache.npz
  python tools/fetch_terrain.py --geotiff my_dtm.tif # build from a local GeoTIFF
  python tools/fetch_terrain.py --resolution 2.0     # set output grid spacing in metres
"""

from __future__ import annotations

import argparse
import io
import json
import math
import struct
import sys
import zlib
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

import numpy as np
import requests
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates

# Keep exact campus bounding box and local projection in sync with tools/fetch_osm.py.
BBOX = (43.4635, -80.5560, 43.4780, -80.5320)  # (south, west, north, east)
ORIGIN = (43.4705, -80.5430)  # roughly the middle of Ring Road
# Extend heightmap past BBOX so edge feathering happens strictly outside all campus buildings.
GRID_PAD_M = 120.0

M_PER_DEG_LAT = 110_540.0
M_PER_DEG_LON = 111_320.0 * math.cos(math.radians(ORIGIN[0]))

NRCAN_STAC_SEARCH = "https://datacube.services.geo.ca/stac/api/search"
DEFAULT_WATERLOO_COG = (
    "https://canelevation-dem.s3.ca-central-1.amazonaws.com/"
    "hrdem-lidar/VILLE_WATERLOO-VILLE_WATERLOO-1m-dtm.tif"
)

TOOLS_DIR = Path(__file__).resolve().parent
DATA_DIR = TOOLS_DIR.parent / "client" / "public" / "data"
OUT_BIN = DATA_DIR / "terrain.bin"
OUT_META = DATA_DIR / "terrain.json"
CACHE_NPZ = TOOLS_DIR / ".dtm_cache.npz"

HTTP_HEADERS = {"User-Agent": "waterloo-campus-sim/0.2"}


# ---------- Coordinate transforms ----------

def to_local(lat: float, lon: float) -> tuple[float, float]:
    east = (lon - ORIGIN[1]) * M_PER_DEG_LON
    north = (lat - ORIGIN[0]) * M_PER_DEG_LAT
    return east, north


def local_to_latlon(east: np.ndarray, north: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    lat = ORIGIN[0] + north / M_PER_DEG_LAT
    lon = ORIGIN[1] + east / M_PER_DEG_LON
    return lat, lon


def latlon_to_epsg3979(lat_deg: np.ndarray | float, lon_deg: np.ndarray | float) -> tuple[np.ndarray, np.ndarray]:
    """Exact NAD83(CSRS) / Canada Atlas Lambert Conformal Conic 2SP (EPSG:3979) forward projection."""
    a = 6_378_137.0
    f = 1.0 / 298.257222101  # GRS80
    e = math.sqrt(2.0 * f - f * f)
    p1 = math.radians(49.0)
    p2 = math.radians(77.0)
    p0 = math.radians(49.0)
    l0 = math.radians(-95.0)

    def m_fn(p: float) -> float:
        return math.cos(p) / math.sqrt(1.0 - e * e * math.sin(p) ** 2)

    def t_fn(p: float) -> float:
        return math.tan(math.pi / 4.0 - p / 2.0) / ((1.0 - e * math.sin(p)) / (1.0 + e * math.sin(p))) ** (e / 2.0)

    m1, m2 = m_fn(p1), m_fn(p2)
    t1, t2, t0 = t_fn(p1), t_fn(p2), t_fn(p0)
    n = (math.log(m1) - math.log(m2)) / (math.log(t1) - math.log(t2))
    F = m1 / (n * (t1 ** n))
    r0 = a * F * (t0 ** n)

    p = np.radians(np.asarray(lat_deg, dtype=np.float64))
    l = np.radians(np.asarray(lon_deg, dtype=np.float64))
    sin_p = np.sin(p)
    t = np.tan(math.pi / 4.0 - p / 2.0) / np.power((1.0 - e * sin_p) / (1.0 + e * sin_p), e / 2.0)
    r = a * F * np.power(t, n)
    theta = n * (l - l0)
    x = r * np.sin(theta)
    y = r0 - r * np.cos(theta)
    return x, y


# ---------- NRCan HRDEM STAC + COG Range Reader ----------

def discover_hrdem_cog_url() -> tuple[str, str]:
    """Query NRCan STAC API for the best 1 m LiDAR DTM COG covering UW campus."""
    s, w, n, e = BBOX
    try:
        r = requests.post(
            NRCAN_STAC_SEARCH,
            json={"collections": ["hrdem-lidar", "hrdem-mosaic-1m"], "bbox": [w, s, e, n], "limit": 10},
            timeout=20,
            headers=HTTP_HEADERS,
        )
        r.raise_for_status()
        features = r.json().get("features", [])
        # Prefer City of Waterloo project-level 1 m LiDAR DTM, then mosaic, then any EPSG:3979 DTM.
        ranked: list[tuple[int, str, str]] = []
        for feat in features:
            dtm = feat.get("assets", {}).get("dtm")
            if not dtm or not dtm.get("href"):
                continue
            fid = str(feat.get("id", ""))
            epsg = feat.get("properties", {}).get("proj:epsg")
            if epsg not in (None, 3979):
                continue
            prio = 0 if "WATERLOO" in fid.upper() else (1 if feat.get("collection") == "hrdem-mosaic-1m" else 2)
            ranked.append((prio, dtm["href"], f"NRCan HRDEM 1 m LiDAR DTM ({fid})"))
        if ranked:
            ranked.sort(key=lambda item: item[0])
            _, href, label = ranked[0]
            return href, label
    except requests.RequestException as err:
        print(f"  STAC lookup warning ({err}); falling back to default Waterloo COG URL.", file=sys.stderr)
    return DEFAULT_WATERLOO_COG, "NRCan HRDEM 1 m LiDAR DTM (VILLE_WATERLOO)"


def _parse_bigtiff_ifd0(url: str) -> dict[str, Any]:
    """Read IFD0 metadata + tile offsets/byte-counts from a little-endian BigTIFF COG."""
    hdr = requests.get(url, headers={**HTTP_HEADERS, "Range": "bytes=0-131071"}, timeout=30).content
    if hdr[:4] != b"II+\x00":
        raise ValueError(f"Expected little-endian BigTIFF COG (II+), got magic={hdr[:4]!r}")

    ifd_off = struct.unpack_from("<Q", hdr, 8)[0]
    n_entries = struct.unpack_from("<Q", hdr, ifd_off)[0]
    type_info = {
        1: ("B", 1), 2: ("s", 1), 3: ("H", 2), 4: ("I", 4),
        7: ("B", 1), 11: ("f", 4), 12: ("d", 8), 16: ("Q", 8),
    }

    tags: dict[int, Any] = {}
    pos = ifd_off + 8
    for _ in range(n_entries):
        tag, typ, cnt, val_off = struct.unpack_from("<HHQQ", hdr, pos)
        pos += 20
        if typ not in type_info:
            continue
        fmt, sz = type_info[typ]
        total = cnt * sz
        if total <= 8:
            raw = struct.pack("<Q", val_off)[:total]
        else:
            if val_off + total > len(hdr):
                raw = requests.get(
                    url,
                    headers={**HTTP_HEADERS, "Range": f"bytes={val_off}-{val_off + total - 1}"},
                    timeout=30,
                ).content
            else:
                raw = hdr[val_off : val_off + total]
        if typ == 2:
            tags[tag] = raw.rstrip(b"\x00").decode("latin1", errors="replace")
        else:
            vals = struct.unpack("<" + fmt * cnt, raw)
            tags[tag] = vals[0] if cnt == 1 else vals

    return {
        "width": int(tags[256]),
        "height": int(tags[257]),
        "bits": int(tags[258]),
        "compression": int(tags.get(259, 1)),
        "predictor": int(tags.get(317, 1)),
        "tile_w": int(tags[322]),
        "tile_h": int(tags[323]),
        "tile_offsets": tags[324],
        "tile_counts": tags[325],
        "sample_fmt": int(tags.get(339, 3)),
        "pixel_scale": tags[33550],
        "tiepoint": tags[33922],
        "nodata": float(str(tags[42113]).strip()) if 42113 in tags else -32767.0,
    }


def _decode_float32_tile(raw_bytes: bytes, w: int, h: int, compression: int, predictor: int) -> np.ndarray:
    """Decode a single little-endian float32 TIFF tile (uncompressed, LZW, or Deflate)."""
    if compression == 1 and predictor == 1:
        return np.frombuffer(raw_bytes, dtype="<f4")[: w * h].reshape((h, w)).copy()
    if compression in (8, 32946) and predictor == 1:
        buf = zlib.decompress(raw_bytes)
        return np.frombuffer(buf, dtype="<f4")[: w * h].reshape((h, w)).copy()

    # Wrap single compressed tile in a minimal classic little-endian TIFF so Pillow's C libtiff decodes LZW/predictors.
    entries = [
        (256, 4, 1, w),
        (257, 4, 1, h),
        (258, 3, 1, 32),
        (259, 3, 1, compression),
        (262, 3, 1, 1),
        (273, 4, 1, 0),  # placeholder for data_off
        (278, 4, 1, h),
        (279, 4, 1, len(raw_bytes)),
        (317, 3, 1, predictor),
        (339, 3, 1, 3),
    ]
    ifd_off = 8
    data_off = ifd_off + 2 + len(entries) * 12 + 4
    entries[5] = (273, 4, 1, data_off)

    hdr = bytearray(struct.pack("<2sHIH", b"II", 42, ifd_off, len(entries)))
    for tag, typ, cnt, val in entries:
        hdr += struct.pack("<HHII", tag, typ, cnt, val)
    hdr += struct.pack("<I", 0)
    with Image.open(io.BytesIO(bytes(hdr) + raw_bytes)) as im:
        return np.array(im, dtype=np.float32)


def fetch_campus_cog_window(url: str, pad_m: float = GRID_PAD_M + 40.0) -> tuple[np.ndarray, float, float, float, float]:
    """Stream only the 1 m COG tiles overlapping BBOX (+ padding) and return a stitched float32 raster.

    Returns (raster_north_up, origin_x_3979, origin_y_3979, scale_x, scale_y).
    """
    info = _parse_bigtiff_ifd0(url)
    scale_x, scale_y = float(info["pixel_scale"][0]), float(info["pixel_scale"][1])
    tie_x = float(info["tiepoint"][3]) - float(info["tiepoint"][0]) * scale_x
    tie_y = float(info["tiepoint"][4]) + float(info["tiepoint"][1]) * scale_y

    # Project all 4 bbox corners into EPSG:3979 to compute exact tile span.
    s, w, n, e = BBOX
    corners_x, corners_y = latlon_to_epsg3979([s, s, n, n], [w, e, w, e])
    x_min, x_max = float(np.min(corners_x)) - pad_m, float(np.max(corners_x)) + pad_m
    y_min, y_max = float(np.min(corners_y)) - pad_m, float(np.max(corners_y)) + pad_m

    col_min = max(0, int(math.floor((x_min - tie_x) / scale_x)))
    col_max = min(info["width"] - 1, int(math.ceil((x_max - tie_x) / scale_x)))
    row_min = max(0, int(math.floor((tie_y - y_max) / scale_y)))
    row_max = min(info["height"] - 1, int(math.ceil((tie_y - y_min) / scale_y)))

    tw, th = info["tile_w"], info["tile_h"]
    tx0, tx1 = col_min // tw, col_max // tw
    ty0, ty1 = row_min // th, row_max // th
    tiles_across = math.ceil(info["width"] / tw)

    out_w = (tx1 - tx0 + 1) * tw
    out_h = (ty1 - ty0 + 1) * th
    stitched = np.full((out_h, out_w), np.nan, dtype=np.float32)

    jobs: list[tuple[int, int, int, int]] = []
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            tidx = ty * tiles_across + tx
            off = int(info["tile_offsets"][tidx])
            cnt = int(info["tile_counts"][tidx])
            if cnt > 0:
                jobs.append((tx, ty, off, cnt))

    total_kb = sum(j[3] for j in jobs) // 1024
    print(f"Streaming {len(jobs)} LiDAR COG tiles ({total_kb} KB compressed) from S3...")

    def fetch_one(job: tuple[int, int, int, int]) -> tuple[int, int, np.ndarray]:
        tx, ty, off, cnt = job
        r = requests.get(
            url,
            headers={**HTTP_HEADERS, "Range": f"bytes={off}-{off + cnt - 1}"},
            timeout=30,
        )
        r.raise_for_status()
        tile = _decode_float32_tile(r.content, tw, th, info["compression"], info["predictor"])
        return tx, ty, tile

    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = [pool.submit(fetch_one, j) for j in jobs]
        for fut in as_completed(futures):
            tx, ty, tile = fut.result()
            oy = (ty - ty0) * th
            ox = (tx - tx0) * tw
            stitched[oy : oy + th, ox : ox + tw] = tile

    # Trim stitched array tightly to the padded pixel window.
    px0 = col_min - tx0 * tw
    px1 = col_max - tx0 * tw + 1
    py0 = row_min - ty0 * th
    py1 = row_max - ty0 * th + 1
    cropped = stitched[py0:py1, px0:px1].copy()

    nodata = info["nodata"]
    cropped[np.isclose(cropped, nodata, rtol=0, atol=1e-2)] = np.nan
    cropped[(cropped < -500.0) | (cropped > 9000.0)] = np.nan

    win_x = tie_x + col_min * scale_x
    win_y = tie_y - row_min * scale_y
    return cropped, win_x, win_y, scale_x, scale_y


# ---------- Local GeoTIFF reader (--geotiff) ----------

def read_local_geotiff(path: Path) -> tuple[np.ndarray, str, float, float, float, float]:
    """Read a local GeoTIFF DTM (EPSG:4326 natively, or any projected CRS via rasterio)."""
    try:
        import rasterio
        from rasterio.warp import Resampling, calculate_default_transform, reproject

        with rasterio.open(path) as src:
            dst_crs = "EPSG:4326"
            transform, w, h = calculate_default_transform(src.crs, dst_crs, src.width, src.height, *src.bounds)
            dst = np.full((h, w), np.nan, dtype=np.float32)
            reproject(
                source=rasterio.band(src, 1),
                destination=dst,
                src_transform=src.transform,
                src_crs=src.crs,
                dst_transform=transform,
                dst_crs=dst_crs,
                src_nodata=src.nodata,
                dst_nodata=np.nan,
                resampling=Resampling.bilinear,
            )
            return dst, "EPSG:4326", float(transform.c), float(transform.f), float(transform.a), float(-transform.e)
    except ImportError:
        pass

    with Image.open(path) as im:
        tags = im.tag_v2
        pixel_scale = tags.get(33550)
        tiepoint = tags.get(33922)
        if pixel_scale is None or tiepoint is None:
            raise SystemExit(f"{path} is missing GeoTIFF tags; install rasterio (`pip install rasterio`).")
        scale_x, scale_y = float(pixel_scale[0]), float(pixel_scale[1])
        origin_x = float(tiepoint[3]) - float(tiepoint[0]) * scale_x
        origin_y = float(tiepoint[4]) + float(tiepoint[1]) * scale_y
        arr = np.array(im, dtype=np.float32)
        raw_magic = path.read_bytes()[:2]
        if raw_magic == b"MM" and sys.byteorder == "little":
            arr = arr.byteswap()
        nodata_raw = tags.get(42113)
        if nodata_raw is not None:
            try:
                nd = float(str(nodata_raw).strip())
                arr[np.isclose(arr, nd, rtol=0, atol=1e-2)] = np.nan
            except ValueError:
                pass
        arr[(arr < -500.0) | (arr > 9000.0)] = np.nan
        return arr, "EPSG:4326", origin_x, origin_y, scale_x, scale_y


# ---------- Resampling, smoothing, and export ----------

def fill_nodata(grid: np.ndarray) -> np.ndarray:
    mask = ~np.isfinite(grid)
    if not np.any(mask):
        return grid
    if np.all(mask):
        raise SystemExit("DTM contains only NaN/nodata values in the campus bounding box.")
    _, indices = distance_transform_edt(mask, return_indices=True)
    filled = grid.copy()
    filled[mask] = grid[tuple(indices[:, mask])]
    return filled


def smoothstep(t: np.ndarray) -> np.ndarray:
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def build_terrain_grid(
    src: np.ndarray,
    crs: str,
    origin_x: float,
    origin_y: float,
    scale_x: float,
    scale_y: float,
    resolution_m: float,
    smooth_m: float,
    feather_m: float,
) -> tuple[np.ndarray, dict[str, Any]]:
    """Resample source DTM onto a uniform local (east, north) grid, smooth, and feather edges."""
    src_filled = fill_nodata(src)

    s_lat, w_lon, n_lat, e_lon = BBOX
    min_e, min_n = to_local(s_lat, w_lon)
    max_e, max_n = to_local(n_lat, e_lon)
    min_e -= GRID_PAD_M
    min_n -= GRID_PAD_M
    max_e += GRID_PAD_M
    max_n += GRID_PAD_M

    cols = max(2, int(round((max_e - min_e) / resolution_m)) + 1)
    rows = max(2, int(round((max_n - min_n) / resolution_m)) + 1)

    # Row 0 = south (min_n), row rows-1 = north (max_n); col 0 = west (min_e), col cols-1 = east (max_e).
    e_axis = np.linspace(min_e, max_e, cols, dtype=np.float64)
    n_axis = np.linspace(min_n, max_n, rows, dtype=np.float64)
    ee, nn = np.meshgrid(e_axis, n_axis)
    lat_grid, lon_grid = local_to_latlon(ee, nn)

    if crs == "EPSG:3979":
        gx, gy = latlon_to_epsg3979(lat_grid, lon_grid)
        ox, oy = latlon_to_epsg3979(ORIGIN[0], ORIGIN[1])
    elif crs == "EPSG:4326":
        gx, gy = lon_grid, lat_grid
        ox, oy = np.array(ORIGIN[1]), np.array(ORIGIN[0])
    else:
        raise ValueError(f"Unsupported internal CRS: {crs}")

    # Pixel centres sit at (index + 0.5) * scale from the upper-left corner tiepoint.
    src_col = (gx - origin_x) / scale_x - 0.5
    src_row = (origin_y - gy) / scale_y - 0.5

    sampled = map_coordinates(
        src_filled.astype(np.float64),
        [src_row, src_col],
        order=1,
        mode="nearest",
    ).astype(np.float32)

    origin_col = (float(ox) - origin_x) / scale_x - 0.5
    origin_row = (origin_y - float(oy)) / scale_y - 0.5
    base_elev_m = float(
        map_coordinates(src_filled.astype(np.float64), [[origin_row], [origin_col]], order=1, mode="nearest")[0]
    )

    rel = sampled - base_elev_m

    # Optional light Gaussian smoothing to suppress single-pixel LiDAR noise/curb artifacts.
    step_e = (max_e - min_e) / (cols - 1)
    step_n = (max_n - min_n) / (rows - 1)
    if smooth_m > 0.0:
        rel = gaussian_filter(rel, sigma=(smooth_m / step_n, smooth_m / step_e), mode="nearest").astype(np.float32)

    # Feather the outer margin smoothly toward a constant border elevation so the horizon skirt meets seamlessly.
    border_vals = np.concatenate([rel[0, :], rel[-1, :], rel[:, 0], rel[:, -1]])
    border_y = float(np.median(border_vals))
    if feather_m > 0.0:
        dist_e = np.minimum(ee - min_e, max_e - ee)
        dist_n = np.minimum(nn - min_n, max_n - nn)
        dist_edge = np.minimum(dist_e, dist_n)
        blend = smoothstep(dist_edge / feather_m).astype(np.float32)
        rel = border_y + (rel - border_y) * blend

    min_y = float(np.min(rel))
    max_y = float(np.max(rel))
    if max_y - min_y < 1e-4:
        max_y = min_y + 1.0

    meta: dict[str, Any] = {
        "version": 1,
        "url": "/data/terrain.bin",
        "cols": cols,
        "rows": rows,
        "minE": round(min_e, 2),
        "maxE": round(max_e, 2),
        "minN": round(min_n, 2),
        "maxN": round(max_n, 2),
        "minY": round(min_y, 3),
        "maxY": round(max_y, 3),
        "borderY": round(border_y, 3),
        "baseElevationM": round(base_elev_m, 2),
    }
    return rel, meta


def write_outputs(rel: np.ndarray, meta: dict[str, Any]) -> None:
    min_y = meta["minY"]
    max_y = meta["maxY"]
    span = max(max_y - min_y, 1e-4)
    norm = np.clip((rel - min_y) / span, 0.0, 1.0)
    quantized = np.round(norm * 65535.0).astype("<u2")

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    OUT_BIN.write_bytes(quantized.tobytes())
    OUT_META.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build UW campus LiDAR heightmap (terrain.bin + terrain.json).")
    parser.add_argument("--cached", action="store_true", help="Reuse tools/.dtm_cache.npz instead of streaming from NRCan S3.")
    parser.add_argument("--geotiff", type=Path, help="Build from a local GeoTIFF DTM instead of NRCan HRDEM.")
    parser.add_argument("--resolution", type=float, default=2.0, help="Output heightmap grid spacing in metres (default: 2.0).")
    parser.add_argument("--smooth", type=float, default=0.9, help="Gaussian smoothing sigma in metres (default: 0.9; 0 to disable).")
    parser.add_argument("--feather", type=float, default=40.0, help="Outer edge feather distance in metres (default: 40.0; 0 to disable).")
    args = parser.parse_args()

    if args.geotiff is not None:
        if not args.geotiff.exists():
            raise SystemExit(f"GeoTIFF not found: {args.geotiff}")
        print(f"Reading local DTM GeoTIFF from {args.geotiff}...")
        arr, crs, ox, oy, sx, sy = read_local_geotiff(args.geotiff)
        source_label = f"Local GeoTIFF ({args.geotiff.name})"
    elif args.cached and CACHE_NPZ.exists():
        print(f"Loading cached 1 m LiDAR DTM from {CACHE_NPZ}...")
        z = np.load(CACHE_NPZ)
        arr = z["arr"]
        crs = str(z["crs"])
        ox, oy, sx, sy = float(z["ox"]), float(z["oy"]), float(z["sx"]), float(z["sy"])
        source_label = str(z["source"])
    else:
        print("Discovering NRCan HRDEM 1 m LiDAR DTM via STAC...")
        cog_url, source_label = discover_hrdem_cog_url()
        print(f"Using {source_label}: {cog_url}")
        arr, ox, oy, sx, sy = fetch_campus_cog_window(cog_url)
        crs = "EPSG:3979"
        np.savez_compressed(CACHE_NPZ, arr=arr, crs=crs, ox=ox, oy=oy, sx=sx, sy=sy, source=source_label)
        print(f"Saved 1 m LiDAR cache to {CACHE_NPZ} ({CACHE_NPZ.stat().st_size // 1024} KB)")

    valid = np.isfinite(arr)
    print(
        f"Loaded DTM raster: {arr.shape[1]}x{arr.shape[0]} px ({crs}, {valid.mean() * 100:.1f}% valid), "
        f"ASL range {float(np.nanmin(arr)):.2f} m .. {float(np.nanmax(arr)):.2f} m"
    )

    rel, meta = build_terrain_grid(
        arr,
        crs,
        ox,
        oy,
        sx,
        sy,
        resolution_m=args.resolution,
        smooth_m=args.smooth,
        feather_m=args.feather,
    )
    meta["source"] = source_label
    write_outputs(rel, meta)

    print(
        f"Wrote {OUT_BIN} ({OUT_BIN.stat().st_size // 1024} KB) and {OUT_META}:\n"
        f"  grid: {meta['cols']}x{meta['rows']} (~{args.resolution:.1f} m spacing), "
        f"east [{meta['minE']}..{meta['maxE']}] m, north [{meta['minN']}..{meta['maxN']}] m\n"
        f"  relative height: [{meta['minY']:+.2f}..{meta['maxY']:+.2f}] m "
        f"(total relief {meta['maxY'] - meta['minY']:.2f} m, origin ASL {meta['baseElevationM']:.2f} m, "
        f"borderY {meta['borderY']:+.2f} m)"
    )


if __name__ == "__main__":
    main()
