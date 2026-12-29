import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { LoadError, loadFailure } from './load-error';

function render(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(LoadError);
  fixture.componentRef.setInput('title', 'Die Fahrten ließen sich nicht laden.');
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('LoadError', () => {
  it('sagt, was fehlt, und versucht es auf Knopfdruck nochmal', () => {
    const { fixture, el } = render();
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Die Fahrten ließen sich');
    el.querySelector('button')!.click();
    expect(retry).toHaveBeenCalledOnce();
  });

  it('sperrt den Knopf, solange geladen wird', () => {
    const button = render({ busy: true }).el.querySelector('button')!;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Lädt …');
  });

  it('bietet bei etwas, das es nicht gibt, kein Nochmal an', () => {
    expect(render({ failure: 'missing' }).el.querySelector('button')).toBeNull();
  });

  it('erkennt am Status, ob es das Gesuchte nicht gibt', () => {
    expect(loadFailure(new HttpErrorResponse({ status: 404 }))).toBe('missing');
    expect(loadFailure(new HttpErrorResponse({ status: 500 }))).toBe('error');
    expect(loadFailure(new HttpErrorResponse({ status: 0 }))).toBe('error');
  });
});
