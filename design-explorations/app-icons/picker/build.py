"""Embeds the icons and font into index.html (five pickers) and sheet.html (Spotlight as a sheet). Run from anywhere."""
import base64, json, pathlib, re, subprocess, sys, tempfile
here = pathlib.Path(__file__).parent; sys.path.insert(0, str(here.parent))
import build, eyes
def jpg(p):
    with tempfile.TemporaryDirectory() as d:
        f = pathlib.Path(d) / "x.jpg"
        subprocess.run(["sips", "-Z", "560", "-s", "format", "jpeg", "-s", "formatOptions", "86", str(p), "--out", str(f)], check=True, capture_output=True)
        return "data:image/jpeg;base64," + base64.b64encode(f.read_bytes()).decode()
art = {
    "rings": re.findall(r'<path d="([^"]+)" fill="([^"]+)"', build.rings()),
    "swirl": re.findall(r'<path d="([^"]+)"', eyes.swirl()),
    "riso": jpg(build.root / "Sinced2/Assets.xcassets/IconArt-Riso.imageset/Riso.jpg"), "horizon": jpg(build.root / "Sinced2/Assets.xcassets/IconArt-Horizon.imageset/Horizon.jpg"),
    "classic": jpg(here.parent.parent.parent / "Sinced2/Assets.xcassets/AppIcon-Classic.appiconset/Classic.png"),
}
fonts = "".join(f"@font-face{{font-family:Allo;font-weight:{w};src:url(data:font/otf;base64,{base64.b64encode((build.root / f'Shared/Fonts/Allo-{n}.otf').read_bytes()).decode()})}}" for n, w in [("Medium", 500), ("SemiBold", 600)])
full = (here / "source.html").read_text()
icons = full[full.index("const ART"):full.index("/* ---------- One engine")]  # the sheet shares the icons
for src, out in [("source.html", "index.html"), ("sheet-source.html", "sheet.html")]:
    page = (here / src).read_text().replace("/*ICONS*/", icons).replace("/*DIALKIT*/", (here / "dialkit.min.js").read_text()).replace("/*FONTS*/", fonts + (here / "dialkit.min.css").read_text() * (src == "sheet-source.html")).replace("/*ART*/null", json.dumps(art))
    (here / out).write_text(page)
