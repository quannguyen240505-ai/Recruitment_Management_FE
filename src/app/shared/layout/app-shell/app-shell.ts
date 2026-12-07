import { Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { Auth } from '../../../core/services/auth';
import { createNavigationModel } from '../../navigation/navigation';
import { SharedFooter } from '../shared-footer/shared-footer';
import { SharedHeader } from '../shared-header/shared-header';

@Component({
  selector: 'app-shell',
  imports: [SharedHeader, SharedFooter],
  template: `
    <a class="skip-link" href="#recruitly-content" (click)="skipToContent($event)">Đến nội dung chính</a>
    <app-shared-header [model]="navigation()" [logoutPending]="logoutPending()" (logoutRequested)="logout()" />
    <div #content class="content" id="recruitly-content" tabindex="-1"><ng-content /></div>
    <ng-content select="[appShellFooter]"><app-shared-footer /></ng-content>
  `,
  styleUrl: './app-shell.css',
})
export class AppShell {
  /** Supply /login when adopting the shell on a protected page. */
  readonly logoutTarget = input<string | null>(null);
  protected readonly logoutPending = signal(false);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly header = viewChild(SharedHeader);
  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');
  private readonly completedNavigation = this.router.events.pipe(
    filter(event => event instanceof NavigationEnd),
  );
  private readonly url = toSignal(this.completedNavigation.pipe(map(event => event.urlAfterRedirects)),
    { initialValue: this.router.url });
  protected readonly navigation = computed(() => {
    const signedIn = this.auth.isAuthenticated();
    const role = signedIn ? this.auth.currentRole() : null;
    return createNavigationModel(this.router, this.url(), signedIn, role);
  });

  constructor() {
    this.completedNavigation.pipe(takeUntilDestroyed()).subscribe(() => this.header()?.closeMenus());
  }

  protected skipToContent(event: MouseEvent): void {
    event.preventDefault();
    const target = this.content().nativeElement;
    target.focus();
    target.scrollIntoView?.({ block: 'start' });
  }

  protected async logout(): Promise<void> {
    if (this.logoutPending() || !this.auth.isAuthenticated()) return;

    this.logoutPending.set(true);
    try {
      const target = this.logoutTarget();
      if (target && target !== '/') {
        if (await this.router.navigateByUrl(target)) this.auth.logout();
        return;
      }

      this.header()?.focusBrand();
      this.header()?.closeMenus();
      this.auth.logout();
      if (target === '/') await this.router.navigate(['/']);
    } finally {
      this.logoutPending.set(false);
    }
  }
}
