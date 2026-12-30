"""Macht aus dem Werkstattbild den Hintergrund der Anmeldeseite.

    python workshop.py <werkstatt.png> <zielordner>

Links steht das Tor zur Straße offen: dort endet der Schwenk von der Landing-Page. Damit die
Dämmerung an der Naht zu deren Landschaft passt, wird sie abgedunkelt. Das bunte Werkzeug tritt
zurück, Lime bleibt die einzige Farbe. Braucht pillow und numpy.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

DOOR = (0.19, 0.235)  # Torrahmen, Anteil der Bildbreite
DUSK = 0.56
PHONE = (840, 1640)  # Ausschnitt fürs Hochformat: Lampe und Rad


def main() -> None:
    image = np.asarray(Image.open(sys.argv[1]).convert("RGB")).astype(np.float32)
    target = Path(sys.argv[2])
    target.mkdir(parents=True, exist_ok=True)

    x = np.linspace(0, 1, image.shape[1])
    inside = np.clip((x - DOOR[0]) / (DOOR[1] - DOOR[0]), 0, 1)
    image *= (DUSK + (1 - DUSK) * inside**2 * (3 - 2 * inside))[None, :, None]

    grey = image.mean(2, keepdims=True)
    red, green, blue = image[..., :1], image[..., 1:2], image[..., 2:]
    lime = (green > red) & (green > blue * 1.4)
    image = np.where(lime, image, grey + (image - grey) * 0.62)

    result = Image.fromarray(image.round().clip(0, 255).astype(np.uint8))
    phone = result.crop((PHONE[0], 0, PHONE[1], result.height))
    for name, picture in (("workshop", result), ("workshop-m", phone)):
        file = target / f"{name}.webp"
        picture.save(file, quality=72, method=6)
        print(file.name, picture.size, file.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
