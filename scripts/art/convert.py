"""Dev-only: convert the art build's staged images to webp (called by build.mjs; needs Pillow).

argv: <jobs.json> <out dir>. Each job: src (png or single-layer BC7 dds), dst (relative to out dir),
optional crop [x, y, w, h], scale (factor), max (longest side), fit ([w, h] box, never upscaled), quality (webp, default 88), width (exact width, keeps aspect), lossless.
A job is skipped when dst is newer than src. Runs on ART_WORKERS processes (default cores - 2, at most
12). Every source is decoded first, so a damaged source fails cleanly instead of producing a broken file. Prints {"ok": [...], "failed": [...]}.
"""
import json
import os
import sys

from PIL import Image



def convert(j):
    dst = os.path.join(out, j["dst"])
    try:
        if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(j["src"]):
            return j["dst"], None
        im = Image.open(j["src"])
        im.load()
        im = im.convert("RGBA")
        if "crop" in j:
            x, y, w, h = j["crop"]
            im = im.crop((x, y, x + w, y + h))
        if "width" in j and im.width > j["width"]:
            im = im.resize((j["width"], round(im.height * j["width"] / im.width)), Image.LANCZOS)
        if "scale" in j:
            im = im.resize((max(1, round(im.width * j["scale"])), max(1, round(im.height * j["scale"]))), Image.LANCZOS)
        if "max" in j:
            im.thumbnail((j["max"], j["max"]), Image.LANCZOS)
        if "fit" in j:  # contain inside [w, h], never upscaled
            im.thumbnail(tuple(j["fit"]), Image.LANCZOS)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if j.get("lossless"):
            im.save(dst, "WEBP", lossless=True, method=6)
        else:
            im.save(dst, "WEBP", quality=int(os.environ.get("ART_QUALITY", j.get("quality", 88))), method=6)
        return j["dst"], None
    except Exception as e:  # noqa: BLE001 - report and continue; build.mjs decides what is fatal
        return None, f"{j['dst']}: {e}"


out = sys.argv[2]
if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor

    jobs = json.load(open(sys.argv[1], encoding="utf8"))
    workers = int(os.environ.get("ART_WORKERS", max(1, min(12, (os.cpu_count() or 2) - 2))))
    ok, failed = [], []
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for done, err in pool.map(convert, jobs, chunksize=16):
            if done:
                ok.append(done)
            else:
                failed.append(err)
    print(json.dumps({"ok": ok, "failed": failed}))
