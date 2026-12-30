import {
  ComponentRef,
  createComponent,
  EnvironmentInjector,
  inject,
  Injectable,
  signal,
} from '@angular/core';
import { ChildrenOutletContexts, PRIMARY_OUTLET } from '@angular/router';
import {
  PhotoPlace,
  stagePlace,
  Workshop,
  workshopPlace,
} from '../../components/workshop/workshop';

const DURATION = 1200;
const EASE = 'cubic-bezier(0.6, 0, 0.16, 1)';
/** Dann ist von der alten Seite nur noch ein Streifen am Rand übrig. */
const HAND_OVER = 0.66;
/** Länger wartet ein Klick nicht auf das Bild, dann geht es ohne Schwenk weiter. */
const PATIENCE = 500;
/** So lange darf die Landing-Page auf dem Rückweg brauchen, bis hart umgeschaltet wird. */
const LATEST_ARRIVAL = 1500;
/** Abstand der Kamera zu den Wänden, in Fensterbreiten. */
const DISTANCE = 1.15;

/** Das Foto der Anmeldung gibt die Bühne frei, wenn die Kamera fast da ist. */
const DISSOLVE: KeyframeAnimationOptions = { delay: 380, duration: 420, fill: 'forwards' };

/** Die alte Seite, aus dem Outlet genommen und vor die neue gestellt. */
interface Lifted {
  wall: HTMLElement;
  host: HTMLElement;
  /** Räumt sie weg, oder stellt sie zurück, wenn der Seitenwechsel gescheitert ist. */
  release: (moved: boolean) => void;
}

/** Was vor der Wand steht, zieht schneller vorbei. `shift` in Prozent der Fensterbreite. */
export interface NearPlane {
  el: HTMLElement;
  shift: number;
}

interface Wall {
  el: HTMLElement;
  near: readonly NearPlane[];
}

/** Winkel einer Wand am Anfang und am Ende: 0 steht vor der Kamera, −1 links, 1 rechts daneben. */
type Turn = readonly [from: number, to: number];

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const nextFrame = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => done()));

/** Neuer Tab, neues Fenster, mittlere Taste: der Link bleibt ein Link. */
export function isPlainClick(event: MouseEvent): boolean {
  return !(event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey);
}

/** Rückt ein Foto von `at` nach `to`. `origin` ist der Drehpunkt des Elements im Fenster. */
const moveTo = (at: PhotoPlace, to: PhotoPlace, origin = { x: 0, y: 0 }): string => {
  const zoom = to.scale / at.scale;
  const x = to.x - origin.x - (at.x - origin.x) * zoom;
  const y = to.y - origin.y - (at.y - origin.y) * zoom;
  return `translate(${x}px, ${y}px) scale(${zoom})`;
};

/**
 * Kameraschwenk zwischen Landing-Page und Anmeldung. Beide Bilder sind Wände eines Raums, die sich
 * an einer senkrechten Kante berühren, und die Kamera in der Mitte dreht sich von der einen zur
 * anderen. Nach der Anmeldung fährt sie im selben Raum weiter zur Bühne der ersten Seite (`intoApp`).
 */
@Injectable({ providedIn: 'root' })
export class CameraPan {
  private readonly injector = inject(EnvironmentInjector);
  private readonly outlets = inject(ChildrenOutletContexts);

  /** Läuft gerade ein Schwenk? Die Anmeldekarte kommt dann mit herein. */
  readonly running = signal(false);

  private room: ComponentRef<Workshop> | null = null;
  private loaded: Promise<boolean> | null = null;
  private welcome: ((stage: Wall | null) => void) | null = null;

  /** Dreht sich die Kamera gleich zur Landing-Page? Dann wartet der Schwenk auf `arrive()`. */
  get returning(): boolean {
    return this.welcome !== null;
  }

  /** Lädt das Bild vor, damit der Klick nicht darauf warten muss. */
  prepare(): Promise<boolean> {
    if (!this.loaded) {
      this.room = createComponent(Workshop, { environmentInjector: this.injector });
      this.room.changeDetectorRef.detectChanges();
      const image = (this.room.location.nativeElement as HTMLElement).querySelector('img');
      this.loaded = image?.decode
        ? image.decode().then(
            () => true,
            () => false,
          )
        : Promise.resolve(false);
    }
    return this.loaded;
  }

  /** Von der Landing-Page zur Anmeldung. Die Route wechselt, sobald die Bühne fast aus dem Bild ist. */
  async to(
    stage: HTMLElement,
    near: readonly NearPlane[],
    navigate: () => Promise<unknown>,
  ): Promise<void> {
    if (this.running()) return;
    this.running.set(true);
    const ready =
      typeof stage.animate === 'function' &&
      (await Promise.race([this.prepare(), wait(PATIENCE).then(() => false)]));
    const room = this.room;
    if (!ready || !room) {
      this.running.set(false);
      await navigate();
      return;
    }

    const wall = room.location.nativeElement as HTMLElement;
    this.putInFront(wall);
    try {
      const turn = this.turn({ el: stage, near }, [0, -1], { el: wall, near: [] }, [1, 0]);
      await wait(DURATION * HAND_OVER);
      await navigate();
      await turn.done;
      await nextFrame();
    } finally {
      room.destroy();
      wall.remove();
      this.room = this.loaded = null;
      this.running.set(false);
    }
  }

  /**
   * Von der Anmeldung zurück. Hier wechselt die Route zuerst: die Landing-Page muss stehen, bevor
   * ihre Wand ins Bild kommt. Solange bleibt die alte Seite davor.
   */
  async back(near: readonly NearPlane[], navigate: () => Promise<boolean>): Promise<void> {
    if (this.running()) return;
    const old = this.lift('1');
    if (!old) {
      await navigate();
      return;
    }

    this.running.set(true);
    const arrived = new Promise<Wall | null>((done) => (this.welcome = done));
    let moved = false;
    try {
      moved = await navigate();
      if (!moved) return;
      window.scrollTo({ top: 0, behavior: 'instant' });
      const stage = await Promise.race([arrived, wait(LATEST_ARRIVAL).then(() => null)]);
      if (!stage) return;
      const turn = this.turn({ el: old.wall, near }, [0, 1], stage, [-1, 0]);
      await turn.done;
      turn.release();
    } finally {
      this.welcome = null;
      old.release(moved);
      this.running.set(false);
    }
  }

  /**
   * Nach der Anmeldung in die App. Die Anmeldung bleibt stehen, bis die neue Seite da ist, dann
   * rücken Lampe und Wand an ihren Platz auf der Bühne. Ohne Bühne blendet sie nur aus.
   */
  async intoApp(navigate: () => Promise<boolean>): Promise<void> {
    // Über allem, auch über der Navigation, die mit der neuen Seite schon da ist.
    const old = this.running() ? null : this.lift('50');
    if (!old) {
      await navigate();
      return;
    }

    this.running.set(true);
    let moved = false;
    try {
      moved = await navigate();
      if (!moved) return;
      window.scrollTo({ top: 0, behavior: 'instant' });
      await nextFrame();
      await this.dolly(old);
    } finally {
      old.release(moved);
      this.running.set(false);
    }
  }

  private async dolly({ wall, host }: Lifted): Promise<void> {
    const room = host.querySelector<HTMLElement>('app-workshop');
    const photo = room?.querySelector('img');
    const planes = [...document.querySelectorAll<HTMLImageElement>('app-stage img')].filter(
      (img) => img.offsetWidth > 0,
    );
    const loaded = Promise.all(planes.map((img) => img.decode())).then(
      () => planes.length > 0,
      () => false,
    );
    const ready = await Promise.race([loaded, wait(PATIENCE).then(() => false)]);
    if (!room || !photo?.naturalWidth || !ready) {
      await wall.animate({ opacity: [1, 0] }, { duration: 240, fill: 'forwards' }).finished;
      return;
    }

    // Übrig bleibt das Foto: das Formular geht zuerst, der Grund dahinter gibt die neue Seite frei.
    const page = room.parentElement!;
    page.style.background = 'none';
    const gone: KeyframeAnimationOptions = { duration: 180, fill: 'forwards' };
    for (const el of page.children) if (el !== room) el.animate({ opacity: 0 }, gone);

    const timing: KeyframeAnimationOptions = { duration: DURATION, easing: EASE };
    const from = workshopPlace(photo);
    const moves = planes.map((img) => {
      img.style.transformOrigin = '0 0';
      const at = stagePlace(img);
      return img.animate({ transform: [moveTo(at, from, at), 'none'] }, timing);
    });
    // Das Foto fährt mit, sonst stünde die Lampe kurz doppelt da. Sein unterer Rand steigt wie ein
    // Vorhang bis zur Kante der Bühne: durchscheinend auf dem hellen Papier sähe es schmutzig aus.
    const edge = planes[0].closest('app-stage')!.getBoundingClientRect().bottom;
    const below = Math.max(0, wall.clientHeight - edge);
    wall.animate(
      { clipPath: ['inset(0)', `inset(0 0 ${below}px)`] },
      { ...timing, fill: 'forwards' },
    );
    room.style.transformOrigin = '0 0';
    room.animate(
      { transform: ['none', moveTo(from, stagePlace(planes[planes.length - 1]))] },
      { ...timing, fill: 'forwards' },
    );
    room.animate({ opacity: [1, 0] }, DISSOLVE);
    await Promise.all(moves.map((move) => move.finished));
  }

  /**
   * Nimmt die alte Seite aus dem Outlet und stellt sie vor die neue, und zwar sie selbst und keine
   * Kopie: so behält sie Stile und Eingaben, bis die Kamera fertig ist. `null`, wenn hier nichts
   * fahren soll oder kann.
   */
  private lift(layer: string): Lifted | null {
    const { outlet, route } = this.outlets.getContext(PRIMARY_OUTLET) ?? {};
    const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
    if (
      still ||
      !route ||
      !outlet?.isActivated ||
      typeof HTMLElement.prototype.animate !== 'function'
    ) {
      return null;
    }

    const root = document.documentElement;
    const wall = document.createElement('div');
    // Feste Maße: mit der neuen Seite kommt ihr Rollbalken, und das Bild soll nicht nachrücken.
    Object.assign(wall.style, {
      width: `${root.clientWidth}px`,
      height: `${root.clientHeight}px`,
      overflow: 'hidden',
    });
    wall.inert = true;
    const scrolled = window.scrollY;
    const page = outlet.detach();
    const host = page.location.nativeElement as HTMLElement;
    // Umgehängte Elemente fangen ihre CSS-Animation von vorn an.
    host.querySelector('.is-arriving')?.classList.remove('is-arriving');
    wall.append(host);
    this.putInFront(wall, layer);
    wall.scrollTop = scrolled;

    return {
      wall,
      host,
      release: (moved) => {
        if (moved) page.destroy();
        else outlet.attach(page, route);
        wall.remove();
      },
    };
  }

  /** Meldet die Landing-Page, wenn sie steht. Ohne Bühne (ruhige Fassung) wird hart umgeschaltet. */
  arrive(stage: HTMLElement | null, near: readonly NearPlane[] = []): void {
    this.welcome?.(stage && { el: stage, near });
    this.welcome = null;
  }

  /** Über der neuen Seite, aber unter Karte und Fußzeile der Anmeldung (login.css, app.css). */
  private putInFront(wall: HTMLElement, layer = '1'): void {
    Object.assign(wall.style, { position: 'fixed', top: '0', left: '0', zIndex: layer });
    document.body.append(wall);
  }

  private turn(
    from: Wall,
    fromTurn: Turn,
    to: Wall,
    toTurn: Turn,
  ): { done: Promise<unknown>; release: () => void } {
    const distance = innerWidth * DISTANCE;
    const corner = 2 * Math.atan(0.5 / DISTANCE);
    const facing = (side: number): string =>
      `perspective(${distance}px) translateZ(${distance}px) rotateY(${-side * corner}rad) translateZ(${-distance}px)`;
    const timing: KeyframeAnimationOptions = { duration: DURATION, easing: EASE, fill: 'both' };
    // Beide Wände drehen sich um denselben Punkt, auch wenn die Bühne niedriger ist als das Fenster.
    const middle = document.documentElement.clientHeight / 2;

    const pan = ({ el, near }: Wall, turn: Turn): Animation[] => {
      el.style.transformOrigin = `50% ${middle - el.getBoundingClientRect().top}px`;
      return [
        el.animate({ transform: turn.map(facing) }, timing),
        ...near.map((plane) => {
          const shift = (side: number): string => `${(side * plane.shift * innerWidth) / 100}px`;
          return plane.el.animate({ translate: turn.map(shift) }, timing);
        }),
      ];
    };
    const arriving = pan(to, toTurn);
    const moves = [...pan(from, fromTurn), ...arriving];
    return {
      done: arriving[0].finished,
      release: () => {
        for (const move of moves) move.cancel();
        to.el.style.transformOrigin = '';
      },
    };
  }
}
