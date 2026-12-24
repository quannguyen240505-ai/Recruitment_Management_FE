
import { TestBed } from '@angular/core/testing';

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

import { routes } from '../../../app.routes';

import { Auth } from '../../../core/services/auth';

import {
    JobStatus,
    RecruiterJobsResponse
} from '../../../core/services/job';

import {
    RecruiterApplicationsResponse,
    RecruiterApplicationDetailResponse
} from '../../../core/models/recruiter-application.model';

import {
    Dashboard
} from '../../dashboard/dashboard/dashboard';

import {
    RecruiterJobs
} from '../recruiter-jobs/recruiter-jobs';

import {
    RecruiterApplications
} from './recruiter-applications';

import {
    RecruiterApplicationDetail
} from '../recruiter-application-detail/recruiter-application-detail';

describe('Recruiter Applications Navigation - SCRUM-186', () => {

    let http: HttpTestingController;
    let router: Router;
    let auth: Auth;

    const jobsUrl = '/recruiter/jobs';

    const listUrl = (jobId: string) =>
        `${jobsUrl}/${jobId}/applications`;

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

    function mockJobs(
        jobId = 'J1',
        status: JobStatus = 'OPEN'
    ): RecruiterJobsResponse {
        return {
            items: [
                {
                    jobId,
                    title: `Job ${jobId}`,
                    status,
                    companyName: 'Test Company',
                    deadline: '2026-12-31T00:00:00Z',
                    createdAt: '2026-12-01T08:00:00Z'
                }
            ],
            totalCount: 1,
            page: 1,
            pageSize: 10,
            totalPages: 1
        };
    }

    function mockDetail(
        jobId = 'J1',
        applicationId = 'A1'
    ): RecruiterApplicationDetailResponse {
        return {
            statusVersion: 0,
            canScheduleInterview: false,
            interviewId: null,
            hasInterviewResult: false,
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
            appliedAtUtc: '2026-12-01T09:00:00Z'
        };
    }

    function mockApplications(
        jobId = 'J1'
    ): RecruiterApplicationsResponse {
        return {
            jobId,
            jobTitle: `Job ${jobId}`,
            items: [mockDetail(jobId)],
            totalCount: 1,
            page: 1,
            pageSize: 10,
            totalPages: 1
        };
    }

    function expectJobsRequest() {
        return http.expectOne(request =>
            request.method === 'GET' &&
            request.url.endsWith(jobsUrl)
        );
    }

    function expectApplicationsRequest(jobId: string) {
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

    function findLink(
        harness: RouterTestingHarness,
        href: string
    ): HTMLAnchorElement {

        const links = Array.from(
            harness.routeNativeElement!
                .querySelectorAll<HTMLAnchorElement>('a')
        );

        const link = links.find(item =>
            item.getAttribute('href') === href
        );

        expect(link).toBeDefined();

        return link!;
    }

    beforeEach(async () => {

        localStorage.removeItem('access_token');
        localStorage.removeItem('auth_user');

        await TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideHttpClientTesting(),

                // Use actual application routes.
                provideRouter(routes)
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

    // NAV-01: Dashboard -> My Jobs

    it('should navigate recruiter from dashboard to my jobs',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            await harness.navigateByUrl(
                '/dashboard',
                Dashboard
            );

            // Dashboard owns a separate four-row preview request.
            const preview = expectJobsRequest();
            expect(preview.request.params.get('pageSize')).toBe('4');
            preview.flush({ ...mockJobs(), pageSize: 4 });

            harness.detectChanges();

            const jobsLink = findLink(
                harness,
                jobsUrl
            );

            const component =
                await harness.navigateByUrl(
                    jobsLink.getAttribute('href')!,
                    RecruiterJobs
                );

            expectJobsRequest().flush(mockJobs());

            harness.detectChanges();

            expect(router.url).toBe(jobsUrl);

            expect(component.jobs().length).toBe(1);

            expect(component.jobs()[0].jobId).toBe('J1');

            expect(
                harness.routeNativeElement!.textContent
            ).toContain('Job J1');
        });

    // NAV-02: My Jobs -> Applications

    it('should navigate from my jobs to the correct application list',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            await harness.navigateByUrl(
                jobsUrl,
                RecruiterJobs
            );

            expectJobsRequest().flush(mockJobs('J2'));

            harness.detectChanges();

            const applicationsLink = findLink(
                harness,
                listUrl('J2')
            );

            const component =
                await harness.navigateByUrl(
                    applicationsLink.getAttribute('href')!,
                    RecruiterApplications
                );

            expectApplicationsRequest('J2')
                .flush(mockApplications('J2'));

            harness.detectChanges();

            expect(router.url).toBe(listUrl('J2'));

            expect(component.jobId).toBe('J2');

            expect(component.items().length).toBe(1);

            expect(component.items()[0].candidateName)
                .toBe('Alice Nguyen');
        });

    // NAV-03: Full navigation flow

    it('should navigate from dashboard through jobs and applications to detail',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            // Step 1: Dashboard

            await harness.navigateByUrl(
                '/dashboard',
                Dashboard
            );

            // Dashboard owns a separate four-row preview request.
            const preview = expectJobsRequest();
            expect(preview.request.params.get('pageSize')).toBe('4');
            preview.flush({ ...mockJobs(), pageSize: 4 });

            harness.detectChanges();

            const jobsLink = findLink(
                harness,
                jobsUrl
            );

            // Step 2: My Jobs

            await harness.navigateByUrl(
                jobsLink.getAttribute('href')!,
                RecruiterJobs
            );

            expectJobsRequest().flush(mockJobs('J1'));

            harness.detectChanges();

            const applicationsLink = findLink(
                harness,
                listUrl('J1')
            );

            // Step 3: Applications List

            await harness.navigateByUrl(
                applicationsLink.getAttribute('href')!,
                RecruiterApplications
            );

            expectApplicationsRequest('J1')
                .flush(mockApplications('J1'));

            harness.detectChanges();

            const detailLink =
                harness.routeNativeElement!
                    .querySelector<HTMLAnchorElement>(
                        'a.detail-link'
                    );

            expect(detailLink).not.toBeNull();

            const href = detailLink!.getAttribute('href')!;

            expect(href.split('?')[0])
                .toBe(detailUrl('J1', 'A1'));

            // Step 4: Application Detail

            const component =
                await harness.navigateByUrl(
                    href,
                    RecruiterApplicationDetail
                );

            expectDetailRequest('J1', 'A1')
                .flush(mockDetail('J1', 'A1'));

            harness.detectChanges();

            expect(component.jobId).toBe('J1');

            expect(component.applicationId).toBe('A1');

            expect(
                component.application()?.candidateName
            ).toBe('Alice Nguyen');

            expect(
                harness.routeNativeElement!.textContent
            ).toContain('Alice Nguyen');

            expect(router.url.split('?')[0])
                .toBe(detailUrl('J1', 'A1'));
        });

    // NAV-04: CLOSED Job still exposes applications

    it('should allow recruiter to view applications of a closed job',
        async () => {

            loginAs('RECRUITER');

            const harness =
                await RouterTestingHarness.create();

            await harness.navigateByUrl(
                jobsUrl,
                RecruiterJobs
            );

            expectJobsRequest().flush(
                mockJobs('J1', 'CLOSED')
            );

            harness.detectChanges();

            expect(
                harness.routeNativeElement!.textContent
            ).toContain('Đã đóng');

            const applicationsLink = findLink(
                harness,
                listUrl('J1')
            );

            const component =
                await harness.navigateByUrl(
                    applicationsLink.getAttribute('href')!,
                    RecruiterApplications
                );

            expectApplicationsRequest('J1')
                .flush(mockApplications('J1'));

            expect(component.items().length).toBe(1);

            expect(router.url).toBe(listUrl('J1'));
        });

    // NAV-05: Candidate cannot enter recruiter flow

    it('should hide recruiter menu and block recruiter routes for candidate',
        async () => {

            loginAs('CANDIDATE');

            const harness =
                await RouterTestingHarness.create();

            await harness.navigateByUrl(
                '/dashboard',
                Dashboard
            );

            harness.detectChanges();

            const recruiterLink =
                harness.routeNativeElement!
                    .querySelector(
                        'a[href="/recruiter/jobs"]'
                    );

            expect(recruiterLink).toBeNull();

            await harness.navigateByUrl(
                jobsUrl,
                Dashboard
            );

            expect(router.url).toBe('/dashboard');

            await harness.navigateByUrl(
                listUrl('J1'),
                Dashboard
            );

            expect(router.url).toBe('/dashboard');

            await harness.navigateByUrl(
                detailUrl('J1', 'A1'),
                Dashboard
            );

            expect(router.url).toBe('/dashboard');

            http.expectNone(request =>
                request.url.includes('/recruiter/jobs')
            );
        });
});
