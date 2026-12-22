/**
 * Hält die Seite hinter einem Blatt fest. `showModal()` sperrt zwar Klicks, aber nicht das Scrollen.
 * Gezählt, weil über einem Blatt ein zweites aufgehen kann (die KI-Rückfrage).
 */
let open = 0;

export function lockScroll(): void {
  if (open++ > 0) return;
  const root = document.documentElement;
  // Den Platz der Scrollleiste behalten, sonst springt die Seite beim Öffnen zur Seite.
  if (window.innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable';
  root.style.overflow = 'hidden';
}

export function unlockScroll(): void {
  if (--open > 0) return;
  open = 0;
  const root = document.documentElement;
  root.style.overflow = '';
  root.style.scrollbarGutter = '';
}
