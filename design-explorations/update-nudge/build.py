"""Embeds the Allo fonts and the app icons, so index.html opens anywhere."""
import base64, json, pathlib
here = pathlib.Path(__file__).parent; root = here.parent.parent
b64 = lambda p: base64.b64encode(p.read_bytes()).decode()
css = "".join(f"@font-face{{font-family:Allo;font-weight:{w};src:url(data:font/otf;base64,{b64(root / f'Shared/Fonts/Allo-{n}.otf')})}}\n"
              for n, w in [("Medium", 500), ("SemiBold", 600), ("Bold", 700), ("Black", 900)])
icons = {n: "data:image/jpeg;base64," + b64(next((root / f"Sinced2/Assets.xcassets/IconPreview-{n}.imageset").glob("*.jpg")))
         for n in "Ember Cloud Daisy Horizon Stripes Riso".split()}
page = (here / "source.html").read_text()
(here / "index.html").write_text(page.replace("/*FONTS*/", css).replace("/*ICONS*/null", json.dumps(icons)))
