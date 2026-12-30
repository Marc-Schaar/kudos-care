import { effect, inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { Seo } from '../seo/seo';

const APP = 'Kudos Care';

/**
 * Der Titel im Browser-Tab: „Fahrten – Kudos Care“. Den Seitennamen nennt die Route (`title`),
 * Seiten mit einem eigenen Namen (Rad, Fahrt) setzen ihn nach dem Laden über `pageTitle()`.
 */
@Injectable({ providedIn: 'root' })
export class PageTitle extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly seo = inject(Seo);
  private path: string | null = null;

  override updateTitle(snapshot: RouterStateSnapshot): void {
    // Ein Filter in der Adresse ist kein Seitenwechsel: der geladene Name bleibt stehen.
    const path = snapshot.url.split(/[?#]/)[0];
    if (path === this.path) return;
    this.path = path;
    const ownTitle = this.seo.apply(path);
    if (ownTitle) this.title.setTitle(ownTitle);
    else this.set(this.buildTitle(snapshot));
  }

  set(name: string | undefined): void {
    this.title.setTitle(name ? `${name} – ${APP}` : APP);
  }
}

/** Setzt den Namen in den Tab, sobald er da ist: „Grizl, Werkstatt“. Nur im Injection-Kontext. */
export function pageTitle(name: () => string | null | undefined, place?: string): void {
  const title = inject(PageTitle);
  effect(() => {
    const loaded = name();
    if (loaded) title.set(place ? `${loaded}, ${place}` : loaded);
  });
}
