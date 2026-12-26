"""Every icon from all three rounds on one page: all.html."""
import base64
import build, eyes, gradients
from build import here, old, fonts
svg = lambda f: "data:image/svg+xml;base64," + base64.b64encode((here / f).read_bytes()).decode()
rounds = [
    ("Round 1: first ideas", "A", [(i[1], svg(f"{i[2]}.svg")) for i in build.ICONS]),
    ("Round 2: the eyes stay", "B", [(i[1], svg(f"eyes-{i[2]}.svg")) for i in eyes.ICONS]),
    ("Round 3: glass, gradients and grain", "C", [(t, "data:image/jpeg;base64," + gradients.jpg(s, 512)) for t, s, _ in gradients.ICONS]),
]
body = "".join(f'<h2>{title}</h2><ul>' + "".join(f'<li><img src="{src}" alt=""><span><b>{k}{n}</b> {name}</span></li>' for n, (name, src) in enumerate(items, 1)) + "</ul>" for title, k, items in rounds)
(here / "all.html").write_text(f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sinced icons, all rounds</title>
<style>{fonts}*{{box-sizing:border-box}}body{{margin:0;padding:36px 28px 48px;background:#fff;color:#1d1c1e;font:500 15px/1.4 Allo,system-ui}}main{{max-width:900px;margin:auto}}
h1{{font-size:28px;margin:0 0 20px}}h2{{font-size:18px;margin:40px 0 16px}}ul{{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:24px 20px}}
img{{width:100%;aspect-ratio:1;border-radius:22.5%;display:block}}li span{{display:block;margin-top:9px}}.now{{width:140px}}</style>
<main><h1>Sinced icons, all rounds</h1><div class="now"><img src="data:image/png;base64,{old}" alt=""><span>Current icon</span></div>{body}</main></html>''')
