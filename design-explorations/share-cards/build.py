"""Embeds the Allo fonts, the app icon and the theme artwork, so index.html opens anywhere."""
import base64, json, pathlib, subprocess, tempfile
here = pathlib.Path(__file__).parent; root = here.parent.parent
b64 = lambda b: base64.b64encode(b).decode()
css = "".join(f"@font-face{{font-family:Allo;font-weight:{w};src:url(data:font/otf;base64,{b64((root / f'Shared/Fonts/Allo-{n}.otf').read_bytes())})}}\n"
              for n, w in [("Medium", 500), ("SemiBold", 600), ("Bold", 700), ("Black", 900)])
with tempfile.TemporaryDirectory() as d:
    f = pathlib.Path(d) / "i.jpg"
    subprocess.run(["sips", "-Z", "120", str(root / "Sinced2/Assets.xcassets/IconPreview-Horizon.imageset/Horizon.jpg"), "--out", str(f)], check=True, capture_output=True)
    icon = "data:image/jpeg;base64," + b64(f.read_bytes())
art = {n.lower(): "data:image/svg+xml;base64," + b64((root / f"Sinced2/Assets.xcassets/EventCardSquareSVG/{n}.imageset/{n}.svg").read_bytes())
       for n in "Mosaic Eyes Circles Clouds Puffs Waves Blooms Steps".split()}
page = (here / "source.html").read_text()
(here / "index.html").write_text(page.replace("/*FONTS*/", css).replace("/*ICON*/", icon).replace("/*ART*/null", json.dumps(art)))
# The flow draws the same cards, so it takes their code from source.html
cards = page[page.index("const ICON="):page.index("let cur=0")]
(here / "flow.html").write_text((here / "flow-source.html").read_text().replace("/*CARDS*/", cards).replace("/*FONTS*/", css).replace("/*ICON*/", icon).replace("/*ART*/null", json.dumps(art)))
