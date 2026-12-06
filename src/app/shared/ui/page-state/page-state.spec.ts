import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PageState, PageStateKind } from './page-state';

@Component({
  imports: [PageState],
  template: `
    <app-page-state [kind]="state()" [title]="state() === 'error' ? 'Lỗi tải' : 'Chưa có dữ liệu'"
      description="Danh sách tin" actionLabel="Thử lại" (actionRequested)="attempts = attempts + 1">
      <a pageStateAction href="/jobs/search">Tìm việc</a>
    </app-page-state>
  `,
})
class StateHost {
  readonly state = signal<PageStateKind>('loading');
  attempts = 0;
}

describe('PageState', () => {
  it('updates persistent live regions and supports retry and an independent CTA slot', () => {
    const fixture = TestBed.createComponent(StateHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const status = root.querySelector('[role=status]')!;
    const alert = root.querySelector('[role=alert]')!;
    expect(status.textContent).toContain('Danh sách tin');
    expect(root.querySelector('button')).toBeNull();

    fixture.componentInstance.state.set('error');
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')).toBe(alert);
    expect(alert.textContent).toContain('Lỗi tải');
    expect(status.textContent?.trim()).toBe('');
    root.querySelector<HTMLButtonElement>('button')!.click();
    expect(fixture.componentInstance.attempts).toBe(1);

    fixture.componentInstance.state.set('empty');
    fixture.detectChanges();
    expect(root.querySelector('[role=status]')).toBe(status);
    expect(status.textContent).toContain('Chưa có dữ liệu');
    expect(root.querySelector('a')?.getAttribute('href')).toBe('/jobs/search');
  });
});
