import { Component, input } from '@angular/core';

@Component({
  selector: 'app-table-frame',
  template: `
    <div class="table-frame" [class.scrollable]="overflow() === 'scroll'" role="region"
      [attr.aria-label]="label()" [attr.aria-busy]="busy() ? 'true' : null"
      [attr.tabindex]="overflow() === 'scroll' ? 0 : null">
      <ng-content select="table" />
    </div>
  `,
  styleUrl: './table-frame.css',
})
export class TableFrame {
  readonly label = input.required<string>();
  readonly busy = input(false);
  readonly overflow = input<'scroll' | 'none'>('scroll');
}
