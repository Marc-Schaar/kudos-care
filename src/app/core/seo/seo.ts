import { DOCUMENT, inject, Injectable } from '@angular/core';
import { Meta } from '@angular/platform-browser';

/** Die öffentliche Adresse; dieselbe steht in `index.html` und `public/sitemap.xml`. */
export const SITE_URL = 'https://kudoscare.marc-schaar.com';

const DEFAULT_DESCRIPTION = $localize`Kudos Care rechnet das Wetter jeder Fahrt mit und sagt dir, wann Kette, Reifen und Bremsbeläge verschlissen sind. Mit oder ohne Strava.`;

interface SeoPage {
  /** Ganzer Tab-Titel, wenn „Seitenname – Kudos Care“ nicht reicht. */
  title?: string;
  description: string;
}

/** Nur diese Seiten dürfen in Suchmaschinen. Alles andere liegt hinter dem Login. */
const PUBLIC_PAGES: Record<string, SeoPage> = {
  '/': {
    title: $localize`Kudos Care – Wissen, wann dein Fahrrad Wartung braucht`,
    description: DEFAULT_DESCRIPTION,
  },
  '/impressum': { description: $localize`Impressum von Kudos Care.` },
  '/datenschutz': {
    description: $localize`Welche Daten Kudos Care verarbeitet, wozu, und wie du sie exportierst oder löschst.`,
  },
};

/** Hält Beschreibung, Canonical und `robots` passend zur Seite. */
@Injectable({ providedIn: 'root' })
export class Seo {
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  /** Was `index.html` für die ganze Seite vorgibt (vor dem Launch `noindex`). */
  private readonly siteRobots = this.meta.getTag('name="robots"')?.content ?? null;

  /** Gibt den eigenen Tab-Titel der Seite zurück, falls sie einen hat. */
  apply(path: string): string | undefined {
    const page = PUBLIC_PAGES[path];
    const description = page?.description ?? DEFAULT_DESCRIPTION;

    this.meta.updateTag({ name: 'description', content: description });
    this.setRobots(page ? this.siteRobots : 'noindex, nofollow');
    this.setCanonical(page ? SITE_URL + path : null);
    return page?.title;
  }

  private setRobots(content: string | null): void {
    if (content) this.meta.updateTag({ name: 'robots', content });
    else this.meta.removeTag('name="robots"');
  }

  private setCanonical(url: string | null): void {
    let link = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!url) {
      link?.remove();
      return;
    }
    if (!link) {
      link = this.document.createElement('link');
      link.rel = 'canonical';
      this.document.head.appendChild(link);
    }
    link.href = url;
  }
}
