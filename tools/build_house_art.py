"""Make the web-sized art of the EPIC houses from the original scans.

Reads (never writes) the "EPIC ..." folders, which lie in recovered/ beside this repo or in the folder that
holds it, and writes WebP files into web/assets:
- sigils/stark, baratheon, targaryen        the printed Diplomacy tokens. The official Targaryen gets the winged
                                             dragon of its card back in the same ring: Red Targaryen already uses
                                             the printed Targaryen token, and both stand in the list of houses.
- cards/house/<house>/<set><strength>-<name>-t|z   the 14 House cards per house (set A and set B)
- cards/housetactic/<house>-t|z, cards/houseobjective/<house>-t|z
- cards/targaryen/<name>-t|z, backs/targaryen
- data/house-cards.json                     the list the app reads: house -> [{ set, strength, name, image }]

Run from the project folder:  python -I tools/build_house_art.py
"""
import glob
import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageDraw

Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SRC = os.path.abspath(os.path.join(ROOT, ".."))
if not os.path.isdir(os.path.join(SRC, "EPIC Tokens")):
    SRC = os.path.join(SRC, "recovered")
OUT = os.path.join(ROOT, "web", "assets")
DATA = os.path.join(ROOT, "web", "data")
THUMB, ZOOM = 200, 480            # card widths; landscape cards use the Westeros sizes
WIDE_THUMB, WIDE_ZOOM = 360, 900

HOUSES = ["arryn", "baratheon", "greyjoy", "lannister", "martell", "stark", "targaryen", "tully", "tyrell"]
TACTIC = {
    "arryn": "Knights of the Vale", "baratheon": "The Will of R'hllor", "greyjoy": "The Iron Fleet",
    "lannister": "The Lion's Cunning", "martell": "Hit and Disappear", "stark": "Calling the Banners",
    "targaryen": "Death from Above", "tully": "Strength of Unity", "tyrell": "Highgarden's Might",
}
# names in the spelling of the books where the file name differs
SPELLING = {"Daeneris Targaryen": "Daenerys Targaryen", "Sir Rodrik Cassel": "Ser Rodrik Cassel"}


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower().replace("'", "")).strip("-")


def save(im, rel, width, quality=80):
    im = im.convert("RGBA") if "A" in im.getbands() else im.convert("RGB")
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    path = os.path.join(OUT, rel.replace("/", os.sep))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, "WEBP", quality=quality, method=5)
    return os.path.getsize(path)


def both(src, rel, widths=(THUMB, ZOOM)):
    im = Image.open(src).convert("RGB")
    return save(im, rel + "-t.webp", widths[0]) + save(im, rel + "-z.webp", widths[1])


def round_token(src):
    """The printed token without its square corners."""
    im = Image.open(src).convert("RGBA").resize((384, 384), Image.LANCZOS)
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).ellipse((6, 6, 377, 377), fill=255)
    im.putalpha(mask)
    return im


def sigils():
    tokens = os.path.join(SRC, "EPIC Tokens", "Diplomacy tokens")
    size = 0
    for house, name in {"stark": "token - Diplomacy Stark .png", "baratheon": "token - Diplomacy Baratheon.png"}.items():
        size += save(round_token(os.path.join(tokens, name)), f"sigils/{house}.webp", 192, 82)
    ring = round_token(os.path.join(tokens, "token - Diplomacy Targaryen .png"))
    back = Image.open(os.path.join(SRC, "EPIC House Cards", "Targaryen - 14", "House Back - TargaryenA.png")).convert("RGBA")
    field = back.crop((77, 235, 747, 905)).resize((324, 324), Image.LANCZOS)
    mask = Image.new("L", field.size, 0)
    ImageDraw.Draw(mask).ellipse((0, 0, 323, 323), fill=255)
    ring.paste(field, (30, 30), mask)
    return size + save(ring, "sigils/targaryen.webp", 192, 82)


def main():
    total = sigils()
    cards, jobs = {}, []
    for house in HOUSES:
        folder = os.path.join(SRC, "EPIC House Cards", f"{house.capitalize()} - 14")
        items = []
        for f in sorted(glob.glob(os.path.join(folder, "*.png"))):
            m = re.match(r"\w+ - ([ab])(\d) (.+)\.png$", os.path.basename(f))
            if not m:
                continue                                    # the two card backs
            name = SPELLING.get(m.group(3), m.group(3))
            image = f"cards/house/{house}/{m.group(1)}{m.group(2)}-{slug(name)}"
            jobs.append((f, image))
            items.append({"set": m.group(1).upper(), "strength": int(m.group(2)), "name": name, "image": image})
        if len(items) != 14:
            print(f"{house}: {len(items)} House cards instead of 14")
            return 1
        cards[house] = items
        jobs.append((os.path.join(SRC, "EPIC Tactic Cards", "House Tactic Cards - 9", TACTIC[house] + ".png"), f"cards/housetactic/{house}"))
        jobs.append((os.path.join(SRC, "EPIC Objectives", "House Objective Cards - 12", f"Obj - House {house.capitalize()} F.png"), f"cards/houseobjective/{house}"))
    for f in sorted(glob.glob(os.path.join(SRC, "EPIC Westeros Cards", "Targaryen Deck", "T *.png"))):
        jobs.append((f, "cards/targaryen/" + slug(os.path.basename(f)[2:-4]), (WIDE_THUMB, WIDE_ZOOM)))
    with ThreadPoolExecutor(4) as pool:                     # Pillow works outside the interpreter lock
        total += sum(pool.map(lambda job: both(*job), jobs))
    total += save(Image.open(os.path.join(SRC, "EPIC Westeros Cards", "Targaryen Deck - back.png")), "backs/targaryen.webp", 360)
    with open(os.path.join(DATA, "house-cards.json"), "w", encoding="utf-8", newline="\n") as fh:
        json.dump(cards, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    print(f"{sum(map(len, cards.values()))} House cards, {total / 1e6:.1f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
