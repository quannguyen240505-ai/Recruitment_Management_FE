import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { GoogleIdentity } from '../../core/services/google-identity';

describe('Authentication and overview layouts', () => {
  beforeEach(() => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('auth_user');
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes), provideHttpClient(), provideHttpClientTesting(),
        { provide: GoogleIdentity, useValue: { renderButton: () => Promise.resolve() } },
      ],
    });
  });

  afterEach(() => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('auth_user');
  });

  it.each([
    ['/login', 'Đăng nhập'],
    ['/register', 'Tạo tài khoản'],
    ['/forgot-password', 'Quên mật khẩu'],
    ['/reset-password', 'Đặt lại mật khẩu'],
  ] as const)('mounts the standalone auth layout on %s', async (path, heading) => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    fixture.detectChanges();
    await router.navigateByUrl(path);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(router.url).toBe(path);
    expect(root.querySelector('app-auth-layout')).not.toBeNull();
    expect(root.querySelectorAll('header')).toHaveLength(1);
    expect(root.querySelectorAll('footer')).toHaveLength(0);
    expect(root.querySelector('main h1')?.textContent?.trim()).toBe(heading);
    expect(root.querySelector('header a.brand')?.getAttribute('href')).toBe('/');
  });


  it.each([
    ['/change-password', 'Đổi mật khẩu', true],
    ['/dashboard', 'Tổng quan', true],
  ] as const)('mounts one header and the expected protected layout on %s', async (path, heading, signedIn) => {
    if (signedIn) {
      localStorage.setItem('access_token', 'layout-test-token');
      localStorage.setItem('auth_user', JSON.stringify({ role: 'CANDIDATE', username: 'layout-test' }));
    }
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    fixture.detectChanges();
    await router.navigateByUrl(path);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(router.url).toBe(path);
    expect(root.querySelectorAll('header')).toHaveLength(1);
    expect(root.querySelectorAll('footer')).toHaveLength(path === '/dashboard' ? 0 : 1);
    expect(root.querySelector('main h1')?.textContent?.trim()).toBe(heading);
    expect(root.querySelector('a.brand')?.getAttribute('href')).toBe('/');
    expect(!!root.querySelector('header a[href="/register"]')).toBe(!signedIn);
    if (path === '/change-password') {
      expect(root.querySelector('app-shell app-auth-layout .stage.embedded')).not.toBeNull();
    }
    if (path === '/dashboard') {
      expect(root.querySelector('app-workspace-layout')).not.toBeNull();
      expect(root.querySelectorAll('main')).toHaveLength(1);
      expect(root.querySelector('.workspace-sidebar a[aria-current="page"]')?.getAttribute('href')).toBe('/dashboard');
    }
  });
});
