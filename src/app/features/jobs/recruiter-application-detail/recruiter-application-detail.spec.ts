
import {
    HttpErrorResponse,
    HttpHeaders,
    HttpResponse
} from '@angular/common/http';

import { Auth } from '../../../core/services/auth';

import {
    ComponentFixture,
    TestBed
} from '@angular/core/testing';

import {
    ActivatedRoute,
    convertToParamMap,
    provideRouter,
    Router
} from '@angular/router';

import {
    BehaviorSubject,
    of,
    Subject,
    throwError
} from 'rxjs';

import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi
} from 'vitest';

import {
    RecruiterApplicationDetail
} from './recruiter-application-detail';

import {
    RecruiterApplicationService
} from '../../../core/services/recruiter-application.service';

import {
    RecruiterApplicationDetailResponse
} from '../../../core/models/recruiter-application.model';

describe('RecruiterApplicationDetail - SCRUM-187', () => {

    let fixture:
        ComponentFixture<RecruiterApplicationDetail>;

    let component: RecruiterApplicationDetail;

    let routeParams: BehaviorSubject<
        ReturnType<typeof convertToParamMap>
    >;

    const getApplicationDetail = vi.fn();
    const downloadSubmittedCv = vi.fn();
    const clearSession = vi.fn();

    const createObjectURL = vi.fn();
    const revokeObjectURL = vi.fn();

    let downloadedFilename: string;

    function mockDetail(): RecruiterApplicationDetailResponse {
        return {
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
    }

    function mockCvResponse(
        filename = 'candidate-cv.pdf'
    ): HttpResponse<Blob> {
        return new HttpResponse({
            body: new Blob(
                ['%PDF-1.7 submitted CV content'],
                { type: 'application/pdf' }
            ),
            headers: new HttpHeaders({
                'Content-Type': 'application/pdf',
                'Content-Disposition':
                    `attachment; filename="${filename}"`
            })
        });
    }

    beforeEach(async () => {
        getApplicationDetail.mockReset();
        downloadSubmittedCv.mockReset();
        clearSession.mockReset();

        createObjectURL.mockReset();
        revokeObjectURL.mockReset();

        downloadedFilename = '';

        createObjectURL.mockReturnValue(
            'blob:mock-submitted-cv'
        );

        routeParams = new BehaviorSubject(
            convertToParamMap({
                jobId: 'J1',
                applicationId: 'A1'
            })
        );

        getApplicationDetail.mockReturnValue(
            of(mockDetail())
        );

        downloadSubmittedCv.mockReturnValue(
            of(mockCvResponse())
        );

        await TestBed.configureTestingModule({
            imports: [RecruiterApplicationDetail],

            providers: [
                provideRouter([]),
                {
                    provide: ActivatedRoute,
                    useValue: {
                        paramMap: routeParams.asObservable(),

                        queryParamMap:
                            of(convertToParamMap({})),

                        snapshot: {
                            paramMap: convertToParamMap({
                                jobId: 'J1',
                                applicationId: 'A1'
                            }),

                            queryParams: {}
                        }
                    }
                },

                {
                    provide: Auth,
                    useValue: {
                        clearSession, isAuthenticated: () => true, currentRole: () => 'RECRUITER', getDisplayName: () => "", logout: vi.fn()
                    }
                },

                {
                    provide: RecruiterApplicationService,
                    useValue: {
                        getApplicationDetail,
                        downloadSubmittedCv
                    }
                }
            ]
        }).compileComponents();

        vi.spyOn(TestBed.inject(Router), 'navigate')
            .mockResolvedValue(true);

        // Mock browser download APIs.
        vi.stubGlobal('URL', class extends URL {
            static override createObjectURL = createObjectURL;
            static override revokeObjectURL = revokeObjectURL;
        });

        vi.spyOn(
            HTMLAnchorElement.prototype,
            'click'
        ).mockImplementation(function (
            this: HTMLAnchorElement
        ) {
            downloadedFilename = this.download;
        });

        fixture = TestBed.createComponent(
            RecruiterApplicationDetail
        );

        component = fixture.componentInstance;

        fixture.detectChanges();
    });

    afterEach(() => {
        fixture?.destroy();

        if (vi.isFakeTimers()) {
            vi.runOnlyPendingTimers();
            vi.useRealTimers();
        }

        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    // ============================================
    // EXISTING RECRUITER APPLICATION DETAIL TESTS
    // ============================================

    it('should create component', () => {
        expect(component).toBeTruthy();
    });

    it('should load application detail on initialization', () => {
        expect(getApplicationDetail).toHaveBeenCalledWith(
            'J1',
            'A1'
        );

        expect(component.application()).toEqual(
            mockDetail()
        );
    });

    it('should display candidate information', () => {
        const text = fixture.nativeElement.textContent;

        expect(text).toContain('Alice Nguyen');
        expect(text).toContain('alice@example.com');
        expect(text).toContain('0912345678');
    });

    it('should display application information', () => {
        const text = fixture.nativeElement.textContent;

        expect(text).toContain('Backend Developer');
        expect(text).toContain('Đã ứng tuyển');
        expect(text).toContain('A1');
    });

    it('should display cover letter and CV identifier', () => {
        const text = fixture.nativeElement.textContent;

        expect(text).toContain('Test cover letter');
        expect(text).toContain('CV-01');
    });

    it('should handle missing phone number', () => {
        getApplicationDetail.mockReturnValue(
            of({
                ...mockDetail(),
                candidatePhoneNumber: null
            })
        );

        component.load();

        fixture.detectChanges();

        expect(
            fixture.nativeElement.textContent
        ).toContain('Chưa cập nhật');
    });

    it('should handle missing cover letter', () => {
        getApplicationDetail.mockReturnValue(
            of({
                ...mockDetail(),
                coverLetter: null
            })
        );

        component.load();

        fixture.detectChanges();

        expect(
            fixture.nativeElement.textContent
        ).toContain(
            'Ứng viên chưa cung cấp thư giới thiệu'
        );
    });

    it('should display loading state', () => {
        const pending =
            new Subject<RecruiterApplicationDetailResponse>();

        getApplicationDetail.mockReturnValue(
            pending.asObservable()
        );

        component.load();

        fixture.detectChanges();

        expect(component.loading()).toBe(true);

        expect(
            fixture.nativeElement.textContent
        ).toContain('Đang tải thông tin hồ sơ');

        pending.next(mockDetail());

        pending.complete();

        expect(component.loading()).toBe(false);
    });

    it.each([
        [401, 'Phiên đăng nhập đã hết hạn'],
        [403, 'Bạn không có quyền xem hồ sơ này'],
        [404, 'Không tìm thấy hồ sơ'],
        [0, 'Không thể kết nối đến Backend'],
        [500, 'Không thể tải chi tiết hồ sơ']
    ])(
        'should handle HTTP %s error',
        (status, message) => {
            getApplicationDetail.mockReturnValue(
                throwError(() => new HttpErrorResponse({
                    status
                }))
            );

            component.load();

            fixture.detectChanges();

            expect(component.error()).toContain(message);

            expect(component.loading()).toBe(false);

            expect(component.application()).toBeNull();

            if (status === 401) {
                expect(clearSession)
                    .toHaveBeenCalledTimes(1);

                expect(
                    TestBed.inject(Router).navigate
                ).toHaveBeenCalledWith(
                    ['/login'],
                    { replaceUrl: true }
                );
            } else {
                expect(clearSession)
                    .not.toHaveBeenCalled();

                expect(
                    TestBed.inject(Router).navigate
                ).not.toHaveBeenCalled();
            }

            expect(
                fixture.nativeElement.textContent
            ).toContain('Không thể tải hồ sơ');
        }
    );

    it('should retry after connection failure', () => {
        getApplicationDetail.mockReturnValueOnce(
            throwError(() => new HttpErrorResponse({
                status: 0
            }))
        );

        component.load();

        expect(component.error()).not.toBe('');

        getApplicationDetail.mockReturnValueOnce(
            of(mockDetail())
        );

        component.load();

        expect(component.error()).toBe('');

        expect(component.application()).toEqual(
            mockDetail()
        );
    });

    it('should cancel stale detail requests', () => {
        const pending =
            new Subject<RecruiterApplicationDetailResponse>();

        getApplicationDetail
            .mockReturnValueOnce(pending.asObservable())
            .mockReturnValueOnce(of(mockDetail()));

        component.load();

        component.load();

        pending.next({
            ...mockDetail(),
            candidateName: 'Old Response'
        });

        pending.complete();

        expect(
            component.application()?.candidateName
        ).toBe('Alice Nguyen');
    });

    it('should translate application status', () => {
        expect(
            component.getStatusLabel('APPLIED')
        ).toBe('Đã ứng tuyển');

        expect(
            component.getStatusLabel('REJECTED')
        ).toBe('Bị từ chối');
    });

    // ============================================
    // SECURE SUBMITTED CV DOWNLOAD TESTS
    // ============================================

    // NEW TEST 1
    it('should display the secure CV download button', () => {
        const button: HTMLButtonElement =
            fixture.nativeElement.querySelector(
                '.download-cv-button'
            );

        expect(button).not.toBeNull();

        expect(button.textContent)
            .toContain('Tải CV đã nộp');

        expect(button.disabled).toBe(false);
    });

    // NEW TEST 2
    it('should download CV using JobId and ApplicationId instead of CvId', () => {
        vi.useFakeTimers();

        const button: HTMLButtonElement =
            fixture.nativeElement.querySelector(
                '.download-cv-button'
            );

        button.click();

        expect(downloadSubmittedCv)
            .toHaveBeenCalledTimes(1);

        expect(downloadSubmittedCv)
            .toHaveBeenCalledWith('J1', 'A1');

        expect(createObjectURL)
            .toHaveBeenCalledTimes(1);

        expect(downloadedFilename)
            .toBe('candidate-cv.pdf');

        expect(component.downloading()).toBe(false);
        expect(component.downloadError()).toBe('');
    });

    // NEW TEST 3
    it('should revoke object URL after downloading CV', () => {
        vi.useFakeTimers();

        component.downloadCv();

        expect(createObjectURL)
            .toHaveBeenCalledTimes(1);

        expect(revokeObjectURL)
            .not.toHaveBeenCalled();

        vi.advanceTimersByTime(1000);

        expect(revokeObjectURL)
            .toHaveBeenCalledTimes(1);

        expect(revokeObjectURL)
            .toHaveBeenCalledWith(
                'blob:mock-submitted-cv'
            );
    });

    // NEW TEST 4
    it('should prevent duplicate CV downloads', () => {
        vi.useFakeTimers();

        const pending =
            new Subject<HttpResponse<Blob>>();

        downloadSubmittedCv.mockReturnValue(
            pending.asObservable()
        );

        component.downloadCv();

        component.downloadCv();

        fixture.detectChanges();

        expect(downloadSubmittedCv)
            .toHaveBeenCalledTimes(1);

        expect(component.downloading()).toBe(true);

        const button: HTMLButtonElement =
            fixture.nativeElement.querySelector(
                '.download-cv-button'
            );

        expect(button.disabled).toBe(true);

        expect(button.textContent)
            .toContain('Đang tải CV');

        pending.next(mockCvResponse());
        pending.complete();

        fixture.detectChanges();

        expect(component.downloading()).toBe(false);

        expect(button.disabled).toBe(false);
    });

    // NEW TEST 5
    it('should hide download button when CV is unavailable', () => {
        getApplicationDetail.mockReturnValue(
            of({
                ...mockDetail(),
                cvId: null
            })
        );

        component.load();

        fixture.detectChanges();

        expect(
            fixture.nativeElement.querySelector(
                '.download-cv-button'
            )
        ).toBeNull();

        expect(
            fixture.nativeElement.textContent
        ).toContain('không có CV khả dụng');

        component.downloadCv();

        expect(downloadSubmittedCv)
            .not.toHaveBeenCalled();
    });

    // NEW TEST 6
    it('should reject download when application does not match route', () => {
        component.application.set({
            ...mockDetail(),
            applicationId: 'OTHER-APPLICATION'
        });

        component.downloadCv();

        expect(downloadSubmittedCv)
            .not.toHaveBeenCalled();

        component.application.set({
            ...mockDetail(),
            jobId: 'OTHER-JOB'
        });

        component.downloadCv();

        expect(downloadSubmittedCv)
            .not.toHaveBeenCalled();
    });

    // NEW TEST 7-11
    it.each([
        [401, 'Phiên đăng nhập đã hết hạn'],
        [403, 'Bạn không có quyền tải CV'],
        [404, 'Không tìm thấy CV đã nộp'],
        [0, 'Không thể kết nối đến Backend'],
        [500, 'Không thể tải CV']
    ] as const)(
        'should handle CV download HTTP %s error',
        (status, message) => {
            downloadSubmittedCv.mockReturnValue(
                throwError(() => new HttpErrorResponse({
                    status
                }))
            );

            component.downloadCv();

            fixture.detectChanges();

            expect(component.downloadError())
                .toContain(message);

            expect(component.downloading())
                .toBe(false);

            expect(createObjectURL)
                .not.toHaveBeenCalled();

            expect(
                fixture.nativeElement.querySelector(
                    '.download-error'
                )
            ).not.toBeNull();

            if (status === 401) {
                expect(clearSession)
                    .toHaveBeenCalledTimes(1);

                expect(
                    TestBed.inject(Router).navigate
                ).toHaveBeenCalledWith(
                    ['/login'],
                    { replaceUrl: true }
                );
            } else {
                expect(clearSession)
                    .not.toHaveBeenCalled();

                expect(
                    TestBed.inject(Router).navigate
                ).not.toHaveBeenCalled();
            }
        }
    );

    // NEW TEST 12
    it('should reject an empty CV response', () => {
        downloadSubmittedCv.mockReturnValue(
            of(
                new HttpResponse({
                    body: new Blob([])
                })
            )
        );

        component.downloadCv();

        expect(component.downloadError())
            .toContain('File CV không có dữ liệu');

        expect(createObjectURL)
            .not.toHaveBeenCalled();

        expect(component.downloading())
            .toBe(false);
    });

    // NEW TEST 13
    it('should use fallback filename for PDF without Content-Disposition', () => {
        vi.useFakeTimers();

        downloadSubmittedCv.mockReturnValue(
            of(
                new HttpResponse({
                    body: new Blob(
                        ['PDF'],
                        { type: 'application/pdf' }
                    )
                })
            )
        );

        component.downloadCv();

        expect(downloadedFilename)
            .toBe('CV-A1.pdf');
    });

    // NEW TEST 14
    it('should use fallback filename for DOCX', () => {
        vi.useFakeTimers();

        downloadSubmittedCv.mockReturnValue(
            of(
                new HttpResponse({
                    body: new Blob(
                        ['DOCX'],
                        {
                            type:
                                'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                        }
                    )
                })
            )
        );

        component.downloadCv();

        expect(downloadedFilename)
            .toBe('CV-A1.docx');
    });

    // NEW TEST 15
    it('should decode UTF-8 filename from Content-Disposition', () => {
        vi.useFakeTimers();

        const filename = 'CV Nguyễn Văn A.pdf';

        downloadSubmittedCv.mockReturnValue(
            of(
                new HttpResponse({
                    body: new Blob(
                        ['PDF'],
                        { type: 'application/pdf' }
                    ),

                    headers: new HttpHeaders({
                        'Content-Disposition':
                            `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`
                    })
                })
            )
        );

        component.downloadCv();

        expect(downloadedFilename)
            .toBe(filename);
    });

    // NEW TEST 16
    it('should sanitize unsafe characters in downloaded filename', () => {
        vi.useFakeTimers();

        downloadSubmittedCv.mockReturnValue(
            of(
                mockCvResponse('../candidate/cv.pdf')
            )
        );

        component.downloadCv();

        expect(downloadedFilename)
            .toBe('.._candidate_cv.pdf');

        expect(downloadedFilename)
            .not.toContain('/');
    });

    // NEW TEST 17
    it('should cancel old CV download when route changes', () => {
        const pending =
            new Subject<HttpResponse<Blob>>();

        downloadSubmittedCv.mockReturnValue(
            pending.asObservable()
        );

        component.downloadCv();

        expect(component.downloading()).toBe(true);

        expect(pending.observers.length).toBe(1);

        getApplicationDetail.mockReturnValue(
            of({
                ...mockDetail(),
                jobId: 'J2',
                applicationId: 'A2',
                candidateName: 'Second Candidate',
                cvId: 'CV-02'
            })
        );

        routeParams.next(
            convertToParamMap({
                jobId: 'J2',
                applicationId: 'A2'
            })
        );

        expect(pending.observers.length).toBe(0);

        pending.next(mockCvResponse());

        pending.complete();

        expect(component.downloading()).toBe(false);

        expect(component.application()?.applicationId)
            .toBe('A2');

        expect(createObjectURL)
            .not.toHaveBeenCalled();
    });

    // NEW TEST 18
    it('should allow retry after failed CV download', () => {
        vi.useFakeTimers();

        downloadSubmittedCv
            .mockReturnValueOnce(
                throwError(() => new HttpErrorResponse({
                    status: 500
                }))
            )
            .mockReturnValueOnce(
                of(mockCvResponse())
            );

        component.downloadCv();

        expect(component.downloadError())
            .not.toBe('');

        component.downloadCv();

        expect(downloadSubmittedCv)
            .toHaveBeenCalledTimes(2);

        expect(component.downloadError())
            .toBe('');

        expect(downloadedFilename)
            .toBe('candidate-cv.pdf');
    });

    // NEW TEST 19
    it('should use the application endpoint regardless of the displayed CV identifier', () => {
        vi.useFakeTimers();

        component.application.set({
            ...mockDetail(),
            cvId: 'SUBMITTED-OLD-CV'
        });

        component.downloadCv();

        expect(downloadSubmittedCv)
            .toHaveBeenCalledWith('J1', 'A1');

        expect(downloadSubmittedCv)
            .not.toHaveBeenCalledWith(
                'SUBMITTED-OLD-CV'
            );
    });
});
