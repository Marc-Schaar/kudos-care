"""Drehende Teile vom Teileblatt: rund machen und das Licht vom Material trennen.

Im Foto ist das Licht eingebrannt. Dreht sich das Teil, dreht sich der Glanz mit, und das sieht aus
wie eine Unwucht. Darum bekommt jedes Teil überall die Helligkeit seiner hellsten Stelle, und was an
Schatten fehlt, liegt als eigene Ebene darüber, die auf der Seite stehen bleibt. Unverdreht ergibt
beides zusammen wieder genau das Foto.
"""

from dataclasses import dataclass

import cv2
import numpy as np
from scipy import ndimage as ni

STEPS = 1440  # Winkelschritte je Umlauf
FINE = 2  # Schritte je Pixel Radius


@dataclass
class Turning:
    """Korrektur eines Teils. Form und Schatten vom sauberen Blatt, der Glanz je Blatt."""

    source: tuple[np.ndarray, np.ndarray]  # woher jeder Bildpunkt kommt, damit das Teil rund wird
    gains: list[np.ndarray]  # Aufhellung je Blatt, die dessen Licht herausnimmt
    shade: np.ndarray  # Deckkraft des Schattens, der stehen bleibt


def unroll(im: np.ndarray, centre: tuple[float, float], reach: int) -> np.ndarray:
    """Zeilen = Winkel, Spalten = Radius in Schritten von 1 / FINE."""
    flags = cv2.INTER_LINEAR
    return cv2.warpPolar(im.astype(np.float32), (reach * FINE, STEPS), centre, reach, flags)


def polar_of(shape: tuple[int, int], centre: tuple[float, float]) -> tuple[np.ndarray, np.ndarray]:
    y, x = np.mgrid[: shape[0], : shape[1]].astype(np.float32)
    dx, dy = x - centre[0], y - centre[1]
    return np.hypot(dx, dy), np.degrees(np.arctan2(dy, dx)) % 360


def lay_out(table: np.ndarray, radius: np.ndarray, angle: np.ndarray, outside: float) -> np.ndarray:
    """Tabelle (Winkel, Radius) zurück aufs Blatt."""
    wrapped = np.vstack([table, table[:1]]).astype(np.float32)
    values = cv2.remap(wrapped, radius * FINE, angle * STEPS / 360, cv2.INTER_LINEAR,
                       borderMode=cv2.BORDER_REPLICATE)
    return np.where(radius * FINE < table.shape[1] - 1, values, outside)


def waves(values: np.ndarray, order: int, use: np.ndarray | None = None) -> np.ndarray:
    """Ausgleich durch die ersten `order` Schwingungen je Umlauf, nur über `use`."""
    turn = np.arange(STEPS) * 2 * np.pi / STEPS
    basis = [np.ones(STEPS)]
    for k in range(1, order + 1):
        basis += [np.cos(k * turn), np.sin(k * turn)]
    basis = np.stack(basis, 1)
    use = np.ones(STEPS, bool) if use is None else use
    for _ in range(3):  # Ausreißer (Speichen, Ventil) fallen nach und nach heraus
        fit = basis @ np.linalg.lstsq(basis[use], values[use], rcond=None)[0]
        off = np.abs(values - fit)
        use = use & (off < max(3 * np.median(off[use]), 0.4))
    return fit


def track(score: np.ndarray, low: float, high: float) -> np.ndarray:
    """Radius der stärksten Stelle je Winkel, zwischen `low` und `high`."""
    a, b = int(low * FINE), int(high * FINE)
    return (a + score[:, a:b].argmax(1)) / FINE


def straighten(shape, centre, knots: list[tuple[np.ndarray, float]], reach: int):
    """Kanten, die im Foto eiern, auf Kreise ziehen. `knots`: (gemessener Radius, Sollradius)."""
    wanted = np.arange(reach * FINE) / FINE
    table = np.empty((STEPS, len(wanted)), np.float32)
    marks = [0.0, *(goal for _, goal in knots), float(reach)]
    for i in range(STEPS):
        table[i] = np.interp(wanted, marks, [0.0, *(edge[i] for edge, _ in knots), float(reach)])
    radius, angle = polar_of(shape, centre)
    origin = lay_out(table, radius, angle, 0)
    ratio = np.where(radius < reach - 1, origin / np.maximum(radius, 1e-3), 1).astype(np.float32)
    y, x = np.mgrid[: shape[0], : shape[1]].astype(np.float32)
    return centre[0] + (x - centre[0]) * ratio, centre[1] + (y - centre[1]) * ratio


def light(lum: np.ndarray, solid: np.ndarray, spread: float, soft: float) -> np.ndarray:
    """Helligkeit je Radius, über `spread` Grad geglättet: der Glanz ohne das Muster des Teils."""
    sigma = (spread * STEPS / 360, soft * FINE)
    mode = ("wrap", "nearest")
    weight = ni.gaussian_filter(solid.astype(np.float32), sigma, mode=mode)
    return ni.gaussian_filter(lum * solid, sigma, mode=mode) / np.maximum(weight, 1e-4)


def split(shape, centre, lits: list[np.ndarray], cover: np.ndarray, zones):
    """Aufhellung je Blatt und stehender Schatten für die Ringe `zones` (Radius von, bis)."""
    at = np.arange(cover.shape[1]) / FINE
    inside = np.zeros_like(at)
    for low, high in zones:
        inside = np.maximum(inside, ((at >= low) & (at <= high)).astype(np.float32))
    part = (lits[0] / np.maximum(np.percentile(lits[0], 97, axis=0)[None], 1)).clip(0.25, 1)
    part = 1 - (1 - part) * inside[None]
    # Am Rand so deckend wie das Teil im Mittel, sonst läge ein dunkler Saum neben dem Reifen.
    shade = (1 - part) * cover.mean(0)[None]
    radius, angle = polar_of(shape, centre)
    gains = []
    for lit in lits:
        # Überall gleich hell, und zwar so, dass es unter dem Schatten im Mittel wieder stimmt.
        level = lit.mean(0) / part.mean(0)
        gain = (level[None] / np.maximum(lit, 1)).clip(0.3, 4)
        gains.append(lay_out(1 + (gain - 1) * inside[None], radius, angle, 1))
    return gains, lay_out(shade, radius, angle, 0)


def resample(im: np.ndarray, source) -> np.ndarray:
    return cv2.remap(im.astype(np.float32), *(m.astype(np.float32) for m in source),
                     cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def wheel(lums: list[np.ndarray], alpha: np.ndarray, centre) -> Turning:
    reach = 500
    cover, bright = unroll(alpha, centre, reach), unroll(lums[0], centre, reach)
    fall = -np.gradient(ni.gaussian_filter1d(cover, 1.5, axis=1), axis=1)
    seam = -ni.gaussian_filter1d(bright, 1.2, axis=1)
    edges = [track(-fall, 385, 412), track(seam, 440, 458), track(fall, 470, 492)]
    fitted = [waves(edge, 3) for edge in edges]
    print("Laufrad, Kanten eiern um", [f"{np.ptp(fit):.1f} px" for fit in fitted])
    free = np.full(STEPS, 330.0)
    knots = [(free, 330.0), *((fit, float(fit.mean())) for fit in fitted)]
    source = straighten(alpha.shape, centre, knots, reach)
    cover = unroll(resample(alpha, source), centre, reach)
    lits = [
        light(unroll(resample(lum, source), centre, reach), cover > 0.9, 8, 0.4) for lum in lums
    ]
    return Turning(source, *split(alpha.shape, centre, lits, cover, ((0, 118), (396, 486))))


def cassette(lums: list[np.ndarray], alpha: np.ndarray, centre) -> Turning:
    reach = 112
    y, x = np.mgrid[: alpha.shape[0], : alpha.shape[1]].astype(np.float32)
    cover = unroll(alpha, centre, reach)
    lits = [light(unroll(lum, centre, reach), cover > 0.9, 22, 3) for lum in lums]
    return Turning((x, y), *split(alpha.shape, centre, lits, cover, ((26, 108),)))


def crank(lums: list[np.ndarray], alpha: np.ndarray, centre, tilt: float) -> Turning:
    """Das Kettenblatt wie das Laufrad. Stern und Arm sind keine Ringe, ihr Glanz hängt an Kanten,
    die sich wirklich mitdrehen. Dort wird der Hochglanz so weit gedämpft, dass er nicht mehr als
    wandernder Fleck auffällt.
    """
    reach, ring = 150, 106  # ab `ring` nur noch das Kettenblatt, darunter der Stern
    cover = unroll(alpha, centre, reach)
    degrees = (np.arange(STEPS) * 360 / STEPS - tilt + 180) % 360 - 180
    clear = np.abs(degrees) > 26  # ohne den Arm, der über das Blatt läuft
    rim = np.array([np.flatnonzero(row > 0.5).max() / FINE for row in cover])
    pitch = STEPS // 50 + 8
    foot = -ni.maximum_filter1d(-np.where(clear, rim, 999), pitch, mode="wrap")
    foot = waves(foot, 2, clear & (foot < 130))
    print("Kettenblatt, Zahngrund eiert um", f"{np.ptp(foot):.1f} px")
    source = straighten(alpha.shape, centre, [(foot, float(foot.mean()))], reach)
    lums = [resample(lum, source).clip(0, 255) for lum in lums]
    alpha = resample(alpha, source).clip(0, 1)
    cover = unroll(alpha, centre, reach)
    solid = (cover > 0.9) & clear[:, None]

    lits = [light(unroll(lum, centre, reach), solid, 12, 0.5) for lum in lums]
    gains, shade = split(alpha.shape, centre, lits, cover, ((ring, 127),))

    radius, angle = polar_of(alpha.shape, centre)
    turn = np.radians(angle - tilt)
    along, across = radius * np.cos(turn), np.abs(radius * np.sin(turn))
    # Der Arm liegt über dem Blatt und bekommt nichts von dessen Licht ab, siehe `armPath` auf der Seite.
    arm = ((along - 86) / 6).clip(0, 1) * ((33 - across) / 4).clip(0, 1)
    calm = np.where((radius < ring) | (arm > 0), 0.32, 1.0)
    calm = cv2.GaussianBlur(calm.astype(np.float32), (0, 0), 2)
    # Rest eines Schriftzugs links am Stern: entlang des Kreises verwischen.
    left = np.degrees(np.abs((turn + 2 * np.pi) % (2 * np.pi) - np.pi))
    window = ((38 - left) / 6).clip(0, 1) * ((13 - np.abs(radius - 95)) / 4).clip(0, 1)

    weight = cv2.GaussianBlur(alpha.astype(np.float32), (0, 0), 4)
    done = []
    for lum, gain in zip(lums, gains, strict=True):
        gain = gain * (1 - arm) + arm
        log = np.log(lum * gain + 6)
        wiped = unroll(log, centre, reach)
        wiped = ni.gaussian_filter1d(wiped, 7 * STEPS / 360, axis=0, mode="wrap")
        even = log * (1 - window) + lay_out(wiped, radius, angle, 0) * window
        broad = cv2.GaussianBlur((even * alpha).astype(np.float32), (0, 0), 4)
        broad /= np.maximum(weight, 1e-3)
        middle = np.median(broad[alpha > 0.9])
        fine = (even - broad).clip(-0.5, 0.4)
        matte = middle + (broad - middle) * calm + fine * (0.55 + 0.45 * calm)
        done.append(gain * np.exp(matte - log))
    return Turning(source, done, shade)
