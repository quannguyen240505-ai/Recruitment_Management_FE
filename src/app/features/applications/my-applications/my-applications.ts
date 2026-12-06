import { WorkspaceLayout } from '../../../shared/layout/workspace-layout/workspace-layout';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { PageState } from '../../../shared/ui/page-state/page-state';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { ApiDate } from '../../../shared/ui/api-date';
import { HttpErrorResponse } from '@angular/common/http';
import {
    Component,
    computed,
    DestroyRef,
    inject,
    signal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../../core/services/auth';
import { finalize, Subscription } from 'rxjs';

import {
    ApplicationStatus,
    MyApplicationsResponse,
    MyApplicationsService
} from '../../../core/services/my-applications';

@Component({
    selector: 'app-my-applications',
    standalone: true,
    imports: [RouterLink, ApiDate, WorkspaceLayout, RecruitlyButton, PageState, Pagination],
    templateUrl: './my-applications.html',
    styleUrl: './my-applications.css'
})
export class MyApplications {
    private readonly applicationService =
        inject(MyApplicationsService);

    private readonly destroyRef = inject(DestroyRef);
    private readonly auth = inject(Auth);
    private readonly router = inject(Router);

    private activeRequest?: Subscription;

    // Trạng thái giao diện
    readonly loading = signal(false);
    readonly error = signal('');
    readonly result = signal<MyApplicationsResponse | null>(null);

    // Phân trang
    readonly page = signal(1);
    readonly pageSize = 10;

    // Danh sách hồ sơ
    readonly applications = computed(
        () => this.result()?.items ?? []
    );

    readonly totalCount = computed(
        () => this.result()?.totalCount ?? 0
    );

    readonly totalPages = computed(
        () => Math.ceil(this.totalCount() / this.pageSize)
    );

    constructor() {
        this.loadApplications();
    }

    // Tải danh sách ứng tuyển từ Backend
    loadApplications(): void {
        // Hủy request cũ nếu có
        this.activeRequest?.unsubscribe();

        this.loading.set(true);
        this.error.set('');
        this.result.set(null);

        this.activeRequest = this.applicationService
            .getMyApplications(this.page(), this.pageSize)
            .pipe(
                takeUntilDestroyed(this.destroyRef),
                finalize(() => this.loading.set(false))
            )
            .subscribe({
                next: response => {
                    this.result.set(response);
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
                    } else if (err.status === 403) {
                        this.error.set(
                            'Bạn không có quyền xem lịch sử ứng tuyển.'
                        );
                    } else if (err.status === 0) {
                        this.error.set(
                            'Không thể kết nối Backend. Vui lòng kiểm tra máy chủ.'
                        );
                    } else {
                        this.error.set(
                            'Không thể tải lịch sử ứng tuyển. Vui lòng thử lại.'
                        );
                    }
                }
            });
    }

    // Chuyển trang
    goToPage(nextPage: number): void {
        if (
            this.loading() ||
            nextPage < 1 ||
            nextPage > this.totalPages() ||
            nextPage === this.page()
        ) {
            return;
        }

        this.page.set(nextPage);
        this.loadApplications();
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

    // Class CSS dựa trên trạng thái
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

    // Tải lại dữ liệu
    refresh(): void {
        this.loadApplications();
    }
}
