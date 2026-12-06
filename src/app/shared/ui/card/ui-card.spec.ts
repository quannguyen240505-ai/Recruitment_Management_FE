import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UiCard } from './ui-card';

@Component({
  imports: [UiCard],
  template: `
    <app-ui-card heading="Việc làm" variant="outlined">
      <p>Nội dung</p>
      <a cardActions href="/jobs/search">Xem việc làm</a>
    </app-ui-card>
  `,
})
class CardHost {}

describe('UiCard', () => {
  it('projects content and actions separately and preserves the native link', () => {
    const fixture = TestBed.createComponent(CardHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-ui-card.outlined h2')?.textContent).toBe('Việc làm');
    expect(root.querySelector('.card-content p')?.textContent).toBe('Nội dung');
    expect(root.querySelector('.card-actions a')?.getAttribute('href')).toBe('/jobs/search');
  });
});
