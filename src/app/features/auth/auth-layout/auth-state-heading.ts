import { Directive, ElementRef, afterNextRender, inject } from '@angular/core';

@Directive({ selector: '[appAuthStateHeading]', host: { tabindex: '-1' } })
export class AuthStateHeading {
  constructor() {
    const heading = inject<ElementRef<HTMLElement>>(ElementRef);
    afterNextRender({ write: () => heading.nativeElement.focus() });
  }
}
