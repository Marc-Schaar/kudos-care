import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmAction } from './confirm-action';

describe('ConfirmAction', () => {
  it('fragt erst nach und meldet sich nur nach der Bestätigung', () => {
    const fixture = TestBed.createComponent(ConfirmAction);
    fixture.componentRef.setInput('label', 'Rad löschen');
    const confirmed = vi.fn();
    fixture.componentInstance.confirmed.subscribe(confirmed);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const press = (text: string): void => {
      [...host.querySelectorAll('button')].find((b) => b.textContent!.trim() === text)!.click();
      fixture.detectChanges();
    };

    press('Rad löschen');
    expect(confirmed).not.toHaveBeenCalled();
    press('Abbrechen');
    press('Rad löschen');
    press('Endgültig löschen');
    expect(confirmed).toHaveBeenCalledOnce();
  });
});
