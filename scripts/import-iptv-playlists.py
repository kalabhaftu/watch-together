"""Import public IPTV-org category playlists into the bundled discovery snapshot.

Usage: python scripts/import-iptv-playlists.py DIRECTORY
The directory contains downloaded iptv-org category .m3u files.
Only public HTTPS HLS entries without playback headers are included.
"""
import hashlib
import ipaddress
import json
import re
import sys
from pathlib import Path
from urllib.parse import parse_qsl, urlsplit

def public_https(value):
    try:
        url = urlsplit(value)
        if url.scheme != "https" or not url.hostname or url.username or url.password or len(value) > 2048:
            return False
        host = url.hostname.lower()
        if host == "localhost" or host.endswith((".local", ".internal", ".localhost")):
            return False
        if any(re.search(r"(^|[._-])(token|auth|signature|sig|secret|password|key|hdnts|hdnea|jwt)([._-]|$)", key, re.I)
               for key, _ in parse_qsl(url.query)):
            return False
        try:
            if not ipaddress.ip_address(host).is_global:
                return False
        except ValueError:
            pass
        return True
    except ValueError:
        return False

entries = {}
for path in sorted(Path(sys.argv[1]).glob("*.m3u")):
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    for index, line in enumerate(lines[:-1]):
        if not line.startswith("#EXTINF:"):
            continue
        url = lines[index + 1].strip()
        parsed = urlsplit(url)
        if not public_https(url) or not parsed.path.lower().endswith(".m3u8"):
            continue
        match = re.match(r"^#EXTINF:.*?,(.+)$", line)
        if not match:
            continue
        title = match.group(1).strip()[:150]
        group = re.search(r'group-title="([^"]*)"', line)
        categories = [x.strip().lower() for x in (group.group(1).split(";") if group else [path.stem]) if x.strip()]
        if not title or any(x in ("adult", "xxx", "porn") for x in categories) or re.search(r"(adult|xxx|porn)", title, re.I):
            continue
        logo = re.search(r'tvg-logo="([^"]+)"', line)
        entry = {"id": hashlib.sha256(url.encode()).hexdigest()[:20], "title": title,
                 "category": categories[0] if categories else path.stem, "categories": categories, "url": url}
        if logo and public_https(logo.group(1)):
            entry["logo"] = logo.group(1)
        entries[url] = entry

output = Path(__file__).resolve().parents[1] / "packages/media-catalog/iptv-snapshot.ts"
output.write_text("// Public IPTV-org category playlists: https://iptv-org.github.io/iptv/\n"
    "import type { VideoEntry } from './video-directory';\n"
    "export const iptvSnapshot: VideoEntry[] = [\n" +
    "".join("  " + json.dumps(item, ensure_ascii=True, separators=(",", ":")) + ",\n" for item in entries.values()) +
    "];\n", encoding="utf-8")
print(f"Imported {len(entries)} public HLS entries into {output}")
