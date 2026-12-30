import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Observable, Subject, of, throwError } from 'rxjs';
import { AdminDashboard } from './admin-dashboard';
import { Auth } from '../../../core/services/auth';
import { AdminDashboardService } from '../../../core/services/admin-dashboard.service';
import { AdminDashboardStatistics } from '../../../core/models/admin-dashboard.model';

describe('AdminDashboard - SCRUM-75', () => {
  let fixture: ComponentFixture<AdminDashboard>;
  let component: AdminDashboard;
  let root: HTMLElement;
  let router: Router;

  const getStatistics = vi.fn();
  const authMock = {
    hasAccessToken: vi.fn(),
    getAdminDashboardSessionKey: vi.fn(),
    getCurrentRole: vi.fn(),
    getDisplayName: vi.fn(),
    clearSession: vi.fn(),
  };

  const data: AdminDashboardStatistics = {
    totalUsers: 10,
    totalCandidates: 5,
    totalRecruiters: 3,
    totalCompanies: 2,
    totalJobs: 15,
    totalApplications: 20,
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    authMock.hasAccessToken.mockReturnValue(true);
    authMock.getAdminDashboardSessionKey.mockImplementation(() => authMock.hasAccessToken() && authMock.getCurrentRole() === 'ADMIN' ? 'admin-session-A' : null);
    authMock.getCurrentRole.mockReturnValue('ADMIN');
    authMock.getDisplayName.mockReturnValue('Admin QA');
    getStatistics.mockReturnValue(of(data));

    await TestBed.configureTestingModule({
      imports: [AdminDashboard],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: authMock },
        { provide: AdminDashboardService, useValue: { getStatistics } },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, "navigate").mockResolvedValue(true);
    fixture = TestBed.createComponent(AdminDashboard);
    component = fixture.componentInstance;
    root = fixture.nativeElement as HTMLElement;
  });

  function metric(key: keyof AdminDashboardStatistics): string | undefined {
    return root.querySelector(`[data-statistic="${key}"]`)?.textContent?.trim();
  }

  function refreshButton(): HTMLButtonElement {
    return root.querySelector<HTMLButtonElement>('.overview button')!;
  }

  it('should create the admin dashboard', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should load statistics automatically on initialization', () => {
    fixture.detectChanges();
    expect(getStatistics).toHaveBeenCalledOnce();
    expect(component.statistics()).toEqual(data);
    expect(component.loading()).toBe(false);
  });

  it('should render exactly six statistic cards', () => {
    fixture.detectChanges();
    expect(root.querySelectorAll('.statistic-card')).toHaveLength(6);
    expect(root.querySelectorAll('[data-statistic]')).toHaveLength(6);
  });

  it.each(Object.keys(data) as (keyof AdminDashboardStatistics)[])('should render the actual value for %s', key => {
    fixture.detectChanges();
    expect(metric(key)).toBe(String(data[key]));
  });

  it('should show the current admin display name', () => {
    fixture.detectChanges();
    expect(root.querySelector('.greeting')?.textContent).toContain('Admin QA');
  });

  it('should hide greeting when display name is empty', () => {
    authMock.getDisplayName.mockReturnValue('');
    fixture.detectChanges();
    expect(root.querySelector('.greeting')).toBeNull();
  });

  it('should display actual zero values instead of empty placeholders', () => {
    getStatistics.mockReturnValue(of({ totalUsers: 1, totalCandidates: 0, totalRecruiters: 0, totalCompanies: 0, totalJobs: 0, totalApplications: 0 }));
    fixture.detectChanges();
    expect(metric('totalUsers')).toBe('1');
    for (const key of ['totalCandidates', 'totalRecruiters', 'totalCompanies', 'totalJobs', 'totalApplications'] as const) {
      expect(metric(key)).toBe('0');
    }
  });

  it('should display the documented counting rules', () => {
    fixture.detectChanges();
    const definition = root.querySelector('.definition-card')?.textContent;
    expect(definition).toContain('Định nghĩa thống kê');
    expect(definition).toContain('Tổng tin tuyển dụng bao gồm các tin chưa bị xóa mềm, kể cả tin đã đóng.');
    expect(definition).toContain('bị khóa hoặc vô hiệu hóa');
  });

  it('should show loading while the request is pending', () => {
    const pending = new Subject<AdminDashboardStatistics>();
    getStatistics.mockReturnValue(pending);
    fixture.detectChanges();
    expect(component.loading()).toBe(true);
    expect(root.querySelector('app-page-state')?.textContent).toContain('Đang tải');
    expect(root.querySelectorAll('.statistic-card')).toHaveLength(0);
    expect(refreshButton().disabled).toBe(true);
  });

  it('should prevent duplicate requests while loading', () => {
    getStatistics.mockReturnValue(new Subject<AdminDashboardStatistics>());
    fixture.detectChanges();
    component.loadStatistics();
    component.loadStatistics();
    refreshButton().click();
    expect(getStatistics).toHaveBeenCalledOnce();
  });

  it('should render statistics and enable refresh after loading completes', () => {
    const pending = new Subject<AdminDashboardStatistics>();
    getStatistics.mockReturnValue(pending);
    fixture.detectChanges();
    pending.next(data);
    pending.complete();
    fixture.detectChanges();
    expect(component.loading()).toBe(false);
    expect(refreshButton().disabled).toBe(false);
    expect(root.querySelectorAll('.statistic-card')).toHaveLength(6);
  });

  it('should request fresh statistics when refresh is clicked', () => {
    fixture.detectChanges();
    const updated = { ...data, totalUsers: 11, totalCandidates: 6, totalApplications: 21 };
    getStatistics.mockReturnValue(of(updated));
    refreshButton().click();
    fixture.detectChanges();
    expect(getStatistics).toHaveBeenCalledTimes(2);
    expect(metric('totalUsers')).toBe('11');
    expect(metric('totalCandidates')).toBe('6');
    expect(metric('totalApplications')).toBe('21');
  });

  it('should hide old statistics while refreshing', () => {
    fixture.detectChanges();
    const pending = new Subject<AdminDashboardStatistics>();
    getStatistics.mockReturnValue(pending);
    refreshButton().click();
    fixture.detectChanges();
    expect(component.statistics()).toBeNull();
    expect(component.loading()).toBe(true);
    expect(root.querySelectorAll('.statistic-card')).toHaveLength(0);
  });

  it('should unsubscribe from a pending request when destroyed', () => {
    const teardown = vi.fn();
    getStatistics.mockReturnValue(new Observable<AdminDashboardStatistics>(() => teardown));
    fixture.detectChanges();
    expect(teardown).not.toHaveBeenCalled();
    fixture.destroy();
    expect(teardown).toHaveBeenCalledOnce();
  });

  it.each([0, 400, 404, 429, 500, 503])('should show retryable error for HTTP %s', status => {
    getStatistics.mockReturnValue(throwError(() => ({ status })));
    fixture.detectChanges();
    expect(component.loading()).toBe(false);
    expect(component.statistics()).toBeNull();
    expect(component.canRetry()).toBe(true);
    expect(root.querySelector('app-page-state')?.textContent).toContain('Không thể tải thống kê');
    expect(root.querySelector('app-page-state button')?.textContent).toContain('Thử lại');
    expect(root.querySelectorAll('.statistic-card')).toHaveLength(0);
    expect(authMock.clearSession).not.toHaveBeenCalled();
  });

  it('should handle invalid statistics response as an error', () => {
    getStatistics.mockReturnValue(throwError(() => new Error('Invalid dashboard statistics response')));
    fixture.detectChanges();
    expect(component.statistics()).toBeNull();
    expect(component.canRetry()).toBe(true);
    expect(root.querySelector('app-page-state button')).not.toBeNull();
    expect(root.querySelectorAll('.statistic-card')).toHaveLength(0);
  });

  it('should recover after clicking retry', () => {
    getStatistics.mockReturnValueOnce(throwError(() => ({ status: 500 }))).mockReturnValue(of(data));
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('app-page-state button')!.click();
    fixture.detectChanges();
    expect(getStatistics).toHaveBeenCalledTimes(2);
    expect(component.loadError()).toBe('');
    expect(component.statistics()).toEqual(data);
    expect(root.querySelectorAll('.statistic-card')).toHaveLength(6);
  });

  it('should not display previous statistics after refresh failure', () => {
    fixture.detectChanges();
    expect(root.querySelectorAll('.statistic-card')).toHaveLength(6);
    getStatistics.mockReturnValue(throwError(() => ({ status: 500 })));
    refreshButton().click();
    fixture.detectChanges();
    expect(component.statistics()).toBeNull();
    expect(root.querySelectorAll('.statistic-card')).toHaveLength(0);
    expect(root.querySelector('app-page-state button')).not.toBeNull();
  });

  it.each(['CANDIDATE', 'RECRUITER', 'UNKNOWN', null])('should reject unauthorized role %s without API request', role => {
    authMock.getCurrentRole.mockReturnValue(role);
    fixture.detectChanges();
    expect(getStatistics).not.toHaveBeenCalled();
    expect(component.statistics()).toBeNull();
    expect(component.canRetry()).toBe(false);
    expect(refreshButton().disabled).toBe(true);
    expect(root.querySelectorAll('.statistic-card')).toHaveLength(0);
  });

  it('should reject guest without an access token', () => {
    authMock.hasAccessToken.mockReturnValue(false);
    fixture.detectChanges();
    expect(getStatistics).not.toHaveBeenCalled();
    expect(component.statistics()).toBeNull();
    expect(component.canRetry()).toBe(false);
  });

  it('should clear session and redirect to login on HTTP 401', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    getStatistics.mockReturnValue(throwError(() => ({ status: 401 })));
    fixture.detectChanges();
    expect(authMock.clearSession).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
    expect(component.statistics()).toBeNull();
    expect(component.canRetry()).toBe(false);
    expect(root.querySelector('app-page-state button')).toBeNull();
    expect(refreshButton().disabled).toBe(true);
  });

  it('should show forbidden error without retry on HTTP 403', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    getStatistics.mockReturnValue(throwError(() => ({ status: 403 })));
    fixture.detectChanges();
    expect(component.statistics()).toBeNull();
    expect(component.canRetry()).toBe(false);
    expect(root.textContent).toContain('Bạn không có quyền');
    expect(root.querySelector('app-page-state button')).toBeNull();
    expect(refreshButton().disabled).toBe(true);
    expect(authMock.clearSession).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('should discard pending statistics if admin loses the role', () => {
    const pending = new Subject<AdminDashboardStatistics>();
    getStatistics.mockReturnValue(pending);
    fixture.detectChanges();
    authMock.getCurrentRole.mockReturnValue('CANDIDATE');
    pending.next(data);
    pending.complete();
    fixture.detectChanges();
    expect(component.statistics()).toBeNull();
    expect(component.canRetry()).toBe(false);
    expect(root.querySelectorAll('.statistic-card')).toHaveLength(0);
  });

  it('should discard pending statistics after access token is removed', () => {
    const pending = new Subject<AdminDashboardStatistics>();
    getStatistics.mockReturnValue(pending);
    fixture.detectChanges();
    authMock.hasAccessToken.mockReturnValue(false);
    pending.next(data);
    pending.complete();
    fixture.detectChanges();
    expect(component.statistics()).toBeNull();
    expect(component.canRetry()).toBe(false);
    expect(root.querySelectorAll('.statistic-card')).toHaveLength(0);
  });



  it.each([200, 401])("Session isolation: ignores old statistics response %s after account change", status => {
    const pending = new Subject<AdminDashboardStatistics>();
    const replacement = new Subject<AdminDashboardStatistics>();
    getStatistics.mockReturnValueOnce(pending).mockReturnValue(replacement);
    fixture.detectChanges();
    expect(pending.observed).toBe(true);
    authMock.getAdminDashboardSessionKey.mockReturnValue("admin-session-B");
    if (status === 200) { pending.next(data); pending.complete(); }
    else pending.error({ status: 401 });
    fixture.detectChanges();
    expect(component.statistics()).toBeNull();
    expect(component.loading()).toBe(true);
    expect(component.canRetry()).toBe(true);
    expect(authMock.clearSession).not.toHaveBeenCalled();
    expect(root.querySelectorAll(".statistic-card")).toHaveLength(0);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(pending.observed).toBe(false);
    expect(replacement.observed).toBe(true);
  });

  it("Session isolation: cancels pending statistics after logout", () => {
    const navigate = vi.spyOn(router, "navigate").mockResolvedValue(true);
    const pending = new Subject<AdminDashboardStatistics>();
    getStatistics.mockReturnValue(pending);
    fixture.detectChanges();
    expect(pending.observed).toBe(true);
    authMock.hasAccessToken.mockReturnValue(false);
    authMock.getAdminDashboardSessionKey.mockReturnValue(null);
    window.dispatchEvent(new Event("storage"));
    expect(pending.observed).toBe(false);
    expect(component.statistics()).toBeNull();
    expect(component.loading()).toBe(false);
    expect(component.canRetry()).toBe(false);
    expect(authMock.clearSession).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(["/login"], { replaceUrl: true });
  });

  it("Session isolation: cancels pending statistics after account change", () => {
    const pending = new Subject<AdminDashboardStatistics>();
    const replacement = new Subject<AdminDashboardStatistics>();
    getStatistics.mockReturnValueOnce(pending).mockReturnValue(replacement);
    fixture.detectChanges();
    expect(pending.observed).toBe(true);
    authMock.getAdminDashboardSessionKey.mockReturnValue("admin-session-B");
    window.dispatchEvent(new Event("storage"));
    expect(pending.observed).toBe(false);
    expect(component.statistics()).toBeNull();
    expect(component.loading()).toBe(true);
    expect(authMock.clearSession).not.toHaveBeenCalled();
    expect(replacement.observed).toBe(true);
  });

  it("Session isolation: clears loaded statistics after account change", () => {
    fixture.detectChanges();
    expect(component.statistics()).toEqual(data);
    const replacement = new Subject<AdminDashboardStatistics>();
    getStatistics.mockReturnValue(replacement);
    authMock.getAdminDashboardSessionKey.mockReturnValue("admin-session-B");
    window.dispatchEvent(new Event("storage"));
    fixture.detectChanges();
    expect(component.statistics()).toBeNull();
    expect(root.querySelectorAll(".statistic-card")).toHaveLength(0);
    expect(component.canRetry()).toBe(true);
    expect(authMock.clearSession).not.toHaveBeenCalled();
    const newData = { ...data, totalJobs: 23 };
    replacement.next(newData);
    replacement.complete();
    fixture.detectChanges();
    expect(component.statistics()).toEqual(newData);
    expect(metric("totalJobs")).toBe("23");
  });

  it("Session isolation: starts only one refresh under the replacement session", () => {
    fixture.detectChanges();
    const calls = getStatistics.mock.calls.length;
    getStatistics.mockReturnValue(new Subject<AdminDashboardStatistics>());
    authMock.getAdminDashboardSessionKey.mockReturnValue("admin-session-B");
    component.loadStatistics();
    component.loadStatistics();
    expect(getStatistics).toHaveBeenCalledTimes(calls + 1);
    expect(component.statistics()).toBeNull();
    expect(authMock.clearSession).not.toHaveBeenCalled();
  });
});
