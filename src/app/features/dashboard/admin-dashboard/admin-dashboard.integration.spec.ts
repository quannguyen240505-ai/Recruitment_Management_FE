import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { Dashboard } from '../dashboard/dashboard';
import { Auth } from '../../../core/services/auth';
import { JobService } from '../../../core/services/job';
import { authInterceptor } from '../../../core/interceptors/auth-interceptor';
import { environment } from '../../../../environments/environment';

describe('Admin Dashboard Integration - SCRUM-75', () => {
  let fixture: ComponentFixture<Dashboard>;
  let root: HTMLElement;
  let http: HttpTestingController;
  let router: Router;

  const url = `${environment.apiUrl}/admin/dashboard/statistics`;
  const getRecruiterJobs = vi.fn();
  const authMock = {
    hasAccessToken: vi.fn(),
    getAdminDashboardSessionKey: vi.fn(),
    getAccessToken: vi.fn(),
    getCurrentRole: vi.fn(),
    getDisplayName: vi.fn(),
    clearSession: vi.fn(),
    logout: vi.fn(),
    isAuthenticated: () => authMock.hasAccessToken(),
    currentRole: () => authMock.getCurrentRole(),
  };

  const data = {
    totalUsers: 10, totalCandidates: 5, totalRecruiters: 3,
    totalCompanies: 2, totalJobs: 15, totalApplications: 20,
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    authMock.hasAccessToken.mockReturnValue(true);
    authMock.getAdminDashboardSessionKey.mockImplementation(() => authMock.hasAccessToken() && authMock.getCurrentRole() === 'ADMIN' ? 'admin-session-A' : null);
    authMock.getAccessToken.mockReturnValue('qa-admin-token');
    authMock.getCurrentRole.mockReturnValue('ADMIN');
    authMock.getDisplayName.mockReturnValue('Admin QA');
    getRecruiterJobs.mockReturnValue(of({ items: [], totalCount: 0, page: 1, pageSize: 4, totalPages: 0 }));

    await TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: Auth, useValue: authMock },
        { provide: JobService, useValue: { getRecruiterJobs } },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(Dashboard);
    root = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => http.verify());

  it('should render admin dashboard and fetch actual statistics', () => {
    fixture.detectChanges();
    expect(root.querySelector('app-admin-dashboard')).not.toBeNull();
    const req = http.expectOne(url);
    expect(req.request.method).toBe('GET');
    req.flush(data);
    fixture.detectChanges();
    expect(root.querySelectorAll('[data-statistic]')).toHaveLength(6);
    expect(root.querySelector('[data-statistic="totalUsers"]')?.textContent?.trim()).toBe('10');
    expect(getRecruiterJobs).not.toHaveBeenCalled();
  });

  it('should preserve candidate dashboard without requesting admin statistics', () => {
    authMock.getCurrentRole.mockReturnValue('CANDIDATE');
    fixture.detectChanges();
    expect(root.querySelector('app-admin-dashboard')).toBeNull();
    http.expectNone(url);
    expect(getRecruiterJobs).not.toHaveBeenCalled();
    const links = Array.from(root.querySelectorAll('a')).map(a => a.getAttribute('href'));
    for (const path of ['/candidate/profile', '/candidate/cvs', '/candidate/favorites', '/candidate/applications']) {
      expect(links).toContain(path);
    }
  });

  it('should preserve recruiter dashboard and existing recruiter request', () => {
    authMock.getCurrentRole.mockReturnValue('RECRUITER');
    fixture.detectChanges();
    expect(root.querySelector('app-admin-dashboard')).toBeNull();
    http.expectNone(url);
    expect(getRecruiterJobs).toHaveBeenCalledExactlyOnceWith(1, 4);
    expect(root.textContent).toContain('Tổng quan tuyển dụng');
    expect(root.textContent).toContain('Tạo tin tuyển dụng');
  });

  it('should not fetch admin statistics when no access token exists', () => {
    authMock.hasAccessToken.mockReturnValue(false);
    authMock.getAccessToken.mockReturnValue(null);
    fixture.detectChanges();
    expect(root.querySelector('app-admin-dashboard')).toBeNull();
    expect(getRecruiterJobs).not.toHaveBeenCalled();
    http.expectNone(url);
  });

  it.each(['UNKNOWN', null])('should not fetch statistics for unsupported role %s', role => {
    authMock.getCurrentRole.mockReturnValue(role);
    fixture.detectChanges();
    expect(root.querySelector('app-admin-dashboard')).toBeNull();
    expect(getRecruiterJobs).not.toHaveBeenCalled();
    http.expectNone(url);
  });

  it('should preserve one main landmark for admin dashboard', () => {
    fixture.detectChanges();
    http.expectOne(url).flush(data);
    fixture.detectChanges();
    expect(root.querySelectorAll('main')).toHaveLength(1);
    expect(root.querySelectorAll('h1')).toHaveLength(1);
  });

  it('should not display candidate or recruiter actions for admin', () => {
    fixture.detectChanges();
    http.expectOne(url).flush(data);
    fixture.detectChanges();
    expect(root.querySelector('.candidate-section')).toBeNull();
    expect(root.querySelector('.panel-grid')).toBeNull();
    expect(root.querySelector('a[href="/recruiter/jobs/create"]')).toBeNull();
  });

  it('should attach bearer token through the real auth interceptor', () => {
    fixture.detectChanges();
    const req = http.expectOne(url);
    expect(req.request.headers.get('Authorization')).toBe('Bearer qa-admin-token');
    req.flush(data);
  });

  it('should use the latest access token on refresh', () => {
    fixture.detectChanges();
    const first = http.expectOne(url);
    expect(first.request.headers.get('Authorization')).toBe('Bearer qa-admin-token');
    first.flush(data);
    fixture.detectChanges();
    authMock.getAccessToken.mockReturnValue('qa-refreshed-token');
    root.querySelector<HTMLButtonElement>('app-admin-dashboard .overview button')!.click();
    const second = http.expectOne(url);
    expect(second.request.headers.get('Authorization')).toBe('Bearer qa-refreshed-token');
    second.flush({ ...data, totalUsers: 11 });
    fixture.detectChanges();
    expect(root.querySelector('[data-statistic="totalUsers"]')?.textContent?.trim()).toBe('11');
  });

  it('should handle an HTTP 401 from the statistics endpoint', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    http.expectOne(url).flush({}, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(authMock.clearSession).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
    expect(root.querySelectorAll('[data-statistic]')).toHaveLength(0);
  });

  it('should handle an HTTP 403 without displaying statistics', () => {
    fixture.detectChanges();
    http.expectOne(url).flush({}, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(root.textContent).toContain('Bạn không có quyền');
    expect(root.querySelectorAll('[data-statistic]')).toHaveLength(0);
    expect(root.querySelector('app-admin-dashboard app-page-state button')).toBeNull();
    expect(authMock.clearSession).not.toHaveBeenCalled();
  });

  it('should show loading until the actual HTTP response arrives', () => {
    fixture.detectChanges();
    const req = http.expectOne(url);
    expect(root.textContent).toContain('Đang tải thống kê');
    expect(root.querySelectorAll('[data-statistic]')).toHaveLength(0);
    expect(root.querySelector<HTMLButtonElement>('app-admin-dashboard .overview button')?.disabled).toBe(true);
    req.flush(data);
    fixture.detectChanges();
    expect(root.querySelectorAll('[data-statistic]')).toHaveLength(6);
  });

  it('should recover from HTTP 500 through the retry button', () => {
    fixture.detectChanges();
    http.expectOne(url).flush({}, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(root.querySelectorAll('[data-statistic]')).toHaveLength(0);
    root.querySelector<HTMLButtonElement>('app-admin-dashboard app-page-state button')!.click();
    http.expectOne(url).flush(data);
    fixture.detectChanges();
    expect(root.querySelectorAll('[data-statistic]')).toHaveLength(6);
  });

  it('should reject malformed HTTP response without fake statistics', () => {
    fixture.detectChanges();
    http.expectOne(url).flush({ ...data, totalUsers: -1 });
    fixture.detectChanges();
    expect(root.querySelectorAll('[data-statistic]')).toHaveLength(0);
    expect(root.textContent).toContain('Không thể tải thống kê');
    expect(root.querySelector('app-admin-dashboard app-page-state button')).not.toBeNull();
  });

  it('should cancel pending HTTP request when dashboard is destroyed', () => {
    fixture.detectChanges();
    const req = http.expectOne(url);
    expect(req.cancelled).toBe(false);
    fixture.destroy();
    expect(req.cancelled).toBe(true);
  });

  it('should render zero counts from the real HTTP service', () => {
    fixture.detectChanges();
    http.expectOne(url).flush({ totalUsers: 1, totalCandidates: 0, totalRecruiters: 0, totalCompanies: 0, totalJobs: 0, totalApplications: 0 });
    fixture.detectChanges();
    expect(root.querySelectorAll('[data-statistic]')).toHaveLength(6);
    for (const key of ['totalCandidates', 'totalRecruiters', 'totalCompanies', 'totalJobs', 'totalApplications']) {
      expect(root.querySelector(`[data-statistic="${key}"]`)?.textContent?.trim()).toBe('0');
    }
  });

  // TEST_METHODS
});
