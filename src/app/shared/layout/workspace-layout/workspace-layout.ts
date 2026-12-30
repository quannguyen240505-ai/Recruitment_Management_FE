import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { Auth } from '../../../core/services/auth';
import { createWorkspaceNavigationModel } from '../../navigation/navigation';
import { WorkspaceIcon, WorkspaceIconName } from './workspace-icon';
import { RecruitlyButton } from '../../ui/recruitly-button';

@Component({
  selector: 'app-workspace-layout',
  imports: [NgTemplateOutlet, RouterLink, RecruitlyButton, WorkspaceIcon],
  templateUrl: './workspace-layout.html',
  styleUrl: './workspace-layout.css',
})
export class WorkspaceLayout {
  readonly pageTitle = input.required<string>();
  readonly logoutTarget = input<string | null>('/login');
  readonly contentOwnsSpacing = input(false);

  private readonly router = inject(Router);
  private readonly auth = inject(Auth);
  private readonly document = inject(DOCUMENT);
  private readonly drawer = viewChild.required<ElementRef<HTMLDialogElement>>('drawer');
  private readonly menuButton = viewChild.required<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly accountButton = viewChild.required<ElementRef<HTMLButtonElement>>('accountButton');
  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');
  private readonly completedNavigation = this.router.events.pipe(filter(event => event instanceof NavigationEnd));
  private readonly url = toSignal(this.completedNavigation.pipe(map(event => event.urlAfterRedirects)), {
    initialValue: this.router.url,
  });

  protected readonly drawerOpen = signal(false);
  protected readonly accountOpen = signal(false);
  protected readonly logoutPending = signal(false);
  protected readonly role = computed(() => this.auth.isAuthenticated() ? this.auth.currentRole() : null);
  protected readonly name = computed(() => this.auth.isAuthenticated() ? this.auth.getDisplayName() : '');
  protected readonly roleLabel = computed(() => this.role() === 'RECRUITER' ? 'Nhà tuyển dụng'
    : this.role() === 'CANDIDATE' ? 'Ứng viên' : this.role() === 'ADMIN' ? 'Quản trị viên' : 'Tài khoản');
  protected readonly initials = computed(() => this.name().trim().split(/\s+/).filter(Boolean).slice(-2)
    .map(part => Array.from(part)[0]).join('').toLocaleUpperCase('vi') || 'R');
  protected readonly navigation = computed(() =>
    createWorkspaceNavigationModel(this.router, this.url(), this.auth.isAuthenticated(), this.role()));

  protected iconFor(path: string): WorkspaceIconName {
    if (path.startsWith('/recruiter/jobs/') && path.endsWith('/applications')) return 'applications';
    const icons: Record<string, WorkspaceIconName> = {
      '/': 'home', '/dashboard': 'overview', '/jobs/search': 'search',
      '/candidate/profile': 'profile', '/candidate/cvs': 'document',
      '/candidate/favorites': 'bookmark', '/candidate/applications': 'applications',
      '/recruiter/jobs': 'jobs', '/recruiter/jobs/create': 'add', '/notifications': 'notification', '/admin/users': 'users', '/admin/jobs': 'jobs',
    };
    return icons[path] ?? 'overview';
  }

  constructor() {
    const destroy = inject(DestroyRef);
    this.completedNavigation.pipe(takeUntilDestroyed()).subscribe(() => {
      this.accountOpen.set(false);
      this.closeDrawer(false);
    });
    afterNextRender(() => {
      const desktop = this.document.defaultView?.matchMedia?.('(min-width: 1024px)');
      if (!desktop) return;
      const onResize = () => {
        if (desktop.matches && this.drawerOpen()) {
          this.closeDrawer(false);
          this.content().nativeElement.focus();
        }
      };
      desktop.addEventListener('change', onResize);
      destroy.onDestroy(() => desktop.removeEventListener('change', onResize));
    });
  }

  protected openDrawer(): void {
    const drawer = this.drawer().nativeElement;
    if (drawer.open) return;
    this.accountOpen.set(false);
    drawer.showModal();
    this.drawerOpen.set(true);
  }

  protected closeDrawer(restoreFocus = true): void {
    if (!this.drawerOpen()) return;
    this.drawer().nativeElement.close();
    this.drawerOpen.set(false);
    if (restoreFocus) this.menuButton().nativeElement.focus();
  }

  protected onDrawerCancel(event: Event): void {
    event.preventDefault();
    this.closeDrawer();
  }

  protected trapDrawerTab(event: Event): void {
    if (!(event instanceof KeyboardEvent) || event.key !== 'Tab') return;
    const drawer = this.drawer().nativeElement;
    const controls = Array.from(drawer.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]'));
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey ? this.document.activeElement === first : this.document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  protected closeAccountOnEscape(event: Event): void {
    if (!this.accountOpen()) return;
    event.stopPropagation();
    this.accountOpen.set(false);
    this.accountButton().nativeElement.focus();
  }

  protected closeAccountOnBlur(event: FocusEvent): void {
    if (event.relatedTarget && !(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node)) {
      this.accountOpen.set(false);
    }
  }

  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.content().nativeElement.focus();
  }

  protected async logout(): Promise<void> {
    if (this.logoutPending() || !this.auth.isAuthenticated()) return;
    this.logoutPending.set(true);
    try {
      const target = this.logoutTarget();
      if (!target || await this.router.navigateByUrl(target)) this.auth.logout();
    } finally {
      this.logoutPending.set(false);
    }
  }
}
