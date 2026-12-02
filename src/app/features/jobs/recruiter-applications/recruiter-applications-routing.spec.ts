import { Component } from '@angular/core';

import {
    TestBed
} from '@angular/core/testing';

import {
    provideRouter,
    Router
} from '@angular/router';

import {
    RouterTestingHarness
} from '@angular/router/testing';

import {
    provideHttpClient
} from '@angular/common/http';

import {
    HttpTestingController,
    provideHttpClientTesting
} from '@angular/common/http/testing';

import {
    beforeEach,
    afterEach,
    describe,
    expect,
    it
} from 'vitest';

import { Auth } from '../../../core/services/auth';
import { roleGuard } from '../../../core/guards/role-guard';

import {
    RecruiterApplications
} from './recruiter-applications';

import {
    RecruiterApplicationDetail
} from '../recruiter-application-detail/recruiter-application-detail';

import {
    RecruiterApplicationsResponse,
    RecruiterApplicationDetailResponse
} from '../../../core/models/recruiter-application.model';

@Component({
    standalone: true,
    template: '<h1>Login</h1>'
})
class LoginStub { }

@Component({
    standalone: true,
    template: '<h1>Dashboard</h1>'
})
class DashboardStub { }

describe('Recruiter Applications Routing - SCRUM-187', () => {

    let http: HttpTestingController;
    let router: Router;
    let auth: Auth;

    const listUrl = (jobId: string) =>
        `/recruiter/jobs/${jobId}/applications`;

    const detailUrl = (
        jobId: string,
        applicationId: string
    ) => `${listUrl(jobId)}/${applicationId}`;

    function loginAs(role: string): void {
        localStorage.setItem(
            'auth_user',
            JSON.stringify({
                userId: 'U1',
                username: 'test-user',
                role
            })
        );

        auth.setAccessToken('test-access-token');
    }

    function mockDetail(
        jobId = 'J1',
        applicationId = 'A1'
    ): RecruiterApplicationDetailResponse {
        return {
            applicationId,
            jobId,
            jobTitle: `Job ${jobId}`,
            candidateId: 'C1',
            candidateName: 'Alice Nguyen',
            candidateEmail: 'alice@example.com',
            candidatePhoneNumber: '0912345678',
            cvId: 'CV-01',
            status: 'APPLIED',
            coverLetter: 'Test cover letter',
            appliedAtUtc: '2026-01-01T08:00:00Z'
        };
    }

    function mockList(
        jobId = 'J1',
        page = 1,
        pageSize = 10
    ): RecruiterApplicationsResponse {
        return {
            jobId,
            jobTitle: `Job ${jobId}`,
            items: [mockDetail(jobId)],
            totalCount: 50,
            totalPages: Math.ceil(50 / pageSize),
            page,
            pageSize
        };
    }

    function expectListRequest(jobId: string) {
        return http.expectOne(request =>
            request.method === 'GET' &&
            request.url.endsWith(listUrl(jobId))
        );
    }

    function expectDetailRequest(
        jobId: string,
        applicationId: string
    ) {
        return http.expectOne(request =>
            request.method === 'GET' &&
            request.url.endsWith(
                detailUrl(jobId, applicationId)
            )
        );
    }

    beforeEach(async () => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('auth_user');

        await TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideHttpClientTesting(),

                provideRouter([
                    {
                        path: 'login',
                        component: LoginStub
                    },
                    {
                        path: 'dashboard',
                        component: DashboardStub
                    },
                    {
                        path: 'recruiter/jobs/:jobId/applications/:applicationId',
                        component: RecruiterApplicationDetail,
                        canActivate: [roleGuard]
                    },
                    {
                        path: 'recruiter/jobs/:jobId/applications',
                        component: RecruiterApplications,
                        canActivate: [roleGuard]
                    }
                ])
            ]
        }).compileComponents();

        http = TestBed.inject(HttpTestingController);
        router = TestBed.inject(Router);
        auth = TestBed.inject(Auth);
    });

    afterEach(() => {
        http.verify();

        auth.clearSession();
    });

    // RT-01: Guest cannot access Application List

    it('should redirect guest from application list to login',
        async () => {

            const harness =
                await RouterTestingHarness.create();

            await harness.navigateByUrl(
                listUrl('J1'),
                LoginStub
            );

            expect(router.url).toBe('/login');

            http.expectNone(request =>
                request.url.includes('/applications')
            );
        });

    // RT-02: Guest cannot access Application Detail

    it('should redirect guest from application detail to login',
        async () => {

            const harness =
                await RouterTestingHarness.create();

            await harness.navigateByUrl(
                detailUrl('J1', 'A1'),
                LoginStub
            );

            expect(router.url).toBe('/login');

            http.expectNone(request =>
                request.url.includes('/applications')
            );
        });

    // RT-03: Candidate cannot access Application List

    it('should redirect candidate from application list to dashboard',
        async () => {

            loginAs('CANDIDATE');

            const harness =
                await RouterTestingHarness.create();

            await harness.navigateByUrl(
                listUrl('J1'),
                DashboardStub
            );

            expect(router.url).toBe('/dashboard');

            http.expectNone(request =>
                request.url.includes('/applications')
            );
        });

    // RT-04: Candidate cannot access Application Detail

    it('should redirect candidate from application detail to dashboard',
        async () => {

            loginAs('CANDIDATE');

            const harness =
                await RouterTestingHarness.create();

            await harness.navigateByUrl(
                detailUrl('J1', 'A1'),
                DashboardStub
            );

            expect(router.url).toBe('/dashboard');

            http.expectNone(request =>
                request.url.includes('/applications')
            );
        });

    // RT-05: Recruiter switches between Job IDs

    it('should reload applications when job ID changes',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            const firstComponent =
                await harness.navigateByUrl(
                    listUrl('J1'),
                    RecruiterApplications
                );

            expectListRequest('J1')
                .flush(mockList('J1'));

            expect(firstComponent.jobId).toBe('J1');

            const secondComponent =
                await harness.navigateByUrl(
                    listUrl('J2'),
                    RecruiterApplications
                );

            expectListRequest('J2')
                .flush(mockList('J2'));

            expect(secondComponent).toBe(firstComponent);

            expect(secondComponent.jobId).toBe('J2');

            expect(secondComponent.result()?.jobId)
                .toBe('J2');
        });

    // RT-06: Recruiter switches between Application IDs

    it('should reload detail when application ID changes',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            const firstComponent =
                await harness.navigateByUrl(
                    detailUrl('J1', 'A1'),
                    RecruiterApplicationDetail
                );

            expectDetailRequest('J1', 'A1')
                .flush(mockDetail('J1', 'A1'));

            const secondComponent =
                await harness.navigateByUrl(
                    detailUrl('J1', 'A2'),
                    RecruiterApplicationDetail
                );

            expectDetailRequest('J1', 'A2')
                .flush(mockDetail('J1', 'A2'));

            expect(secondComponent).toBe(firstComponent);

            expect(secondComponent.applicationId)
                .toBe('A2');

            expect(
                secondComponent.application()?.applicationId
            ).toBe('A2');
        });

    // RT-07: Cancel stale list request

    it('should cancel previous list request when job changes',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            await harness.navigateByUrl(
                listUrl('J1'),
                RecruiterApplications
            );

            const oldRequest = expectListRequest('J1');

            const component =
                await harness.navigateByUrl(
                    listUrl('J2'),
                    RecruiterApplications
                );

            expect(oldRequest.cancelled).toBe(true);

            expectListRequest('J2')
                .flush(mockList('J2'));

            expect(component.result()?.jobId)
                .toBe('J2');

            expect(component.loading()).toBe(false);
        });

    // RT-08: Cancel stale detail request

    it('should cancel previous detail request when application changes',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            await harness.navigateByUrl(
                detailUrl('J1', 'A1'),
                RecruiterApplicationDetail
            );

            const oldRequest =
                expectDetailRequest('J1', 'A1');

            const component =
                await harness.navigateByUrl(
                    detailUrl('J1', 'A2'),
                    RecruiterApplicationDetail
                );

            expect(oldRequest.cancelled).toBe(true);

            expectDetailRequest('J1', 'A2')
                .flush(mockDetail('J1', 'A2'));

            expect(
                component.application()?.applicationId
            ).toBe('A2');

            expect(component.loading()).toBe(false);
        });
    // RT-09: Restore filters from URL

    it('should restore search filters and pagination from URL',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            const component =
                await harness.navigateByUrl(
                    `${listUrl('J1')}?search=Alice&status=APPLIED&page=2&pageSize=20`,
                    RecruiterApplications
                );

            const request = expectListRequest('J1');

            expect(request.request.params.get('search'))
                .toBe('Alice');

            expect(request.request.params.get('status'))
                .toBe('APPLIED');

            expect(request.request.params.get('page'))
                .toBe('2');

            expect(request.request.params.get('pageSize'))
                .toBe('20');

            request.flush(mockList('J1', 2, 20));

            expect(component.search()).toBe('Alice');

            expect(component.selectedStatus())
                .toBe('APPLIED');

            expect(component.currentPage()).toBe(2);

            expect(component.pageSize()).toBe(20);
        });

    // RT-10: Preserve filters through List -> Detail -> List

    it('should preserve filters when viewing detail and returning to list',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            const initialUrl =
                `${listUrl('J1')}?search=Alice&status=APPLIED&page=2&pageSize=20`;

            await harness.navigateByUrl(
                initialUrl,
                RecruiterApplications
            );

            expectListRequest('J1')
                .flush(mockList('J1', 2, 20));

            harness.detectChanges();

            const detailLink =
                harness.routeNativeElement!
                    .querySelector<HTMLAnchorElement>(
                        '.detail-link'
                    )!;

            expect(detailLink).toBeTruthy();

            const detailHref =
                detailLink.getAttribute('href')!;

            await harness.navigateByUrl(
                detailHref,
                RecruiterApplicationDetail
            );

            expectDetailRequest('J1', 'A1')
                .flush(mockDetail('J1', 'A1'));

            expect(
                router.parseUrl(router.url).queryParams
            ).toEqual({
                search: 'Alice',
                status: 'APPLIED',
                page: '2',
                pageSize: '20'
            });

            harness.detectChanges();

            const backLink =
                harness.routeNativeElement!
                    .querySelector<HTMLAnchorElement>(
                        '.back-link'
                    )!;

            expect(backLink).toBeTruthy();

            const backHref =
                backLink.getAttribute('href')!;

            const restoredComponent =
                await harness.navigateByUrl(
                    backHref,
                    RecruiterApplications
                );

            const request = expectListRequest('J1');

            expect(request.request.params.get('search'))
                .toBe('Alice');

            expect(request.request.params.get('status'))
                .toBe('APPLIED');

            expect(request.request.params.get('page'))
                .toBe('2');

            expect(request.request.params.get('pageSize'))
                .toBe('20');

            request.flush(mockList('J1', 2, 20));

            expect(restoredComponent.search())
                .toBe('Alice');

            expect(restoredComponent.selectedStatus())
                .toBe('APPLIED');

            expect(restoredComponent.currentPage())
                .toBe(2);

            expect(restoredComponent.pageSize())
                .toBe(20);
        });

    // RT-11: Normalize invalid query parameters

    it('should normalize invalid filter and pagination values',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            const component =
                await harness.navigateByUrl(
                    `${listUrl('J1')}?status=INVALID&page=-3&pageSize=999`,
                    RecruiterApplications
                );

            const request = expectListRequest('J1');

            expect(request.request.params.has('status'))
                .toBe(false);

            expect(request.request.params.get('page'))
                .toBe('1');

            expect(request.request.params.get('pageSize'))
                .toBe('10');

            request.flush(mockList('J1'));

            expect(component.selectedStatus())
                .toBe('ALL');

            expect(component.currentPage()).toBe(1);

            expect(component.pageSize()).toBe(10);
        });

    // RT-12: Cancel stale request when query parameters change

    it('should cancel previous request when search query changes',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            const firstComponent =
                await harness.navigateByUrl(
                    `${listUrl('J1')}?search=Alice`,
                    RecruiterApplications
                );

            const oldRequest = expectListRequest('J1');

            expect(oldRequest.request.params.get('search'))
                .toBe('Alice');

            const secondComponent =
                await harness.navigateByUrl(
                    `${listUrl('J1')}?search=Bob`,
                    RecruiterApplications
                );

            expect(secondComponent).toBe(firstComponent);

            expect(oldRequest.cancelled).toBe(true);

            const newRequest = expectListRequest('J1');

            expect(newRequest.request.params.get('search'))
                .toBe('Bob');

            const response = mockList('J1');

            response.items[0].candidateName = 'Bob Nguyen';

            newRequest.flush(response);

            expect(secondComponent.search()).toBe('Bob');

            expect(
                secondComponent.items()[0].candidateName
            ).toBe('Bob Nguyen');

            expect(secondComponent.loading()).toBe(false);
        });
    // RT-13: Expired session on Application List

    it('should clear session and redirect to login when list returns 401',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            await harness.navigateByUrl(
                listUrl('J1'),
                RecruiterApplications
            );

            expect(auth.isAuthenticated()).toBe(true);

            expect(localStorage.getItem('access_token'))
                .not.toBeNull();

            expect(localStorage.getItem('auth_user'))
                .not.toBeNull();

            expectListRequest('J1').flush(
                { message: 'Unauthorized' },
                {
                    status: 401,
                    statusText: 'Unauthorized'
                }
            );

            await harness.fixture.whenStable();

            expect(auth.isAuthenticated()).toBe(false);

            expect(auth.hasAccessToken()).toBe(false);

            expect(localStorage.getItem('access_token'))
                .toBeNull();

            expect(localStorage.getItem('auth_user'))
                .toBeNull();

            expect(router.url).toBe('/login');
        });

    // RT-14: Expired session on Application Detail

    it('should clear session and redirect to login when detail returns 401',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            await harness.navigateByUrl(
                detailUrl('J1', 'A1'),
                RecruiterApplicationDetail
            );

            expect(auth.isAuthenticated()).toBe(true);

            expectDetailRequest('J1', 'A1').flush(
                { message: 'Unauthorized' },
                {
                    status: 401,
                    statusText: 'Unauthorized'
                }
            );

            await harness.fixture.whenStable();

            expect(auth.isAuthenticated()).toBe(false);

            expect(auth.hasAccessToken()).toBe(false);

            expect(localStorage.getItem('access_token'))
                .toBeNull();

            expect(localStorage.getItem('auth_user'))
                .toBeNull();

            expect(router.url).toBe('/login');
        });

    // RT-15: Preserve session on HTTP 403

    it('should preserve session when list returns 403',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            const component =
                await harness.navigateByUrl(
                    listUrl('J1'),
                    RecruiterApplications
                );

            expectListRequest('J1').flush(
                { message: 'Forbidden' },
                {
                    status: 403,
                    statusText: 'Forbidden'
                }
            );

            await harness.fixture.whenStable();

            expect(auth.isAuthenticated()).toBe(true);

            expect(auth.getAccessToken())
                .toBe('test-access-token');

            expect(auth.getCurrentRole())
                .toBe('RECRUITER');

            expect(localStorage.getItem('auth_user'))
                .not.toBeNull();

            expect(router.url).toBe(listUrl('J1'));

            expect(component.error())
                .toContain('Bạn không có quyền');

            expect(component.loading()).toBe(false);
        });

    // RT-16: Prevent access after session invalidation

    it('should block protected routes after session expires',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            await harness.navigateByUrl(
                listUrl('J1'),
                RecruiterApplications
            );

            expectListRequest('J1').flush(
                { message: 'Unauthorized' },
                {
                    status: 401,
                    statusText: 'Unauthorized'
                }
            );

            await harness.fixture.whenStable();

            expect(router.url).toBe('/login');

            expect(auth.isAuthenticated()).toBe(false);

            await harness.navigateByUrl(
                detailUrl('J1', 'A1'),
                LoginStub
            );

            expect(router.url).toBe('/login');

            http.expectNone(request =>
                request.url.includes('/applications')
            );
        });
});