import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
    Component,
    DestroyRef,
    inject,
    signal,
    computed
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Subscription } from 'rxjs';

import {
    ApplicationStatus,
    APPLICATION_STATUS_OPTIONS,
    RecruiterApplicationsResponse,
    getApplicationStatusLabel
} from '../../../core/models/recruiter-application.model';

import {
    RecruiterApplicationService
} from '../../../core/services/recruiter-application.service';

@Component({
    selector: 'app-recruiter-applications',
    standalone: true,
    imports: [RouterLink, DatePipe, FormsModule],
    templateUrl: './recruiter-applications.html',
    styleUrl: './recruiter-applications.css'
})
export class RecruiterApplications {

    private readonly route = inject(ActivatedRoute);
    private readonly service = inject(RecruiterApplicationService);
    private readonly destroyRef = inject(DestroyRef);

    private activeRequest?: Subscription;

    readonly jobId =
        this.route.snapshot.paramMap.get('jobId') ?? '';

    readonly statuses = APPLICATION_STATUS_OPTIONS;

    readonly loading = signal(false);
    readonly error = signal('');

    readonly search = signal('');
    readonly selectedStatus =
        signal<ApplicationStatus | 'ALL'>('ALL');

    readonly appliedSearch = signal('');
    readonly appliedStatus =
        signal<ApplicationStatus | 'ALL'>('ALL');

    readonly currentPage = signal(1);
    readonly pageSize = signal(10);

    readonly result =
        signal<RecruiterApplicationsResponse | null>(null);

    readonly items = computed(
        () => this.result()?.items ?? []
    );

    readonly totalCount = computed(
        () => this.result()?.totalCount ?? 0
    );

    readonly totalPages = computed(
        () => this.result()?.totalPages ?? 0
    );

    readonly jobTitle = computed(
        () => this.result()?.jobTitle ?? ''
    );

    readonly startItem = computed(() =>
        this.totalCount() === 0 || this.items().length === 0
            ? 0
            : (this.currentPage() - 1) * this.pageSize() + 1
    );

    readonly endItem = computed(() =>
        this.items().length === 0
            ? 0
            : Math.min(
                this.currentPage() * this.pageSize(),
                this.totalCount()
            )
    );

    constructor() {
        this.loadApplications();
    }

    loadApplications(): void {
        this.activeRequest?.unsubscribe();

        this.error.set('');
        this.result.set(null);

        if (!this.jobId) {
            this.error.set('Không tìm thấy mã tin tuyển dụng.');
            this.loading.set(false);
            return;
        }

        this.loading.set(true);

        const status = this.appliedStatus();

        this.activeRequest = this.service.getApplications(
            this.jobId,
            {
                search: this.appliedSearch(),
                status: status === 'ALL' ? undefined : status,
                page: this.currentPage(),
                pageSize: this.pageSize()
            }
        ).pipe(
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.loading.set(false))
        ).subscribe({
            next: response => {
                this.result.set(response);
            },
            error: (err: HttpErrorResponse) => {
                this.error.set(this.getErrorMessage(err.status));
            }
        });
    }

    applyFilters(): void {
        this.appliedSearch.set(this.search().trim());
        this.appliedStatus.set(this.selectedStatus());

        this.currentPage.set(1);
        this.loadApplications();
    }

    resetFilters(): void {
        this.search.set('');
        this.selectedStatus.set('ALL');

        this.applyFilters();
    }

    changePageSize(size: number): void {
        this.pageSize.set(size);
        this.currentPage.set(1);
        this.loadApplications();
    }

    goToPage(page: number): void {
        if (
            this.loading() ||
            page < 1 ||
            page > this.totalPages() ||
            page === this.currentPage()
        ) {
            return;
        }

        this.currentPage.set(page);
        this.loadApplications();
    }

    getStatusLabel(status: string): string {
        return getApplicationStatusLabel(status);
    }

    private getErrorMessage(status: number): string {
        switch (status) {
            case 401:
                return 'Phiên đăng nhập đã hết hạn.';
            case 403:
                return 'Bạn không có quyền xem hồ sơ ứng viên.';
            case 404:
                return 'Không tìm thấy tin tuyển dụng hoặc bạn không có quyền truy cập.';
            case 400:
                return 'Tham số tìm kiếm không hợp lệ.';
            case 0:
                return 'Không thể kết nối đến Backend.';
            default:
                return 'Không thể tải danh sách ứng viên. Vui lòng thử lại.';
        }
    }
}