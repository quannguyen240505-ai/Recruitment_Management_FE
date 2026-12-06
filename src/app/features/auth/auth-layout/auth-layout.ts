import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-auth-layout',
  imports: [RouterLink],
  template: `
    <div class="stage" [class.embedded]="embedded()" lang="vi">
      <img class="decoration blue" src="auth-figma/orb-blue.svg" width="300" height="300" alt="" />
      <img class="decoration violet" src="auth-figma/orb-violet.svg" width="220" height="220" alt="" />
      @if (!embedded()) {
        <header class="masthead">
          <a class="brand" routerLink="/" aria-label="Recruitly – Trang chủ">
            <span class="mark" aria-hidden="true">
              <img src="auth-figma/brand-tile.svg" width="36" height="36" alt="" />
              <span>R</span>
            </span>
            <span><strong>Recruitly</strong><small lang="en">Recruitment Platform</small></span>
          </a>
          <small class="copyright">© 2026 Recruitly</small>
        </header>
      }
      <ng-content />
    </div>
  `,
  styleUrl: './auth-layout.css',
})
export class AuthLayout {
  readonly embedded = input(false);
}
