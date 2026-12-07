"""Build the public demo as one self-contained HTML file using Python 3's standard library."""

import argparse
import base64
import html
import json
import re
from datetime import datetime, timedelta
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / "demo"
IMPORT = re.compile(r'^import \{ ([\w, ]+) \} from "\./([\w-]+\.js)";$', re.MULTILINE)
DYNAMIC = re.compile(r'import\("\./([\w-]+\.js)"\)')
EXPORT = re.compile(r"^export ((?:async )?function|const) (\w+)", re.MULTILINE)
STYLESHEET = re.compile(r'<link rel="stylesheet" href="([\w-]+\.css)">')
SCRIPT = re.compile(r'<script (type="module" )?src="([\w-]+\.js)"></script>')
IMAGE = re.compile(r'<img\b[^>]*>', re.DOTALL)
PHOTOS = {
    "lanterns": ("纸灯巷口", "雨后的小巷里，纸灯映在青石板上"),
    "cups": ("南街茶室", "旧木桌上的两杯茶与橘子"),
    "platform": ("南山小站", "树荫下停靠的绿皮火车"),
    "cafe": ("草莓约会", "窗边的草莓饮品、蛋糕与轻轻搭在一起的手"),
    "seaside": ("一起看海", "粉色晚霞下，两个人牵手走在海边"),
}


def build_javascript(entry):
    """Link the project's acyclic modules, which export functions and immutable bindings."""
    finished = set()
    blocks = ['"use strict";', "const modules = Object.create(null);"]

    def visit(name, parents):
        if name in parents:
            raise ValueError(f"Circular module import: {name}")
        if name in finished:
            return
        source = (DEMO / name).read_text(encoding="utf-8")
        for match in IMPORT.finditer(source):
            visit(match[2], parents | {name})
        for match in DYNAMIC.finditer(source):
            visit(match[1], parents | {name})
        source = DYNAMIC.sub(lambda m: f"Promise.resolve(modules[{json.dumps(m[1])}])", source)
        exports = [match[2] for match in EXPORT.finditer(source)]
        source = IMPORT.sub(lambda m: f"const {{ {m[1]} }} = modules[{json.dumps(m[2])}];", source)
        source = EXPORT.sub(r"\1 \2", source)
        if re.search(r"^\s*(import|export)\b", source, re.MULTILINE):
            raise ValueError(f"Unsupported module declaration in {name}")
        blocks.extend([f"modules[{json.dumps(name)}] = (() => {{", source,
                       "return { " + ", ".join(exports) + " };", "})();"])
        finished.add(name)

    visit(entry, set())
    blocks.append('document.querySelectorAll("img[data-original]").forEach(image => {')
    blocks.append('  modules["sample-photo.js"].setSamplePhoto(image, image.dataset.original, "");')
    blocks.append('});')
    blocks.append('document.querySelector("#offline-album").hidden = true;')
    blocks.append('document.body.classList.remove("offline-preview");')
    return "(() => {\n" + "\n".join(blocks) + "\n})();"


def story_moment(identifier):
    """Read the browser's single start and relative schedule without executing JavaScript."""
    participants = (DEMO / "participants.js").read_text(encoding="utf-8")
    timeline = (DEMO / "story-time.js").read_text(encoding="utf-8")
    start = re.search(r'export const encounterAt = "([^"]+)";', participants)
    offsets = re.search(r'const storyOffsets = Object.freeze\((\{.*?\})\);', timeline, re.S)
    if not start or not offsets:
        raise ValueError("The encounter start or story schedule is missing")
    minutes = json.loads(offsets[1])[identifier]
    return datetime.fromisoformat(start[1]) + timedelta(minutes=minutes)


def fallback_story():
    text = (ROOT / "examples/first-memory.md").read_text(encoding="utf-8")
    _, header, body = text.split("---", 2)
    fields = {key: value.strip().strip('"') for key, value in
              (line.split(":", 1) for line in header.splitlines() if ":" in line)}
    writing = []
    sections = 0
    for line in body.strip().splitlines():
        if line.startswith("# "):
            title = html.escape(line[2:])
            writing.append(f'<header class="story-heading"><p>虚构手记</p><h2>{title}</h2></header>')
        elif line.startswith("## "):
            if sections:
                writing.append("</section>")
            kind = (f'class="story-voice" data-voice="{sections}"' if sections < 2
                    else 'class="story-postscript"')
            writing.append(f'<section {kind}><h3>{html.escape(line[3:])}</h3>')
            sections += 1
        elif line.strip() and not line.startswith(">"):
            writing.append("<p>" + html.escape(line) + "</p>")
    if sections:
        writing.append("</section>")
    instant = story_moment("rain")
    stamp = (f'<time datetime="{instant.isoformat()}">'
             f'{instant:%Y 年 %m 月 %d 日 %H:%M} · 北京时间</time>')
    plate = offline_figure("lanterns", fields["place"], stamp)
    return (f'<article class="story-sheet">{plate}<div class="story-copy">'
            + "\n".join(writing) + '</div></article>')


def offline_figure(name, caption, stamp=""):
    path = f"assets/{name}.jpg"
    data = base64.b64encode((DEMO / path).read_bytes()).decode("ascii")
    label = html.escape(caption, quote=True)
    alt = html.escape(PHOTOS[name][1], quote=True)
    photo = f'<img src="data:image/jpeg;base64,{data}" data-file="{path}" alt="{alt}">'
    place = f'<span class="story-place">{label}</span>'
    return f'<figure class="story-plate">{photo}<figcaption>{stamp}{place}</figcaption></figure>'


def offline_gallery():
    start = story_moment("hello")
    intro = (
        '<main id="offline-album"><header class="offline-head"><h1>我们的时光集</h1>'
        f'<p>相遇起点 <time datetime="{start.isoformat()}">{start:%Y/%m/%d %H:%M}</time>'
        ' · 北京时间</p>'
        '<p>离线时光集 · 内置图文均为虚构，仅供浏览。登录、编辑和用户管理请打开在线网站。</p>'
        '</header>'
    )
    others = "".join(offline_figure(name, item[0]) for name, item in PHOTOS.items()
                     if name != "lanterns")
    return (intro + fallback_story() + '<section class="offline-photos"><h2>时光里的相片</h2>'
            + others + '</section></main>')


def embed_scene_art(source):
    art = {
        "assets/entrance-cinematic.webp": "image/webp",
        "assets/couple-portrait.webp": "image/webp",
        "assets/room-photo.webp": "image/webp",
        "assets/pet-photo.webp": "image/webp",
    }
    art.update({f"assets/{name}-480.jpg": "image/jpeg" for name in PHOTOS})
    for asset, mime in art.items():
        if asset in source:
            data = base64.b64encode((DEMO / asset).read_bytes()).decode("ascii")
            source = source.replace(asset, f"data:{mime};base64," + data)
    return source


def embed_script(match):
    source = (build_javascript(match[2]) if match[1]
              else (DEMO / match[2]).read_text(encoding="utf-8"))
    source = embed_scene_art(source)
    source = re.sub(r"</script", r"<\\/script", source, flags=re.IGNORECASE)
    return "<script>\n" + source + "\n</script>"


def detached_photo(match):
    tag = match[0]
    source = re.search(r'\ssrc="([^"]+)"', tag)
    if not source:
        return tag
    if source[1] == "assets/couple-portrait.webp":
        return embed_scene_art(tag)
    if source[1] not in {f"assets/{name}.jpg" for name in PHOTOS}:
        raise ValueError(f"Static image is missing from the offline album: {source[1]}")
    tag = re.sub(r'\s+srcset="[^"]*"', "", tag)
    tag = re.sub(r'\s+sizes="[^"]*"', "", tag)
    return re.sub(r'(\s)src="', r'\1data-original="', tag, count=1)


def build():
    page = (DEMO / "index.html").read_text(encoding="utf-8")
    page = page.replace('<html ', '<html data-offline="true" ', 1)
    if page.count('id="hero-photo"') != 1:
        raise ValueError("The page must contain one featured photo")
    page = IMAGE.sub(detached_photo, page)
    page = STYLESHEET.sub(
        lambda m: "<style>\n" + embed_scene_art((DEMO / m[1]).read_text(encoding="utf-8"))
        + "\n</style>", page)
    style = """<style>
.offline-preview > :not(#offline-album):not(#entrance-loading) { display: none; }
#offline-album { width: min(69rem, 100%); margin: 0 auto 2rem; }
#offline-album[hidden] { display: none; }
#offline-album figure { margin: 0; }
#offline-album img { width: 100%; height: auto; display: block; }
.offline-head, .offline-photos { padding: clamp(1.15rem, 3.25vw, 2.8rem); }
.offline-head p { margin-top: .5rem; color: var(--muted); }
.offline-photos { display: grid; gap: 1rem; }
.offline-photos h2 { grid-column: 1 / -1; }
@media (min-width: 42rem) {
  .offline-photos { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>"""
    page = page.replace("</head>", style + "\n</head>")
    page = page.replace("<body>", '<body class="offline-preview">\n' + offline_gallery())
    page = page.replace("公开演示 ·", "离线演示 ·")
    page = page.replace("</title>", " · 离线版</title>", 1)
    return SCRIPT.sub(embed_script, page)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Destination .html file outside demo/")
    output = parser.parse_args().output.resolve()
    if output == DEMO or DEMO in output.parents or output.suffix.lower() != ".html":
        parser.error("Choose a .html output outside the public demo directory")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(build(), encoding="utf-8")
    print(f"{output} ({output.stat().st_size:,} bytes)")
