# -*- coding: utf-8 -*-
from __future__ import annotations
import json, re, shutil
from datetime import datetime
from pathlib import Path
import yaml

SCRIPT_DIR = Path(__file__).resolve().parent
HUGO_ROOT = SCRIPT_DIR.parent
# Nuxt 源站在 hugo-clarity 的上一级；可用环境变量 BLOG_ROOT 覆盖
ROOT = Path(__import__("os").environ.get("BLOG_ROOT", str(HUGO_ROOT.parent)))
SRC = ROOT / "content" / "posts"
DST = HUGO_ROOT / "content" / "posts"
VIDEO_RE = re.compile(
    r":::{0,1}video-embed\s*\r?\n---\s*\r?\n(.*?)\r?\n---\s*\r?\n:::{0,1}",
    re.DOTALL | re.IGNORECASE,
)
FM_RE = re.compile(r"^---\s*\r?\n(.*?)\r?\n---\s*\r?\n?(.*)\Z", re.DOTALL)
SCALAR_KEYS = ("title", "description", "excerpt", "cover", "image", "permalink")

def normalize_frontmatter(fm: str) -> str:
    lines = fm.splitlines()
    out = []
    i = 0
    key_re = re.compile(r"^(" + "|".join(SCALAR_KEYS) + r")\s*:\s*(.*)$")
    next_key_re = re.compile(r"^[A-Za-z_][\w-]*\s*:")
    while i < len(lines):
        line = lines[i]
        m = key_re.match(line)
        if m:
            key, val = m.group(1), m.group(2)
            parts = [val] if val != "" else []
            j = i + 1
            while j < len(lines):
                nxt = lines[j]
                if next_key_re.match(nxt):
                    break
                if nxt.strip() == "":
                    # keep scanning; blank lines inside folded description are common
                    j += 1
                    # only keep going if later indented content exists before next key
                    k = j
                    while k < len(lines) and lines[k].strip() == "":
                        k += 1
                    if k < len(lines) and re.match(r"^\s+\S", lines[k]) and not next_key_re.match(lines[k].lstrip()):
                        continue
                    break
                if re.match(r"^\s+\S", nxt):
                    parts.append(nxt.strip())
                    j += 1
                    continue
                break
            full = " ".join(p for p in parts if p is not None).strip()
            full = re.sub(r"\s+", " ", full)
            out.append(f"{key}: {json.dumps(full, ensure_ascii=False)}")
            i = j
            continue
        out.append(line)
        i += 1
    return "\n".join(out)

def parse_file(path: Path):
    text = path.read_text(encoding="utf-8")
    m = FM_RE.match(text)
    if not m:
        return {}, text
    data = yaml.safe_load(normalize_frontmatter(m.group(1))) or {}
    if not isinstance(data, dict):
        data = {}
    return data, m.group(2)

def normalize_list(val):
    if val is None:
        return []
    if isinstance(val, list):
        return [str(x).strip() for x in val if str(x).strip()]
    if isinstance(val, str) and val.strip():
        return [val.strip()]
    return []

def to_hugo_date(val):
    if val is None:
        return None
    if isinstance(val, datetime):
        s = val.isoformat(timespec="seconds")
        return s if val.tzinfo else s + "+08:00"
    s = str(val).strip().strip("'")
    m = re.match(r"^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$", s)
    if m:
        return f"{m.group(1)}T{m.group(2)}+08:00"
    m = re.match(r"^(\d{4}-\d{2}-\d{2})$", s)
    if m:
        return f"{m.group(1)}T00:00:00+08:00"
    return s

def convert_video(body: str) -> str:
    def repl(m):
        try:
            data = yaml.safe_load(m.group(1)) or {}
        except Exception:
            data = {}
        src = data.get("id") or data.get("src") or ""
        poster = data.get("poster") or ""
        vtype = data.get("type") or "raw"
        parts = [f'src="{src}"']
        if poster:
            parts.append(f'poster="{poster}"')
        if vtype:
            parts.append(f'type="{vtype}"')
        return "{{< video-embed " + " ".join(parts) + " >}}{{< /video-embed >}}"
    return VIDEO_RE.sub(repl, body)

def slug_from(permalink, fallback):
    p = (permalink or "").strip().strip("/")
    return (p.split("/")[-1] if p else "") or fallback

def safe_name(slug):
    return re.sub(r'[<>:"|?*/\\]', "-", slug) or "untitled"

def main():
    if DST.exists():
        shutil.rmtree(DST)
    DST.mkdir(parents=True)
    files = sorted(SRC.rglob("*.md"))
    ok, errs = 0, []
    for f in files:
        try:
            data, body = parse_file(f)
            title = data.get("title") or f.stem
            permalink = str(data.get("permalink") or "").strip()
            slug = slug_from(permalink, f.stem)
            image = data.get("image") or data.get("cover") or ""
            description = data.get("description") or data.get("excerpt") or ""
            categories = normalize_list(data.get("categories"))
            tags = normalize_list(data.get("tags"))
            date = to_hugo_date(data.get("date"))
            updated = to_hugo_date(data.get("updated") or data.get("lastmod"))
            body = convert_video(body)
            out = {"title": title, "date": date, "draft": False}
            if updated:
                out["lastmod"] = updated
            if description:
                out["description"] = description
            if image:
                out["image"] = image
            if categories:
                out["categories"] = categories
            if tags:
                out["tags"] = tags
            if permalink:
                out["url"] = permalink if permalink.startswith("/") else "/" + permalink
            else:
                out["slug"] = slug
            fm = yaml.safe_dump(out, allow_unicode=True, sort_keys=False, default_flow_style=False, width=1000)
            dest = DST / (safe_name(slug) + ".md")
            n = 1
            while dest.exists():
                n += 1
                dest = DST / f"{safe_name(slug)}-{n}.md"
            dest.write_text("---\n" + fm + "---\n\n" + body.lstrip(), encoding="utf-8")
            ok += 1
        except Exception as e:
            errs.append(f"{f.name}: {type(e).__name__}: {e}")
    report = ROOT / "hugo-clarity" / "scripts" / "import-report.txt"
    report.write_text("imported %s/%s errors=%s\n%s" % (ok, len(files), len(errs), "\n".join(errs)), encoding="utf-8")
    shortcoded = mdc_left = 0
    for x in DST.glob("*.md"):
        t = x.read_text(encoding="utf-8")
        if "{{< video-embed" in t:
            shortcoded += 1
        if re.search(r":::{0,1}video-embed", t):
            mdc_left += 1
    print("imported=%s total=%s errors=%s video_shortcodes=%s mdc_left=%s" % (ok, len(files), len(errs), shortcoded, mdc_left))

if __name__ == "__main__":
    main()