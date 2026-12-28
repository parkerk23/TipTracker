"""Builds the app's page from the web version. Usage: make-web.py OUT_DIR [starter.json]"""
import json, pathlib, re, shutil, sys
here = pathlib.Path(__file__).resolve().parent
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
page = (here.parent / "index.html").read_text()
def swap(pattern, new, text):
    text, n = re.subn(pattern, lambda _: new, text)
    assert n == 1, (pattern, n)
    return text
page = swap(r'<link rel="stylesheet" href="https://fonts[^>]*>', '<link rel="stylesheet" href="fonts.css">', page)
page = swap(r"<script>\n\{\nconst \$=", '<script src="starter.js"></script><script src="phone.js"></script>\n<script>\n{\nconst $=', page)
page = swap(r"Your shifts can\\'t load here\. Open this page while signed in to Claude\.", r"Your saved shifts could not be read. Nothing was changed.", page)
(out / "index.html").write_text(page)
starter = json.loads(pathlib.Path(sys.argv[2]).read_text()) if len(sys.argv) > 2 else {}
(out / "starter.js").write_text("window.STARTER=" + json.dumps(starter).replace("<", "\\u003c") + ";\n")
for f in ("phone.js", "fonts.css"): shutil.copy(here / "web" / f, out / f)
shutil.copytree(here / "fonts", out / "fonts", dirs_exist_ok=True)
