import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UiDialog, DialogDismissReason } from './ui-dialog';

@Component({
  imports: [UiDialog],
  template: `
    <main>
      <h1>Danh sách tin</h1>
      @if (showOpener()) { <button id="opener" (click)="open.set(true)">Mở</button> }
      <button #fallback id="fallback">Tin kế tiếp</button>
      <app-ui-dialog #dialog dialogId="test-dialog" title="Xác nhận" description="Kiểm tra trước khi lưu"
        [open]="open()" [busy]="busy()" [allowDismissWhileBusy]="allowBusy()"
        [closeOnEscape]="escape()" [initialFocus]="cancel" [restoreFocusTo]="fallback"
        (dismissRequested)="dismiss($event)">
        <input id="note" aria-label="Ghi chú" />
        <div dialogFooter>
          <button #cancel id="cancel" (click)="dialog.requestDismiss('cancel')">Hủy</button>
          <button id="confirm" type="button">Lưu</button>
        </div>
      </app-ui-dialog>
    </main>
  `,
})
class DialogHost {
  readonly open = signal(false);
  readonly showOpener = signal(true);
  readonly busy = signal(false);
  readonly allowBusy = signal(false);
  readonly escape = signal(true);
  readonly dismissals: DialogDismissReason[] = [];

  dismiss(reason: DialogDismissReason): void {
    this.dismissals.push(reason);
    this.open.set(false);
  }
}

describe('UiDialog', () => {
  function setup() {
    // jsdom lacks the native modal top layer and layout. Browser QA exercises both.
    vi.spyOn(HTMLElement.prototype, 'getClientRects')
      .mockReturnValue({ length: 1 } as DOMRectList);
    const fixture = TestBed.createComponent(DialogHost);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const dialog = root.querySelector('dialog')!;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
    const opener = root.querySelector<HTMLButtonElement>('#opener')!;
    opener.focus();
    opener.click();
    fixture.detectChanges();

    return { fixture, host, root, opener, dialog };
  }

  afterEach(() => vi.restoreAllMocks());

  it('labels the modal, focuses the consumer target and traps Tab in both directions', () => {
    const { dialog, root } = setup();
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('aria-labelledby')).toBe('test-dialog-title');
    expect(dialog.getAttribute('aria-describedby')).toBe('test-dialog-description');
    expect(document.activeElement?.id).toBe('cancel');

    root.querySelector<HTMLButtonElement>('#confirm')!.focus();
    const forward = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(forward);
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Đóng hộp thoại');

    const backward = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(backward);
    expect(backward.defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('confirm');
  });

  it('respects busy and Escape policy and restores focus when closing', () => {
    const { dialog, fixture, host, opener, root } = setup();
    host.busy.set(true);
    fixture.detectChanges();
    expect(dialog.getAttribute('aria-busy')).toBe('true');
    expect(root.querySelector<HTMLButtonElement>('.close')?.disabled).toBe(true);
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    root.querySelector<HTMLButtonElement>('#cancel')!.click();
    expect(host.dismissals).toEqual([]);

    host.allowBusy.set(true);
    host.escape.set(false);
    fixture.detectChanges();
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(host.dismissals).toEqual([]);
    host.escape.set(true);
    fixture.detectChanges();
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    fixture.detectChanges();
    expect(cancel.defaultPrevented).toBe(true);
    expect(host.dismissals).toEqual(['escape']);
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('uses the configured fallback when the original trigger has disappeared', () => {
    const { fixture, host, root, opener } = setup();
    host.showOpener.set(false);
    host.open.set(false);
    fixture.detectChanges();
    expect(opener.isConnected).toBe(false);
    expect(document.activeElement).toBe(root.querySelector('#fallback'));
  });
});
