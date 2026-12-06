import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
    MyApplicationsResponse,
    MyApplicationsService
} from '../../../core/services/my-applications';

import { Auth } from '../../../core/services/auth';
import { MyApplications } from './my-applications';

describe('SCRUM-182: MyApplications UI', () => {
    let component: MyApplications;
    let fixture: ComponentFixture<MyApplications>;

    const getMyApplications = vi.fn();
    const clearSession = vi.fn();

    const mockResponse: MyApplicationsResponse = {
        items: [
            {
                applicationId: 'APP-001',
                jobId: 'JOB-001',
                jobTitle: 'Frontend Developer',
                companyName: 'ABC Company',
                cvId: 'CV-001',
                status: 'APPLIED',
                appliedAtUtc: '2026-11-20T08:00:00Z'
            }
        ],
        totalCount: 1,
        page: 1,
        pageSize: 10
    };

    beforeEach(async () => {
        getMyApplications.mockReset();
        clearSession.mockReset();

        getMyApplications.mockReturnValue(of(mockResponse));

        await TestBed.configureTestingModule({
            imports: [MyApplications],
            providers: [
                provideRouter([]),
                {
                    provide: Auth,
                    useValue: { clearSession, isAuthenticated: () => true, currentRole: () => 'CANDIDATE', getDisplayName: () => "", logout: vi.fn() }
                },
                {
                    provide: MyApplicationsService,
                    useValue: { getMyApplications }
                }
            ]
        }).compileComponents();

        vi.spyOn(TestBed.inject(Router), 'navigate')
            .mockResolvedValue(true);

        fixture = TestBed.createComponent(MyApplications);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('renders one workspace topbar and main', () => {
        const root = fixture.nativeElement as HTMLElement;
        expect(root.querySelectorAll('app-workspace-layout')).toHaveLength(1);
        expect(root.querySelectorAll('header')).toHaveLength(1);
        expect(root.querySelectorAll('footer')).toHaveLength(0);
        expect(root.querySelectorAll('main')).toHaveLength(1);
        expect(root.querySelectorAll('app-pagination')).toHaveLength(1);
    });

    it('preserves pagination focus and blocks repeated requests while loading', () => {
        getMyApplications.mockReturnValue(of({ ...mockResponse, totalCount: 25 }));
        component.refresh();
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        const next = root.querySelectorAll<HTMLButtonElement>('app-pagination button')[1];
        const pending = new Subject<MyApplicationsResponse>();
        getMyApplications.mockReturnValue(pending.asObservable());
        const count = getMyApplications.mock.calls.length;
        next.focus();
        expect(document.activeElement).toBe(next);
        next.click();
        fixture.detectChanges();
        expect(component.loading()).toBe(true);
        expect(root.querySelectorAll('app-pagination button')[1]).toBe(next);
        expect(document.activeElement).toBe(next);
        expect(next.getAttribute('aria-disabled')).toBe('true');
        next.click();
        expect(getMyApplications).toHaveBeenCalledTimes(count + 1);
        expect(getMyApplications).toHaveBeenLastCalledWith(2, 10);
        pending.next({ ...mockResponse, totalCount: 25, page: 2 });
        pending.complete();
        fixture.detectChanges();
        expect(component.page()).toBe(2);
        expect(document.activeElement).toBe(next);
        expect(next.getAttribute('aria-disabled')).toBe('false');
    });

    // TEST 1: Component khởi tạo thành công
    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    // TEST 2: Tự động gọi API khi mở trang
    it('should load applications on initialization', () => {
        expect(getMyApplications).toHaveBeenCalledWith(1, 10);
        expect(component.applications()).toHaveLength(1);
        expect(component.totalCount()).toBe(1);
        expect(component.loading()).toBe(false);
    });

    // TEST 3: Hiển thị thông tin hồ sơ
    it('should render application data', () => {
        const content = fixture.nativeElement.textContent;

        expect(content).toContain('Frontend Developer');
        expect(content).toContain('ABC Company');
        expect(content).toContain('Đã ứng tuyển')
        // SCRUM-197: Verify submitted CV information
        expect(content).toContain('CV đã nộp');
        expect(content).toContain('CV-001');

        const detailLink =
            fixture.nativeElement.querySelector('.btn-detail');

        expect(detailLink).not.toBeNull();

        expect(detailLink.getAttribute('href'))
            .toBe('/candidate/applications/APP-001');
    });

    // TEST 4: Danh sách rỗng
    it('should display empty state', () => {
        getMyApplications.mockReturnValue(
            of({
                items: [],
                totalCount: 0,
                page: 1,
                pageSize: 10
            })
        );

        component.refresh();
        fixture.detectChanges();

        expect(component.applications()).toHaveLength(0);

        const content = fixture.nativeElement.textContent;

        expect(content).toContain(
            'Bạn chưa có hồ sơ ứng tuyển'
        );

        expect(content).toContain('Tìm kiếm việc làm');
    });

    // TEST 5: Loading khi API chưa phản hồi
    it('should display loading state', () => {
        const pending = new Subject<MyApplicationsResponse>();

        getMyApplications.mockReturnValue(
            pending.asObservable()
        );

        component.refresh();
        fixture.detectChanges();

        expect(component.loading()).toBe(true);

        expect(fixture.nativeElement.textContent)
            .toContain('Đang tải lịch sử ứng tuyển');

        pending.next(mockResponse);
        pending.complete();

        fixture.detectChanges();

        expect(component.loading()).toBe(false);
        expect(component.applications()).toHaveLength(1);
    });

    // TEST 6: HTTP 401 - Xóa session và chuyển Login
    it('should clear session and redirect to login on HTTP 401', () => {
        getMyApplications.mockReturnValue(
            throwError(() => new HttpErrorResponse({
                status: 401
            }))
        );

        component.refresh();
        fixture.detectChanges();

        expect(component.error()).toContain(
            'Phiên đăng nhập đã hết hạn'
        );

        expect(fixture.nativeElement.textContent)
            .toContain('Không thể tải dữ liệu');

        expect(clearSession).toHaveBeenCalledTimes(1);

        expect(TestBed.inject(Router).navigate)
            .toHaveBeenCalledWith(
                ['/login'],
                { replaceUrl: true }
            );

        expect(component.applications()).toHaveLength(0);
        expect(component.loading()).toBe(false);
    });

    // TEST 7: HTTP 403 - Giữ nguyên session
    it('should preserve session on HTTP 403', () => {
        getMyApplications.mockReturnValue(
            throwError(() => new HttpErrorResponse({
                status: 403
            }))
        );

        component.refresh();
        fixture.detectChanges();

        expect(component.error()).toContain(
            'không có quyền xem lịch sử ứng tuyển'
        );

        expect(clearSession).not.toHaveBeenCalled();

        expect(TestBed.inject(Router).navigate)
            .not.toHaveBeenCalled();

        expect(component.applications()).toHaveLength(0);
        expect(component.loading()).toBe(false);
    });

    // TEST 8: Lỗi kết nối Backend
    it('should handle network error', () => {
        getMyApplications.mockReturnValue(
            throwError(() => new HttpErrorResponse({
                status: 0
            }))
        );

        component.refresh();
        fixture.detectChanges();

        expect(component.error()).toContain(
            'Không thể kết nối Backend'
        );

        expect(clearSession).not.toHaveBeenCalled();
    });

    // TEST 9: Lỗi HTTP 500
    it('should handle server error', () => {
        getMyApplications.mockReturnValue(
            throwError(() => new HttpErrorResponse({
                status: 500
            }))
        );

        component.refresh();
        fixture.detectChanges();

        expect(component.error()).toContain(
            'Không thể tải lịch sử ứng tuyển'
        );

        expect(clearSession).not.toHaveBeenCalled();
    });

    // TEST 10: Chuyển sang trang 2
    it('should navigate to the next page', () => {
        component.result.set({
            ...mockResponse,
            totalCount: 25
        });

        getMyApplications.mockReturnValue(
            of({
                ...mockResponse,
                page: 2,
                totalCount: 25
            })
        );

        component.goToPage(2);

        expect(component.page()).toBe(2);

        expect(getMyApplications)
            .toHaveBeenLastCalledWith(2, 10);
    });

    // TEST 11: Chặn trang không hợp lệ
    it('should reject invalid page numbers', () => {
        component.result.set({
            ...mockResponse,
            totalCount: 25
        });

        const previousCalls =
            getMyApplications.mock.calls.length;

        component.goToPage(0);
        component.goToPage(4);
        component.goToPage(1);

        expect(component.page()).toBe(1);

        expect(getMyApplications)
            .toHaveBeenCalledTimes(previousCalls);
    });

    // TEST 12: Thử lại sau khi API gặp lỗi
    it('should retry after an API error', () => {
        getMyApplications
            .mockReturnValueOnce(
                throwError(() => new HttpErrorResponse({
                    status: 500
                }))
            )
            .mockReturnValueOnce(of(mockResponse));

        component.refresh();

        expect(component.error()).not.toBe('');

        component.refresh();
        fixture.detectChanges();

        expect(component.error()).toBe('');
        expect(component.applications()).toHaveLength(1);
    });

    // TEST 13: Hủy request cũ khi tải lại
    it('should cancel an outdated request', () => {
        const pending = new Subject<MyApplicationsResponse>();

        getMyApplications
            .mockReturnValueOnce(pending.asObservable())
            .mockReturnValueOnce(of(mockResponse));

        component.refresh();

        expect(component.loading()).toBe(true);
        expect(pending.observers.length).toBe(1);

        component.refresh();

        expect(pending.observers.length).toBe(0);
        expect(component.loading()).toBe(false);
        expect(component.applications()).toHaveLength(1);
    });
    // SCRUM-197: Handle legacy applications without CV
    it('should handle an application without CV information', () => {
        getMyApplications.mockReturnValue(
            of({
                ...mockResponse,
                items: [
                    {
                        ...mockResponse.items[0],
                        cvId: null
                    }
                ]
            })
        );

        component.refresh();
        fixture.detectChanges();

        const content = fixture.nativeElement.textContent;

        expect(content).toContain('CV đã nộp');
        expect(content).toContain('Không có thông tin CV');
    });
});