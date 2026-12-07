import { Component, computed, input, output } from '@angular/core';
import { RecruitlyButton } from '../recruitly-button';

export type PageStateKind = 'loading' | 'empty' | 'error';

@Component({
  selector: 'app-page-state',
  imports: [RecruitlyButton],
  template: `
    <div class="state" [class.error]="kind() === 'error'">
      <p class="title">{{ title() }}</p>
      @if (description()) { <p class="description">{{ description() }}</p> }
      @if (kind() !== 'loading' && actionLabel()) {
        <button type="button" recruitlyButton="secondary" (click)="actionRequested.emit()">
          {{ actionLabel() }}
        </button>
      }
      <ng-content select="[pageStateAction]" />
    </div>
    <span class="announcement" role="status" aria-atomic="true">{{ kind() !== 'error' ? message() : '' }}</span>
    <span class="announcement" role="alert" aria-atomic="true">{{ kind() === 'error' ? message() : '' }}</span>
  `,
  styleUrl: './page-state.css',
})
export class PageState {
  readonly kind = input.required<PageStateKind>();
  readonly title = input.required<string>();
  readonly description = input<string>();
  readonly actionLabel = input<string>();
  readonly actionRequested = output<void>();
  protected readonly message = computed(() => [this.title(), this.description()].filter(Boolean).join(' '));
}
