"""Zerlegt Landschaft und Straße der Landing-Page in Ebenen, die sich endlos wiederholen lassen.

    python landscape.py <landschaft.png> <strasse.png> <teile.png> <zielordner> <linien.ts>

Aus der Landschaft werden drei Ebenen (Himmel mit fernem Höhenzug, Wald, Baumreihe), aus der Straße
eine vierte, dazu der Leitpfosten vom Teileblatt. Die Umrisse schreibt das Skript als Pfade nach
`landscape-lines.ts`: auf dem Papier läuft jede Hügelkante als Linie weiter.
Die Zeilenbereiche unten sind in diesen Bildern vermessen. Braucht dieselben Pakete wie `build.py`.
"""

import sys
from pathlib import Path

import cv2
import numpy as np
from build import contour, key
from PIL import Image
from scipy import ndimage as ni

OVERLAP = 200
# Zeile, die auf der Fahrbahn aufsitzt, und Oberkante jeder Ebene
FOOT = 1080
TOPS = {"far": 180, "wood": 590, "trees": 770}
BOTTOMS = {"far": 800, "wood": 1010, "trees": FOOT}
COLD = np.float32([1.09, 1.0, 0.94])
GROUND = np.float32([17, 15, 14])
# Straße: Höhe der weißen Randlinie und des Grasstreifens darüber
MARKING = 34
VERGE = 92
POST_AREA = (98, 50, 200, 812)


def smoothstep(x: np.ndarray, low: float, high: float) -> np.ndarray:
    x = np.clip((x - low) / (high - low), 0, 1)
    return x * x * (3 - 2 * x)


def skyline(alpha: np.ndarray) -> np.ndarray:
    """Oberkante je Spalte, auf Bruchteile eines Pixels."""
    first = np.argmax(alpha > 0.5, axis=0)
    above = alpha[np.maximum(first - 1, 0), np.arange(alpha.shape[1])]
    at = alpha[first, np.arange(alpha.shape[1])]
    return first - (at - 0.5) / np.maximum(at - above, 1e-3)


def step_path(cost: np.ndarray, reach: int = 2) -> np.ndarray:
    """Billigster Weg von links nach rechts, höchstens `reach` Zeilen Sprung je Spalte."""
    rows, cols = cost.shape
    total, origin = cost[:, 0].copy(), np.zeros((rows, cols), np.int32)
    for x in range(1, cols):
        padded = np.pad(total, reach, constant_values=1e9)
        options = np.stack([padded[k : k + rows] for k in range(2 * reach + 1)])
        origin[:, x] = np.arange(rows) + options.argmin(0) - reach
        total = cost[:, x] + options.min(0)
    path = np.zeros(cols, np.int32)
    path[-1] = total.argmin()
    for x in range(cols - 1, 0, -1):
        path[x - 1] = origin[path[x], x]
    return path


def shift_columns(im: np.ndarray, dy: np.ndarray) -> np.ndarray:
    rows, cols = im.shape[:2]
    x, y = np.meshgrid(np.arange(cols, dtype=np.float32), np.arange(rows, dtype=np.float32))
    return cv2.remap(im, x, y + dy.astype(np.float32)[None], cv2.INTER_LINEAR,
                     borderMode=cv2.BORDER_REPLICATE)


def tile(im: np.ndarray, line: np.ndarray, feather: float) -> np.ndarray:
    """Rechten Rand auf den linken legen. Geschnitten wird, wo beide Umrisse gleich hoch sind."""
    cols = im.shape[1]
    mean = [np.median(part) for part in (line[:OVERLAP], line[-OVERLAP:])]
    im = shift_columns(im, np.linspace(0, mean[1] - mean[0], cols))
    level = line - np.linspace(0, mean[1] - mean[0], cols)
    # Eine Seite der Vorlage ist heller: je Zeile angleichen, sonst sieht man die Naht als Kante.
    ends = [np.median(part[..., :3], axis=1) for part in (im[:, :OVERLAP], im[:, -OVERLAP:])]
    half = ni.gaussian_filter1d((ends[1] - ends[0]) / 2, 6, axis=0)[:, None]
    im = im.copy()
    im[..., :3] += half * np.linspace(1, -1, cols, dtype=np.float32)[None, :, None]
    left, right = im[:, :OVERLAP], im[:, -OVERLAP:]
    gap = ni.uniform_filter1d(np.abs(level[:OVERLAP] - level[-OVERLAP:]), 9)
    margin = int(max(12, feather))
    at = margin + int(gap[margin:-margin].argmin())
    # Farbe weich, Umriss hart: ein weich überblendeter Umriss gäbe halb durchsichtige Bäume.
    soft = smoothstep(np.arange(OVERLAP), 20, OVERLAP - 20)
    hard = smoothstep(np.arange(OVERLAP), at - feather, at + feather)
    mix = np.dstack([soft] * 3 + [hard])[..., : im.shape[2]]
    out = im[:, : cols - OVERLAP].copy()
    out[:, :OVERLAP] = right * (1 - mix) + left * mix
    return out


def layers(im: np.ndarray) -> dict[str, np.ndarray]:
    """BGRA je Ebene, in voller Bildhöhe."""
    lum = im.mean(2)
    rows = np.arange(im.shape[0])[:, None]

    # Ferner Höhenzug: nur acht Stufen dunkler als der Himmel, deshalb als Weg gesucht. Der Wald
    # darunter hat die viel stärkere Kante und muss ausgenommen sein, sonst springt der Weg dorthin.
    soft = cv2.GaussianBlur(lum, (0, 0), 1.6)
    top, bottom = 585, 690
    drop = (soft[top + 4 : bottom + 4] - soft[top - 4 : bottom - 4]).clip(-14, 14)
    dark = ni.binary_dilation(soft[top:bottom] < 33, np.ones((19, 1)))
    drop[ni.maximum_filter1d(dark, 9, axis=1)] = 60
    far_line = ni.gaussian_filter1d(top + step_path(drop).astype(np.float32), 1.2)

    # Wald: vor dem hellen Dunst fast doppelt so dunkel.
    haze = ni.gaussian_filter1d(
        np.array([np.median(lum[int(y) + 4 : int(y) + 16, x]) for x, y in enumerate(far_line)]), 40
    )
    crisp = cv2.bilateralFilter(lum.astype(np.float32), 5, 12, 2)
    wood = smoothstep((haze[None] - crisp) / (haze[None] - 21), 0.3, 0.75)
    wood[rows[:, 0] < 600] = 0
    wood = settle(wood)

    # Baumreihe: schwarz vor dem Wald. Der Vergleichswert je Stelle ist der helle Dunst daneben.
    small = cv2.resize(lum, None, fx=1 / 8, fy=1 / 8, interpolation=cv2.INTER_AREA)
    small = ni.percentile_filter(small, 85, (3, 61))
    behind = cv2.resize(cv2.GaussianBlur(small, (0, 0), 4), lum.shape[::-1])
    fine = cv2.GaussianBlur(lum, (0, 0), 0.6)
    trees = smoothstep((behind - fine) / (behind - 3).clip(6), 0.2, 0.62)
    trees[rows[:, 0] < 800] = 0
    trees = settle(trees)

    # Die Farbe der Vorlage ist nur Kompressionsrauschen, der Ton kommt einheitlich dazu.
    graded = lum[..., None] * COLD
    below = (rows - far_line[None]).clip(0)
    sky = graded * 1.12 + 1.5
    # Wo in der Vorlage der Wald steht, geht der Dunst weiter: der Wald ist eine eigene Ebene.
    hidden = smoothstep(rows - skyline(wood)[None], -16, -5)[..., None]
    far = sky * (1 - hidden) + (haze[None, :, None] * COLD * 1.12 + 1.5) * hidden
    far += smoothstep(below, 0, 90)[..., None] * np.float32([5, 3, 2])
    fade = smoothstep(rows.astype(np.float32), TOPS["far"], 470) * np.ones_like(lum)

    depth = (rows - skyline(wood)[None]).clip(0)
    mist = smoothstep(depth, 40, 330)[..., None]
    # Dasselbe hier: hinter der Baumreihe steht nur Dunst, sonst blieben ihre Wipfel im Wald stehen.
    hidden = smoothstep(rows - skyline(trees)[None], -70, -30)[..., None]
    plain = cv2.GaussianBlur(behind, (0, 0), 12)[..., None] * COLD
    forest = (graded * (1 - hidden) + plain * hidden) * 1.05 + 1
    forest = forest * (1 - mist) + np.float32([50, 45, 41]) * mist
    bark = np.float32([15, 13, 12]) + graded * 0.2
    result = {}
    for name, color, alpha in (("far", far, fade), ("wood", forest, wood), ("trees", bark, trees)):
        result[name] = np.dstack([color.clip(0, 255), alpha * 255]).astype(np.float32)
    result["far-line"] = far_line
    return result


def settle(alpha: np.ndarray) -> np.ndarray:
    """Nur was mit dem unteren Rand zusammenhängt, und darunter keine Löcher."""
    solid = alpha > 0.45
    solid[-90:] = True
    labels, _ = ni.label(solid)
    body = labels == labels[-1, 0]
    body = ni.binary_fill_holes(body)
    inner = ni.binary_erosion(body, iterations=2)
    near = ni.binary_dilation(body, iterations=2)
    deep = np.arange(alpha.shape[0])[:, None] > np.argmax(body, axis=0)[None] + 60
    return np.where((inner & deep) | (deep & near), 1.0, np.where(near, alpha, 0.0))


def road(im: np.ndarray) -> tuple[np.ndarray, int]:
    """Gras, Randlinie und Asphalt, geradegezogen. Dazu die Zeile unter der Randlinie."""
    lum = im.mean(2)
    band = lum[540:660] > 90
    lower = 540 + (band * np.arange(120)[:, None]).max(0)
    lower = ni.gaussian_filter1d(ni.median_filter(lower.astype(np.float32), 61), 30)
    edge = int(round(lower.mean()))
    im = shift_columns(im, lower - edge)
    lum = cv2.GaussianBlur(im.mean(2), (0, 0), 0.7)
    grass = smoothstep(lum, 5, 17)
    grass[: edge - 130] = 0
    body = ni.gaussian_filter1d(ni.percentile_filter(np.argmax(grass > 0.6, axis=0), 70, 25), 3)
    deep = np.arange(im.shape[0])[:, None] > body[None] + 16
    grass = np.where(deep, 1.0, grass)

    grey = im.mean(2, keepdims=True)
    color = (grey * 0.85 + im * 0.15) * np.float32([1.06, 1.0, 0.95])
    above = 1 - smoothstep(np.arange(im.shape[0], dtype=np.float32), edge - MARKING - 6, edge - MARKING)
    color *= 1 + 0.55 * above[:, None, None]
    # Die Randlinie ist die Fahrbahnlinie der Zeichnung, soll aber nicht heller leuchten als das Rad.
    color = np.where(color > 60, 60 + (color - 60) * 0.6, color * 1.3)
    whole = np.dstack([color, grass * 255]).astype(np.float32)
    # Das Rad steht genau von der Seite da, die Straße war von weiter oben aufgenommen: flacher legen.
    ahead = edge - MARKING
    flat = whole[ahead:].shape[0] // 2
    lane = cv2.resize(whole[ahead:], (whole.shape[1], flat), interpolation=cv2.INTER_AREA)
    rows = np.arange(flat, dtype=np.float32)[:, None, None]
    sink = smoothstep(rows, flat * 0.3, flat - 8)
    lane[..., :3] = lane[..., :3] * (1 - sink) + GROUND * sink
    return np.concatenate([whole[ahead - VERGE : ahead], lane]), VERGE + MARKING // 2


def outline(line: np.ndarray, tolerance: float) -> str:
    """Umriss als Pfad, so grob wie möglich, ohne dass man es an der Trennlinie sieht."""
    points = np.dstack([np.arange(len(line)), line]).astype(np.float32).reshape(-1, 1, 2)
    kept = cv2.approxPolyDP(points, tolerance, False)[:, 0]
    kept[-1] = len(line), kept[0, 1]  # genau am Anfang der nächsten Kachel
    d, last = "", np.zeros(2)
    for i, point in enumerate(np.round(kept)):
        dx, dy = (point - last).astype(int)
        d += f"M{dx} {dy}" if i == 0 else f"l{dx} {dy}"
        last = point
    return d


def save(pixels: np.ndarray, target: Path, name: str, quality: int, small: bool = True) -> None:
    full = Image.fromarray(pixels.round().clip(0, 255).astype(np.uint8)[..., [2, 1, 0, 3]], "RGBA")
    for suffix, divide in (("", 1), ("-m", 2)) if small else (("", 1),):
        image = full.resize((full.width // divide, full.height // divide), Image.Resampling.LANCZOS)
        file = target / f"{name}{suffix}.webp"
        image.save(file, quality=quality, alpha_quality=85, method=6)
        print(file.name, image.size, f"{file.stat().st_size / 1024:.0f} KB")


def main() -> None:
    hills, street, sheet = (cv2.imread(p).astype(np.float32) for p in sys.argv[1:4])
    target, lines_file = Path(sys.argv[4]), Path(sys.argv[5])

    parts = layers(hills[:FOOT])
    lines = {}
    for name, feather, tolerance in (("far", 70, 1.2), ("wood", 5, 1.6), ("trees", 5, 2.2)):
        own = parts["far-line"] if name == "far" else skyline(parts[name][..., 3] / 255)
        whole = tile(parts[name], own, feather)
        if name == "far":
            # Der Höhenzug hat keine Kante in der Deckkraft: den Umriss als Fläche mitlaufen lassen.
            under = np.arange(FOOT, dtype=np.float32)[:, None] - own[None] + 0.5
            flat = np.dstack([np.zeros((FOOT, len(own), 3)), under.clip(0, 1)]).astype(np.float32)
            line = skyline(tile(flat, own, feather)[..., 3])
        else:
            line = skyline(whole[..., 3] / 255)
        lines[name] = outline(line - TOPS[name], tolerance)
        save(whole[TOPS[name] : BOTTOMS[name]], target, f"land-{name}", 92)
    width = hills.shape[1] - OVERLAP

    strip, edge = road(street[:FOOT])
    strip = tile(strip, np.zeros(strip.shape[1]), 60)
    save(strip, target, "land-road", 78)
    # Dieselbe Straße in Fahrt, wie das unscharfe Laufrad. Verträgt starke Kompression.
    pre = np.dstack([strip[..., :3] * strip[..., 3:] / 255, strip[..., 3]])
    pre = ni.uniform_filter1d(ni.uniform_filter1d(pre, 150, axis=1, mode="wrap"), 90, axis=1, mode="wrap")
    rush = np.dstack([pre[..., :3] / (pre[..., 3:] / 255).clip(0.02), pre[..., 3]])
    save(rush, target, "land-rush", 60)
    verge = ni.minimum_filter1d(skyline(strip[..., 3] / 255), 5)
    lines["road"] = outline(verge, 3.4)

    color, alpha = key(sheet, neutral=True)
    x0, y0, x1, y1 = POST_AREA
    # In der Vorlage steht er im Tageslicht, hier dämmert es. Nur der Reflektor leuchtet, in Lime.
    glow = np.zeros_like(alpha)
    glow[232:366, 130:166] = 1
    glow = cv2.GaussianBlur(glow, (0, 0), 0.7)[..., None]
    color = color * np.float32([0.6, 0.56, 0.53]) * (1 - glow) + color * np.float32([0.42, 1.02, 0.86]) * glow
    post = np.dstack([color, alpha * 255])[y0:y1, x0:x1]
    save(post, target, "land-post", 82, small=False)
    post_line = contour(alpha, POST_AREA, (x0, y0), 1.0, 1.2)

    lines_file.write_text(
        "/* Erzeugt von tools/landing-bike/landscape.py, nicht von Hand ändern. */\n\n"
        "/** Breite einer Kachel in Bildpunkten, für alle Ebenen gleich. */\n"
        f"export const LAND_W = {width};\n\n"
        "/** Je Ebene: Abstand der Ober- und Unterkante zur Fahrbahn und der Umriss. */\n"
        "export const LAND_LAYERS = [\n"
        + "".join(
            f"  {{\n    name: '{n}',\n    top: {FOOT - TOPS[n]},\n    bottom: {FOOT - BOTTOMS[n]},\n"
            f"    // prettier-ignore\n    line: '{lines[n]}',\n  }},\n"
            for n in ("far", "wood", "trees")
        )
        + "] as const;\n\n"
        "/** Straße: Zeilen über und unter der Reifenkante, Höhe der Randlinie, Umriss des Grases. */\n"
        "export const LAND_ROAD = {\n"
        f"  above: {edge},\n  below: {strip.shape[0] - edge},\n  marking: {MARKING // 2},\n"
        f"  // prettier-ignore\n  line: '{lines['road']}',\n}} as const;\n\n"
        "/** Leitpfosten. */\n"
        f"export const POST = {{\n  width: {x1 - x0},\n  height: {y1 - y0},\n"
        f"  // prettier-ignore\n  line: '{post_line}',\n}} as const;\n",
        encoding="utf8",
        newline="\n",
    )
    print({n: len(d) for n, d in lines.items()}, "edge", edge)


if __name__ == "__main__":
    main()
