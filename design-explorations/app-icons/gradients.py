"""Round three: lay the rendered glass/*.png icons out in gradients.html.
To redraw them, open glass/lab.html (add #port to POST the PNGs to a local receiver)."""
import base64, pathlib, subprocess, tempfile
from build import here, old, fonts
ICONS = [
    ("Sunset orb", "sunset-orb", "Your Sunset preset, orb mode. The orb is the head and the eyes are glass."),
    ("Reeded", "reeded", "The blue character standing behind ribbed glass."),
    ("Riso", "riso", "Two inks and heavy grain, like a cheap, beautiful print."),
    ("Bubble", "bubble", "A soap bubble with an oily rainbow skin."),
    ("Aura", "aura", "Heat pouring off the eyes, with your streaks in it."),
    ("Horizon", "horizon", "Based on your Mint Horizon. The arc becomes the top of the head."),
    ("Weevil eyes", "weevil-eyes", "Giant glass eyes, filled with your Weevil bands and a Berry Fault mix."),
    ("Tunnel", "tunnel", "Hypno from round two, with every ring lit like neon tube."),
    ("Jelly", "jelly", "Melt from round two, now thick glossy jelly over a gradient."),
]
def jpg(slug, px):
    with tempfile.TemporaryDirectory() as d:
        f = pathlib.Path(d) / "x.jpg"
        subprocess.run(["sips", "-Z", str(px), "-s", "format", "jpeg", "-s", "formatOptions", "88", str(here / f"glass/{slug}.png"), "--out", str(f)], check=True, capture_output=True)
        return base64.b64encode(f.read_bytes()).decode()
css = "".join(f".i{n}{{background-image:url(data:image/jpeg;base64,{jpg(s, 640)})}}" for n, (_, s, _) in enumerate(ICONS, 1))
icon = lambda n, px: f'<i class="ic i{n}" style="width:{px}px;height:{px}px"></i>'
cards = "".join(f'<li>{icon(n, 236)}<h2>{n}. {t}</h2><p>{d}</p><div class="sizes">{icon(n, 60)}{icon(n, 40)}{icon(n, 29)}</div></li>' for n, (t, _, d) in enumerate(ICONS, 1))
cells = "".join(f'<div>{icon(n, 64)}<span>{t}</span></div>' for n, t in enumerate(["Now"] + [i[0] for i in ICONS]))
(here / "gradients.html").write_text(f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sinced icons, round three</title>
<style>{fonts}{css}.i0{{background-image:url(data:image/png;base64,{old})}}
*{{box-sizing:border-box}}body{{margin:0;padding:40px 32px 56px;background:#fff;color:#1d1c1e;font:500 15px/1.45 Allo,system-ui}}
main{{max-width:860px;margin:auto}}h1{{font-size:30px;margin:0 0 28px}}h2{{font-size:18px;margin:16px 0 4px}}p{{margin:0;color:#5b5960;max-width:240px}}
ul{{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:40px 32px}}li{{display:flex;flex-direction:column}}
.ic{{display:block;flex:none;background-size:cover;border-radius:22.5%}}.sizes{{display:flex;align-items:end;gap:14px;margin-top:auto;padding-top:14px}}
h3{{font-size:18px;margin:52px 0 14px}}.screen{{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:24px 8px;padding:32px 16px;border-radius:32px;font-size:12px;margin-bottom:20px}}
.screen div{{display:grid;justify-items:center;gap:7px}}.light{{background:#cfdfe6}}.dark{{background:#12151f;color:#fff}}</style>
<main><h1>Sinced icons, round three: glass, gradients and grain</h1><ul>{cards}</ul><h3>On a Home Screen, next to the current one</h3><div class="screen light">{cells}</div><div class="screen dark">{cells}</div></main></html>''')
