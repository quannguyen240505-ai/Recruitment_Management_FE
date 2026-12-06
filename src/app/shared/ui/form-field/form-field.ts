import { Component, ViewEncapsulation, computed, input } from '@angular/core';

@Component({
  selector: 'app-form-field',
  exportAs: 'recruitlyField',
  template: `
    <label class="field-label" [for]="controlId()">
      {{ label() }}
      @if (required()) { <span class="field-required" aria-hidden="true">*</span> }
    </label>
    <div class="field-control"><ng-content /></div>
    @if (hint()) { <p class="field-hint" [id]="hintId()">{{ hint() }}</p> }
    @if (error()) { <p class="field-error" [id]="errorId()">{{ error() }}</p> }
  `,
  styleUrl: './form-field.css',
  // Scope the stylesheet by the element selector so it also styles projected controls.
  encapsulation: ViewEncapsulation.None,
})
export class FormField {
  readonly controlId = input.required<string>();
  readonly label = input.required<string>();
  readonly required = input(false);
  readonly hint = input<string | null>(null);
  readonly error = input<string | null>(null);
  readonly hintId = computed(() => this.controlId() + '-hint');
  readonly errorId = computed(() => this.controlId() + '-error');
  readonly invalid = computed(() => Boolean(this.error()));
  readonly describedBy = computed(() => [
    this.hint() ? this.hintId() : '',
    this.error() ? this.errorId() : '',
  ].filter(Boolean).join(' ') || null);
}
