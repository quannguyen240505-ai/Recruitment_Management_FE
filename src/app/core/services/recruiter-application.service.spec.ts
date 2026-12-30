import {
    HttpErrorResponse,
    HttpResponse,
    provideHttpClient,
    withInterceptors
} from '@angular/common/http';

import { Auth } from './auth';
import { authInterceptor } from '../interceptors/auth-interceptor';

import {
    HttpTestingController,
    provideHttpClientTesting
} from '@angular/common/http/testing';

import { TestBed } from '@angular/core/testing';

import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it
} from 'vitest';

import { environment } from '../../../environments/environment';

import {
    RecruiterApplicationService
} from './recruiter-application.service';

import {
    RecruiterApplicationsResponse,
    RecruiterApplicationDetailResponse
} from '../models/recruiter-application.model';

describe('RecruiterApplicationService - SCRUM-187', () => {
    let service: RecruiterApplicationService;
    let http: HttpTestingController;

    const baseUrl =
        `${environment.apiUrl}/recruiter/jobs`;

    const listUrl =
        `${baseUrl}/J1/applications`;

    const detailUrl =
        `${listUrl}/A1`;

    const mockDetail: RecruiterApplicationDetailResponse = {
        statusVersion: 0,
        canScheduleInterview: false,
        interviewId: null,
        hasInterviewResult: false,
        applicationId: 'A1',
        jobId: 'J1',
        jobTitle: 'Backend Developer',
        candidateId: 'C1',
        candidateName: 'Alice Nguyen',
        candidateEmail: 'alice@example.com',
        candidatePhoneNumber: '0912345678',
        cvId: 'CV-01',
        status: 'APPLIED',
        coverLetter: 'Test cover letter',
        appliedAtUtc: '2026-01-01T08:00:00Z'
    };

    const mockList: RecruiterApplicationsResponse = {
        jobId: 'J1',
        jobTitle: 'Backend Developer',
        items: [mockDetail],
        totalCount: 1,
        page: 1,
        pageSize: 10,
        totalPages: 1
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                {
                    provide: Auth,
                    useValue: {
                        getAccessToken: () => 'test-access-token'
                    }
                },
                provideHttpClient(
                    withInterceptors([authInterceptor])
                ),
                provideHttpClientTesting()
            ]
        });

        service = TestBed.inject(
            RecruiterApplicationService
        );

        http = TestBed.inject(
            HttpTestingController
        );
    });

    afterEach(() => {
        http.verify();
    });

    it('should create service', () => {
        expect(service).toBeTruthy();
    });

    it('should GET applications with default pagination', () => {
        let result: RecruiterApplicationsResponse | undefined;

        service.getApplications('J1').subscribe(
            response => result = response
        );

        const req = http.expectOne(r =>
            r.method === 'GET' && r.url === listUrl
        );

        expect(req.request.params.get('page')).toBe('1');

        expect(req.request.params.get('pageSize')).toBe('10');

        expect(req.request.params.has('search')).toBe(false);

        expect(req.request.params.has('status')).toBe(false);

        req.flush(mockList);

        expect(result).toEqual(mockList);
    });

    it('should send search and trim whitespace', () => {
        service.getApplications('J1', {
            search: '  Alice  '
        }).subscribe();

        const req = http.expectOne(r =>
            r.url === listUrl
        );

        expect(
            req.request.params.get('search')
        ).toBe('Alice');

        req.flush(mockList);
    });

    it('should omit blank search', () => {
        service.getApplications('J1', {
            search: '   '
        }).subscribe();

        const req = http.expectOne(r =>
            r.url === listUrl
        );

        expect(
            req.request.params.has('search')
        ).toBe(false);

        req.flush(mockList);
    });

    it('should send status filter', () => {
        service.getApplications('J1', {
            status: 'APPLIED'
        }).subscribe();

        const req = http.expectOne(r =>
            r.url === listUrl
        );

        expect(
            req.request.params.get('status')
        ).toBe('APPLIED');

        req.flush(mockList);
    });

    it('should send custom pagination', () => {
        service.getApplications('J1', {
            page: 2,
            pageSize: 5
        }).subscribe();

        const req = http.expectOne(r =>
            r.url === listUrl
        );

        expect(
            req.request.params.get('page')
        ).toBe('2');

        expect(
            req.request.params.get('pageSize')
        ).toBe('5');

        req.flush({
            ...mockList,
            page: 2,
            pageSize: 5
        });
    });

    it('should send combined filters', () => {
        service.getApplications('J1', {
            search: 'Alice',
            status: 'APPLIED',
            page: 1,
            pageSize: 20
        }).subscribe();

        const req = http.expectOne(r =>
            r.url === listUrl
        );

        expect(req.request.params.get('search')).toBe('Alice');
        expect(req.request.params.get('status')).toBe('APPLIED');
        expect(req.request.params.get('page')).toBe('1');
        expect(req.request.params.get('pageSize')).toBe('20');

        req.flush(mockList);
    });

    it('should handle empty results', () => {
        let result: RecruiterApplicationsResponse | undefined;

        service.getApplications('J1').subscribe(
            response => result = response
        );

        const req = http.expectOne(r =>
            r.url === listUrl
        );

        req.flush({
            ...mockList,
            items: [],
            totalCount: 0,
            totalPages: 0
        });

        expect(result?.items).toEqual([]);
        expect(result?.totalCount).toBe(0);
    });

    it('should encode job identifier', () => {
        service.getApplications('job/001').subscribe();

        const req = http.expectOne(r =>
            r.url === `${baseUrl}/job%2F001/applications`
        );

        expect(req.request.method).toBe('GET');

        req.flush(mockList);
    });

    it('should GET application detail', () => {
        let result:
            RecruiterApplicationDetailResponse | undefined;

        service.getApplicationDetail(
            'J1',
            'A1'
        ).subscribe(response => result = response);

        const req = http.expectOne(detailUrl);

        expect(req.request.method).toBe('GET');

        req.flush(mockDetail);

        expect(result).toEqual(mockDetail);
    });

    it('should encode application identifier', () => {
        service.getApplicationDetail(
            'J1',
            'app/001'
        ).subscribe();

        const req = http.expectOne(
            `${listUrl}/app%2F001`
        );

        expect(req.request.method).toBe('GET');

        req.flush(mockDetail);
    });

    it.each([400, 401, 403, 404, 500])(
        'should propagate list HTTP %s error',
        status => {
            let receivedStatus = -1;

            service.getApplications('J1').subscribe({
                error: (error: HttpErrorResponse) => {
                    receivedStatus = error.status;
                }
            });

            const req = http.expectOne(r =>
                r.url === listUrl
            );

            req.flush(
                { title: 'Request failed' },
                {
                    status,
                    statusText: 'Request failed'
                }
            );

            expect(receivedStatus).toBe(status);
        }
    );

    it.each([401, 403, 404, 500])(
        'should propagate detail HTTP %s error',
        status => {
            let receivedStatus = -1;

            service.getApplicationDetail(
                'J1',
                'A1'
            ).subscribe({
                error: (error: HttpErrorResponse) => {
                    receivedStatus = error.status;
                }
            });

            const req = http.expectOne(detailUrl);

            req.flush(
                { title: 'Request failed' },
                {
                    status,
                    statusText: 'Request failed'
                }
            );

            expect(receivedStatus).toBe(status);
        }
    );

    // ============================================
    // SECURE SUBMITTED CV DOWNLOAD TESTS
    // ============================================

    it('should download submitted CV as Blob using JobId and ApplicationId', () => {
        const blob = new Blob(
            ['%PDF-1.7 mock CV content'],
            { type: 'application/pdf' }
        );

        let result: HttpResponse<Blob> | undefined;

        service.downloadSubmittedCv(
            'J1',
            'A1'
        ).subscribe(response => {
            result = response;
        });

        const req = http.expectOne(
            `${detailUrl}/cv/download`
        );

        expect(req.request.method).toBe('GET');

        expect(req.request.responseType).toBe('blob');

        expect(req.request.params.keys()).toEqual([]);

        req.flush(blob, {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition':
                    'attachment; filename="candidate-cv.pdf"'
            }
        });

        expect(result?.body).toBe(blob);

        expect(result?.headers.get(
            'Content-Disposition'
        )).toContain('candidate-cv.pdf');
    });

    it('should encode job and application identifiers for CV download', () => {
        service.downloadSubmittedCv(
            'job/001',
            'app/002'
        ).subscribe();

        const req = http.expectOne(
            `${baseUrl}/job%2F001/applications/app%2F002/cv/download`
        );

        expect(req.request.method).toBe('GET');

        expect(req.request.responseType).toBe('blob');

        req.flush(
            new Blob(['CV'], {
                type: 'application/pdf'
            })
        );
    });

    it('should download DOCX without converting the response', () => {
        const mime =
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

        const blob = new Blob(
            ['Mock DOCX content'],
            { type: mime }
        );

        let result: HttpResponse<Blob> | undefined;

        service.downloadSubmittedCv(
            'J1',
            'A1'
        ).subscribe(response => {
            result = response;
        });

        const req = http.expectOne(
            `${detailUrl}/cv/download`
        );

        req.flush(blob, {
            headers: {
                'Content-Type': mime
            }
        });

        expect(result?.body).toBe(blob);
        expect(result?.body?.type).toBe(mime);
    });

    it.each([401, 403, 404, 500])(
        'should propagate CV download HTTP %s error',
        status => {
            let receivedStatus = -1;

            service.downloadSubmittedCv(
                'J1',
                'A1'
            ).subscribe({
                error: (error: HttpErrorResponse) => {
                    receivedStatus = error.status;
                }
            });

            const req = http.expectOne(
                `${detailUrl}/cv/download`
            );

            req.flush(
                new Blob(
                    ['Request failed'],
                    { type: 'text/plain' }
                ),
                {
                    status,
                    statusText: 'Request failed'
                }
            );

            expect(receivedStatus).toBe(status);
        }
    );

    it('should propagate CV download network error', () => {
        let receivedStatus = -1;

        service.downloadSubmittedCv(
            'J1',
            'A1'
        ).subscribe({
            error: (error: HttpErrorResponse) => {
                receivedStatus = error.status;
            }
        });

        const req = http.expectOne(
            `${detailUrl}/cv/download`
        );

        req.error(new ProgressEvent('error'));

        expect(receivedStatus).toBe(0);
    });

    it('should attach Bearer JWT to secure CV download request', () => {
        service.downloadSubmittedCv('J1', 'A1').subscribe();

        const req = http.expectOne(
            `${detailUrl}/cv/download`
        );

        expect(req.request.method).toBe('GET');

        expect(
            req.request.headers.get('Authorization')
        ).toBe('Bearer test-access-token');

        expect(req.request.params.keys()).toEqual([]);

        expect(req.request.urlWithParams)
            .not.toContain('test-access-token');

        expect(req.request.responseType)
            .toBe('blob');

        req.flush(
            new Blob(
                ['%PDF-1.4 test content'],
                { type: 'application/pdf' }
            )
        );
    });

    // SCRUM-32 - Application status update
    it("should PATCH application status with the expected request body", () => {
        const body = {
            expectedStatus: "APPLIED",
            targetStatus: "UNDER_REVIEW",
            expectedVersion: 0
        } as const;
        const response = {
            applicationId: "A1",
            jobId: "J1",
            previousStatus: "APPLIED",
            statusVersion: 1,
            status: "UNDER_REVIEW",
            changedByUserId: "R1",
            changedAtUtc: "2026-12-09T10:30:00Z"
        };
        let result: unknown;
        service.updateApplicationStatus("J1", "A1", body)
            .subscribe(value => result = value);
        const req = http.expectOne(`${detailUrl}/status`);
        expect(req.request.method).toBe("PATCH");
        expect(req.request.body).toEqual(body);
        req.flush(response);
        expect(result).toEqual(response);
    });

    it("should encode identifiers in status update URL", () => {
        service.updateApplicationStatus("job/001", "app/002", {
            expectedStatus: "APPLIED",
            targetStatus: "UNDER_REVIEW",
            expectedVersion: 0
        }).subscribe();
        const req = http.expectOne(`${baseUrl}/job%2F001/applications/app%2F002/status`);
        expect(req.request.method).toBe("PATCH");
        req.flush({});
    });

    it("should attach Bearer JWT to status update request", () => {
        service.updateApplicationStatus("J1", "A1", {
            expectedStatus: "APPLIED",
            targetStatus: "UNDER_REVIEW",
            expectedVersion: 0
        }).subscribe();
        const req = http.expectOne(`${detailUrl}/status`);
        expect(req.request.headers.get("Authorization")).toBe("Bearer test-access-token");
        req.flush({});
    });

    it.each([400, 401, 403, 404, 409, 500])(
        "should propagate status update HTTP %s error", status => {
            let receivedStatus = -1;
            service.updateApplicationStatus("J1", "A1", {
                expectedStatus: "APPLIED",
                targetStatus: "UNDER_REVIEW",
                expectedVersion: 0
            }).subscribe({
                error: (error: HttpErrorResponse) => receivedStatus = error.status
            });
            const req = http.expectOne(`${detailUrl}/status`);
            req.flush({ title: "Request failed" }, { status, statusText: "Request failed" });
            expect(receivedStatus).toBe(status);
        }
    );

    it("should propagate network errors during status update", () => {
        let receivedStatus = -1;
        service.updateApplicationStatus("J1", "A1", {
            expectedStatus: "APPLIED",
            targetStatus: "UNDER_REVIEW",
            expectedVersion: 0
        }).subscribe({
            error: (error: HttpErrorResponse) => receivedStatus = error.status
        });
        const req = http.expectOne(`${detailUrl}/status`);
        req.error(new ProgressEvent("error"));
        expect(receivedStatus).toBe(0);
    });

});