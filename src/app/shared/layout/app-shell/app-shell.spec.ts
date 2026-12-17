import { Component, computed, inject, signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { CanDeactivateFn, Router, provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { AppShell } from './app-shell';
import { App } from '../../../app';
import { routes } from '../../../app.routes';
import { Auth } from '../../../core/services/auth';
import { JobService } from '../../../core/services/job';
import { createNavigationModel } from '../../navigation/navigation';

@Component({
  template: '<header>Header cũ</header><main>Trang cũ</main><footer>Footer cũ</footer>',
})
class LegacyPage {}

describe('Recruitly UI foundation', () => {
  const signedIn = signal(false);
  const role = signal<string | null>(null);
  const session = {
    isAuthenticated: signedIn,
    currentRole: role,
    logout() {
      signedIn.set(false);
      role.set(null);
    },
  };

  beforeEach(() => {
    signedIn.set(false);
    role.set(null);
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes.map(route => route.path
          ? { ...route, canActivate: undefined, canDeactivate: undefined,
              loadComponent: undefined, component: route.redirectTo ? undefined : LegacyPage }
          : route)),
        { provide: Auth, useValue: session },
        { provide: JobService, useValue: {
          searchJobs: () => of({ items: [], page: 0, size: 6, totalItems: 0 }),
        } },
      ],
    });
  });

  async function openHome() {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    fixture.detectChanges();
    await router.navigateByUrl('/');
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, router, root: fixture.nativeElement as HTMLElement };
  }

  it('opts in only at Home and keeps exactly one header and footer across navigation', async () => {
    const { root, fixture, router } = await openHome();
    expect(root.querySelectorAll('header')).toHaveLength(1);
    expect(root.querySelectorAll('footer')).toHaveLength(1);
    expect(root.querySelector('header a.brand')?.getAttribute('href')).toBe('/');
    expect(root.querySelector('app-shell')).not.toBeNull();
    await router.navigateByUrl('/jobs/search');
    fixture.detectChanges();
    expect(root.querySelector('app-shell')).toBeNull();
    expect(root.querySelector('header')?.textContent).toBe('Header cũ');
    expect(root.querySelector('footer')?.textContent).toBe('Footer cũ');
    await router.navigateByUrl('/');
    fixture.detectChanges();
    expect(root.querySelectorAll('header')).toHaveLength(1);
    expect(root.querySelectorAll('footer')).toHaveLength(1);
  });

  it('replaces the default footer with the projected Home footer', async () => {
    const { root } = await openHome();
    expect(root.querySelector('footer.landing-footer')).not.toBeNull();
    expect(root.querySelector('app-shared-footer')).toBeNull();
  });

  it('uses the same primary auth button contract for Login and Register', async () => {
    const { root } = await openHome();
    const links = root.querySelectorAll('.auth-actions a');
    expect(Array.from(links).map(link => link.getAttribute('href'))).toEqual(['/login', '/register']);
    for (const link of links) {
      expect(link.getAttribute('data-ui-button')).toBe('primary');
      expect(link.getAttribute('data-ui-button-size')).toBe('auth');
    }
  });

  it('switches role in the existing shell, then returns to Guest on logout', async () => {
    const { root, fixture, router } = await openHome();
    const header = root.querySelector('header')!;
    role.set('CANDIDATE');
    signedIn.set(true);
    fixture.detectChanges();
    expect(header.querySelector('a[href="/candidate/favorites"]')).not.toBeNull();
    expect(header.querySelector('a[href="/candidate/profile"]')).not.toBeNull();
    expect(header.querySelector('a[href="/recruiter/jobs"]')).toBeNull();
    role.set('RECRUITER');
    fixture.detectChanges();
    expect(header.querySelector('a[href="/candidate/profile"]')).toBeNull();
    expect(header.querySelector('a[href="/recruiter/jobs"]')).not.toBeNull();
    header.querySelector<HTMLButtonElement>('.account > button')!.click();
    fixture.detectChanges();
    expect(header.querySelector('#recruitly-account')?.hasAttribute('hidden')).toBe(false);
    header.querySelector<HTMLButtonElement>('#recruitly-account button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(router.url).toBe('/');
    expect(document.activeElement).toBe(header.querySelector('a.brand'));
    expect(header.querySelector('a[href="/login"]')).not.toBeNull();
    expect(header.querySelector('a[href="/recruiter/jobs"]')).toBeNull();
  });

  it('closes disclosures on Escape and restores focus to the account toggle', async () => {
    signedIn.set(true);
    role.set('CANDIDATE');
    const { root, fixture } = await openHome();
    const toggle = root.querySelector<HTMLButtonElement>('.menu-toggle')!;
    const account = root.querySelector<HTMLButtonElement>('.account > button')!;
    toggle.click();
    account.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(account.getAttribute('aria-expanded')).toBe('true');
    root.querySelector('#recruitly-account a')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    fixture.detectChanges();
    expect(account.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(account);
    account.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle);
  });

  it('marks exact pages and role-specific groups without using filter parameters', () => {
    const router = TestBed.inject(Router);
    const model = createNavigationModel(router, '/recruiter/jobs/id/edit?page=2', true, 'RECRUITER');
    expect(model.primaryLinks.find(link => link.path === '/recruiter/jobs'))
      .toMatchObject({ active: true, current: false });
    expect(model.primaryLinks.find(link => link.path === '/')).toMatchObject({ active: false });
    expect(createNavigationModel(router, '/jobs/search?keyword=test', false, 'RECRUITER').primaryLinks)
      .toContainEqual({ label: 'Tìm việc', path: '/jobs/search', active: true, current: true });
    expect(createNavigationModel(router, '/jobs/id', true, 'OTHER').primaryLinks)
      .toContainEqual({ label: 'Tìm việc', path: '/jobs/search', active: true, current: false });
  });
});

@Component({
  imports: [AppShell],
  template: `
    <app-shell logoutTarget="/login">
      <main>
        <h1>Hồ sơ kiểm thử</h1>
        <label for="profile-draft">Tên</label>
        <input id="profile-draft" [value]="draft()" (input)="draft.set($any($event.target).value)" />
        <button type="button" id="next-page" (click)="nextPage()">Trang sau</button>
      </main>
    </app-shell>
  `,
})
class ProtectedPage {
  readonly draft = signal('Tên đã lưu');
  readonly hasChanges = computed(() => this.draft() !== 'Tên đã lưu');
  private readonly router = inject(Router);

  nextPage(): void {
    void this.router.navigate(['/candidate/profile'], { queryParams: { page: 2 } });
  }
}

@Component({ template: '<main><h1>Đăng nhập</h1></main>' })
class LoginPage {}

describe('AppShell protected route integration', () => {
  beforeEach(() => {
    localStorage.setItem('access_token', 'test-session');
    localStorage.setItem('auth_user', JSON.stringify({ role: 'CANDIDATE' }));
  });

  afterEach(() => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('auth_user');
  });

  async function openProtected(canDeactivate: CanDeactivateFn<ProtectedPage> = () => true) {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideRouter([
          { path: 'candidate/profile', component: ProtectedPage, canDeactivate: [canDeactivate] },
          { path: 'login', component: LoginPage },
        ]),
      ],
    });
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const auth = TestBed.inject(Auth);
    fixture.detectChanges();
    await router.navigateByUrl('/candidate/profile');
    await fixture.whenStable();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('.account > button')!.click();
    fixture.detectChanges();
    const logout = root.querySelector<HTMLButtonElement>('#recruitly-account button')!;
    return { auth, fixture, logout, root, router };
  }

  it('renders the default shared footer when no footer is projected', async () => {
    const { root } = await openProtected();
    expect(root.querySelectorAll('footer')).toHaveLength(1);
    expect(root.querySelector('app-shared-footer footer')).not.toBeNull();
  });

  it('clears the session after successful navigation and focuses the new page heading', async () => {
    const { auth, fixture, logout, root, router } = await openProtected();
    const navigate = vi.spyOn(router, 'navigateByUrl');
    logout.focus();
    logout.click();
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith('/login');
    expect(router.url).toBe('/login');
    expect(auth.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('auth_user')).toBeNull();
    expect(document.activeElement).toBe(root.querySelector('main h1'));
  });

  it('retains the session and re-enables logout when canDeactivate rejects navigation', async () => {
    const guard = vi.fn(() => false);
    const { auth, fixture, logout, router } = await openProtected(guard);
    logout.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(guard).toHaveBeenCalledOnce();
    expect(router.url).toBe('/candidate/profile');
    expect(auth.isAuthenticated()).toBe(true);
    expect(localStorage.getItem('access_token')).toBe('test-session');
    expect(logout.disabled).toBe(false);
  });

  it('retains unsaved profile data and session when leaving is canceled', async () => {
    const confirmExit = vi.fn(() => false);
    const { auth, fixture, logout, root, router } = await openProtected(
      page => !page.hasChanges() || confirmExit(),
    );
    const input = root.querySelector<HTMLInputElement>('#profile-draft')!;
    input.value = 'Tên chưa lưu';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    logout.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(confirmExit).toHaveBeenCalledOnce();
    expect(router.url).toBe('/candidate/profile');
    expect(root.querySelector('#profile-draft')).toBe(input);
    expect(input.value).toBe('Tên chưa lưu');
    expect(auth.getAccessToken()).toBe('test-session');
    expect(auth.currentRole()).toBe('CANDIDATE');
  });

  it('accepts only one logout while navigation is pending', async () => {
    const decision = new Subject<boolean>();
    let notifyGuard!: () => void;
    const enteredGuard = new Promise<void>(resolve => { notifyGuard = resolve; });
    const { auth, fixture, logout, router } = await openProtected(() => {
      notifyGuard();
      return decision;
    });
    const navigate = vi.spyOn(router, 'navigateByUrl');
    const clear = vi.spyOn(auth, 'logout');

    logout.click();
    logout.click();
    await enteredGuard;
    fixture.detectChanges();
    expect(logout.disabled).toBe(true);
    expect(auth.getAccessToken()).toBe('test-session');
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/login');
    expect(clear).not.toHaveBeenCalled();

    decision.next(true);
    decision.complete();
    await fixture.whenStable();

    expect(router.url).toBe('/login');
    expect(clear).toHaveBeenCalledOnce();
  });

  it('preserves focus on a pagination control when query parameters change', async () => {
    const { fixture, root, router } = await openProtected();
    const paginator = root.querySelector<HTMLButtonElement>('#next-page')!;
    paginator.focus();
    paginator.click();
    await fixture.whenStable();

    expect(router.url).toBe('/candidate/profile?page=2');
    expect(document.activeElement).toBe(paginator);
  });
});
