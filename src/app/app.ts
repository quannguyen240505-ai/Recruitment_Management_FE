import { Component, ElementRef, Injector, afterNextRender, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  private readonly router = inject(Router);
  private readonly root = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private pagePath = this.router.navigated ? this.pathOf(this.router.url) : undefined;

  constructor() {
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      takeUntilDestroyed(),
    ).subscribe(event => {
      const nextPath = this.pathOf(event.urlAfterRedirects);
      const changedPage = this.pagePath !== undefined && nextPath !== this.pagePath;
      this.pagePath = nextPath;
      if (!changedPage) return;

      afterNextRender({ write: () => {
        if (this.pagePath === nextPath) this.focusPage();
      } }, { injector: this.injector });
    });
  }

  private pathOf(url: string): string {
    return url.split(/[?#]/, 1)[0];
  }

  private focusPage(): void {
    const root = this.root.nativeElement;
    const main = root.querySelector<HTMLElement>('main');
    const target = main?.querySelector<HTMLElement>('h1') ?? main ?? root.querySelector<HTMLElement>('h1');
    if (!target) return;

    if (!target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1');
      target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
    }
    target.focus({ preventScroll: true });
  }
}
