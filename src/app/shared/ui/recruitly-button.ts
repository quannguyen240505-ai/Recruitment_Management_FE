import { Directive, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'text' | 'danger';
export type ButtonSize = 'md' | 'auth';

@Directive({
  selector: 'button[recruitlyButton], a[recruitlyButton]',
  host: {
    '[attr.data-ui-button]': 'variant()',
    '[attr.data-ui-button-size]': 'size()',
    '[attr.aria-busy]': "busy() ? 'true' : null",
  },
})
export class RecruitlyButton {
  readonly variant = input<ButtonVariant>('primary', { alias: 'recruitlyButton' });
  readonly size = input<ButtonSize>('md', { alias: 'buttonSize' });
  readonly busy = input(false);
}
