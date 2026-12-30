"""Baut aus den Teileblättern die Atlanten für das echte Rad der Landing-Page.

    python build.py <sauber.png> <dreckig.png> <anbauteile.png> <zielordner>

Die ersten beiden Blätter zeigen Rahmen, Laufrad, Kurbel und Kassette einzeln auf reinem Grün und
liegen deckungsgleich übereinander, das dritte Pedal (sauber und dreckig) und Radcomputer. Die
Achsen unten sind im Blatt vermessen; ein neues Blatt braucht neue Werte. Die Aufteilung des Atlas
steht noch einmal in `photo-bike.ts` (`FRAME`, `WHEEL`, ...). Die Umrisse der Anbauteile gibt das
Skript als Pfade aus, sie gehören nach `bike-geometry.ts`.
Braucht pillow, numpy, scipy und opencv-python-headless.
"""

import sys
from pathlib import Path

import cv2
import numpy as np
import turning
from PIL import Image
from scipy import ndimage as ni

# Achsen im Blatt, Pixel
WHEEL = (2210.8, 660.5)
WHEEL_R = 480.5
RING = (2782.6, 233.4)
PEDAL = (2996.0, 255.0)
CASSETTE = (2832.9, 730.4)

ATLAS = (2652, 1466)
FRAME_SRC = (76, 39, 1674, 1192)
WHEEL_BOX = 970
BLUR_BOX = 485
SHADE_BOX = 474
RING_BOX = 260
CRANK_BOX = (376, 266)
CRANK_HUB = (135, 133)
CASSETTE_BOX = 212

# Anbauteile, im dritten Blatt: Achse des Pedals, Versatz zum dreckigen, Mitte der Lenkerklemme
PEDAL_AXLE = (506.0, 341.0)
PEDAL_AREA = (285, 170, 740, 390)
PEDAL_SHEET_PX = 4.7  # Blattpixel je Zeichnungseinheit
CLAMP = (816.0, 482.0)
COMPUTER_AREA = (740, 320, 1115, 545)
COMPUTER_SHEET_PX = 2.6
DISPLAY = [(918, 341), (1059, 342), (1065, 389), (916, 389)]
COMPUTER_EDGE = 396  # Blattzeile, an der Oberseite und Flanke des Gehäuses aneinanderstoßen
COMPUTER_TOP = 0.2  # so viel bleibt von der Oberseite
PARTS_PX = 2.0  # Atlaspixel je Zeichnungseinheit
PEDAL_BOX, PEDAL_PIVOT = (200, 96), (96, 74)
COMPUTER_BOX, COMPUTER_PIVOT = (280, 164), (56, 120)

# Speichenwinkel bei r = 200 px und r = 380 px, im Blatt gemessen
SPOKES_200 = [3.4, 18.7, 42.3, 57.5, 63.2, 77.8, 102.4, 116.7, 123.2, 137.2, 162.0, 176.0,
              182.5, 197.1, 221.1, 236.0, 242.2, 258.2, 281.9, 297.8, 302.7, 319.4, 342.2, 358.3]
SPOKES_380 = [7.5, 22.6, 38.0, 52.5, 67.3, 82.1, 97.7, 112.6, 127.3, 142.1, 157.5, 172.6,
              187.0, 201.8, 217.5, 232.2, 247.0, 262.4, 277.8, 293.0, 307.7, 322.6, 338.2, 353.2]


def clean_lettering(dirty: np.ndarray, clean: np.ndarray) -> np.ndarray:
    """Erfundene Schriftzüge auf Felge und Reifen des dreckigen Laufrads überdecken.

    Der Dreck kommt von einer anderen Stelle desselben Rings, das Licht vom sauberen Rad.
    """
    rows, reach = 2880, 500
    flags = cv2.INTER_LINEAR
    soiled = cv2.warpPolar(dirty, (reach, rows), WHEEL, reach, flags)
    lit = cv2.warpPolar(clean, (reach, rows), WHEEL, reach, flags)
    ratio = soiled / (lit + 10)
    fixed, weight = soiled.copy(), np.zeros((rows, reach), np.float32)
    # Winkel von, bis, Versatz zur Ersatzstelle (Grad), Radius von, bis
    for start, end, shift, inner, outer in (
        (71, 106, -38, 404, 446),
        (257, 284, 32, 404, 446),
        (166, 193, -48, 449, 471),
        (209, 233, 80, 449, 471),
    ):
        zone = np.zeros((rows, reach), np.float32)
        zone[start * 8 : end * 8, inner:outer] = 1
        zone = np.minimum(zone, cv2.blur(zone, (3, 17)))
        other = (lit + 10) * np.roll(ratio, -shift * 8, axis=0)
        fixed = fixed * (1 - zone[..., None]) + other * zone[..., None]
        weight = np.maximum(weight, zone)
    size = (dirty.shape[1], dirty.shape[0])
    back = flags | cv2.WARP_INVERSE_MAP
    patch = cv2.warpPolar(fixed.astype(np.float32), size, WHEEL, reach, back)
    mask = cv2.warpPolar(weight, size, WHEEL, reach, back)[..., None]
    return dirty * (1 - mask) + patch * mask


def key(im: np.ndarray, neutral: bool) -> tuple[np.ndarray, np.ndarray]:
    """Grün herausrechnen. `neutral`: das saubere Rad ist grau, jede Farbe daran ist Streulicht."""
    b, g, r = im[..., 0], im[..., 1], im[..., 2]
    a = np.clip((1 - (g - np.maximum(r, b)) / 255 - 0.06) / 0.90, 0, 1)
    ground = np.zeros_like(im)
    ground[..., 1] = 255
    f = np.clip((im - (1 - a[..., None]) * ground) / np.maximum(a, 0.05)[..., None], 0, 255)
    if neutral:
        f = np.repeat(((f[..., 0] + f[..., 2]) / 2)[..., None], 3, 2) * np.float32([1.015, 1, 0.99])
    else:
        f[..., 1] = np.minimum(f[..., 1], (f[..., 0] + f[..., 2]) / 2 * 1.01)
    # Randfarbe von innen nach außen ziehen, sonst entsteht beim Verkleinern ein dunkler Saum.
    solid = ni.binary_erosion(a > 0.9)
    near = ni.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    f = np.where((a < 0.9)[..., None], f[near[0], near[1]], f)
    return np.clip(f, 0, 255), a


def grade(f: np.ndarray) -> np.ndarray:
    """Tiefen leicht anheben: Reifen und Lenkerband müssen sich vom fast schwarzen Grund lösen."""
    x = f / 255
    return np.clip(x + 0.075 * (1 - np.exp(-x / 0.05)) * np.exp(-x / 0.35), 0, 1) * 255


def remove_lettering(f: np.ndarray, a: np.ndarray) -> np.ndarray:
    """Erfundene Schriftzüge auf Kurbel und Kettenblatt entfernen."""
    x0, y0, x1, y1 = 2650, 100, 3025, 365
    part = f[y0:y1, x0:x1].astype(np.uint8)
    lum = part.mean(2)
    marks = (lum - cv2.medianBlur(lum.astype(np.uint8), 15) > 22) & (a[y0:y1, x0:x1] > 0.95)
    zone = np.zeros_like(marks)
    zone[85:180, 28:62] = True  # Kettenblatt links
    zone[118:172, 165:315] = True  # Kurbelarm
    marks = cv2.dilate((marks & zone).astype(np.uint8), np.ones((3, 3)))
    f[y0:y1, x0:x1] = cv2.inpaint(part, marks, 4, cv2.INPAINT_TELEA)
    return f


def only(a: np.ndarray, x: float, y: float) -> np.ndarray:
    """Deckkraft nur des einen Teils, das bei (x, y) liegt."""
    labels, _ = ni.label(a > 0.04)
    h, w = a.shape
    yy, xx = np.ogrid[:h, :w]
    ids = labels[(np.abs(xx - x) < 60) & (np.abs(yy - y) < 60)]
    ids = ids[ids > 0]
    return a * (labels == np.bincount(ids).argmax())


def bright_spokes(f: np.ndarray, a: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Schwarze Speichen verschwinden auf dem dunklen Grund, also Edelstahl darüberlegen."""
    n, ss = 1000, 4
    color, cover, shade = (np.zeros((n * ss, n * ss), np.float32) for _ in range(3))
    origin = np.array([n / 2, n / 2])

    def polar(radius: float, deg: float) -> np.ndarray:
        return radius * np.array([np.cos(np.radians(deg)), np.sin(np.radians(deg))])

    def fixed(v: np.ndarray) -> tuple[int, int]:
        return tuple(int(round(c)) for c in (v + origin) * ss * 16)

    for inner, outer in zip(SPOKES_200, SPOKES_380, strict=True):
        p, q = polar(200, inner), polar(380, outer)
        u = (q - p) / np.linalg.norm(q - p)
        foot = p - u * (p @ u)
        offset = np.linalg.norm(foot)
        start = foot + u * np.sqrt(max(36**2 - offset**2, 0))
        end = foot + u * np.sqrt(404**2 - offset**2)
        side = 1.5 * np.array([-u[1], u[0]])
        cv2.line(shade, fixed(start + side), fixed(end + side), 1.0, 14, cv2.LINE_AA, 4)
        cv2.line(cover, fixed(start), fixed(end), 1.0, 11, cv2.LINE_AA, 4)
        cv2.line(color, fixed(start), fixed(end), 135.0, 11, cv2.LINE_AA, 4)
        cv2.line(color, fixed(start), fixed(end), 205.0, 5, cv2.LINE_AA, 4)

    move = np.float32([[1, 0, WHEEL[0] - n / 2], [0, 1, WHEEL[1] - n / 2]])

    def place(layer: np.ndarray) -> np.ndarray:
        small = cv2.resize(layer, (n, n), interpolation=cv2.INTER_AREA)
        return cv2.warpAffine(small, move, (a.shape[1], a.shape[0]))

    color, cover, shade = place(color), place(cover), place(shade)
    under = np.where((a > 0.5)[..., None], f * (1 - 0.55 * shade[..., None]), f)
    alpha = cover + a * (1 - cover)
    steel = color[..., None] * np.float32([1.0, 0.985, 0.97])
    mixed = (steel + under * (a * (1 - cover))[..., None]) / np.maximum(alpha, 1e-3)[..., None]
    return np.where((cover > 1e-3)[..., None], mixed, under), alpha


def cut(f, a, x, y, w, h, scale=1.0, angle=0.0, pivot=(0.0, 0.0)):
    """Ausschnitt `w` x `h`; der Blattpunkt (x, y) landet bei `pivot`."""
    c, s = np.cos(angle) * scale, np.sin(angle) * scale
    m = np.float32([[c, s, pivot[0] - c * x - s * y], [-s, c, pivot[1] + s * x - c * y]])
    pre = np.dstack([f * a[..., None], a * 255]).astype(np.float32)
    if scale < 1:
        pre = cv2.GaussianBlur(pre, (0, 0), 0.5 / scale)
    out = cv2.warpAffine(pre, m, (w, h), flags=cv2.INTER_LINEAR if scale < 1 else cv2.INTER_CUBIC)
    alpha = np.clip(out[..., 3] / 255, 0, 1)
    return np.clip(out[..., :3] / np.maximum(alpha, 0.02)[..., None], 0, 255), alpha


def spin_blur(f, a, degrees: float):
    """Bewegungsunschärfe: Mittel über eine Drehung um `degrees`."""
    n = f.shape[0]
    centre, rows = (n / 2, n / 2), 1440
    pre = np.dstack([f * a[..., None], a * 255]).astype(np.float32)
    polar = cv2.warpPolar(pre, (n // 2, rows), centre, n / 2, cv2.INTER_LINEAR)
    polar = ni.uniform_filter1d(polar, int(rows * degrees / 360), axis=0, mode="wrap")
    back = cv2.warpPolar(polar, (n, n), centre, n / 2, cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
    alpha = np.clip(back[..., 3] / 255, 0, 1)
    return np.clip(back[..., :3] / np.maximum(alpha, 0.02)[..., None], 0, 255), alpha


def lime_display(f: np.ndarray) -> np.ndarray:
    """Das leere weiße Display leuchtet in der Farbe der Seite."""
    zone = np.zeros(f.shape[:2], np.float32)
    cv2.fillPoly(zone, [np.int32(DISPLAY)], 1.0, cv2.LINE_AA)
    lit = cv2.GaussianBlur(zone, (0, 0), 0.8)[..., None]
    return f * (1 - lit) + np.float32([96, 240, 200]) * lit


def side_view(f: np.ndarray, a: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Den Radcomputer auf Augenhöhe drehen.

    Im Blatt schaut man von schräg oben auf das Display, das Rad steht aber genau von der Seite.
    Alles über der Gehäusekante ist Oberseite und wird bis auf einen Streifen zusammengeschoben.
    """
    x0, y0, x1, _ = COMPUTER_AREA
    f, a = f.copy(), a.copy()
    rows = round((COMPUTER_EDGE - y0) * COMPUTER_TOP)
    for layer in (f, a):
        top = cv2.resize(layer[y0:COMPUTER_EDGE, x0:x1], (x1 - x0, rows), interpolation=cv2.INTER_AREA)
        layer[y0:COMPUTER_EDGE, x0:x1] = top[:1] if layer is f else 0
        layer[COMPUTER_EDGE - rows : COMPUTER_EDGE, x0:x1] = top
    return f, a


def pedal_shift(alpha: np.ndarray) -> tuple[int, int]:
    """Versatz vom sauberen zum dreckigen Pedal, das auf demselben Blatt darunter liegt."""
    x0, y0, x1, y1 = PEDAL_AREA
    below = alpha[430:760, 270:760].astype(np.float32)
    score = cv2.matchTemplate(below, alpha[y0:y1, x0:x1].astype(np.float32), cv2.TM_CCOEFF_NORMED)
    row, col = np.unravel_index(score.argmax(), score.shape)
    return 270 + col - x0, 430 + row - y0


def add_ons(path: str) -> dict[str, dict]:
    """Pedal und Radcomputer, je Atlas."""
    sheet = cv2.imread(path).astype(np.float32)
    f_clean, a = key(sheet, neutral=True)
    f_dirty, _ = key(sheet, neutral=False)
    f_clean, a = side_view(lime_display(f_clean), a)
    dx, dy = pedal_shift(a)

    def crop(part, area, at, ratio, box, pivot):
        x0, y0, x1, y1 = area
        color, alpha = part[0][y0:y1, x0:x1], part[1][y0:y1, x0:x1]
        return cut(color, alpha, at[0] - x0, at[1] - y0, *box, scale=PARTS_PX / ratio, pivot=pivot)

    pedal = (PEDAL_AXLE, PEDAL_SHEET_PX, PEDAL_BOX, PEDAL_PIVOT)
    clean = crop((f_clean, a), PEDAL_AREA, *pedal)
    moved = np.float32([[1, 0, -dx], [0, 1, -dy]])
    soiled = cv2.warpAffine(f_dirty, moved, (a.shape[1], a.shape[0]))
    dirty = crop((soiled, a), PEDAL_AREA, *pedal)
    computer = crop((f_clean, a), COMPUTER_AREA, CLAMP, COMPUTER_SHEET_PX, COMPUTER_BOX,
                    COMPUTER_PIVOT)
    print("Pedal", contour(a, PEDAL_AREA, PEDAL_AXLE, PEDAL_SHEET_PX, 0.55))
    print("Radcomputer", contour(a, COMPUTER_AREA, CLAMP, COMPUTER_SHEET_PX, 0.7))
    screen = np.float32([(x, COMPUTER_EDGE + (y - COMPUTER_EDGE) * COMPUTER_TOP) for x, y in DISPLAY])
    screen = (screen - CLAMP) / COMPUTER_SHEET_PX
    print("Display", " ".join(f"{x:.1f},{y:.1f}" for x, y in screen))
    return {"clean": {"pedal": clean, "computer": computer},
            "dirty": {"pedal": dirty, "computer": computer}}


def contour(alpha, area, origin, ratio: float, tolerance: float) -> str:
    """Umriss samt großer Durchbrüche als SVG-Pfad, in Zeichnungseinheiten um `origin`."""
    x0, y0, x1, y1 = area
    solid = (alpha[y0:y1, x0:x1] > 0.5).astype(np.uint8)
    d = ""
    found, _ = cv2.findContours(solid, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    for line in found:
        if cv2.contourArea(line) < 700:
            continue
        points = cv2.approxPolyDP(line, tolerance * ratio, True)[:, 0]
        at = (points + np.float32([x0 + 0.5 - origin[0], y0 + 0.5 - origin[1]])) / ratio
        d += "".join(f"{'L' if i else 'M'}{x:.1f} {y:.1f}" for i, (x, y) in enumerate(at)) + "Z"
    return d


def tilt_of_arm() -> float:
    return float(np.degrees(np.arctan2(PEDAL[1] - RING[1], PEDAL[0] - RING[0])))


def measure(sheets: list[np.ndarray], a: np.ndarray) -> dict[str, turning.Turning]:
    """Rundlauf und Licht der drehenden Teile, das saubere Blatt zuerst."""
    lums = [grade(remove_lettering(f.copy(), a)).mean(2) for f in sheets]
    return {
        "wheel": turning.wheel(lums, only(a, WHEEL[0], WHEEL[1] - 440), WHEEL),
        "cassette": turning.cassette(lums, only(a, *CASSETTE), CASSETTE),
        "crank": turning.crank(lums, only(a, *RING), RING, tilt_of_arm()),
    }


def atlas(f: np.ndarray, a: np.ndarray, extra: dict, parts: dict, sheet: int) -> Image.Image:
    f = grade(remove_lettering(f, a))
    out = np.zeros((ATLAS[1], ATLAS[0], 4), np.float32)

    def put(part, x: int, y: int) -> None:
        color, alpha = part
        h, w = alpha.shape
        out[y : y + h, x : x + w] = np.dstack([color, alpha * 255])

    def even(name: str, alpha: np.ndarray):
        """Das Teil rund und gleichmäßig ausgeleuchtet."""
        part = parts[name]
        color = turning.resample(f, part.source) * part.gains[sheet][..., None]
        return color.clip(0, 255), turning.resample(alpha, part.source).clip(0, 1)

    def shade(name: str, at, box: int, scale: float):
        alpha = parts[name].shade
        return cut(np.zeros_like(f), alpha, *at, box, box, scale=scale, pivot=(box / 2,) * 2)

    fx, fy, fw, fh = FRAME_SRC
    put(cut(f, only(a, 781, 1000), fx, fy, fw, fh), 0, 0)

    half = WHEEL_BOX / 2
    wheel = bright_spokes(*even("wheel", only(a, WHEEL[0], WHEEL[1] - 440)))
    put(cut(*wheel, *WHEEL, WHEEL_BOX, WHEEL_BOX, pivot=(half, half)), 1682, 0)
    small = cut(*wheel, *WHEEL, BLUR_BOX, BLUR_BOX, scale=0.5, pivot=(BLUR_BOX / 2,) * 2)
    put(spin_blur(*small, 30), 1682, 978)
    put(shade("wheel", WHEEL, SHADE_BOX, SHADE_BOX / WHEEL_BOX), 2174, 978)

    color, alpha = even("crank", only(a, *RING))
    lying = {"angle": np.radians(tilt_of_arm()), "pivot": CRANK_HUB}
    put(cut(color, alpha, *RING, *CRANK_BOX, **lying), 0, 1200)
    put(cut(*even("cassette", only(a, *CASSETTE)), *CASSETTE, CASSETTE_BOX, CASSETTE_BOX,
            pivot=(CASSETTE_BOX / 2,) * 2), 384, 1200)
    put(shade("cassette", CASSETTE, CASSETTE_BOX, 1), 1100, 1200)
    put(shade("crank", RING, RING_BOX, 1), 1320, 1200)

    for name, x in (("pedal", 604), ("computer", 812)):
        color, alpha = extra[name]
        put((grade(color), alpha), x, 1200)
    return Image.fromarray(out.round().clip(0, 255).astype(np.uint8)[..., [2, 1, 0, 3]], "RGBA")


def main() -> None:
    clean, dirty, target = sys.argv[1], sys.argv[2], Path(sys.argv[4])
    target.mkdir(parents=True, exist_ok=True)
    sheets = [cv2.imread(path).astype(np.float32) for path in (clean, dirty)]
    f_clean, alpha = key(sheets[0], neutral=True)
    f_dirty, _ = key(clean_lettering(sheets[1], sheets[0]), neutral=False)
    extra = add_ons(sys.argv[3])
    parts = measure([f_clean, f_dirty], alpha)
    # Umriss immer vom sauberen Blatt: sonst flackert beim Überblenden der Rand, und am dreckigen
    # Schaltwerk hängt ein Stück Kette, das die Seite selbst zeichnet.
    for sheet, (name, color) in enumerate((("clean", f_clean), ("dirty", f_dirty))):
        full = atlas(color, alpha, extra[name], parts, sheet)
        for suffix, size in (("", ATLAS), ("-m", (ATLAS[0] // 2, ATLAS[1] // 2))):
            image = full if not suffix else full.resize(size, Image.Resampling.LANCZOS)
            file = target / f"bike-{name}{suffix}.webp"
            image.save(file, quality=74, alpha_quality=80, method=6)
            print(file.name, image.size, f"{file.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
