"""Round two: every icon keeps the two pill eyes. Writes eyes.html and eyes-*.svg."""
import math
from build import bg, dot, pill, here, old, fonts

def eyes(cx, cy, w, h, gap, white="#FFFFFF", pupil="#1D1C1E", look=(.1, -.18)):
    s = ""
    for side in (-1, 1):
        x = cx + side * (w + gap) / 2
        s += pill(x, cy, w, h, white) + pill(x + look[0] * w, cy + look[1] * h, w * .56, h * .54, pupil)
    return s

def hypno():
    s = bg("#F03234")
    for x in (284, 740):
        for i in range(6):
            s += pill(x, 512, 408 - i * 72, 720 - i * 72, "#1D1C1E" if i % 2 else "#FFF1F2")
    return s

def melt():
    w = 1024 / 7
    def goo(ys, fill):
        d, r = f"M0 0 V{ys[0]-w/2:.0f}", w / 2
        for i, y in enumerate(ys):
            up = i % 2
            edge = y + r if up else y - r
            d += f" L{i*w:.1f} {edge:.1f} A{r:.1f} {r:.1f} 0 0 {up} {(i+1)*w:.1f} {edge:.1f}"
        return f'<path d="{d} V0 Z" fill="{fill}"/>'
    return (bg("#FFD45E") + goo([800, 690, 960, 760, 900, 640, 850], "#8C1550") + goo([690, 580, 850, 640, 770, 540, 730], "#FF4F93")
            + eyes(512, 340, 232, 350, 48, pupil="#4A0A2A", look=(0, .16)))

def stack():
    s = bg("#1D1C1E")
    for cx, top, c, p in ((600, 70, "#FFD45E", "#3B2A00"), (400, 370, "#FF7A2F", "#3E1500"), (560, 670, "#F03234", "#4A0A10")):
        s += dot(cx, top + 520, 520, c) + eyes(cx, top + 178, 124, 196, 26, pupil=p)
    return s

def giant():
    return (bg("#1D1C1E") + pill(262, 512, 452, 900, "#FF9EC4") + pill(762, 512, 452, 900, "#FFD45E")
            + pill(312, 400, 250, 470, "#1D1C1E") + pill(812, 400, 250, 470, "#1D1C1E") + dot(362, 270, 58, "#FFFFFF") + dot(862, 270, 58, "#FFFFFF"))

def dots():
    s, step = bg("#2B1B6B"), 93
    for r in range(13):
        for c in range(13):
            x, y = 512 + (c - 6) * step + (r % 2) * step / 2, 60 + r * step * .87
            if math.hypot(x - 512, y - 640) < 500:
                s += dot(x, y, min(43, 17 + (y - 140) * .055), "#FF7AB0")
    return s + eyes(512, 600, 262, 400, 44, pupil="#2B1B6B")

def swirl():
    s, n = bg("#FFD45E"), 9
    def edge(a0, rev):
        pts = [(r, a0 + r / 760) for r in range(0, 801, 40)]
        return " L".join(f"{512+r*math.cos(a):.1f} {512+r*math.sin(a):.1f}" for r, a in (reversed(pts) if rev else pts))
    for i in range(n):
        a = i * 2 * math.pi / n
        s += f'<path d="M{edge(a, False)} L{edge(a + math.pi / n, True)}Z" fill="#FF5A1F"/>'
    return s + dot(512, 512, 336, "#4D4AFD") + eyes(512, 500, 188, 300, 34, pupil="#1C1A5E")

def lights():
    return bg("#0C0B12") + dot(512, 860, 660, "#3A2A7A") + eyes(512, 580, 276, 420, 60, white="#D4FF3A", pupil="#0C0B12")

def bloom():
    s = bg("#0B5D3B")
    for i in range(8):
        a = i * math.pi / 4 + math.pi / 8
        s += dot(512 + 300 * math.cos(a), 512 + 300 * math.sin(a), 158, "#FF9EC4")
    return s + dot(512, 512, 318, "#F03234") + eyes(512, 500, 180, 290, 34, pupil="#4A0A10")

def roll():
    s = bg("#B78BFF") + '<defs>'
    for i, x in enumerate((286, 738)):
        s += f'<clipPath id="w{i}"><rect x="{x-172}" y="192" width="344" height="640" rx="172"/></clipPath>'
    s += '</defs>'
    for i, (x, ys) in enumerate(((286, (400,)), (738, (150, 640)))):
        s += pill(x + 22, 548, 408, 704, "#2A1C57") + pill(x, 512, 408, 704, "#2A1C57") + pill(x, 512, 344, 640, "#FFFFFF")
        s += f'<g clip-path="url(#w{i})">' + "".join(pill(x, y, 206, 330, "#2A1C57") + dot(x + 42, y - 84, 38, "#FFFFFF") for y in ys) + '</g>'
    return s

ICONS = [
    ("1", "Hypno", "hypno", hypno, "Rings inside the eyes, like time looping. Hard to look away from."),
    ("2", "Melt", "melt", melt, "The character is dripping and watching itself go."),
    ("3", "Pile-up", "pile-up", stack, "Days stacking up, each one peeking over the next."),
    ("4", "Giant eyes", "giant", giant, "No body. Just the eyes, as big as they fit."),
    ("5", "Halftone monster", "halftone-monster", dots, "The dome made from the Halftone widget's dots."),
    ("6", "Swirl", "swirl", swirl, "Loud poster swirl with the character in the middle."),
    ("7", "Lights out", "lights-out", lights, "Acid eyes in the dark, waiting."),
    ("8", "Bloom", "bloom", bloom, "The Blooms flower gets a face."),
    ("9", "Rollover", "rollover", roll, "Eyes as counter wheels. The right one is rolling to the next day."),
]

if __name__ == "__main__":
    defs = f'<symbol id="i0" viewBox="0 0 1024 1024"><image href="data:image/png;base64,{old}" width="1024" height="1024"/></symbol>'
    for n, _, slug, draw, _ in ICONS:
        art = draw()
        (here / f"eyes-{slug}.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">{art}</svg>\n')
        defs += f'<symbol id="i{n}" viewBox="0 0 1024 1024">{art}</symbol>'
    icon = lambda n, px: f'<svg class="ic" width="{px}" height="{px}" aria-hidden="true"><use href="#i{n}"/></svg>'
    cards = "".join(f'<li>{icon(n, 236)}<h2>{n}. {name}</h2><p>{note}</p><div class="sizes">{icon(n, 60)}{icon(n, 40)}{icon(n, 29)}</div></li>' for n, name, _, _, note in ICONS)
    cells = "".join(f'<div>{icon(n, 64)}<span>{l}</span></div>' for n, l in [("0", "Now")] + [(i[0], i[1]) for i in ICONS])
    (here / "eyes.html").write_text(f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sinced icons, round two</title>
<style>{fonts}
*{{box-sizing:border-box}}body{{margin:0;padding:40px 32px 56px;background:#fff;color:#1d1c1e;font:500 15px/1.45 Allo,system-ui}}
main{{max-width:860px;margin:auto}}h1{{font-size:30px;margin:0 0 28px}}h2{{font-size:18px;margin:16px 0 4px}}p{{margin:0;color:#5b5960;max-width:240px}}
ul{{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:40px 32px}}li{{display:flex;flex-direction:column}}
.ic{{clip-path:url(#sq);display:block;flex:none}}.sizes{{display:flex;align-items:end;gap:14px;margin-top:auto;padding-top:14px}}
h3{{font-size:18px;margin:52px 0 14px}}.screen{{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:24px 8px;padding:32px 16px;border-radius:32px;font-size:12px;margin-bottom:20px}}
.screen div{{display:grid;justify-items:center;gap:7px}}.light{{background:#cfdfe6}}.dark{{background:#12151f;color:#fff}}
</style><svg width="0" height="0" style="position:absolute"><defs><clipPath id="sq" clipPathUnits="objectBoundingBox"><rect width="1" height="1" rx=".225" ry=".225"/></clipPath>{defs}</defs></svg>
<main><h1>Sinced icons, round two: the eyes stay</h1><ul>{cards}</ul><h3>On a Home Screen, next to the current one</h3><div class="screen light">{cells}</div><div class="screen dark">{cells}</div></main></html>''')
