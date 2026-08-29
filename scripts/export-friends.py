# -*- coding: utf-8 -*-
from __future__ import annotations
import json, re, subprocess
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
HUGO_ROOT = SCRIPT_DIR.parent
ROOT = Path(__import__("os").environ.get("BLOG_ROOT", str(HUGO_ROOT.parent)))
FEEDS = ROOT / "app" / "feeds.ts"
OUT = HUGO_ROOT / "data" / "friends.json"

MY_FEED = {
    "author": "半山灯",
    "sitenick": "摸鱼处",
    "title": "浮生半刻",
    "desc": "永远相信美好的事情即将发生",
    "link": "https://blog.study996.cn/",
    "feed": "https://blog.study996.cn/atom.xml",
    "icon": "https://file.tryrun.top/blog/favicon.ico",
    "avatar": "https://file.tryrun.top/blog/logo.png",
    "archs": ["Hugo", "Static"],
    "date": "2019-07-19",
    "comment": "这是我自己",
}

HELPERS = r"""
const myFeed = %s;
function getOicqAvatar(qq, size) {
  size = (size === undefined || size === null) ? 140 : size;
  return 'https://q1.qlogo.cn/g?b=qq&nk=' + qq + '&s=' + size;
}
function getGithubAvatar(name, options) {
  const size = (options && options.size) ? options.size : 120;
  return 'https://avatars-githubusercontent-webp.webp.se/' + name + '?s=' + size;
}
function getGithubIcon(name) {
  return 'https://wsrv.nl/?url=' + encodeURIComponent('github.com/' + name + '.png?size=32') + '&mask=circle';
}
function getFavicon(domain, options) {
  options = options || {};
  const provider = options.provider || 'google';
  const size = options.size || 32;
  return 'https://unavatar.webp.se/' + provider + '/' + domain + '?w=' + size;
}
function getOciqGroupAvatar(group, size) {
  size = size || 100;
  return 'https://p.qlogo.cn/gh/' + group + '/' + group + '/' + size + '/';
}
const OicqAvatarSize = { Size1080: 0, Size40: 1, Size40_: 2, Size100: 3, Size140: 4, Size640: 5, Size40__: 40, Size100_: 100, Size640_: 640 };
const QgroupAvatarSize = { Size640: 0, Size100: 100, Size640_: 640 };
""" % json.dumps(MY_FEED, ensure_ascii=False)


def strip_ts(src: str) -> str:
    lines = []
    for line in src.splitlines():
        s = line.strip()
        if s.startswith("import "):
            continue
        if "keep-sorted" in s:
            continue
        if "#region" in s or "#endregion" in s:
            continue
        lines.append(line)
    text = "\n".join(lines)
    text = re.sub(r"/\*[\s\S]*?\*/", "", text)
    out_lines = []
    for line in text.splitlines():
        if "//" in line:
            in_s = False
            quote = ""
            buf = []
            i = 0
            while i < len(line):
                ch = line[i]
                if in_s:
                    buf.append(ch)
                    if ch == "\\" and i + 1 < len(line):
                        buf.append(line[i + 1]); i += 2; continue
                    if ch == quote:
                        in_s = False
                    i += 1; continue
                if ch in ('"', "'", "`"):
                    in_s = True; quote = ch; buf.append(ch); i += 1; continue
                if ch == "/" and i + 1 < len(line) and line[i + 1] == "/":
                    break
                buf.append(ch); i += 1
            line = "".join(buf).rstrip()
        out_lines.append(line)
    text = "\n".join(out_lines)
    # drop satisfies clause entirely
    text = re.sub(r"\]\s*satisfies\s+[\w\[\]<>|]+", "]", text)
    m = re.search(r"export\s+default\s*(\[[\s\S]*\])\s*;?\s*$", text)
    if not m:
        raise SystemExit("export default array not found")
    arr = m.group(1)
    arr = re.sub(r",(\s*[}\]])", r"\1", arr)
    arr = re.sub(r"\s+as\s+const\b", "", arr)
    # spread leftovers? keep if any - node will fail if present
    return arr


def main():
    src = FEEDS.read_text(encoding="utf-8")
    arr = strip_ts(src)
    # handle remaining spreads: myFeed only was reference not spread; check ...
    if "..." in arr:
        print("WARNING still has spread")
        # show context
        for m in re.finditer(r"\.\.\.[^\n]{0,40}", arr):
            print(" ", m.group(0))
    js = HELPERS + "\nconst data = " + arr + ";\nprocess.stdout.write(JSON.stringify(data));\n"
    OUT.parent.mkdir(parents=True, exist_ok=True)
    tmp = OUT.parent / "_feeds_eval.mjs"
    tmp.write_text(js, encoding="utf-8")
    try:
        proc = subprocess.run(["node", str(tmp)], capture_output=True, text=True, encoding="utf-8", errors="replace")
    finally:
        tmp.unlink(missing_ok=True)
    if proc.returncode != 0:
        # write debug
        (OUT.parent / "_feeds_debug.mjs").write_text(js, encoding="utf-8")
        print(proc.stderr[:3000])
        raise SystemExit(proc.returncode)
    data = json.loads(proc.stdout)
    total = 0
    for g in data:
        entries = []
        for e in g.get("entries") or []:
            if not isinstance(e, dict) or not e.get("link"):
                continue
            entries.append({
                "author": e.get("author") or "",
                "sitenick": e.get("sitenick") or "",
                "title": e.get("title") or e.get("sitenick") or e.get("author") or "",
                "desc": e.get("desc") or "",
                "link": e.get("link"),
                "feed": e.get("feed") or "",
                "icon": e.get("icon") or "",
                "avatar": e.get("avatar") or "",
                "archs": e.get("archs") or [],
                "date": e.get("date") or "",
                "comment": e.get("comment") or "",
                "error": e.get("error") or "",
            })
        g["entries"] = entries
        total += len(entries)
    payload = {"my": MY_FEED, "groups": data, "randomInGroup": True}
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"ok groups={len(data)} entries={total} -> {OUT}")

if __name__ == "__main__":
    main()
