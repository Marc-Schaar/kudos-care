import { DestroyRef, inject } from '@angular/core';

/**
 * Gibt den Fokus zurück an den Knopf, der diese Ebene geöffnet hat, sobald sie weg ist. Der Browser
 * macht das bei `<dialog>` nur mit `close()`, unsere verschwinden aber per `@if`; wer mit der
 * Tastatur kommt, stünde danach wieder am Anfang der Seite. Im Konstruktor aufrufen.
 */
export function returnFocus(): void {
  const opener = document.activeElement;
  inject(DestroyRef).onDestroy(() => {
    const free = !document.activeElement || document.activeElement === document.body;
    if (free && opener instanceof HTMLElement && opener.isConnected) {
      opener.focus({ preventScroll: true });
    }
  });
}
