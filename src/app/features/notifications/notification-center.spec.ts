import { Component, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../core/services/auth';
import { authGuard } from '../../core/guards/auth-guard';
import { NotificationItem, NotificationsService } from '../../core/services/notifications';
import { createNavigationModel, createWorkspaceNavigationModel } from '../../shared/navigation/navigation';
import { NotificationCenter } from './notification-center';

@Component({ template: '<h1>Login</h1>' }) class LoginPage {}
const item: NotificationItem = { notificationId: 'n1', type: 'APPLICATION_SUBMITTED', title: 'Hồ sơ Java',
  message: '<script>unsafe text</script>', applicationId: 'app1', interviewId: null, createdAtUtc: '2026-12-10T03:00:00Z' };
const page = { items: [item], page: 1, pageSize: 10, totalCount: 11 };

describe('Notification center', () => {
  const session = signal<string | null>('session-a');
  const role = signal('CANDIDATE');
  const list = vi.fn(); const detail = vi.fn(); const clearSession = vi.fn();
  beforeEach(() => {
    session.set('session-a'); role.set('CANDIDATE');
    list.mockReset(); detail.mockReset(); clearSession.mockReset();
    list.mockReturnValue(of(page)); detail.mockReturnValue(of(item));
    clearSession.mockImplementation(() => session.set(null));
    TestBed.configureTestingModule({ providers: [
      provideRouter([
        { path: 'notifications', component: NotificationCenter, canActivate: [authGuard] },
        { path: 'notifications/:notificationId', component: NotificationCenter, canActivate: [authGuard] },
        { path: 'candidate/applications/:id', component: LoginPage }, { path: 'login', component: LoginPage },
      ]),
      { provide: Auth, useValue: { getAuthenticatedSessionKey: session, currentRole: role,
        isAuthenticated: () => !!session(), hasAccessToken: () => !!session(), getDisplayName: () => 'QA',
        clearSession, logout: clearSession } },
      { provide: NotificationsService, useValue: { list, detail } },
    ] });
  });
  async function open(path = '/notifications') {
    const h = await RouterTestingHarness.create();
    const c = await h.navigateByUrl(path, NotificationCenter);
    h.detectChanges(); await h.fixture.whenStable(); h.detectChanges();
    return { h, c, root: h.routeNativeElement! };
  }
  it('loads list, renders safe text and links to notification detail', async () => {
    const { root, c } = await open();
    expect(list).toHaveBeenCalledWith(1, 10);
    expect(c.items()).toEqual([item]);
    expect(root.textContent).toContain('Ứng tuyển thành công');
    expect(root.textContent).toContain('<script>unsafe text</script>');
    expect(root.querySelector('script')).toBeNull();
    expect(root.querySelector('a[href="/notifications/n1"]')).not.toBeNull();
    expect(root.querySelectorAll('header')).toHaveLength(1);
  });
  it('loads next page and blocks duplicate clicks during pending request', async () => {
    const { c, h } = await open();
    const pending = new Subject<typeof page>(); list.mockReturnValue(pending);
    c.goToPage(2); c.goToPage(2);
    expect(list).toHaveBeenCalledTimes(2);
    expect(c.loading()).toBe(true);
    pending.next({ ...page, page: 2 }); pending.complete(); h.detectChanges();
    expect(c.page()).toBe(2); expect(c.loading()).toBe(false);
  });
  it('renders empty state', async () => {
    list.mockReturnValue(of({ ...page, items: [], totalCount: 0 }));
    expect((await open()).root.textContent).toContain('Bạn chưa có thông báo');
  });
  it('loads detail and uses only the internal application route for a candidate', async () => {
    const { root } = await open('/notifications/n1');
    expect(detail).toHaveBeenCalledWith('n1');
    expect(root.querySelector('a[href="/candidate/applications/app1"]')).not.toBeNull();
  });
  it('does not show candidate application link for recruiter', async () => {
    role.set('RECRUITER');
    expect((await open('/notifications/n1')).root.querySelector('a[href="/candidate/applications/app1"]')).toBeNull();
  });
  it.each([0, 403, 404, 500])('clears detail on HTTP %s without logging out', async status => {
    detail.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
    const { c } = await open('/notifications/n1');
    expect(c.detail()).toBeNull(); expect(c.error()).not.toBe('');
    expect(clearSession).not.toHaveBeenCalled();
  });
  it('redirects guests without issuing a notification request', async () => {
    session.set(null);
    const h = await RouterTestingHarness.create(); await h.navigateByUrl('/notifications');
    expect(TestBed.inject(Router).url).toBe('/login'); expect(list).not.toHaveBeenCalled();
  });
  it('clears the current session on 401', async () => {
    const { c, h } = await open();
    list.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    c.refresh(); await h.fixture.whenStable();
    expect(clearSession).toHaveBeenCalledTimes(1); expect(TestBed.inject(Router).url).toBe('/login');
  });
  it('hides old account data immediately and discards a delayed stale response', async () => {
    const { c, h } = await open();
    const pending = new Subject<typeof page>(); list.mockReturnValue(pending); c.refresh();
    list.mockReturnValue(of({ ...page, items: [], totalCount: 0 })); session.set('session-b');
    expect(c.items()).toEqual([]);
    h.detectChanges(); await h.fixture.whenStable(); pending.next(page); pending.complete();
    expect(c.items()).toEqual([]);
  });
  it('exposes notification navigation only for signed-in sessions', () => {
    const router = TestBed.inject(Router);
    expect(createNavigationModel(router, '/', false, null).primaryLinks.some(x => x.path === '/notifications')).toBe(false);
    for (const r of ['CANDIDATE', 'RECRUITER', 'ADMIN']) {
      const link = createWorkspaceNavigationModel(router, '/notifications/n1', true, r).primaryLinks.find(x => x.path === '/notifications');
      expect(link).toMatchObject({ active: true, current: false });
    }
  });
});
