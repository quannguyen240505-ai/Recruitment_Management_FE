import { Component, DestroyRef, computed, effect, inject, signal } from "@angular/core";
import { HttpErrorResponse } from "@angular/common/http";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { finalize, Subscription } from "rxjs";
import { Auth } from "../../../core/services/auth";
import { AdminJobService } from "../../../core/services/admin-job.service";
import { AdminJobSummary, AdminJobsResponse, AdminJobStatusFilter, ADMIN_JOB_STATUS_OPTIONS, getAdminJobStatusLabel, canAdminCloseJob } from "../../../core/models/admin-job.model";
import { WorkspaceLayout } from "../../../shared/layout/workspace-layout/workspace-layout";
import { RecruitlyButton } from "../../../shared/ui/recruitly-button";
import { UiCard } from "../../../shared/ui/card/ui-card";
import { TableFrame } from "../../../shared/ui/table-frame/table-frame";
import { Pagination } from "../../../shared/ui/pagination/pagination";
import { PageState } from "../../../shared/ui/page-state/page-state";
import { ApiDate } from "../../../shared/ui/api-date";
import { CloseJobDialog } from "../../jobs/recruiter-jobs/close-job-dialog/close-job-dialog";

@Component({
  selector: "app-admin-jobs",
  standalone: true,
  imports: [RouterLink, WorkspaceLayout, RecruitlyButton, UiCard, TableFrame, Pagination, PageState, ApiDate, CloseJobDialog],
  host: { "(window:storage)": "checkSession()" },
  templateUrl: "./admin-jobs.html",
  styleUrl: "./admin-jobs.css"
})
export class AdminJobs {
  private readonly service = inject(AdminJobService);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sessionKey = this.auth.getAdminSessionKey();
  private sessionEnded = false;
  private activeRequest?: Subscription;
  private closeRequest?: Subscription;

  readonly loading = signal(false);
  readonly error = signal("");
  readonly searchInput = signal("");
  readonly search = signal("");
  readonly selectedStatus = signal<AdminJobStatusFilter>("ALL");
  readonly currentPage = signal(1);
  readonly pageSize = 10;
  readonly statusOptions = ADMIN_JOB_STATUS_OPTIONS;
  readonly result = signal<AdminJobsResponse | null>(null);
  readonly jobs = computed(() => this.result()?.items ?? []);
  readonly totalCount = computed(() => this.result()?.totalCount ?? 0);
  readonly totalPages = computed(() => Math.ceil(this.totalCount() / this.pageSize));
  readonly startItem = computed(() => this.totalCount() === 0 ? 0 : (this.currentPage() - 1) * this.pageSize + 1);
  readonly endItem = computed(() => Math.min(this.currentPage() * this.pageSize, this.totalCount()));

  readonly selectedJob = signal<AdminJobSummary | null>(null);
  readonly closing = signal(false);
  readonly closeError = signal("");
  readonly closeSuccess = signal("");

  readonly getStatusLabel = getAdminJobStatusLabel;
  readonly canClose = canAdminCloseJob;

  readonly listQuery = computed(() => ({
    search: this.search() || null,
    status: this.selectedStatus() === "ALL" ? null : this.selectedStatus(),
    page: this.currentPage() === 1 ? null : this.currentPage()
  }));

  constructor() {
    effect(() => { this.checkSession(); });
    let first = true;
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const search = (params.get("search") ?? "").trim();
      const rawStatus = params.get("status");
      const status: AdminJobStatusFilter = rawStatus === "OPEN" || rawStatus === "PAUSED" || rawStatus === "CLOSED" ? rawStatus : "ALL";
      const rawPage = Number(params.get("page") ?? 1);
      const page = Number.isSafeInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
      if (!first && search === this.search() && status === this.selectedStatus() && page === this.currentPage()) return;
      first = false;
      this.searchInput.set(search);
      this.search.set(search);
      this.selectedStatus.set(status);
      this.currentPage.set(page);
      this.loadJobs();
    });
  }

  protected checkSession(): boolean {
    const current = this.auth.getAdminSessionKey();
    if (this.sessionEnded) return false;
    if (current !== null && current === this.sessionKey) return true;
    this.sessionEnded = true;
    this.activeRequest?.unsubscribe();
    this.closeRequest?.unsubscribe();
    this.result.set(null);
    this.selectedJob.set(null);
    this.loading.set(false);
    this.closing.set(false);
    this.searchInput.set("");
    this.search.set("");
    this.error.set("");
    this.closeError.set("");
    this.closeSuccess.set("");
    void this.router.navigate([this.auth.hasAccessToken() ? "/dashboard" : "/login"], { replaceUrl: true });
    return false;
  }

  private syncListUrl(replaceUrl = false): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: this.listQuery(), replaceUrl });
  }

  private redirectToLogin(): void {
    this.auth.clearSession();
    void this.router.navigate(["/login"], { replaceUrl: true });
  }

  private errorMessage(error: HttpErrorResponse): string {
    switch (error.status) {
      case 401: return "Phiên đăng nhập đã hết hạn.";
      case 403: return "Bạn không có quyền quản trị viên.";
      case 400: return "Tham số không hợp lệ.";
      case 404: return "Không tìm thấy tin tuyển dụng.";
      case 409: return "Trạng thái tin tuyển dụng đã thay đổi. Dữ liệu sẽ được tải lại.";
      case 0: return "Không thể kết nối đến máy chủ. Vui lòng thử lại.";
      default: return "Không thể thực hiện yêu cầu. Vui lòng thử lại.";
    }
  }

  loadJobs(): void {
    if (!this.checkSession()) return;
    const request = new Subscription();
    const previous = this.activeRequest;
    this.activeRequest = request;
    previous?.unsubscribe();
    this.loading.set(true);
    this.error.set("");
    this.result.set(null);
    const status = this.selectedStatus();

    request.add(this.service.getJobs({
      search: this.search(),
      status: status === "ALL" ? undefined : status,
      page: this.currentPage(),
      pageSize: this.pageSize
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (this.activeRequest === request) {
          this.activeRequest = undefined;
          this.loading.set(false);
        }
      })
    ).subscribe({
      next: response => {
        if (!this.checkSession()) return;
        if (this.activeRequest !== request) return;
        const lastPage = Math.max(1, Math.ceil(response.totalCount / this.pageSize));
        if (this.currentPage() > lastPage) {
          this.currentPage.set(lastPage);
          this.syncListUrl(true);
          this.loadJobs();
          return;
        }
        this.result.set(response);
      },
      error: (error: HttpErrorResponse) => {
        if (!this.checkSession()) return;
        if (this.activeRequest !== request) return;
        this.error.set(this.errorMessage(error));
        if (error.status === 401) this.redirectToLogin();
      }
    }));
  }

  applySearch(): void {
    if (this.closing() || this.selectedJob()) return;
    this.search.set(this.searchInput().trim());
    this.currentPage.set(1);
    this.closeSuccess.set("");
    this.closeError.set("");
    this.syncListUrl();
    this.loadJobs();
  }

  setFilter(status: AdminJobStatusFilter): void {
    if (this.closing() || this.selectedJob() || status === this.selectedStatus()) return;
    this.selectedStatus.set(status);
    this.currentPage.set(1);
    this.closeSuccess.set("");
    this.closeError.set("");
    this.syncListUrl();
    this.loadJobs();
  }

  resetFilters(): void {
    if (this.closing() || this.selectedJob()) return;
    this.searchInput.set("");
    this.search.set("");
    this.selectedStatus.set("ALL");
    this.currentPage.set(1);
    this.closeSuccess.set("");
    this.closeError.set("");
    this.syncListUrl();
    this.loadJobs();
  }

  goToPage(page: number): void {
    if (this.loading() || this.closing() || this.selectedJob() || !Number.isInteger(page) || page < 1 || page > this.totalPages() || page === this.currentPage()) return;
    this.currentPage.set(page);
    this.closeSuccess.set("");
    this.closeError.set("");
    this.syncListUrl();
    this.loadJobs();
  }

  refresh(): void {
    if (this.closing() || this.selectedJob()) return;
    this.closeSuccess.set("");
    this.closeError.set("");
    this.syncListUrl();
    this.loadJobs();
  }

  openCloseModal(job: AdminJobSummary): void {
    if (!this.checkSession()) return;
    if (this.loading() || this.closing() || this.selectedJob() || !this.canClose(job.status)) return;
    const current = this.jobs().find(item => item.jobId === job.jobId && item.status === job.status);
    if (!current) return;
    this.selectedJob.set(current);
    this.closeError.set("");
    this.closeSuccess.set("");
  }

  cancelClose(): void {
    if (this.closing()) return;
    this.selectedJob.set(null);
    this.closeError.set("");
  }

  confirmClose(): void {
    if (!this.checkSession()) return;
    const job = this.selectedJob();
    if (!job || this.closing() || !this.canClose(job.status)) return;
    this.closing.set(true);
    this.closeError.set("");
    this.closeSuccess.set("");

    this.closeRequest = this.service.closeJob(job.jobId, { expectedStatus: job.status }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.closing.set(false))
    ).subscribe({
      next: response => {
        if (!this.checkSession()) return;
        if (response.jobId !== job.jobId || response.status !== "CLOSED") {
          this.selectedJob.set(null);
          this.closeError.set("Phản hồi từ máy chủ không hợp lệ. Vui lòng kiểm tra lại.");
          this.loadJobs();
          return;
        }
        this.selectedJob.set(null);
        this.closeSuccess.set(response.alreadyClosed ? "Tin tuyển dụng đã được đóng trước đó." : "Đóng tin tuyển dụng thành công.");
        this.loadJobs();
      },
      error: (error: HttpErrorResponse) => {
        if (!this.checkSession()) return;
        this.closeError.set(this.errorMessage(error));
        if (error.status === 401) {
          this.selectedJob.set(null);
          this.redirectToLogin();
        } else if (error.status === 409 || error.status === 404 || error.status === 403) {
          this.selectedJob.set(null);
          this.loadJobs();
        }
      }
    });
  }
}
