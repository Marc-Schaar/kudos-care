import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraPan, isPlainClick } from './camera-pan';

@Component({ template: '<p class="login">Anmelden</p>' })
class LoginPage {}

@Component({ template: '<div class="stage"></div>' })
class LandingPage {}

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class Shell {}

describe('CameraPan', () => {
  let pan: CameraPan;
  let stage: HTMLElement;
  const walls = (): number => document.body.querySelectorAll('app-workshop').length;
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

  /** jsdom kennt weder Web Animations noch `decode()`. */
  function withPicture(decode: () => Promise<void>): void {
    const animate = () => ({ finished: wait(1200), cancel: () => undefined });
    Object.assign(HTMLElement.prototype, { animate });
    Object.assign(HTMLImageElement.prototype, { decode });
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'requestAnimationFrame'] });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: LandingPage },
          { path: 'login', component: LoginPage },
        ]),
      ],
    });
    pan = TestBed.inject(CameraPan);
    stage = document.createElement('div');
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
    delete (HTMLImageElement.prototype as Partial<HTMLImageElement>).decode;
  });

  it('wechselt ohne Web Animations direkt die Seite', async () => {
    const navigate = vi.fn(() => Promise.resolve(true));
    await pan.to(stage, [], navigate);
    expect(navigate).toHaveBeenCalledOnce();
    expect(walls()).toBe(0);
  });

  it('wechselt die Seite im Schwenk genau einmal und räumt danach auf', async () => {
    withPicture(() => Promise.resolve());
    const navigate = vi.fn(() => Promise.resolve(true));
    const done = pan.to(stage, [{ el: stage, shift: 6 }], navigate);
    void pan.to(stage, [], navigate);
    await vi.advanceTimersByTimeAsync(100);
    expect(walls()).toBe(1);
    expect(navigate).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2000);
    await done;
    expect(navigate).toHaveBeenCalledOnce();
    expect(walls()).toBe(0);
    expect(pan.running()).toBe(false);
  });

  it('wartet nicht auf ein Bild, das nicht kommt', async () => {
    withPicture(() => new Promise(() => undefined));
    const navigate = vi.fn(() => Promise.resolve(true));
    const done = pan.to(stage, [], navigate);
    await vi.advanceTimersByTimeAsync(600);
    await done;
    expect(navigate).toHaveBeenCalledOnce();
    expect(walls()).toBe(0);
  });

  describe('zurück und in die App', () => {
    /** Die Anmeldeseite steht im Outlet, wie in der App-Shell. */
    async function atLogin() {
      Object.assign(window, { matchMedia: () => ({ matches: false }), scrollTo: () => undefined });
      withPicture(() => Promise.resolve());
      const fixture = TestBed.createComponent(Shell);
      const router = TestBed.inject(Router);
      const go = async (url: string) => {
        const moved = await router.navigateByUrl(url);
        fixture.detectChanges();
        return moved;
      };
      await go('/login');
      const shell = fixture.nativeElement as HTMLElement;
      return { go, shell, stage: () => shell.querySelector<HTMLElement>('.stage') };
    }
    const turningAway = () =>
      document.querySelector<HTMLElement>('body > div[style*=fixed] .login');

    afterEach(() => {
      delete (window as Partial<Window>).matchMedia;
    });

    it('lässt die Anmeldung stehen, bis die Landing-Page fertig ist, und dreht sie dann weg', async () => {
      const { go, shell, stage } = await atLogin();
      const done = pan.back([], () => go('/'));
      expect(pan.returning).toBe(true);
      await vi.advanceTimersByTimeAsync(400);
      expect(stage()).not.toBeNull();
      expect(turningAway()).not.toBeNull();
      expect(shell.querySelector('.login')).toBeNull();

      pan.arrive(stage());
      await vi.advanceTimersByTimeAsync(1300);
      await done;
      expect(document.querySelector('.login')).toBeNull();
      expect(stage()!.style.transformOrigin).toBe('');
      expect(pan.running()).toBe(false);
      expect(pan.returning).toBe(false);
    });

    it('schaltet um, wenn sich die Landing-Page nicht meldet', async () => {
      const { go, stage } = await atLogin();
      const done = pan.back([], () => go('/'));
      await vi.advanceTimersByTimeAsync(1600);
      await done;
      expect(stage()).not.toBeNull();
      expect(document.querySelector('.login')).toBeNull();
    });

    it('stellt die Anmeldung zurück, wenn der Seitenwechsel scheitert', async () => {
      const { shell } = await atLogin();
      await pan.back([], () => Promise.resolve(false));
      expect(shell.querySelector('.login')).not.toBeNull();
      expect(turningAway()).toBeNull();
      expect(pan.running()).toBe(false);
    });

    it('lässt nach der Anmeldung nichts zurück, auch ohne Bühne auf der ersten Seite', async () => {
      const { go, stage } = await atLogin();
      const done = pan.intoApp(() => go('/'));
      await vi.advanceTimersByTimeAsync(100);
      expect(turningAway()).not.toBeNull();
      expect(pan.running()).toBe(true);
      await vi.advanceTimersByTimeAsync(2000);
      await done;
      expect(stage()).not.toBeNull();
      expect(document.querySelector('.login')).toBeNull();
      expect(pan.running()).toBe(false);
    });

    it('stellt die Anmeldung zurück, wenn die App nicht aufgeht', async () => {
      const { shell } = await atLogin();
      await pan.intoApp(() => Promise.resolve(false));
      expect(shell.querySelector('.login')).not.toBeNull();
      expect(turningAway()).toBeNull();
      expect(pan.running()).toBe(false);
    });
  });

  it('lässt Klicks für einen neuen Tab beim Browser', () => {
    expect(isPlainClick(new MouseEvent('click'))).toBe(true);
    expect(isPlainClick(new MouseEvent('click', { ctrlKey: true }))).toBe(false);
    expect(isPlainClick(new MouseEvent('click', { button: 1 }))).toBe(false);
  });
});
