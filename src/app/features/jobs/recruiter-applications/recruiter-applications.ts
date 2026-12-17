import { ApiDate } from '../../../shared/ui/api-date';
import { HttpErrorResponse } from '@angular/common/http';
import {
    Component,
    DestroyRef,
    inject,
    signal,
    computed
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { combineLatest, finalize, Subscription } from 'rxjs';
import { Auth } from '../../../core/services/auth';

import {
    ApplicationStatus,
    APPLICATION_STATUS_OPTIONS,
    RecruiterApplicationsResponse,
    getApplicationStatusLabel
} from '../../../core/models/recruiter-application.model';

import {
    RecruiterApplicationService
} from '../../../core/services/recruiter-application.service';

import { WorkspaceLayout } from '../../../shared/layout/workspace-layout/workspace-layout';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { UiCard } from '../../../shared/ui/card/ui-card';
import { FormField } from '../../../shared/ui/form-field/form-field';
import { TableFrame } from '../../../shared/ui/table-frame/table-frame';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { PageState } from '../../../shared/ui/page-state/page-state';
@Component({
    selector: 'app-recruiter-applications',
    standalone: true,
    imports: [RouterLink, ApiDate, FormsModule, WorkspaceLayout, RecruitlyButton, UiCard, FormField, TableFrame, Pagination, PageState],
    templateUrl: './recruiter-applications.html',
    styleUrl: './recruiter-applications.css'
})
export class RecruiterApplications {

    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private searchKey = '';
    private readonly service = inject(RecruiterApplicationService);
    private readonly destroyRef = inject(DestroyRef);
    private readonly auth = inject(Auth);

    private activeRequest?: Subscription;

    jobId = '';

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
        combineLatest([
            this.route.paramMap,
            this.route.queryParamMap
        ])
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(([params, query]) => {
                const jobId = params.get('jobId') ?? '';

                const search = (query.get('search') ?? '')
                    .trim()
                    .slice(0, 200);

                const rawStatus = query.get('status');

                const status: ApplicationStatus | 'ALL' =
                    this.statuses.find(
                        item => item.value === rawStatus
                    )?.value ?? 'ALL';

                const rawPage = Number(query.get('page') ?? 1);

                const page =
                    Number.isSafeInteger(rawPage) && rawPage >= 1
                        ? rawPage
                        : 1;

                const rawPageSize = Number(
                    query.get('pageSize') ?? 10
                );

                const pageSize = [1, 5, 10, 20, 50].includes(rawPageSize)
                    ? rawPageSize
                    : 10;

                const key = JSON.stringify([
                    jobId, search, status, page, pageSize
                ]);

                if (this.searchKey === key) return;

                this.searchKey = key;
                this.jobId = jobId;

                this.search.set(search);
                this.selectedStatus.set(status);

                this.appliedSearch.set(search);
                this.appliedStatus.set(status);

                this.currentPage.set(page);
                this.pageSize.set(pageSize);

                this.loadApplications();
            });
    }
    get detailQueryParams(): Record<string, string | number> {
        return {
            ...(this.appliedSearch()
                ? { search: this.appliedSearch() }
                : {}),

            ...(this.appliedStatus() !== 'ALL'
                ? { status: this.appliedStatus() }
                : {}),

            page: this.currentPage(),
            pageSize: this.pageSize()
        };
    }

    private syncSearchUrl(): void {
        void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: {
                search: null,
                status: null,
                page: null,
                pageSize: null,
                ...this.detailQueryParams
            },
            queryParamsHandling: 'merge',
            replaceUrl: true
        });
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

                if (err.status === 401) {
                    this.auth.clearSession();

                    void this.router.navigate(['/login'], {
                        replaceUrl: true
                    });
                }
            }
        });
    }

    applyFilters(): void {
        this.appliedSearch.set(
            this.search().trim().slice(0, 200)
        );

        this.appliedStatus.set(this.selectedStatus());
        this.currentPage.set(1);

        this.syncSearchUrl();
    }

    resetFilters(): void {
        this.search.set('');
        this.selectedStatus.set('ALL');

        this.applyFilters();
    }

    changePageSize(size: number): void {
        if (![1, 5, 10, 20, 50].includes(size)) {
            return;
        }

        this.pageSize.set(size);
        this.currentPage.set(1);

        this.syncSearchUrl();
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
        this.syncSearchUrl();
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