import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

const DURATION = 420;
const EASE = 'cubic-bezier(0.3, 0, 0.1, 1)';
const FADE = 260;
const PUSH = 520;
/** Abstand zwischen zwei Karten, die sich verdrängen, in Pixeln. */
const GAP = 48;
/** So kurz nach der alten Karte gilt eine neue als deren Fortsetzung, nicht als neuer Besuch. */
const HAND_OVER = 500;

/**
 * Die Anmeldekarte wächst und schrumpft weich, wenn ihr Inhalt wechselt, und das Neue blendet ein.
 * Anmelden, Konto anlegen und „Passwort vergessen“ sind eigene Routen, also jedes Mal eine neue
 * Karte: sie übernimmt die Höhe, die ihre Vorgängerin zuletzt hatte.
 *
 * Karten mit einem Platz (`appSmoothHeight="0"`, `"1"`) liegen nebeneinander: die neue schiebt die
 * alte zur Seite. Ihre Seiten müssen dasselbe Stylesheet (login.css) benutzen, siehe `adopt()`.
 */
@Directive({ selector: '[appSmoothHeight]' })
export class SmoothHeight {
  private static left: {
    height: number;
    at: number;
    place: number | '';
    card: HTMLElement;
  } | null = null;

  /** Platz in der Reihe, von links gezählt. Leer: nur die Höhe wechselt. */
  readonly place = input<number | ''>('', { alias: 'appSmoothHeight' });

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** Die Höhe, die gerade zu sehen ist. Ändert sie das Fenster, folgt die Karte ohne Bewegung. */
  private shown = 0;
  private running: Animation | null = null;

  constructor() {
    const resized = globalThis.ResizeObserver && new ResizeObserver(() => this.measure());
    const changed = new MutationObserver((records) =>
      this.change(
        this.running ? this.el.offsetHeight : this.shown,
        records.flatMap((record) => [...record.addedNodes]),
      ),
    );

    afterNextRender(() => {
      if (!resized || typeof this.el.animate !== 'function') return;
      const before = SmoothHeight.left;
      if (before && performance.now() - before.at < HAND_OVER) {
        // Die Kopfzeile steht auf jeder Karte und bleibt darum einfach stehen.
        const place = this.place();
        if (place !== '' && before.place !== '' && place !== before.place) {
          this.push(before.card, place > before.place ? 1 : -1);
        } else {
          this.change(before.height, [...this.el.children].slice(1));
        }
      }
      this.measure();
      resized.observe(this.el);
      changed.observe(this.el, { childList: true, subtree: true, characterData: true });
    });

    inject(DestroyRef).onDestroy(() => {
      resized?.disconnect();
      changed.disconnect();
      SmoothHeight.left = this.shown
        ? {
            height: this.shown,
            at: performance.now(),
            place: this.place(),
            card: this.el.cloneNode(true) as HTMLElement,
          }
        : null;
    });
  }

  private measure(): void {
    // Aus dem Dokument genommen misst sie 0, das ist keine Höhe zum Weitergeben.
    this.shown = this.el.offsetHeight || this.shown;
  }

  /** `side` 1: die neue Karte kommt von rechts und schiebt die alte nach links. */
  private push(old: HTMLElement, side: 1 | -1): void {
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    old.classList.remove('is-arriving');
    this.adopt(old);
    old.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    old.inert = true;
    // Zählt so nicht zur Höhe der Seite, die Ausrichtung im Raster gilt trotzdem.
    old.style.position = 'absolute';
    this.el.before(old);

    const way = side * (this.el.offsetWidth + GAP);
    const timing = { duration: PUSH, easing: EASE };
    this.el.animate({ translate: [`${way}px`, '0px'], opacity: [0, 1] }, timing);
    old.animate(
      { translate: ['0px', `${-way}px`], opacity: [1, 0] },
      { ...timing, fill: 'forwards' },
    ).onfinish = () => old.remove();
  }

  /**
   * Mit ihrer Seite hat Angular auch die Stile der alten Karte entfernt. Sie bekommt darum die
   * Kennung (`_ngcontent-…`) der neuen, deren Stylesheet dasselbe ist.
   */
  private adopt(old: HTMLElement): void {
    const scope = (el: HTMLElement) =>
      el.getAttributeNames().find((name) => name.startsWith('_ngcontent'));
    const from = scope(old);
    const to = scope(this.el);
    if (!from || !to || from === to) return;
    for (const el of [old, ...old.querySelectorAll(`[${from}]`)]) {
      el.removeAttribute(from);
      el.setAttribute(to, '');
    }
  }

  private change(from: number, added: Node[]): void {
    this.settle();
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    for (const node of added) {
      // Nicht ab null: das Alte ist schon weg, die Karte stünde sonst einen Moment leer da.
      if (node instanceof HTMLElement) node.animate({ opacity: [0.3, 1] }, FADE);
    }
    const to = this.el.offsetHeight;
    if (Math.abs(to - from) < 1) return;

    // Nur senkrecht abschneiden: Fokusrahmen dürfen seitlich überstehen.
    this.el.style.overflowY = 'clip';
    const move = this.el.animate(
      { height: [`${from}px`, `${to}px`] },
      { duration: DURATION, easing: EASE },
    );
    this.running = move;
    move.onfinish = () => this.settle();
  }

  private settle(): void {
    this.running?.cancel();
    this.running = null;
    this.el.style.overflowY = '';
  }
}
