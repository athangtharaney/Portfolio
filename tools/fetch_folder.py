"""Download one link-public Drive folder into public/projects/<id>/ (subfolders become categories).

    python tools/fetch_folder.py allaboutfpl 1ykkc-k2LrRKeZdFAWlGznYoU0kA2fXng && python tools/build_media.py

Unlike fetch_drive.py this touches only that one project, so other projects' local edits are safe.
Files already downloaded are skipped; images no longer in the Drive folder are removed locally.
"""
import html, os, re, sys, urllib.request, concurrent.futures as cf

PUBLIC = os.path.join(os.path.dirname(__file__), '..', 'public')
IMG = ('.png', '.jpg', '.jpeg', '.webp')
ENTRY = re.compile(r'id="entry-([^"]+)".*?href="([^"]*)".*?flip-entry-title">([^<]*)', re.S)


def ls(fid):
    page = urllib.request.urlopen(f'https://drive.google.com/embeddedfolderview?id={fid}').read().decode('utf8')
    return [(i, html.unescape(n).strip(), '/folders/' in href) for i, href, n in ENTRY.findall(page)]


def walk(fid, cat=''):
    for i, name, is_dir in ls(fid):
        if is_dir:
            yield from walk(i, cat or name.lower())
        elif name.lower().endswith(IMG):
            yield i, name, cat


def main(pid, folder):
    base = os.path.join(PUBLIC, 'projects', pid)
    jobs, wanted = [], {}
    for i, name, cat in walk(folder):
        sub = os.path.join(base, cat) if cat else base
        used = wanted.setdefault(sub, set())
        stem, ext = os.path.splitext(name)
        stem = re.sub(r'[^A-Za-z0-9]+', '-', stem).strip('-')[:48].strip('-') or i[:8]
        out, n = f'{stem}{ext.lower()}', 2
        while out in used:
            out, n = f'{stem}-{n}{ext.lower()}', n + 1
        used.add(out)
        jobs.append((i, os.path.join(sub, out)))
    if not jobs:
        sys.exit(f'no images found in Drive folder {folder} (is it shared as "anyone with the link"?)')
    for cur, _, fs in os.walk(base):
        for f in fs:
            if f.lower().endswith(IMG) and f not in wanted.get(cur, set()):
                os.remove(os.path.join(cur, f))
                print('removed stale', f)

    def get(job):
        fid, path = job
        if os.path.exists(path):
            return 'skip'
        os.makedirs(os.path.dirname(path), exist_ok=True)
        urllib.request.urlretrieve(f'https://drive.usercontent.google.com/download?id={fid}&export=download', path)
        return 'ok'

    with cf.ThreadPoolExecutor(8) as ex:
        res = list(ex.map(get, jobs))
    print(f'{pid}: {len(jobs)} images, {res.count("ok")} downloaded')


if __name__ == '__main__':
    main(*sys.argv[1:3])
