"""Make web-sized copies of every project image + a manifest the site reads.

Re-run after sorting:  python tools/build_media.py
  public/projects/<id>/*  ->  public/media/<id>/<name>.webp (max 1800px) + <name>.thumb.webp (640px)
  public/media/manifest.json  ->  { id: [{ src, thumb, w, h }, ...] }
"""
import json, os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public')
PROJECTS = ['fanverse', 'blytz', 'vaani', 'allaboutfpl', 'np', 'personal']
IMG = ('.png', '.jpg', '.jpeg', '.webp')


def save(im, path, size):
    im = im.copy()
    im.thumbnail((size, size), Image.LANCZOS)
    im.save(path, 'WEBP', quality=82, method=5)
    return im.size


manifest = {}
for pid in PROJECTS:
    src_dir = os.path.join(ROOT, 'projects', pid)
    out_dir = os.path.join(ROOT, 'media', pid)
    os.makedirs(out_dir, exist_ok=True)
    items, keep = [], set()
    # (category, filename): files straight in the folder have no category, subfolders are categories
    files = []
    if os.path.isdir(src_dir):
        for cur, dirs, fs in os.walk(src_dir):
            dirs.sort()
            cat = os.path.relpath(cur, src_dir).replace(os.sep, '/')
            files += [('' if cat == '.' else cat, f) for f in sorted(fs) if f.lower().endswith(IMG)]
    for cat, f in files:
        stem = os.path.splitext(f)[0].replace(' ', '-')
        rel = f'{cat}/{stem}' if cat else stem
        big, small = f'{rel}.webp', f'{rel}.thumb.webp'
        keep |= {big, small}
        bp, sp = os.path.join(out_dir, big), os.path.join(out_dir, small)
        os.makedirs(os.path.dirname(bp), exist_ok=True)
        src = os.path.join(src_dir, cat, f)
        if not (os.path.exists(bp) and os.path.getmtime(bp) >= os.path.getmtime(src)):
            im = Image.open(src).convert('RGB')
            save(im, bp, 1800)
            save(im, sp, 640)
        w, h = Image.open(bp).size
        item = {'src': f'media/{pid}/{big}', 'thumb': f'media/{pid}/{small}', 'w': w, 'h': h}
        if cat:
            item['category'] = cat
        items.append(item)
    # drop outputs whose source was moved away (e.g. re-sorted)
    for cur, _, fs in os.walk(out_dir):
        for f in fs:
            rel = os.path.relpath(os.path.join(cur, f), out_dir).replace(os.sep, '/')
            if rel not in keep:
                os.remove(os.path.join(cur, f))
    manifest[pid] = items
    print(f'{pid:9s} {len(items):3d} images')

with open(os.path.join(ROOT, 'media', 'manifest.json'), 'w') as fh:
    json.dump(manifest, fh, indent=1)
