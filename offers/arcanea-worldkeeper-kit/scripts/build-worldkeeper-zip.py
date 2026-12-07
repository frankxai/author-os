#!/usr/bin/env python3
"""
Arcanea Worldkeeper Kit — Deterministic Release Packager
Zero third-party dependencies (Python 3 stdlib only).
Produces:
  - dist/MANIFEST.json
  - dist/arcanea-worldkeeper-kit-v1.0.0.zip
  - dist/CHECKSUMS.sha256
"""

from __future__ import annotations

import hashlib
import json
import os
import pathlib
import time
import zipfile

KIT_ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST_DIR = KIT_ROOT / "dist"
ZIP_NAME = "arcanea-worldkeeper-kit-v1.0.0.zip"
ARCHIVE_PREFIX = "arcanea-worldkeeper-kit"

EXCLUDE_DIRS = {"dist", "tests", "__pycache__", ".git", "node_modules"}
EXCLUDE_FILES = {".DS_Store", "Thumbs.db"}
TEXT_EXT = {
    ".md", ".mdx", ".json", ".txt", ".yml", ".yaml", ".mjs", ".js", ".ts",
    ".tsx", ".jsx", ".css", ".html", ".csv", ".svg", ".canvas", ".sha256", ".py",
}


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def normalize_bytes(path: pathlib.Path) -> tuple[bytes, str]:
    raw = path.read_bytes()
    if path.suffix.lower() in TEXT_EXT:
        return raw.replace(b"\r\n", b"\n"), "utf-8"
    return raw, "binary"


def collect_files(root: pathlib.Path) -> list[pathlib.Path]:
    files: list[pathlib.Path] = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in EXCLUDE_DIRS)
        for fname in sorted(filenames):
            if fname in EXCLUDE_FILES:
                continue
            files.append(pathlib.Path(dirpath) / fname)
    files.sort(key=lambda p: p.relative_to(root).as_posix())
    return files


def build() -> None:
    DIST_DIR.mkdir(parents=True, exist_ok=True)
    epoch = int(os.environ.get("SOURCE_DATE_EPOCH", "315532800"))
    date_time = time.gmtime(epoch)[:6]

    files = collect_files(KIT_ROOT)
    manifest_entries = []

    zip_path = DIST_DIR / ZIP_NAME
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for file_path in files:
            rel = file_path.relative_to(KIT_ROOT).as_posix()
            data, encoding = normalize_bytes(file_path)
            digest = sha256_hex(data)
            manifest_entries.append({
                "path": rel,
                "bytes": len(data),
                "sha256": digest,
                "encoding": encoding,
            })

            arcname = f"{ARCHIVE_PREFIX}/{rel}"
            zinfo = zipfile.ZipInfo(filename=arcname, date_time=date_time)
            zinfo.compress_type = zipfile.ZIP_DEFLATED
            is_exec = rel.endswith(".py") or rel.endswith(".mjs")
            mode = 0o755 if is_exec else 0o644
            zinfo.external_attr = (mode & 0xFFFF) << 16
            zf.writestr(zinfo, data)

        manifest_obj = {
            "kit": "arcanea-worldkeeper-kit",
            "version": "1.0.0",
            "sourceDateEpoch": epoch,
            "fileCount": len(manifest_entries),
            "files": manifest_entries,
        }
        manifest_bytes = (json.dumps(manifest_obj, indent=2) + "\n").encode("utf-8")

        manifest_zinfo = zipfile.ZipInfo(filename=f"{ARCHIVE_PREFIX}/MANIFEST.json", date_time=date_time)
        manifest_zinfo.compress_type = zipfile.ZIP_DEFLATED
        manifest_zinfo.external_attr = (0o644 & 0xFFFF) << 16
        zf.writestr(manifest_zinfo, manifest_bytes)

    manifest_out = DIST_DIR / "MANIFEST.json"
    manifest_out.write_bytes(manifest_bytes)

    # Verify zip integrity immediately
    with zipfile.ZipFile(zip_path, "r") as zf:
        bad = zf.testzip()
        if bad is not None:
            raise RuntimeError(f"ZIP integrity check failed on entry: {bad}")
        entry_count = len(zf.namelist())

    checksum_lines = [
        f"{sha256_hex(zip_path.read_bytes())}  {ZIP_NAME}",
        f"{sha256_hex(manifest_out.read_bytes())}  MANIFEST.json",
    ]
    checksums_out = DIST_DIR / "CHECKSUMS.sha256"
    checksums_out.write_bytes(("\n".join(checksum_lines) + "\n").encode("utf-8"))

    print(f"Built {zip_path.name} ({entry_count} entries, {zip_path.stat().st_size} bytes)")
    print(f"Wrote {manifest_out.name} ({len(manifest_entries)} files indexed)")
    print(f"Wrote {checksums_out.name}")


if __name__ == "__main__":
    build()
