
import {
    HttpErrorResponse,
    HttpHeaders,
    HttpResponse
} from '@angular/common/http';

import { Auth } from '../../../core/services/auth';
import { RecruiterInterviewsService } from '../../../core/services/recruiter-interviews';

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
    RecruiterApplicationDetailResponse,
    ApplicationStatus,
    UpdateApplicationStatusResponse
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
    const updateApplicationStatus = vi.fn();
    const clearSession = vi.fn();

    const createObjectURL = vi.fn();
    const revokeObjectURL = vi.fn();

    let downloadedFilename: string;

    function mockDetail(): RecruiterApplicationDetailResponse {
        return {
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

    let originalShowModal: PropertyDescriptor | undefined;
    let originalClose: PropertyDescriptor | undefined;

    beforeEach(async () => {
        // jsdom lacks the native modal top layer. Install before rendering so
        // every dialog instance, including recreated elements, has these APIs.
        const prototype = HTMLDialogElement.prototype;
        originalShowModal = Object.getOwnPropertyDescriptor(prototype, 'showModal');
        originalClose = Object.getOwnPropertyDescriptor(prototype, 'close');
        Object.defineProperties(prototype, {
            showModal: {
                configurable: true, writable: true,
                value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); }
            },
            close: {
                configurable: true, writable: true,
                value: function (this: HTMLDialogElement) { this.removeAttribute('open'); }
            }
        });
        getApplicationDetail.mockReset();
        downloadSubmittedCv.mockReset();
        updateApplicationStatus.mockReset();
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
                { provide: RecruiterInterviewsService, useValue: { create: vi.fn() } },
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
                        clearSession, getRecruiterSessionKey: () => "qa-recruiter-session", isAuthenticated: () => true, currentRole: () => 'RECRUITER', getDisplayName: () => "", logout: vi.fn()
                    }
                },

                {
                    provide: RecruiterApplicationService,
                    useValue: {
                        getApplicationDetail,
                        downloadSubmittedCv,
                        updateApplicationStatus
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
        try {
            fixture?.destroy();

            if (vi.isFakeTimers()) {
                vi.runOnlyPendingTimers();
                vi.useRealTimers();
            }
        } finally {
            const prototype = HTMLDialogElement.prototype;
            if (originalShowModal) Object.defineProperty(prototype, 'showModal', originalShowModal);
            else Reflect.deleteProperty(prototype, 'showModal');
            if (originalClose) Object.defineProperty(prototype, 'close', originalClose);
            else Reflect.deleteProperty(prototype, 'close');
            vi.restoreAllMocks();
            vi.unstubAllGlobals();
        }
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

    // SCRUM-32 - Status workflow tests
    function setApplicationStatus(status: ApplicationStatus): void {
        component.application.set({ ...mockDetail(), status });
        fixture.detectChanges();
    }

    function statusResponse(from: ApplicationStatus, to: ApplicationStatus): UpdateApplicationStatusResponse {
        return {
            applicationId: "A1",
            jobId: "J1",
            previousStatus: from,
            statusVersion: 1,
            status: to,
            changedByUserId: "R1",
            changedAtUtc: "2026-12-09T10:30:00Z"
        };
    }

    const actionCases: [ApplicationStatus, ApplicationStatus[]][] = [
        ["APPLIED", ["UNDER_REVIEW"]],
        ["UNDER_REVIEW", ["SHORTLISTED", "REJECTED"]],
        ["SHORTLISTED", ["REJECTED"]],
        ["INTERVIEW", []],
        ["ACCEPTED", []],
        ["REJECTED", []],
        ["CANCELLED", []]
    ];

    it.each(actionCases)("should display only allowed actions for %s", (status, expected) => {
        setApplicationStatus(status);
        const buttons = Array.from(fixture.nativeElement.querySelectorAll("[data-transition]")) as HTMLButtonElement[];
        expect(buttons.map(button => button.getAttribute("data-transition"))).toEqual(expected);
    });

    it.each(["ACCEPTED", "REJECTED"] as const)("should finalize interview as %s after result", target => {
        component.application.set({ ...mockDetail(), status: "INTERVIEW", statusVersion: 7,
            interviewId: "int-1", hasInterviewResult: true });
        fixture.detectChanges();
        const buttons = Array.from(fixture.nativeElement.querySelectorAll("[data-transition]")) as HTMLButtonElement[];
        expect(buttons.map(button => button.getAttribute("data-transition"))).toEqual(["ACCEPTED", "REJECTED"]);
        updateApplicationStatus.mockReturnValue(of({ ...statusResponse("INTERVIEW", target), statusVersion: 8 }));
        getApplicationDetail.mockReturnValue(of({ ...mockDetail(), status: target, statusVersion: 8,
            interviewId: "int-1", hasInterviewResult: true }));
        component.requestStatusUpdate(target);
        component.confirmStatusUpdate();
        expect(updateApplicationStatus).toHaveBeenCalledWith("J1", "A1", {
            expectedStatus: "INTERVIEW", targetStatus: target, expectedVersion: 7
        });
        expect(component.application()?.status).toBe(target);
        expect(component.application()?.statusVersion).toBe(8);
    });

    it("should block final decisions without a recorded interview result", () => {
        component.application.set({ ...mockDetail(), status: "INTERVIEW", interviewId: "int-1" });
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelectorAll("[data-transition]").length).toBe(0);
        component.requestStatusUpdate("ACCEPTED");
        component.requestStatusUpdate("REJECTED");
        component.confirmStatusUpdate();
        expect(component.pendingTransition()).toBeNull();
        expect(updateApplicationStatus).not.toHaveBeenCalled();
    });

    it("should revalidate the interview result before confirming a final decision", () => {
        const row = { ...mockDetail(), status: "INTERVIEW" as const, statusVersion: 7,
            interviewId: "int-1", hasInterviewResult: true };
        component.application.set(row);
        component.requestStatusUpdate("ACCEPTED");
        expect(component.pendingTransition()).not.toBeNull();
        const latest = { ...row, hasInterviewResult: false };
        component.application.set(latest);
        getApplicationDetail.mockReturnValue(of(latest));
        component.confirmStatusUpdate();
        expect(updateApplicationStatus).not.toHaveBeenCalled();
        expect(component.pendingTransition()).toBeNull();
        expect(component.statusError()).not.toBe("");
    });

    it("should expose scheduling only for an eligible shortlisted application", () => {
        const row = { ...mockDetail(), status: "SHORTLISTED" as const, statusVersion: 3,
            canScheduleInterview: true, interviewId: null };
        getApplicationDetail.mockReturnValue(of(row));
        component.load();
        fixture.detectChanges();
        expect(component.scheduling()).toEqual({ jobId: "J1", applicationId: "A1", statusVersion: 3 });
        expect(fixture.nativeElement.querySelector("app-interview-actions")).not.toBeNull();
        expect(fixture.nativeElement.querySelector("[data-transition=INTERVIEW]")).toBeNull();
        component.application.set({ ...row, canScheduleInterview: false });
        fixture.detectChanges();
        expect(component.scheduling()).toBeNull();
        expect(fixture.nativeElement.querySelector("app-interview-actions")).toBeNull();
    });

    it("should request confirmation when review button is clicked", () => {
        const button: HTMLButtonElement = fixture.nativeElement.querySelector("[data-transition=UNDER_REVIEW]");
        button.click();
        fixture.detectChanges();
        expect(component.pendingTransition()).toEqual({
            expectedStatus: "APPLIED", targetStatus: "UNDER_REVIEW", expectedVersion: 0
        });
        expect(fixture.nativeElement.querySelector(".status-dialog-content")).not.toBeNull();
        expect((fixture.nativeElement.querySelector('dialog[aria-labelledby="application-status-dialog-title"]') as HTMLDialogElement).open).toBe(true);
        expect(updateApplicationStatus).not.toHaveBeenCalled();
    });

    it("should cancel transition without calling backend", () => {
        component.requestStatusUpdate("UNDER_REVIEW");
        fixture.detectChanges();
        const dialog = fixture.nativeElement.querySelector('dialog[aria-labelledby="application-status-dialog-title"]') as HTMLDialogElement;
        expect(dialog.open).toBe(true);
        const button: HTMLButtonElement = fixture.nativeElement.querySelector(".status-dialog-actions button");
        button.click();
        fixture.detectChanges();
        expect(dialog.open).toBe(false);
        expect(component.pendingTransition()).toBeNull();
        expect(updateApplicationStatus).not.toHaveBeenCalled();
        expect(component.application()?.status).toBe("APPLIED");
    });

    const validTransitions: [ApplicationStatus, ApplicationStatus][] = [
        ["APPLIED", "UNDER_REVIEW"],
        ["UNDER_REVIEW", "SHORTLISTED"],
        ["UNDER_REVIEW", "REJECTED"],
        ["SHORTLISTED", "REJECTED"]
    ];

    it.each(validTransitions)("should update %s to %s and reload detail", (from, to) => {
        setApplicationStatus(from);
        updateApplicationStatus.mockReturnValue(of(statusResponse(from, to)));
        getApplicationDetail.mockReturnValue(of({ ...mockDetail(), status: to, statusVersion: 1 }));
        component.requestStatusUpdate(to);
        fixture.detectChanges();
        const buttons = fixture.nativeElement.querySelectorAll(".status-dialog-actions button");
        (buttons[1] as HTMLButtonElement).click();
        expect(updateApplicationStatus).toHaveBeenCalledTimes(1);
        expect(updateApplicationStatus).toHaveBeenCalledWith("J1", "A1", {
            expectedStatus: from, targetStatus: to, expectedVersion: 0
        });
        expect(component.application()?.status).toBe(to);
        expect(component.pendingTransition()).toBeNull();
        expect(component.updatingStatus()).toBe(false);
        expect(component.statusSuccess()).not.toBe("");
        expect(getApplicationDetail).toHaveBeenCalledTimes(2);
    });

    it("should send the actual non-zero application version", () => {
        component.application.set({ ...mockDetail(), status: "UNDER_REVIEW", statusVersion: 7 });
        updateApplicationStatus.mockReturnValue(of({ ...statusResponse("UNDER_REVIEW", "SHORTLISTED"), statusVersion: 8 }));
        getApplicationDetail.mockReturnValue(of({ ...mockDetail(), status: "SHORTLISTED", statusVersion: 8 }));
        component.requestStatusUpdate("SHORTLISTED");
        expect(component.pendingTransition()?.expectedVersion).toBe(7);
        component.confirmStatusUpdate();
        expect(updateApplicationStatus).toHaveBeenCalledWith("J1", "A1", {
            expectedStatus: "UNDER_REVIEW", targetStatus: "SHORTLISTED", expectedVersion: 7
        });
        expect(component.application()?.statusVersion).toBe(8);
    });

    it.each([-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, undefined, null, "1"])("should block invalid application version %s", version => {
        component.application.set({ ...mockDetail(), statusVersion: version as number });
        component.requestStatusUpdate("UNDER_REVIEW");
        component.confirmStatusUpdate();
        expect(component.pendingTransition()).toBeNull();
        expect(updateApplicationStatus).not.toHaveBeenCalled();
        expect(component.statusError()).not.toBe("");
    });

    it("should reject a stale dialog when version changes without status changing", () => {
        component.application.set({ ...mockDetail(), status: "UNDER_REVIEW", statusVersion: 3 });
        component.requestStatusUpdate("SHORTLISTED");
        expect(component.pendingTransition()?.expectedVersion).toBe(3);
        const latest = { ...mockDetail(), status: "UNDER_REVIEW" as const, statusVersion: 4 };
        component.application.set(latest);
        getApplicationDetail.mockReturnValue(of(latest));
        component.confirmStatusUpdate();
        expect(updateApplicationStatus).not.toHaveBeenCalled();
        expect(component.pendingTransition()).toBeNull();
        expect(component.statusError()).not.toBe("");
        expect(component.application()?.statusVersion).toBe(4);
        expect(getApplicationDetail).toHaveBeenCalledTimes(2);
    });

    it("should use the refreshed version after a backend conflict", () => {
        component.application.set({ ...mockDetail(), status: "UNDER_REVIEW", statusVersion: 2 });
        updateApplicationStatus.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
        getApplicationDetail.mockReturnValue(of({ ...mockDetail(), status: "UNDER_REVIEW", statusVersion: 3 }));
        component.requestStatusUpdate("SHORTLISTED");
        component.confirmStatusUpdate();
        expect(component.application()?.statusVersion).toBe(3);
        expect(component.pendingTransition()).toBeNull();
        component.requestStatusUpdate("SHORTLISTED");
        expect(component.pendingTransition()?.expectedVersion).toBe(3);
    });

    it("should prevent duplicate updates while request is pending", () => {
        const pending = new Subject<UpdateApplicationStatusResponse>();
        updateApplicationStatus.mockReturnValue(pending.asObservable());
        component.requestStatusUpdate("UNDER_REVIEW");
        component.confirmStatusUpdate();
        component.confirmStatusUpdate();
        component.cancelStatusUpdate();
        fixture.detectChanges();
        expect(updateApplicationStatus).toHaveBeenCalledTimes(1);
        expect(component.updatingStatus()).toBe(true);
        expect(component.pendingTransition()).not.toBeNull();
        expect(component.application()?.status).toBe("APPLIED");
        const buttons = Array.from(fixture.nativeElement.querySelectorAll(".status-dialog-actions button")) as HTMLButtonElement[];
        expect(buttons.every(button => button.disabled)).toBe(true);
        getApplicationDetail.mockReturnValue(of({ ...mockDetail(), status: "UNDER_REVIEW", statusVersion: 1 }));
        pending.next(statusResponse("APPLIED", "UNDER_REVIEW"));
        pending.complete();
        expect(component.updatingStatus()).toBe(false);
        expect(component.application()?.status).toBe("UNDER_REVIEW");
    });

    it("should block invalid transitions before opening dialog", () => {
        component.requestStatusUpdate("ACCEPTED");
        component.confirmStatusUpdate();
        expect(component.pendingTransition()).toBeNull();
        expect(updateApplicationStatus).not.toHaveBeenCalled();
    });

    it.each([400, 401, 403, 404, 0, 500])("should handle status update HTTP %s error", status => {
        updateApplicationStatus.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
        component.requestStatusUpdate("UNDER_REVIEW");
        component.confirmStatusUpdate();
        fixture.detectChanges();
        expect(component.statusError()).not.toBe("");
        expect(component.statusSuccess()).toBe("");
        expect(component.updatingStatus()).toBe(false);
        expect(component.pendingTransition()).toBeNull();
        expect(component.application()?.status).toBe("APPLIED");
        if (status === 401) {
            expect(clearSession).toHaveBeenCalledTimes(1);
            expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(["/login"], { replaceUrl: true });
        }
    });

    it("should reload latest status when backend returns conflict", () => {
        updateApplicationStatus.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
        getApplicationDetail.mockReturnValue(of({ ...mockDetail(), status: "UNDER_REVIEW", statusVersion: 1 }));
        component.requestStatusUpdate("UNDER_REVIEW");
        component.confirmStatusUpdate();
        fixture.detectChanges();
        expect(component.statusError()).toContain("Trạng thái hồ sơ đã thay đổi");
        expect(component.statusSuccess()).toBe("");
        expect(component.application()?.status).toBe("UNDER_REVIEW");
        expect(getApplicationDetail).toHaveBeenCalledTimes(2);
        expect(component.updatingStatus()).toBe(false);
        expect(component.pendingTransition()).toBeNull();
        expect(fixture.nativeElement.querySelector("[data-transition=UNDER_REVIEW]")).toBeNull();
        expect(fixture.nativeElement.querySelector("[data-transition=SHORTLISTED]")).not.toBeNull();
    });

    it("should ignore stale update response after route changes", () => {
        const pending = new Subject<UpdateApplicationStatusResponse>();
        updateApplicationStatus.mockReturnValue(pending.asObservable());
        component.requestStatusUpdate("UNDER_REVIEW");
        component.confirmStatusUpdate();
        getApplicationDetail.mockReturnValue(of({ ...mockDetail(), jobId: "J2", applicationId: "A2" }));
        routeParams.next(convertToParamMap({ jobId: "J2", applicationId: "A2" }));
        expect(pending.observers.length).toBe(0);
        pending.next(statusResponse("APPLIED", "UNDER_REVIEW"));
        pending.complete();
        expect(component.application()?.applicationId).toBe("A2");
        expect(component.application()?.status).toBe("APPLIED");
        expect(component.statusSuccess()).toBe("");
        expect(component.pendingTransition()).toBeNull();
        expect(component.updatingStatus()).toBe(false);
    });

    it.each(["applicationId", "jobId"] as const)("should block update when %s does not match route", field => {
        component.application.set({ ...mockDetail(), [field]: "OTHER-ID" });
        component.requestStatusUpdate("UNDER_REVIEW");
        component.confirmStatusUpdate();
        expect(component.pendingTransition()).toBeNull();
        expect(updateApplicationStatus).not.toHaveBeenCalled();
    });

});
