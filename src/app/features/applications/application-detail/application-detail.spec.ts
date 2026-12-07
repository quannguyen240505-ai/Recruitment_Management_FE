
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Router, provideRouter } from '@angular/router';
import { Auth } from '../../../core/services/auth';
import { RouterTestingHarness } from '@angular/router/testing';

import { of, Subject, throwError } from 'rxjs';

import {
    beforeEach,
    describe,
    expect,
    it,
    vi
} from 'vitest';

import {
    MyApplicationDetail,
    MyApplicationsService
} from '../../../core/services/my-applications';

import { ApplicationDetail } from './application-detail';

describe('SCRUM-182: ApplicationDetail UI', () => {

    let harness: RouterTestingHarness;

    const getMyApplicationDetail = vi.fn();
    const clearSession = vi.fn();

    const mockDetail: MyApplicationDetail = {
        applicationId: 'APP-001',
        jobId: 'JOB-001',
        jobTitle: 'Frontend Developer',
        companyName: 'ABC Company',
        cvId: 'CV-001',
        status: 'APPLIED',
        appliedAtUtc: '2026-11-20T08:00:00Z',
        coverLetter: 'Tôi muốn ứng tuyển vị trí này.'
    };

    beforeEach(async () => {
        getMyApplicationDetail.mockReset();
        clearSession.mockReset();
        getMyApplicationDetail.mockReturnValue(
            of(mockDetail)
        );

        TestBed.configureTestingModule({
            imports: [ApplicationDetail],
            providers: [
                { provide: Auth, useValue: { clearSession, isAuthenticated: () => true, currentRole: () => 'CANDIDATE', getDisplayName: () => "", logout: vi.fn() } },
                provideRouter([
                    {
                        path: 'candidate/applications/:applicationId',
                        component: ApplicationDetail
                    }
                ]),
                {
                    provide: MyApplicationsService,
                    useValue: {
                        getMyApplicationDetail
                    }
                }
            ]
        });

        harness = await RouterTestingHarness.create();
        vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    });

    it('renders one workspace topbar and main', async () => {
        await harness.navigateByUrl('/candidate/applications/APP-001', ApplicationDetail);
        const root = harness.routeNativeElement!;
        expect(root.querySelectorAll('app-workspace-layout')).toHaveLength(1);
        expect(root.querySelectorAll('header')).toHaveLength(1);
        expect(root.querySelectorAll('footer')).toHaveLength(0);
        expect(root.querySelectorAll('main')).toHaveLength(1);
    });

    // TEST 1: Component khởi tạo thành công
    it('should create component', async () => {
        const component = await harness.navigateByUrl(
            '/candidate/applications/APP-001',
            ApplicationDetail
        );

        expect(component).toBeTruthy();
    });

    // TEST 2: Lấy Application ID từ URL và gọi API
    it('should load application detail by URL ID', async () => {
        const component = await harness.navigateByUrl(
            '/candidate/applications/APP-001',
            ApplicationDetail
        );

        expect(component.applicationId()).toBe('APP-001');

        expect(getMyApplicationDetail)
            .toHaveBeenCalledWith('APP-001');

        expect(component.application()).toEqual(mockDetail);
        expect(component.loading()).toBe(false);
        expect(component.error()).toBe('');
    });

    // TEST 3: Hiển thị thông tin hồ sơ
    it('should render application information', async () => {
        await harness.navigateByUrl(
            '/candidate/applications/APP-001',
            ApplicationDetail
        );

        const content =
            harness.routeNativeElement?.textContent ?? '';

        expect(content).toContain('Frontend Developer');
        expect(content).toContain('ABC Company');
        expect(content).toContain('CV-001');
        expect(content).toContain('Đã ứng tuyển');

        expect(content).toContain(
            'Tôi muốn ứng tuyển vị trí này.'
        );
    });

    // TEST 4: Hồ sơ không có Cover Letter
    it('should display empty cover letter state', async () => {
        getMyApplicationDetail.mockReturnValue(
            of({
                ...mockDetail,
                coverLetter: null
            })
        );

        await harness.navigateByUrl(
            '/candidate/applications/APP-001',
            ApplicationDetail
        );

        const content =
            harness.routeNativeElement?.textContent ?? '';

        expect(content).toContain(
            'Bạn không đính kèm thư ứng tuyển'
        );
    });

    // TEST 5: Hiển thị Loading khi API đang xử lý
    it('should display loading state', async () => {
        const pending = new Subject<MyApplicationDetail>();

        getMyApplicationDetail.mockReturnValue(
            pending.asObservable()
        );

        const component = await harness.navigateByUrl(
            '/candidate/applications/APP-001',
            ApplicationDetail
        );

        expect(component.loading()).toBe(true);

        expect(
            harness.routeNativeElement?.textContent
        ).toContain('Đang tải thông tin hồ sơ');

        pending.next(mockDetail);
        pending.complete();

        harness.detectChanges();

        expect(component.loading()).toBe(false);
        expect(component.application()).toEqual(mockDetail);
    });

    // TEST 6: HTTP 401 - Chưa đăng nhập
    it('should handle HTTP 401', async () => {
        getMyApplicationDetail.mockReturnValue(
            throwError(() => new HttpErrorResponse({
                status: 401
            }))
        );

        const component = await harness.navigateByUrl(
            '/candidate/applications/APP-001',
            ApplicationDetail
        );

        expect(component.error()).toContain(
            'Phiên đăng nhập đã hết hạn'
        );

        expect(component.application()).toBeNull();
        expect(clearSession).toHaveBeenCalledTimes(1);
        expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
        expect(component.loading()).toBe(false);
    });

    // TEST 7: HTTP 403 - Không có quyền
    it('should handle HTTP 403', async () => {
        getMyApplicationDetail.mockReturnValue(
            throwError(() => new HttpErrorResponse({
                status: 403
            }))
        );

        const component = await harness.navigateByUrl(
            '/candidate/applications/APP-001',
            ApplicationDetail
        );

        expect(component.error()).toContain(
            'Bạn không có quyền xem hồ sơ này'
        );

        expect(component.application()).toBeNull();
        expect(clearSession).not.toHaveBeenCalled();
        expect(TestBed.inject(Router).navigate).not.toHaveBeenCalled();
    });

    // TEST 8: HTTP 404 - Hồ sơ không tồn tại
    it('should handle HTTP 404', async () => {
        getMyApplicationDetail.mockReturnValue(
            throwError(() => new HttpErrorResponse({
                status: 404
            }))
        );

        const component = await harness.navigateByUrl(
            '/candidate/applications/INVALID',
            ApplicationDetail
        );

        expect(getMyApplicationDetail)
            .toHaveBeenCalledWith('INVALID');

        expect(component.error()).toContain(
            'Không tìm thấy hồ sơ'
        );

        expect(component.application()).toBeNull();
    });

    // TEST 9: Lỗi kết nối Backend
    it('should handle network error', async () => {
        getMyApplicationDetail.mockReturnValue(
            throwError(() => new HttpErrorResponse({
                status: 0
            }))
        );

        const component = await harness.navigateByUrl(
            '/candidate/applications/APP-001',
            ApplicationDetail
        );

        expect(component.error()).toContain(
            'Không thể kết nối Backend'
        );
    });

    // TEST 10: HTTP 500 - Lỗi máy chủ
    it('should handle HTTP 500', async () => {
        getMyApplicationDetail.mockReturnValue(
            throwError(() => new HttpErrorResponse({
                status: 500
            }))
        );

        const component = await harness.navigateByUrl(
            '/candidate/applications/APP-001',
            ApplicationDetail
        );

        expect(component.error()).toContain(
            'Không thể tải chi tiết hồ sơ'
        );
    });

    // TEST 11: Thử lại sau khi gặp lỗi
    it('should retry loading after API failure', async () => {
        getMyApplicationDetail
            .mockReturnValueOnce(
                throwError(() => new HttpErrorResponse({
                    status: 500
                }))
            )
            .mockReturnValueOnce(of(mockDetail));

        const component = await harness.navigateByUrl(
            '/candidate/applications/APP-001',
            ApplicationDetail
        );

        expect(component.error()).not.toBe('');

        component.refresh();
        harness.detectChanges();

        expect(getMyApplicationDetail)
            .toHaveBeenCalledTimes(2);

        expect(component.error()).toBe('');
        expect(component.application()).toEqual(mockDetail);
    });

    // TEST 12: URL thay đổi thì tải đúng hồ sơ
    it('should load new application when URL changes', async () => {
        getMyApplicationDetail.mockImplementation(
            (applicationId: string) =>
                of({
                    ...mockDetail,
                    applicationId,
                    jobTitle:
                        applicationId === 'APP-002'
                            ? 'Backend Developer'
                            : 'Frontend Developer'
                })
        );

        await harness.navigateByUrl(
            '/candidate/applications/APP-001',
            ApplicationDetail
        );

        const component = await harness.navigateByUrl(
            '/candidate/applications/APP-002',
            ApplicationDetail
        );

        expect(component.applicationId()).toBe('APP-002');

        expect(getMyApplicationDetail)
            .toHaveBeenLastCalledWith('APP-002');

        expect(component.application()?.jobTitle)
            .toBe('Backend Developer');
    });

    // TEST 13: API trả về sai Application ID
    it('should reject mismatched application ID', async () => {
        getMyApplicationDetail.mockReturnValue(
            of({
                ...mockDetail,
                applicationId: 'APP-OTHER'
            })
        );

        const component = await harness.navigateByUrl(
            '/candidate/applications/APP-001',
            ApplicationDetail
        );

        expect(component.error()).toContain(
            'Dữ liệu hồ sơ trả về không hợp lệ'
        );

        expect(component.application()).toBeNull();
    });

    it('should render legacy application without a verified CV', async () => {
        const legacyDetail: MyApplicationDetail = {
            ...mockDetail,
            cvId: null
        };

        getMyApplicationDetail.mockReturnValue(of(legacyDetail));

        const component = await harness.navigateByUrl(
            '/candidate/applications/APP-001',
            ApplicationDetail
        );

        harness.detectChanges();

        const content =
            harness.routeNativeElement?.textContent ?? '';

        expect(component.application()).toEqual(legacyDetail);
        expect(component.error()).toBe('');
        expect(content).toContain('Không có CV khả dụng');
        expect(content).toContain('Frontend Developer');
        expect(content).toContain('Đã ứng tuyển');
        expect(content).not.toContain('CV-001');
    });
});
