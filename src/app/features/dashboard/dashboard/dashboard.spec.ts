import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Dashboard } from './dashboard';
import { Subject, of, throwError } from 'rxjs';
import { JobService } from '../../../core/services/job';
import { createWorkspaceNavigationModel } from '../../../shared/navigation/navigation';
import { Auth } from '../../../core/services/auth';

describe('Dashboard - SCRUM-154', () => {
    let fixture: ComponentFixture<Dashboard>;
    let router: Router;

    const getRecruiterJobs = vi.fn();
    const authMock = {
        logout: vi.fn(),
        clearSession: vi.fn(),
        hasAccessToken: vi.fn(),
        getCurrentRole: vi.fn(),
        getDisplayName: vi.fn(),
        isAuthenticated: (): boolean => authMock.hasAccessToken(),
        currentRole: (): string | null => authMock.getCurrentRole(),
    };

    beforeEach(async () => {
        vi.resetAllMocks();

        getRecruiterJobs.mockReturnValue(of({ items: [], totalCount: 0, page: 1, pageSize: 4, totalPages: 0 }));
        authMock.hasAccessToken.mockReturnValue(true);
        authMock.getCurrentRole.mockReturnValue('CANDIDATE');
        authMock.getDisplayName.mockReturnValue('');

        await TestBed.configureTestingModule({
            imports: [Dashboard],
            providers: [
                provideRouter([]),
                { provide: Auth, useValue: authMock }, { provide: JobService, useValue: { getRecruiterJobs } }
            ]
        }).compileComponents();

        router = TestBed.inject(Router);
        fixture = TestBed.createComponent(Dashboard);
    });

    it('should create dashboard', () => {
        fixture.detectChanges();

        expect(fixture.componentInstance).toBeTruthy();
    });

    it('should logout through WorkspaceLayout and navigate to login', async () => {
        const navigateSpy = vi
            .spyOn(router, 'navigateByUrl')
            .mockResolvedValue(true);

        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        root.querySelector<HTMLButtonElement>('.account > button')!.click();
        fixture.detectChanges();
        root.querySelector<HTMLButtonElement>('#workspace-account button')!.click();
        await fixture.whenStable();

        expect(authMock.logout).toHaveBeenCalledOnce();
        expect(navigateSpy)
            .toHaveBeenCalledWith('/login');
    });

    it('hides Recruiter menu for Candidate', () => {
        fixture.detectChanges();

        const content = fixture.nativeElement.textContent;

        expect(content)
            .not.toContain('Quản lý tin tuyển dụng');

        expect(content)
            .not.toContain('Tạo tin tuyển dụng');
    });

    it('shows Recruiter menu for Recruiter', () => {
        authMock.getCurrentRole.mockReturnValue('RECRUITER');

        fixture.detectChanges();

        const content = fixture.nativeElement.textContent;

        expect(content)
            .toContain('Quản lý tin tuyển dụng');

        expect(content)
            .toContain('Tạo tin tuyển dụng');
    });

    it('hides Recruiter menu when unauthenticated', () => {
        authMock.hasAccessToken.mockReturnValue(false);

        fixture.detectChanges();

        const content = fixture.nativeElement.textContent;

        expect(content)
            .not.toContain('Quản lý tin tuyển dụng');

        expect(content)
            .not.toContain('Tạo tin tuyển dụng');
    });

    it('shows the current profile display name', () => {
        authMock.getDisplayName.mockReturnValue('Updated Candidate');
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('Updated Candidate');
    });

    it('keeps all Candidate modules visible including My Applications', () => {
        fixture.detectChanges();
        const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a'))
            .map(a => a.getAttribute('href'));
        for (const path of ['/candidate/profile', '/candidate/cvs', '/candidate/favorites', '/candidate/applications']) {
            expect(links).toContain(path);
        }
    });

    it.each(['RECRUITER', 'GUEST'])('hides Candidate modules for %s', role => {
        authMock.hasAccessToken.mockReturnValue(role !== 'GUEST');
        authMock.getCurrentRole.mockReturnValue(role === 'GUEST' ? null : role);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        for (const path of ['/candidate/profile', '/candidate/cvs', '/candidate/favorites', '/candidate/applications']) {
            expect(el.querySelector(`a[href="${path}"]`)).toBeNull();
        }
    });
    it('keeps one main landmark and does not fetch recruiter data for Candidate', () => {
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelectorAll('main')).toHaveLength(1);
        expect(getRecruiterJobs).not.toHaveBeenCalled();
    });

    it('uses the recruiter API count and rows and supports retry', () => {
        authMock.getCurrentRole.mockReturnValue('RECRUITER');
        getRecruiterJobs.mockReturnValueOnce(throwError(() => new Error('QA error'))).mockReturnValue(of({
            items: [{ jobId: 'job-1', title: 'Kỹ sư dữ liệu', companyName: 'Recruitly', status: 'OPEN', createdAt: '2026-01-04' }],
            totalCount: 2, page: 1, pageSize: 4, totalPages: 1,
        }));
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        expect(root.querySelector('.metric')).toBeNull();
        expect(getRecruiterJobs).toHaveBeenCalledExactlyOnceWith(1, 4);
        root.querySelector<HTMLButtonElement>('app-page-state button')!.click();
        fixture.detectChanges();
        expect(getRecruiterJobs).toHaveBeenNthCalledWith(2, 1, 4);
        expect(root.querySelector('.metric strong')?.textContent).toBe('2');
        expect(root.querySelector('.job-list')?.textContent).toContain('Kỹ sư dữ liệu');
    });

    it('shows only real recruiter destinations and marks the most specific route active', () => {
        router.resetConfig(['dashboard', 'recruiter/jobs', 'recruiter/jobs/create',
            'recruiter/jobs/:jobId/applications', 'candidate/profile']
            .map(path => ({ path, component: Dashboard })));
        const create = createWorkspaceNavigationModel(router, '/recruiter/jobs/create?draft=1', true, 'RECRUITER');
        expect(create.primaryLinks.filter(link => link.active).map(link => link.path))
            .toEqual(['/recruiter/jobs/create']);
        expect(create.primaryLinks.some(link => link.path.startsWith('/candidate'))).toBe(false);
        const candidates = createWorkspaceNavigationModel(router, '/recruiter/jobs/job-1/applications', true, 'RECRUITER');
        expect(candidates.primaryLinks.filter(link => link.active).map(link => link.path))
            .toEqual(['/recruiter/jobs/job-1/applications']);
        const overview = createWorkspaceNavigationModel(router, '/dashboard', true, 'RECRUITER');
        expect(overview.primaryLinks.some(link => link.path.endsWith('/applications'))).toBe(false);
    });

    it('keeps the session if navigation to login is canceled', async () => {
        vi.spyOn(router, 'navigateByUrl').mockResolvedValue(false);
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        root.querySelector<HTMLButtonElement>('.account > button')!.click();
        fixture.detectChanges();
        const logout = root.querySelector<HTMLButtonElement>('#workspace-account button')!;
        logout.click();
        await fixture.whenStable();
        fixture.detectChanges();
        expect(authMock.logout).not.toHaveBeenCalled();
        expect(logout.disabled).toBe(false);
    });

    it('loads Recruiter preview automatically, shows loading and never requests twice while pending', () => {
        authMock.getCurrentRole.mockReturnValue('RECRUITER');
        const request = new Subject<unknown>();
        getRecruiterJobs.mockReturnValue(request);
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        expect(root.querySelector('[role="status"]')?.textContent).toContain('Đang tải');
        expect(root.querySelector('.preview-jobs')).toBeNull();
        fixture.componentInstance['loadRecentJobs']();
        expect(getRecruiterJobs).toHaveBeenCalledExactlyOnceWith(1, 4);
        request.next({ items: [], totalCount: 0 });
        request.complete();
        fixture.detectChanges();
        expect(root.textContent).toContain('Bạn chưa có tin tuyển dụng.');
    });

    it.each([401, 403])('handles recruiter HTTP %s without a retry CTA', status => {
        authMock.getCurrentRole.mockReturnValue('RECRUITER');
        getRecruiterJobs.mockReturnValue(throwError(() => ({ status })));
        const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        expect(root.querySelector('app-page-state button')).toBeNull();
        if (status === 401) {
            expect(authMock.clearSession).toHaveBeenCalledOnce();
            expect(navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
        } else {
            expect(root.textContent).toContain('Bạn không có quyền');
            expect(authMock.clearSession).not.toHaveBeenCalled();
            expect(navigate).not.toHaveBeenCalled();
        }
    });

    it('finds configured child routes and ignores query and fragment for active state', () => {
        router.resetConfig([{ path: 'candidate', children: [
            { path: 'profile', component: Dashboard },
            { path: 'applications', children: [
                { path: '', component: Dashboard }, { path: ':id', component: Dashboard },
            ] },
        ] }]);
        const navigation = createWorkspaceNavigationModel(router, '/candidate/applications/123?page=2#list', true, 'CANDIDATE');
        expect(navigation.primaryLinks.find(link => link.path === '/candidate/profile')).toBeDefined();
        expect(navigation.primaryLinks.find(link => link.path === '/candidate/applications'))
            .toMatchObject({ active: true, current: false });
    });

    it('preserves the session when a real canDeactivate guard rejects workspace logout', async () => {
        const canDeactivate = vi.fn(() => false);
        router.resetConfig([
            { path: 'dashboard', component: Dashboard, canDeactivate: [canDeactivate] },
            { path: 'login', component: Dashboard },
        ]);
        const harness = await RouterTestingHarness.create('/dashboard');
        const root = harness.routeNativeElement!;
        root.querySelector<HTMLButtonElement>('.account-toggle')!.click();
        harness.detectChanges();
        root.querySelector<HTMLButtonElement>('#workspace-account button')!.click();
        await harness.fixture.whenStable();
        expect(canDeactivate).toHaveBeenCalledOnce();
        expect(router.url).toBe('/dashboard');
        expect(authMock.logout).not.toHaveBeenCalled();
    });
});
