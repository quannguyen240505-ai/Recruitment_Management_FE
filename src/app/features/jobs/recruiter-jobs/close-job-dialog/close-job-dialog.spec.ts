import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CloseJobDialog } from './close-job-dialog';


describe('CloseJobDialog', () => {  let originalShowModal: PropertyDescriptor | undefined;
  let originalClose: PropertyDescriptor | undefined;
  beforeEach(async () => {
    originalShowModal = Object.getOwnPropertyDescriptor(
      HTMLDialogElement.prototype, 'showModal'
    );
    originalClose = Object.getOwnPropertyDescriptor(
      HTMLDialogElement.prototype, 'close'
    );    vi.stubGlobal('HTMLDialogElement', HTMLDialogElement);

    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      writable: true,
      value: function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
      }
    });

    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      writable: true,
      value: function (this: HTMLDialogElement) {
        this.removeAttribute('open');
      }
    });

    await TestBed.configureTestingModule({
      imports: [CloseJobDialog]
    }).compileComponents();
  });

  afterEach(() => {
    try {
      TestBed.resetTestingModule();
    } finally {
      if (originalShowModal) {
        Object.defineProperty(
          HTMLDialogElement.prototype,
          'showModal',
          originalShowModal
        );
      } else {
        Reflect.deleteProperty(
          HTMLDialogElement.prototype, 'showModal'
        );
      }
      if (originalClose) {
        Object.defineProperty(
          HTMLDialogElement.prototype,
          'close',
          originalClose
        );
      } else {
        Reflect.deleteProperty(
          HTMLDialogElement.prototype, 'close'
        );
      }

      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
  });

  function render(closing = false, error = '') {
    const fixture = TestBed.createComponent(CloseJobDialog);
    fixture.componentRef.setInput('jobTitle', 'QA Developer');
    fixture.componentRef.setInput('closing', closing);
    fixture.componentRef.setInput('closeError', error);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, root, component: fixture.componentInstance };
  }

  it('renders job title and labelled native dialog', () => {
    const { root } = render();

    const dialog = root.querySelector<HTMLDialogElement>('dialog')!;

    expect(dialog).not.toBeNull();
    expect(dialog.open).toBe(true);

    expect(dialog.getAttribute('aria-labelledby'))
      .toBe('close-modal-title');

    expect(dialog.getAttribute('aria-describedby'))
      .toBe('close-modal-description');

    expect(dialog.querySelector('strong')?.textContent)
      .toBe('QA Developer');

    expect(dialog.querySelector('#close-modal-title'))
      .not.toBeNull();
  });

  it('emits cancel and confirm through separate outputs', () => {
    const { root, component } = render();
    const cancel = vi.fn();
    const confirm = vi.fn();
    component.cancelRequested.subscribe(cancel);
    component.confirmRequested.subscribe(confirm);
    root.querySelector<HTMLButtonElement>('.close-cancel-button')!.click();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(confirm).not.toHaveBeenCalled();
    root.querySelector<HTMLButtonElement>('.close-confirm-button')!.click();
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('disables both actions during a pending close request', () => {
    const { root, component } = render(true);
    const cancel = vi.fn();
    const confirm = vi.fn();
    component.cancelRequested.subscribe(cancel);
    component.confirmRequested.subscribe(confirm);
    const cancelButton = root.querySelector<HTMLButtonElement>('.close-cancel-button')!;
    const confirmButton = root.querySelector<HTMLButtonElement>('.close-confirm-button')!;
    expect(cancelButton.disabled).toBe(true);
    expect(confirmButton.disabled).toBe(true);
    cancelButton.click();
    confirmButton.click();
    expect(cancel).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('shows API errors without triggering another request', () => {
    const { root } = render(false, 'QA request failed');
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('QA request failed');
    expect(root.querySelector<HTMLButtonElement>('.close-confirm-button')!.disabled).toBe(false);
  });
});
