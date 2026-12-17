import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TableFrame } from './table-frame';

@Component({
  imports: [TableFrame],
  template: `
    <app-table-frame label="Danh sách tin" [busy]="busy()" [overflow]="overflow()">
      <table>
        <caption>Tin đang tuyển</caption>
        <thead><tr><th scope="col">Công việc</th></tr></thead>
        <tbody><tr><td>Angular Developer</td></tr></tbody>
      </table>
    </app-table-frame>
  `,
})
class FrameHost {
  readonly busy = signal(true);
  readonly overflow = signal<'scroll' | 'none'>('scroll');
}

describe('TableFrame', () => {
  it('preserves table semantics and provides a named focusable scroll region', () => {
    const fixture = TestBed.createComponent(FrameHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const region = root.querySelector<HTMLElement>('[role=region]')!;
    expect(region.getAttribute('aria-label')).toBe('Danh sách tin');
    expect(region.getAttribute('aria-busy')).toBe('true');
    expect(region.tabIndex).toBe(0);
    expect(region.querySelector('table caption')?.textContent).toBe('Tin đang tuyển');
    expect(region.querySelector('th')?.scope).toBe('col');

    fixture.componentInstance.overflow.set('none');
    fixture.componentInstance.busy.set(false);
    fixture.detectChanges();
    expect(region.hasAttribute('tabindex')).toBe(false);
    expect(region.hasAttribute('aria-busy')).toBe(false);
    expect(region.classList.contains('scrollable')).toBe(false);
  });
});
