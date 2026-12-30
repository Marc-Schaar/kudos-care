"""Schneidet das Laufrad aus dem Atlas der Landing-Page: es lehnt in der App im Keller.

    python wheel.py <bike-clean.webp> <ziel.webp>

Der Ausschnitt ist `WHEEL` in landingpage/photo-bike.ts. Braucht pillow.
"""

import sys

from PIL import Image

WHEEL = (1682, 0, 1682 + 970, 970)
SIZE = 480

source, target = sys.argv[1:]
wheel = Image.open(source).convert("RGBA").crop(WHEEL)
wheel.resize((SIZE, SIZE), Image.Resampling.LANCZOS).save(target, quality=72, alpha_quality=70, method=6)
