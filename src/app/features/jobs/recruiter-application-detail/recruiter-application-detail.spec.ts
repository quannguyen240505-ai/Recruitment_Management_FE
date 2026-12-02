import { HttpErrorResponse } from '@angular/common/http';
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
    of,
    Subject,
    throwError
} from 'rxjs';

import {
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

    const getApplicationDetail = vi.fn();
    const clearSession = vi.fn();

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

    beforeEach(async () => {
        getApplicationDetail.mockReset();
        clearSession.mockReset();

        getApplicationDetail.mockReturnValue(
            of(mockDetail())
        );

        await TestBed.configureTestingModule({
            imports: [RecruiterApplicationDetail],
            providers: [
                {
                    provide: ActivatedRoute,
                    useValue: {
                        paramMap: of(
                            convertToParamMap({
                                jobId: 'J1',
                                applicationId: 'A1'
                            })
                        ),
                        queryParamMap: of(convertToParamMap({})),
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
                        clearSession
                    }
                },
                {
                    provide: RecruiterApplicationService,
                    useValue: {
                        getApplicationDetail
                    }
                }
            ]
        }).compileComponents();

        vi.spyOn(TestBed.inject(Router), 'navigate')
            .mockResolvedValue(true);

        fixture = TestBed.createComponent(
            RecruiterApplicationDetail
        );

        component = fixture.componentInstance;

        fixture.detectChanges();
    });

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
                expect(clearSession).toHaveBeenCalledTimes(1);

                expect(
                    TestBed.inject(Router).navigate
                ).toHaveBeenCalledWith(
                    ['/login'],
                    { replaceUrl: true }
                );
            } else {
                expect(clearSession).not.toHaveBeenCalled();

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
});