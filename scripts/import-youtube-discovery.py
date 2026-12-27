"""Refresh the curated YouTube discovery metadata from public channel feeds.

Requires curl. No video or audio is downloaded. Run from the repository root.
"""
import concurrent.futures
import json
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

CHANNELS = {
    'Space': 'UCLA_DiR1FfKNvjuUpBHmylQ',
    'Science': 'UCHnyfMqiRRG1u-2MsSQLbXA',
    'Ideas': 'UCAuUUnT6oDeKwE6v1NGQxug',
    'Animation': 'UCsXVk37bltHxD1rDPwtNM8Q',
    'Technology': 'UC9-y-6csu5WGm29I7JiwpnA',
    'Nature': 'UCwmZiChSryoWQCZMIQezgTg',
    'Documentary': 'UCpVm7bg6pXKo1Pr6k5kxG9A',
    'Physics': 'UC7_gcs09iThXybpVgjHZ_7g',
}
NS = {'a': 'http://www.w3.org/2005/Atom', 'yt': 'http://www.youtube.com/xml/schemas/2015'}

def read_channel(pair):
    topic, channel = pair
    url = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + channel
    result = subprocess.run(['curl', '-fsSL', '--max-time', '40', url], capture_output=True, check=True)
    root = ET.fromstring(result.stdout)
    items = []
    for entry in root.findall('a:entry', NS)[:4]:
        video_id = entry.findtext('yt:videoId', namespaces=NS)
        title = entry.findtext('a:title', namespaces=NS)
        author = entry.findtext('a:author/a:name', namespaces=NS)
        if video_id and len(video_id) == 11 and title:
            items.append({'videoId': video_id, 'title': ' '.join(title.split())[:100],
                          'channelTitle': author or topic, 'topic': topic})
    return items

with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    groups = list(pool.map(read_channel, CHANNELS.items()))
items = [item for group in groups for item in group]
if not items:
    raise SystemExit('No feed entries returned; keeping the existing snapshot.')
path = Path(__file__).resolve().parents[1] / 'packages/media-catalog/youtube-discovery.ts'
path.write_text('// Public YouTube channel feed metadata. Refresh with scripts/import-youtube-discovery.py.\n'
                'export const youtubeDiscovery = ' + json.dumps(items, ensure_ascii=True, indent=2) + ' as const;\n', encoding='utf-8')
print(f'Saved {len(items)} video entries to {path}')
