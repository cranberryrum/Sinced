"""Draw the icon directions as SVGs and lay them out in index.html."""
import base64, math, pathlib
here = pathlib.Path(__file__).parent
root = here.parent.parent
S_GLYPH = "M-2.7 373.0 C171.1 373.0 292.2 284.7 292.2 149.4 C292.2 44.9 214.1 -42.5 70.1 -73.2 L12.0 -85.9 C-50.0 -99.1 -83.7 -124.0 -83.7 -155.3 C-83.7 -187.0 -52.0 -210.9 3.7 -210.9 C39.3 -210.9 79.3 -196.3 118.4 -175.8 C157.0 -155.8 182.4 -155.8 216.1 -182.6 L224.4 -188.5 C257.6 -214.8 267.3 -242.7 240.5 -275.4 C191.7 -335.0 105.7 -373.0 6.1 -373.0 C-161.4 -373.0 -288.3 -275.4 -288.3 -141.6 C-288.3 -38.1 -206.8 37.6 -86.2 63.5 L-13.9 79.1 C57.4 94.2 93.0 119.6 93.0 149.4 C93.0 184.6 55.4 210.9 -3.2 210.9 C-48.1 210.9 -96.9 189.5 -143.8 160.6 C-179.9 138.2 -206.3 137.7 -239.0 165.0 L-248.3 173.3 C-282.0 201.2 -292.2 229.0 -266.4 263.7 C-214.6 333.5 -116.9 373.0 -2.7 373.0 Z"

def pill(cx, cy, w, h, fill, extra=""):
    return f'<rect x="{cx-w/2:g}" y="{cy-h/2:g}" width="{w:g}" height="{h:g}" rx="{min(w,h)/2:g}" fill="{fill}" {extra}/>'
def dot(cx, cy, r, fill):
    return f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r:.1f}" fill="{fill}"/>'
def bg(c): return f'<rect width="1024" height="1024" fill="{c}"/>'

def peek():
    s = bg("#FA96A1") + dot(512, 790, 600, "#F03234")
    for x in (368, 656):
        s += pill(x, 610, 236, 356, "#FFF1F2") + pill(x + 26, 552, 128, 190, "#5A1418")
    return s

def zeros():
    s = bg("#4D4AFD")
    def zero(x, rot, edge, face, hole):
        g = lambda dx, dy, body: f'<g transform="translate({x+dx} {512+dy}) rotate({rot})">{body}</g>'
        return (g(20, 34, pill(0, 0, 420, 600, "#1C1A5E")) + g(0, 0, pill(0, 0, 420, 600, edge) + pill(0, 0, 356, 536, face)
                + pill(0, 0, 164, 300, hole)) + dot(x + 24, 446, 46, "#FFFFFF"))
    return s + zero(322, -5, "#A9A7FF", "#F4F3FF", "#1C1A5E") + zero(702, 5, "#FFD45E", "#FFEDB8", "#1C1A5E")

def tally():
    s = bg("#FFD45E")
    for i, x in enumerate((272, 432, 592, 752)):
        s += pill(x, 512, 100, 600, "#1F1F24", f'transform="rotate({(-3, 2, -1, 3)[i]} {x} 512)"')
    return s + '<path d="M170 700 L854 324" stroke="#F03234" stroke-width="108" stroke-linecap="round"/>'

def beads():
    s = bg("#D23C77")
    for i in range(9):
        x, y = 512 + (i % 3 - 1) * 262, 512 + (i // 3 - 1) * 262
        s += dot(x, y, 112, "#FFB3CF" if i < 5 else "#FFD45E" if i == 5 else "#A32458")
    return s

def halftone():
    s, n, step = bg("#0E7C7B"), 7, 132
    for r in range(n):
        for c in range(n):
            x, y = 512 + (c - 3) * step, 512 + (r - 3) * step
            if math.hypot(x - 512, y - 512) > 430: continue
            light = 1 - math.hypot(x - 380, y - 350) / 640
            s += dot(x, y, 14 + 56 * max(0, min(1, light)) , "#DDF8F1")
    return s

def page():
    s = bg("#C09CF9")
    body = "M302 200 H722 A92 92 0 0 1 814 292 V600 L600 844 H302 A92 92 0 0 1 210 752 V292 A92 92 0 0 1 302 200 Z"
    s += f'<path d="{body}" fill="#2A1C57" transform="translate(24 36)"/><path d="{body}" fill="#FFFFFF"/>'
    s += '<path d="M814 600 L600 844 V692 A92 92 0 0 1 692 600 Z" fill="#FFD45E"/>'
    for x in (412, 612):
        s += pill(x, 432, 124, 204, "#2A1C57") + dot(x + 18, 384, 30, "#FFFFFF")
    return s

def puffy_s():
    k = 0.84
    def at(dx, dy, attrs):
        return f'<path d="{S_GLYPH}" transform="translate({512+dx} {512+dy}) rotate(-6) scale({k})" stroke-linejoin="round" {attrs}/>'
    return (bg("#243721") + at(24, 36, 'fill="#0F190D" stroke="#0F190D" stroke-width="136"')
            + at(0, 0, 'fill="#F1622A" stroke="#F1622A" stroke-width="136"') + at(0, 0, 'fill="#FFBFB3" stroke="#FFBFB3" stroke-width="58"'))

def rings():
    s = bg("#7A2408")
    def blob(cx, cy, r, seed, fill):
        pts = []
        for i in range(120):
            a = i / 120 * 2 * math.pi
            q = r * (1 + .035 * math.sin(3 * a + seed) + .02 * math.sin(5 * a - seed))
            pts.append(f"{cx + q*math.cos(a):.1f} {cy + q*math.sin(a):.1f}")
        return f'<path d="M{" L".join(pts)}Z" fill="{fill}"/>'
    for i, (r, c) in enumerate([(650, "#C94A12"), (520, "#FF7A2F"), (395, "#FFC48F"), (270, "#FFF3E2"), (150, "#FF7A2F"), (62, "#7A2408")]):
        s += blob(430 + i * -8, 590 + i * 8, r, .6 + i * .25, c)
    return s

ICONS = [
    ("1", "Peek", "peek", peek, "Your current icon's character, redrawn flat in the Eyes theme colours. Now it looks up at you."),
    ("2", "Double zero", "double-zero", zeros, "The two pill eyes become a counter at 00. Still a face, and it says what the app does."),
    ("3", "Tally", "tally", tally, "Five days, scratched on a wall. The oldest way to count time since something."),
    ("4", "Beads", "beads", beads, "The Beads widget, cut down to nine. Yellow is today."),
    ("5", "Halftone", "halftone", halftone, "The Halftone widget's dots, making a ball."),
    ("6", "Tear-off page", "tear-off", page, "A calendar page about to be torn. The binder holes are the eyes."),
    ("7", "Puffy S", "puffy-s", puffy_s, "The Puffy widget's lettering, as an initial."),
    ("8", "Growth rings", "rings", rings, "Tree rings: more time, more rings. The centre is the moment it started."),
]

old = base64.b64encode((root / "Sinced2/Assets.xcassets/AppIcon.appiconset/AppIcon.png").read_bytes()).decode()
defs = ""
for num, _, slug, draw, _ in ICONS:
    art = draw()
    (here / f"{slug}.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">{art}</svg>\n')
    defs += f'<symbol id="i{num}" viewBox="0 0 1024 1024">{art}</symbol>'
defs += f'<symbol id="i0" viewBox="0 0 1024 1024"><image href="data:image/png;base64,{old}" width="1024" height="1024"/></symbol>'
def icon(num, px): return f'<svg class="ic" width="{px}" height="{px}" aria-hidden="true"><use href="#i{num}"/></svg>'

cards = "".join(f'''<li>{icon(num, 200)}<h2>{num}. {name}</h2><p>{note}</p>
<div class="sizes">{icon(num, 60)}{icon(num, 40)}{icon(num, 29)}</div></li>''' for num, name, _, _, note in ICONS)
def screen(kind):
    cells = [("0", "Now")] + [(n, name) for n, name, *_ in ICONS]
    return f'<div class="screen {kind}">' + "".join(f'<div>{icon(n, 64)}<span>{l}</span></div>' for n, l in cells) + "</div>"

fonts = "".join(f"@font-face{{font-family:Allo;font-weight:{w};src:url(data:font/otf;base64,{base64.b64encode((root / f'Shared/Fonts/Allo-{n}.otf').read_bytes()).decode()})}}" for n, w in [("Medium", 500), ("Bold", 700)])
(here / "index.html").write_text(f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sinced icon directions</title>
<style>{fonts}
*{{box-sizing:border-box}}body{{margin:0;padding:40px 32px 56px;background:#fff;color:#1d1c1e;font:500 15px/1.45 Allo,system-ui}}
main{{max-width:1080px;margin:auto}}h1{{font-size:30px;margin:0 0 28px}}h2{{font-size:18px;margin:16px 0 4px}}p{{margin:0;color:#5b5960}}
ul{{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:40px 32px}}
.ic{{clip-path:url(#sq);display:block;flex:none}}.sizes{{display:flex;align-items:end;gap:14px;margin-top:14px}}
h3{{font-size:18px;margin:52px 0 14px}}.pair{{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:24px}}
.screen{{display:grid;grid-template-columns:repeat(3,1fr);gap:24px 8px;padding:32px 16px;border-radius:32px;font-size:12px}}
.screen div{{display:grid;justify-items:center;gap:7px}}.light{{background:#cfdfe6}}.dark{{background:#12151f;color:#fff}}
</style><svg width="0" height="0" style="position:absolute"><defs><clipPath id="sq" clipPathUnits="objectBoundingBox"><rect width="1" height="1" rx=".225" ry=".225"/></clipPath>{defs}</defs></svg>
<main><h1>Sinced icon directions</h1><ul>{cards}</ul>
<h3>On a Home Screen, next to the current one</h3><div class="pair">{screen("light")}{screen("dark")}</div></main></html>''')
