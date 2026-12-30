"""Räumt das Rad aus der Werkstatt: der Hintergrund der Bühnen in der App.

    python empty_workshop.py <workshop.webp> <zielordner>

In der App steht dort das Rad des Nutzers, nicht das aus dem Foto. `room.webp` behält Werkzeugwand und
Werkbank, `wall.webp` nur die Lampe. Das Licht auf Wand und Boden wird aus dem Rand der Lücke
weitergerechnet (Laplace), getrennt für beide, sonst verliefe die Bodenkante. Die Struktur des Betons
kommt gespiegelt aus dem Boden davor, und wo die Werkbank hing, der Lichtkegel gespiegelt von links.
Braucht pillow, numpy und scipy.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage, sparse
from scipy.sparse.linalg import spsolve

FLOOR = 911  # Zeile, an der die Wand auf den Boden trifft
LAMP = 1316  # Spalte der Lampe
STEP = 4  # das Licht ist weich, ein Viertel der Auflösung reicht dafür

# Lücken als (links, oben, rechts, unten)
BIKE = [(600, 575, 862, 1000), (862, 518, 1386, 1000), (1376, 652, 1712, 1000)]
BENCH_FLOOR = [(1372, FLOOR, 2044, 1000)]
BENCH_TOP = 330  # darüber ist die Wand dunkel
LAMP_BOX = (1356, 490)  # rechte und untere Kante von Lampe und Schalter


def fill(light: np.ndarray, hole: np.ndarray, floor: int) -> np.ndarray:
    """Weicher Verlauf durch die Lücke. Über die Bodenkante hinweg wird nicht gemittelt."""
    height, width = hole.shape
    index = -np.ones(hole.shape, int)
    index[hole] = np.arange(hole.sum())
    rows, cols, values = [], [], []
    right = np.zeros((hole.sum(), 3))
    for y, x in zip(*np.nonzero(hole)):
        me = index[y, x]
        weight = 0
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if not (0 <= ny < height and 0 <= nx < width) or (ny < floor) != (y < floor):
                continue
            weight += 1
            if hole[ny, nx]:
                rows.append(me), cols.append(index[ny, nx]), values.append(-1.0)
            else:
                right[me] += light[ny, nx]
        rows.append(me), cols.append(me), values.append(float(weight))
    matrix = sparse.csc_matrix((values, (rows, cols)))
    out = light.copy()
    out[hole] = spsolve(matrix, right)
    return out


def clear(image: np.ndarray, holes: list, rng: np.random.Generator) -> np.ndarray:
    height, width = image.shape[:2]
    hole = np.zeros((height, width), bool)
    for left, top, right, bottom in holes:
        hole[top:bottom, left:right] = True
    # Weicher Übergang ins Foto, außer an der Bodenkante.
    soft = ndimage.gaussian_filter(ndimage.binary_erosion(hole, iterations=9).astype(float), 5)[..., None]

    small = image[: height // STEP * STEP, : width // STEP * STEP]
    small = small.reshape(height // STEP, STEP, width // STEP, STEP, 3).mean((1, 3))
    small_hole = hole[: height // STEP * STEP, : width // STEP * STEP]
    small_hole = small_hole.reshape(height // STEP, STEP, width // STEP, STEP).any((1, 3))
    floor = round(FLOOR / STEP)
    light = fill(small, small_hole, floor)

    # Wand und Boden einzeln hochrechnen, damit die Kante scharf bleibt.
    full = np.empty_like(image)
    for part, rows in ((light[:floor], slice(0, FLOOR)), (light[floor:], slice(FLOOR, height))):
        size = (width, rows.stop - rows.start)
        full[rows] = np.stack(
            [np.asarray(Image.fromarray(part[..., c].astype(np.float32)).resize(size, Image.BICUBIC)) for c in range(3)], -1
        )

    # Boden: Flecken im Verhältnis zu ihrer Umgebung, gespiegelt aus dem Streifen davor.
    ground = image[FLOOR:]
    stains = np.clip(ground / np.maximum(ndimage.gaussian_filter(ground, (34, 34, 0)), 1), 0.55, 1.7)
    depth = 1000 - FLOOR
    source = 2 * depth - 1 - np.arange(depth)
    full[FLOOR : FLOOR + depth] *= np.roll(stains[source], 210, axis=1)
    # Wand: feines Korn, sonst zerfällt der dunkle Verlauf in Stufen.
    grain = ndimage.gaussian_filter(rng.normal(0, 1, (FLOOR, width)), 0.8)[..., None]
    full[:FLOOR] *= 1 + 0.035 * grain / grain.std()

    return image * (1 - soft) + full * soft


def without_bench(room: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    image = clear(room, BENCH_FLOOR, rng)
    x = np.arange(LAMP, image.shape[1])
    y = np.arange(BENCH_TOP, FLOOR)
    # Nach rechts wird es im Raum dunkler als zum offenen Tor hin.
    away = np.clip((x - LAMP - 120) / 620, 0, 1)[None, :, None]
    cone = room[BENCH_TOP:FLOOR, 2 * LAMP - x] * (1 - 0.86 * away**0.8)
    cone = cone.mean(2, keepdims=True) * away + cone * (1 - away)
    # Unter der Lampe spiegelt es an ihrer Achse, daneben erst rechts von ihr.
    beside = np.clip((x - LAMP_BOX[0]) / 18, 0, 1)[None, :]
    below = np.clip((y - LAMP_BOX[1]) / 30, 0, 1)[:, None]
    weight = np.maximum(beside, below) * np.clip((y - BENCH_TOP) / 40, 0, 1)[:, None]
    image[BENCH_TOP:FLOOR, LAMP:] += (cone - image[BENCH_TOP:FLOOR, LAMP:]) * weight[..., None]
    return image


def main() -> None:
    image = np.asarray(Image.open(sys.argv[1]).convert("RGB")).astype(np.float32)
    target = Path(sys.argv[2])
    rng = np.random.default_rng(7)
    room = clear(image, BIKE, rng)
    for name, picture in (("room", room), ("wall", without_bench(room, rng))):
        file = target / f"{name}.webp"
        Image.fromarray(picture.round().clip(0, 255).astype(np.uint8)).save(file, quality=80, method=6)
        print(file.name, picture.shape[1::-1], file.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
