import { WorkspaceLayout } from '../../../shared/layout/workspace-layout/workspace-layout';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { PageState } from '../../../shared/ui/page-state/page-state';
import { ApiDate } from '../../../shared/ui/api-date';
import { HttpErrorResponse } from '@angular/common/http';

import {
    Component,
    DestroyRef,
    inject,
    signal
} from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
    ActivatedRoute,
    Router,
    RouterLink
} from '@angular/router';

import { Auth } from '../../../core/services/auth';

import { finalize, Subscription } from 'rxjs';

import {
    ApplicationStatus,
    MyApplicationDetail,
    MyApplicationsService
} from '../../../core/services/my-applications';

@Component({
    selector: 'app-application-detail',
    standalone: true,
    imports: [RouterLink, ApiDate, WorkspaceLayout, RecruitlyButton, PageState],
    templateUrl: './application-detail.html',
    styleUrl: './application-detail.css'
})
export class ApplicationDetail {

    private readonly applicationService =
        inject(MyApplicationsService);

    private readonly route = inject(ActivatedRoute);

    private readonly destroyRef = inject(DestroyRef);
    private readonly auth = inject(Auth);
    private readonly router = inject(Router);

    private activeRequest?: Subscription;

    // ID hồ sơ lấy từ URL
    readonly applicationId = signal('');

    // Trạng thái giao diện
    readonly loading = signal(false);
    readonly error = signal('');

    // Dữ liệu hồ sơ
    readonly application =
        signal<MyApplicationDetail | null>(null);

    constructor() {

        // Lắng nghe ID khi URL thay đổi
        this.route.paramMap
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(params => {

                const id = params.get('applicationId') ?? '';

                this.applicationId.set(id);

                this.loadDetail();
            });
    }

    // Gọi API lấy chi tiết hồ sơ
    loadDetail(): void {

        // Hủy request cũ
        this.activeRequest?.unsubscribe();

        this.loading.set(true);
        this.error.set('');
        this.application.set(null);

        const id = this.applicationId().trim();

        if (!id) {
            this.loading.set(false);
            this.error.set('Mã hồ sơ không hợp lệ.');
            return;
        }

        this.activeRequest = this.applicationService
            .getMyApplicationDetail(id)
            .pipe(
                takeUntilDestroyed(this.destroyRef),
                finalize(() => this.loading.set(false))
            )
            .subscribe({

                next: response => {
                    // Kiểm tra ID phản hồi
                    if (response.applicationId !== id) {
                        this.error.set(
                            'Dữ liệu hồ sơ trả về không hợp lệ.'
                        );
                        return;
                    }

                    this.application.set(response);
                },

                error: (err: HttpErrorResponse) => {

                    if (err.status === 401) {
                        this.error.set(
                            'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
                        );

                        this.auth.clearSession();

                        void this.router.navigate(
                            ['/login'],
                            { replaceUrl: true }
                        );
                    }

                    else if (err.status === 403) {
                        this.error.set(
                            'Bạn không có quyền xem hồ sơ này.'
                        );
                    }

                    else if (err.status === 404) {
                        this.error.set(
                            'Không tìm thấy hồ sơ hoặc hồ sơ không thuộc quyền truy cập.'
                        );
                    }

                    else if (err.status === 0) {
                        this.error.set(
                            'Không thể kết nối Backend. Vui lòng kiểm tra máy chủ.'
                        );
                    }

                    else {
                        this.error.set(
                            'Không thể tải chi tiết hồ sơ. Vui lòng thử lại.'
                        );
                    }
                }
            });
    }

    displayCompanyName(name: string): string {
        return name.replace(/\s*\(LOCAL\)\s*$/i, '').trim();
    }

    // Chuyển trạng thái sang tiếng Việt
    getStatusLabel(status: ApplicationStatus): string {

        switch (status) {

            case 'APPLIED':
                return 'Đã ứng tuyển';

            case 'UNDER_REVIEW':
                return 'Đang xem xét';

            case 'SHORTLISTED':
                return 'Đã vào danh sách chọn lọc';

            case 'INTERVIEW':
                return 'Phỏng vấn';

            case 'ACCEPTED':
                return 'Được chấp nhận';

            case 'REJECTED':
                return 'Bị từ chối';

            case 'CANCELLED':
                return 'Đã hủy';

            default:
                return status;
        }
    }

    // CSS theo trạng thái hồ sơ
    getStatusClass(status: ApplicationStatus): string {

        switch (status) {

            case 'ACCEPTED':
                return 'status-success';

            case 'REJECTED':
            case 'CANCELLED':
                return 'status-danger';

            case 'UNDER_REVIEW':
            case 'SHORTLISTED':
            case 'INTERVIEW':
                return 'status-progress';

            default:
                return 'status-pending';
        }
    }

    // Tải lại hồ sơ
    refresh(): void {
        this.loadDetail();
    }
}
