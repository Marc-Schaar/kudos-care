import {
  AfterViewInit,
  Component,
  ElementRef,
  input,
  OnDestroy,
  output,
  viewChild,
} from '@angular/core';
import { returnFocus } from '../../utils/return-focus';
import { lockScroll, unlockScroll } from './scroll-lock';
import { Icon } from '../icon/icon';

/**
 * Der eine Rahmen für alles, was über einer Seite aufgeht: auf dem Handy ein Blatt von
 * unten, ab Tablet-Breite mittig. Baut auf dem nativen `<dialog>` auf, damit Fokus-Falle,
 * Escape und das Sperren der Klicks dahinter nicht von Hand nachgebaut werden müssen.
 * Das Scrollen der Seite sperrt `lockScroll()`.
 *
 * Wer es einblendet, entscheidet per `@if`; geschlossen wird über `closed`.
 */
@Component({
  selector: 'app-bottom-sheet',
  imports: [Icon],
  templateUrl: './bottom-sheet.html',
  styleUrl: './bottom-sheet.css',
})
export class BottomSheet implements AfterViewInit, OnDestroy {
  title = input.required<string>();
  closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    returnFocus();
  }

  ngAfterViewInit() {
    this.dialog().nativeElement.showModal();
    lockScroll();
  }

  ngOnDestroy() {
    unlockScroll();
  }

  /** Ein Klick auf den Hintergrund trifft den Dialog selbst, nicht sein Innenleben. */
  onDialogClick(event: MouseEvent) {
    if (event.target === this.dialog().nativeElement) {
      this.closed.emit();
    }
  }

  onCancel(event: Event) {
    event.preventDefault();
    this.closed.emit();
  }
}
