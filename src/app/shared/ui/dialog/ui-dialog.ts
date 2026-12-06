import { DOCUMENT } from '@angular/common';
import {
  Component, DestroyRef, ElementRef, afterRenderEffect, inject, input, output, untracked, viewChild,
} from '@angular/core';
import { RecruitlyButton } from '../recruitly-button';

export type DialogDismissReason = 'escape' | 'cancel' | 'close';

const FOCUSABLE = [
  'a[href]', 'button', 'input:not([type="hidden"])', 'select', 'textarea',
  '[tabindex]', '[contenteditable="true"]', 'summary',
].join(',');

@Component({
  selector: 'app-ui-dialog',
  imports: [RecruitlyButton],
  templateUrl: './ui-dialog.html',
  styleUrl: './ui-dialog.css',
})
export class UiDialog {
  readonly dialogId = input.required<string>();
  readonly open = input(false);
  readonly title = input.required<string>();
  readonly description = input<string>();
  readonly busy = input(false);
  readonly closeOnEscape = input(true);
  readonly allowDismissWhileBusy = input(false);
  readonly initialFocus = input<HTMLElement>();
  readonly restoreFocusTo = input<HTMLElement>();
  readonly dismissRequested = output<DialogDismissReason>();

  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private readonly document = inject(DOCUMENT);
  private opener: HTMLElement | null = null;

  constructor() {
    afterRenderEffect({ write: () => {
      const dialog = this.dialog()?.nativeElement;
      const shouldOpen = this.open();
      if (!dialog) return;
      untracked(() => {
        if (shouldOpen && !dialog.open) this.show(dialog);
        if (!shouldOpen && dialog.open) this.close(dialog);
      });
    }});

    inject(DestroyRef).onDestroy(() => {
      const dialog = this.dialog()?.nativeElement;
      if (dialog?.open) this.close(dialog);
    });
  }

  requestDismiss(reason: DialogDismissReason): void {
    if (!this.open() || (this.busy() && !this.allowDismissWhileBusy())) return;
    if (reason === 'escape' && !this.closeOnEscape()) return;
    this.dismissRequested.emit(reason);
  }

  protected onCancel(event: Event): void {
    event.preventDefault();
    this.requestDismiss('escape');
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.requestDismiss('escape');
      return;
    }
    if (event.key !== 'Tab') return;
    const dialog = this.dialog()?.nativeElement;
    if (!dialog) return;
    const controls = this.controls(dialog);
    const active = this.document.activeElement;
    const first = controls[0];
    const last = controls.at(-1);

    if (!first || !controls.includes(active as HTMLElement)
      || (event.shiftKey ? active === first : active === last)) {
      event.preventDefault();
      ((event.shiftKey ? last : first) ?? this.heading(dialog)).focus();
    }
  }

  private show(dialog: HTMLDialogElement): void {
    const active = this.document.activeElement;
    this.opener = active instanceof HTMLElement ? active : null;
    dialog.showModal();
    const initial = this.initialFocus();
    const controls = this.controls(dialog);
    const target = initial && dialog.contains(initial) && this.canFocus(initial)
      ? initial : controls[0] ?? this.heading(dialog);
    target.focus();
  }

  private close(dialog: HTMLDialogElement): void {
    dialog.close();
    const main = dialog.closest('main') ?? this.document.querySelector('main');
    const target = [this.opener, this.restoreFocusTo(), main?.querySelector<HTMLElement>('h1'), main]
      .find(element => !!element && this.canFocus(element));
    this.opener = null;
    if (!target) return;

    if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1');
      target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
    }
    target.focus({ preventScroll: true });
  }

  private heading(dialog: HTMLDialogElement): HTMLElement {
    return dialog.querySelector<HTMLElement>('h2')!;
  }

  private controls(dialog: HTMLDialogElement): HTMLElement[] {
    return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter(element => element.tabIndex >= 0 && this.canFocus(element));
  }

  private canFocus(element: HTMLElement): boolean {
    return element.isConnected && !element.matches(':disabled')
      && !element.closest('[inert], [hidden]') && element.getClientRects().length > 0
      && this.document.defaultView?.getComputedStyle(element).visibility === 'visible';
  }
}
