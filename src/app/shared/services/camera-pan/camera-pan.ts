import {
  ComponentRef,
  createComponent,
  EnvironmentInjector,
  inject,
  Injectable,
  signal,
} from '@angular/core';
import { ChildrenOutletContexts, PRIMARY_OUTLET } from '@angular/router';
import { Workshop } from '../../components/workshop/workshop';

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

/**
 * Kameraschwenk zwischen Landing-Page und Anmeldung. Beide Bilder sind Wände eines Raums, die sich
 * an einer senkrechten Kante berühren, und die Kamera in der Mitte dreht sich von der einen zur
 * anderen.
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
   * ihre Wand ins Bild kommt. Solange bleibt die alte Seite davor, und zwar sie selbst und keine
   * Kopie: aus dem Outlet genommen behält sie Stile und Eingaben, bis der Schwenk vorbei ist.
   */
  async back(near: readonly NearPlane[], navigate: () => Promise<boolean>): Promise<void> {
    if (this.running()) return;
    const { outlet, route } = this.outlets.getContext(PRIMARY_OUTLET) ?? {};
    const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
    if (
      still ||
      !route ||
      !outlet?.isActivated ||
      typeof HTMLElement.prototype.animate !== 'function'
    ) {
      await navigate();
      return;
    }

    this.running.set(true);
    const root = document.documentElement;
    const wall = document.createElement('div');
    // Feste Maße: mit der Landing-Page kommt ihr Rollbalken, und das Bild soll nicht nachrücken.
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
    this.putInFront(wall);
    wall.scrollTop = scrolled;

    const arrived = new Promise<Wall | null>((done) => (this.welcome = done));
    let moved = false;
    try {
      moved = await navigate();
      if (!moved) return;
      window.scrollTo({ top: 0, behavior: 'instant' });
      const stage = await Promise.race([arrived, wait(LATEST_ARRIVAL).then(() => null)]);
      if (!stage) return;
      const turn = this.turn({ el: wall, near }, [0, 1], stage, [-1, 0]);
      await turn.done;
      turn.release();
    } finally {
      this.welcome = null;
      if (moved) page.destroy();
      else outlet.attach(page, route);
      wall.remove();
      this.running.set(false);
    }
  }

  /** Meldet die Landing-Page, wenn sie steht. Ohne Bühne (ruhige Fassung) wird hart umgeschaltet. */
  arrive(stage: HTMLElement | null, near: readonly NearPlane[] = []): void {
    this.welcome?.(stage && { el: stage, near });
    this.welcome = null;
  }

  /** Über der neuen Seite, aber unter Karte und Fußzeile der Anmeldung (login.css, app.css). */
  private putInFront(wall: HTMLElement): void {
    Object.assign(wall.style, { position: 'fixed', top: '0', left: '0', zIndex: '1' });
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
