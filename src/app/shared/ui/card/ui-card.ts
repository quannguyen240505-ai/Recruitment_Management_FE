import { Component, input } from '@angular/core';

@Component({
  selector: 'app-ui-card',
  template: `
    @if (heading()) { <h2>{{ heading() }}</h2> }
    <div class="card-content"><ng-content /></div>
    <div class="card-actions"><ng-content select="[cardActions]" /></div>
  `,
  styleUrl: './ui-card.css',
  host: { '[class.outlined]': "variant() === 'outlined'" },
})
export class UiCard {
  readonly heading = input<string>();
  readonly variant = input<'default' | 'outlined'>('default');
}
