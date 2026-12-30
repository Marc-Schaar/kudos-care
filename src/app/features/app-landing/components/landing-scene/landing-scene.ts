import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  BAR,
  BB,
  CABLES,
  CALIPERS,
  CHAIN_PATH,
  CHAIN_PITCH,
  CLAMP,
  COG_R,
  COMPUTER,
  COMPUTER_SCREEN,
  CRANK_ARM,
  CRANK_LENGTH,
  DERAILLEUR,
  FRAME_PARTS,
  FRONT,
  GROUND_Y,
  HOOD,
  LEVERS,
  LOWER_PULLEY,
  PEDAL,
  REAR,
  RIM_INNER_R,
  RIM_OUTER_R,
  RING_R,
  ROTOR_R,
  SADDLE,
  SADDLE_RAILS,
  SEAT_COLLAR,
  SHIFT_CABLE,
  STEM,
  UPPER_PULLEY,
  VIEW_H,
  VIEW_W,
  WHEEL_R,
  spokes,
} from './bike-geometry';
import {
  BAR_DETAIL,
  BOLTS,
  CALIPER_DETAIL,
  COMPUTER_DETAIL,
  FRAME_SHADES,
  HOOD_DETAIL,
  LEVER_DETAILS,
  MEASURE,
  SADDLE_DETAIL,
  STEM_DETAILS,
  WHEEL_DETAILS,
} from './bike-details';
import { firInk, grassInk, hillInk, leafInk } from './landscape-ink';
import { LAND_LAYERS, LAND_ROAD, LAND_W, POST } from './landscape-lines';

/** Bildpunkte der Landschaft auf der Breite des Rads: legt fest, wie groß Hügel und Straße sind. */
export const LAND_PER_BIKE = 1165;
/** Zeichnungseinheiten je Bildpunkt der Landschaft. */
const LAND_SCALE = VIEW_W / LAND_PER_BIKE;
/** Breite einer Kachel in Zeichnungseinheiten. */
export const LAND_TILE = LAND_W * LAND_SCALE;

/** Je Ebene die Federstriche unter dem Umriss, einmal gerechnet für beide Hälften. */
const LAND_INK: Record<string, string> = Object.fromEntries(
  LAND_LAYERS.map(({ name, line, top, bottom }) => [
    name,
    name === 'far' ? hillInk(line) : name === 'wood' ? firInk(line) : leafInk(line, top - bottom),
  ]),
);
/** Ein Achtel Radumfang: so oft wiederholt sich die Schraffur unter der Straße. */
const ROAD_TICK = (2 * Math.PI * WHEEL_R) / 8;
const GRASS = grassInk(LAND_ROAD.line);

/**
 * Eine Hälfte der Bühne: Landschaft, Straße, Rad, Leitpfosten und Wortmarke, im Stil einer
 * technischen Zeichnung. Die Seite stempelt sie zweimal (`dark` und `paper`) und schneidet die
 * obere an der Trennlinie ab. Die dunkle Hälfte hat alles noch einmal als Foto, auf denselben
 * Umrissen: an der Trennlinie läuft jede Hügelkante als Linie weiter. Dort steht die Zeichnung nur,
 * bis die Bilder da sind, oder wenn sie ausbleiben. Die Komponente zeichnet nur; bewegt wird sie
 * von `Landingpage`, die die `data-*`-Elemente direkt ansteuert, ohne Change Detection pro
 * Scroll-Frame.
 */
@Component({
  selector: 'app-landing-scene',
  templateUrl: './landing-scene.html',
  styleUrl: './landing-scene.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '"skin-" + skin()' },
})
export class LandingScene {
  readonly skin = input.required<'dark' | 'paper'>();

  readonly view = `0 0 ${VIEW_W} ${VIEW_H}`;

  /** Drei Kacheln je Ebene: eine läuft links hinaus, zwei füllen auch breite Bildschirme. */
  readonly land = LAND_LAYERS.map(({ name, top, bottom, line }) => ({
    name,
    top,
    bottom,
    line,
    ink: LAND_INK[name],
    body: `${line}V${top - bottom}H0Z`,
    view: `0 0 ${3 * LAND_W} ${top - bottom}`,
    tiles: [0, LAND_W, 2 * LAND_W],
  }));
  readonly landUnit = `calc(var(--frame-w) / ${LAND_PER_BIKE})`;
  readonly road = {
    y: GROUND_Y,
    markingY: GROUND_Y - LAND_ROAD.marking * LAND_SCALE,
    above: LAND_ROAD.above,
    below: LAND_ROAD.below,
    verge: LAND_ROAD.line,
    grass: GRASS,
    vergeBody: `${LAND_ROAD.line}V${LAND_ROAD.above}H0Z`,
    vergeY: GROUND_Y - LAND_ROAD.above * LAND_SCALE,
    scale: LAND_SCALE,
    tile: LAND_TILE,
    tiles: [-LAND_TILE, 0, LAND_TILE],
    tick: ROAD_TICK,
    // unregelmäßig wie von Hand, geht je `tick` genau auf
    hatch: [13, 19, 15, 22, 14, 18, 24, 16, 20, 17, 21]
      .map((gap) => `1.8 ${((gap * (ROAD_TICK - 11 * 1.8)) / 199).toFixed(3)}`)
      .join(' '),
  };
  readonly post = { line: POST.line, view: `0 0 ${POST.width} ${POST.height}` };
  readonly posts = [0, 1, 2];

  readonly rear = REAR;
  readonly front = FRONT;
  readonly wheels = [REAR, FRONT].map((at, i) => ({
    at,
    spokes: spokes(at.x, at.y),
    ...WHEEL_DETAILS[i],
  }));
  readonly wheelR = WHEEL_R;
  readonly rimOuterR = RIM_OUTER_R;
  readonly rimInnerR = RIM_INNER_R;
  readonly rotorR = ROTOR_R;

  readonly frameParts = FRAME_PARTS.map((d, i) => ({ d, shade: FRAME_SHADES[i] }));
  readonly bolts = BOLTS;
  readonly measure = MEASURE;
  readonly saddle = SADDLE;
  readonly saddleDetail = SADDLE_DETAIL;
  readonly saddleRails = SADDLE_RAILS;
  readonly seatCollar = SEAT_COLLAR;
  readonly stem = STEM.map((d, i) => ({ d, detail: STEM_DETAILS[i] }));
  readonly bar = BAR;
  readonly barDetail = BAR_DETAIL;
  readonly hood = HOOD;
  readonly hoodDetail = HOOD_DETAIL;
  readonly clamp = CLAMP;
  readonly computer = COMPUTER;
  readonly computerDetail = COMPUTER_DETAIL;
  readonly computerScreen = COMPUTER_SCREEN;
  readonly levers = LEVERS.map((d, i) => ({ d, detail: LEVER_DETAILS[i] }));
  readonly cables = CABLES;
  readonly calipers = CALIPERS;
  readonly caliperDetail = CALIPER_DETAIL;

  readonly bb = BB;
  readonly ringR = RING_R;
  readonly crankArm = CRANK_ARM;
  readonly pedal = PEDAL;
  readonly crankEnd = BB.x + CRANK_LENGTH;
  readonly chainringBolts = [45, 135, 225, 315];
  readonly cogs = [68, 60, 52, COG_R, 38, 31, 25];
  readonly derailleur = DERAILLEUR;
  readonly shiftCable = SHIFT_CABLE;
  readonly pulleys = [UPPER_PULLEY, LOWER_PULLEY];

  readonly chain = CHAIN_PATH;
  readonly plates = `${CHAIN_PITCH * 0.72} ${CHAIN_PITCH * 0.28}`;
  readonly rollers = `0.01 ${CHAIN_PITCH - 0.01}`;
}
