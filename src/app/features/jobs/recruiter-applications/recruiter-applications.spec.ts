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
    Router,
    ParamMap
} from '@angular/router';

import {
    BehaviorSubject,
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
    RecruiterApplications
} from './recruiter-applications';

import {
    RecruiterApplicationService
} from '../../../core/services/recruiter-application.service';

import {
    RecruiterApplicationsResponse
} from '../../../core/models/recruiter-application.model';

describe('RecruiterApplications - SCRUM-187', () => {
    let fixture: ComponentFixture<RecruiterApplications>;
    let component: RecruiterApplications;

    const getApplications = vi.fn();
    const clearSession = vi.fn();

    let routeParams$: BehaviorSubject<ParamMap>;

    let queryParams$: BehaviorSubject<ParamMap>;

    function mockResponse(): RecruiterApplicationsResponse {
        return {
            jobId: 'J1',
            jobTitle: 'Backend Developer',
            items: [
                {
                    applicationId: 'A1',
                    statusVersion: 0,
                    jobId: 'J1',
                    candidateId: 'C1',
                    candidateName: 'Alice Nguyen',
                    candidateEmail: 'alice@example.com',
                    cvId: 'CV-01',
                    status: 'APPLIED',
                    appliedAtUtc: '2026-01-01T08:00:00Z'
                }
            ],
            totalCount: 1,
            page: 1,
            pageSize: 10,
            totalPages: 1
        };
    }

    beforeEach(async () => {
        getApplications.mockReset();
        clearSession.mockReset();

        routeParams$ = new BehaviorSubject<ParamMap>(
            convertToParamMap({
                jobId: 'J1'
            })
        );

        queryParams$ = new BehaviorSubject<ParamMap>(
            convertToParamMap({})
        );

        getApplications.mockReturnValue(
            of(mockResponse())
        );

        await TestBed.configureTestingModule({
            imports: [RecruiterApplications],
            providers: [
                provideRouter([]),
                {
                    provide: ActivatedRoute,
                    useValue: {
                        paramMap: routeParams$.asObservable(),

                        queryParamMap: queryParams$.asObservable(),

                        snapshot: {
                            paramMap: convertToParamMap({
                                jobId: 'J1'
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
                        getApplications
                    }
                }
            ]
        }).compileComponents();

        vi.spyOn(TestBed.inject(Router), 'navigate')
            .mockImplementation(async (commands, extras) => {

                if (commands[0] === '/login') {
                    return true;
                }

                const params: Record<string, string> = {};

                for (const [key, value] of Object.entries(
                    extras?.queryParams ?? {}
                )) {
                    if (value !== null && value !== undefined) {
                        params[key] = String(value);
                    }
                }

                queryParams$.next(
                    convertToParamMap(params)
                );

                return true;
            });

        fixture = TestBed.createComponent(
            RecruiterApplications
        );

        component = fixture.componentInstance;

        fixture.detectChanges();
    });

    it('should create component', () => {
        expect(component).toBeTruthy();
    });

    it('should load applications on initialization', () => {
        expect(getApplications).toHaveBeenCalledWith(
            'J1',
            {
                search: '',
                status: undefined,
                page: 1,
                pageSize: 10
            }
        );

        expect(component.items().length).toBe(1);

        expect(component.totalCount()).toBe(1);

        expect(component.jobTitle()).toBe(
            'Backend Developer'
        );
    });

    it('should display candidate information', () => {
        const text = fixture.nativeElement.textContent;

        expect(text).toContain('Alice Nguyen');
        expect(text).toContain('alice@example.com');
        expect(text).toContain('Đã ứng tuyển');
        expect(text).toContain('CV đã nộp');
        expect(text).toContain('CV-01');
    });
    // SCRUM-199: Verify submitted CV column
    it('should display the submitted CV column', () => {
        const headers = Array.from(
            fixture.nativeElement.querySelectorAll('thead th')
        ).map((header: any) => header.textContent.trim());

        expect(headers).toContain('CV đã nộp');

        const cvCell = fixture.nativeElement.querySelector(
            'tbody .cv-cell'
        );

        expect(cvCell).not.toBeNull();
        expect(cvCell.textContent).toContain('CV-01');
    });
    // SCRUM-199: Handle missing CV information
    it('should handle missing CV information', () => {
        const response = mockResponse();

        getApplications.mockReturnValue(
            of({
                ...response,
                items: [
                    {
                        ...response.items[0],
                        cvId: null
                    }
                ]
            })
        );

        component.loadApplications();
        fixture.detectChanges();

        const cvCell = fixture.nativeElement.querySelector(
            'tbody .cv-cell'
        );

        expect(cvCell).not.toBeNull();

        expect(cvCell.textContent).toContain(
            'Không có thông tin CV'
        );
    });

    it('should search by candidate name', () => {
        component.search.set('  Alice  ');

        component.applyFilters();

        expect(getApplications).toHaveBeenLastCalledWith(
            'J1',
            {
                search: 'Alice',
                status: undefined,
                page: 1,
                pageSize: 10
            }
        );
    });

    it('should filter by status', () => {
        component.selectedStatus.set('UNDER_REVIEW');

        component.applyFilters();

        expect(getApplications).toHaveBeenLastCalledWith(
            'J1',
            {
                search: '',
                status: 'UNDER_REVIEW',
                page: 1,
                pageSize: 10
            }
        );
    });

    it('should combine search and status', () => {
        component.search.set('Alice');

        component.selectedStatus.set('APPLIED');

        component.applyFilters();

        expect(getApplications).toHaveBeenLastCalledWith(
            'J1',
            {
                search: 'Alice',
                status: 'APPLIED',
                page: 1,
                pageSize: 10
            }
        );
    });

    it('should reset page when filters change', () => {
        component.currentPage.set(3);

        component.search.set('Alice');

        component.applyFilters();

        expect(component.currentPage()).toBe(1);
    });

    it('should reset all filters', () => {
        component.search.set('Alice');

        component.selectedStatus.set('APPLIED');

        component.applyFilters();

        component.resetFilters();

        expect(component.search()).toBe('');

        expect(component.selectedStatus()).toBe('ALL');

        expect(component.currentPage()).toBe(1);

        expect(getApplications).toHaveBeenLastCalledWith(
            'J1',
            {
                search: '',
                status: undefined,
                page: 1,
                pageSize: 10
            }
        );
    });

    it('should navigate to next page', () => {
        component.result.set({
            ...mockResponse(),
            totalCount: 25,
            totalPages: 3
        });

        getApplications.mockReturnValue(
            of({
                ...mockResponse(),
                totalCount: 25,
                totalPages: 3,
                page: 2
            })
        );

        component.goToPage(2);

        expect(component.currentPage()).toBe(2);

        expect(getApplications).toHaveBeenLastCalledWith(
            'J1',
            {
                search: '',
                status: undefined,
                page: 2,
                pageSize: 10
            }
        );
    });

    it.each([0, -1, 2])(
        'should reject invalid page %s',
        page => {
            getApplications.mockClear();

            component.goToPage(page);

            expect(component.currentPage()).toBe(1);

            expect(getApplications).not.toHaveBeenCalled();
        }
    );

    it('should not reload the current page', () => {
        getApplications.mockClear();

        component.goToPage(1);

        expect(getApplications).not.toHaveBeenCalled();
    });

    it('should change page size and reset page', () => {
        component.currentPage.set(3);

        component.changePageSize(20);

        expect(component.pageSize()).toBe(20);

        expect(component.currentPage()).toBe(1);

        expect(getApplications).toHaveBeenLastCalledWith(
            'J1',
            {
                search: '',
                status: undefined,
                page: 1,
                pageSize: 20
            }
        );
    });

    it('should display empty state', () => {
        getApplications.mockReturnValue(
            of({
                ...mockResponse(),
                items: [],
                totalCount: 0,
                totalPages: 0
            })
        );

        component.loadApplications();

        fixture.detectChanges();

        expect(component.items()).toEqual([]);

        if (Number(status) === 401) {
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

        expect(component.startItem()).toBe(0);

        expect(component.endItem()).toBe(0);

        expect(
            fixture.nativeElement.textContent
        ).toContain('Không tìm thấy hồ sơ ứng tuyển');
    });

    it('should display loading state', () => {
        const pending =
            new Subject<RecruiterApplicationsResponse>();

        getApplications.mockReturnValue(
            pending.asObservable()
        );

        component.loadApplications();

        fixture.detectChanges();

        expect(component.loading()).toBe(true);

        expect(
            fixture.nativeElement.textContent
        ).toContain('Đang tải danh sách ứng viên');

        pending.next(mockResponse());

        pending.complete();

        expect(component.loading()).toBe(false);
    });

    it.each([
        [400, 'Tham số tìm kiếm không hợp lệ'],
        [401, 'Phiên đăng nhập đã hết hạn'],
        [403, 'Bạn không có quyền'],
        [404, 'Không tìm thấy tin tuyển dụng'],
        [0, 'Không thể kết nối đến Backend'],
        [500, 'Không thể tải danh sách ứng viên']
    ])(
        'should handle HTTP %s error',
        (status, message) => {
            getApplications.mockReturnValue(
                throwError(() => new HttpErrorResponse({
                    status
                }))
            );

            component.loadApplications();

            fixture.detectChanges();

            expect(component.loading()).toBe(false);

            expect(component.error()).toContain(message);

            expect(component.items()).toEqual([]);

            expect(
                fixture.nativeElement.textContent
            ).toContain('Không thể tải dữ liệu');
        }
    );

    it('should retry after an error', () => {
        getApplications.mockReturnValueOnce(
            throwError(() => new HttpErrorResponse({
                status: 0
            }))
        );

        component.loadApplications();

        expect(component.error()).not.toBe('');

        getApplications.mockReturnValueOnce(
            of(mockResponse())
        );

        component.loadApplications();

        expect(component.error()).toBe('');

        expect(component.items().length).toBe(1);
    });

    it('should cancel stale requests', () => {
        const pending =
            new Subject<RecruiterApplicationsResponse>();

        getApplications
            .mockReturnValueOnce(pending.asObservable())
            .mockReturnValueOnce(of(mockResponse()));

        component.loadApplications();

        expect(component.loading()).toBe(true);

        component.search.set('Alice');

        component.applyFilters();

        pending.next({
            ...mockResponse(),
            items: [],
            totalCount: 0
        });

        pending.complete();

        expect(component.items().length).toBe(1);

        expect(component.loading()).toBe(false);
    });

    it('should calculate displayed item range', () => {
        component.result.set({
            ...mockResponse(),
            totalCount: 25,
            totalPages: 3
        });

        component.currentPage.set(3);

        expect(component.startItem()).toBe(21);

        expect(component.endItem()).toBe(25);
    });

    it('should translate application statuses', () => {
        expect(
            component.getStatusLabel('APPLIED')
        ).toBe('Đã ứng tuyển');

        expect(
            component.getStatusLabel('UNDER_REVIEW')
        ).toBe('Đang xem xét');

        expect(
            component.getStatusLabel('UNKNOWN')
        ).toBe('UNKNOWN');
    });
});