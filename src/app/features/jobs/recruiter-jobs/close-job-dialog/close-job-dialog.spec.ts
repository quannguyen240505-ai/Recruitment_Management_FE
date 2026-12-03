import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CloseJobDialog } from './close-job-dialog';

describe('CloseJobDialog', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [CloseJobDialog] }).compileComponents();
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

  it('renders job title and labelled dialog', () => {
    const { root } = render();
    const dialog = root.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.querySelector('strong')?.textContent).toBe('QA Developer');
    expect(dialog.querySelector('#close-modal-title')).not.toBeNull();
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
