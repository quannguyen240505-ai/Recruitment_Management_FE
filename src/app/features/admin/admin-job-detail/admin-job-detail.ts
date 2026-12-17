import { Component, DestroyRef, computed, effect, inject, signal } from "@angular/core";
import { DecimalPipe } from "@angular/common";
import { HttpErrorResponse } from "@angular/common/http";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { finalize, Subscription } from "rxjs";
import { Auth } from "../../../core/services/auth";
import { AdminJobService } from "../../../core/services/admin-job.service";
import { AdminJobDetail, canAdminCloseJob, getAdminJobStatusLabel } from "../../../core/models/admin-job.model";
import { WorkspaceLayout } from "../../../shared/layout/workspace-layout/workspace-layout";
import { RecruitlyButton } from "../../../shared/ui/recruitly-button";
import { UiCard } from "../../../shared/ui/card/ui-card";
import { PageState } from "../../../shared/ui/page-state/page-state";
import { ApiDate } from "../../../shared/ui/api-date";
import { CloseJobDialog } from "../../jobs/recruiter-jobs/close-job-dialog/close-job-dialog";

@Component({
  selector: "app-admin-job-detail",
  standalone: true,
  imports: [RouterLink, DecimalPipe, WorkspaceLayout, RecruitlyButton, UiCard, PageState, ApiDate, CloseJobDialog],
  host: { "(window:storage)": "checkSession()" },
  templateUrl: "./admin-job-detail.html",
  styleUrl: "./admin-job-detail.css"
})
export class AdminJobDetailPage {
  private readonly service = inject(AdminJobService);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sessionKey = this.auth.getAdminSessionKey();
  private sessionEnded = false;
  private activeRequest?: Subscription;
  private closeRequest?: Subscription;

  readonly jobId = signal("");
  readonly job = signal<AdminJobDetail | null>(null);
  readonly loading = signal(false);
  readonly error = signal("");
  readonly selectedJob = signal<AdminJobDetail | null>(null);
  readonly closing = signal(false);
  readonly closeError = signal("");
  readonly closeSuccess = signal("");
  readonly canClose = computed(() => canAdminCloseJob(this.job()?.status ?? ""));
  readonly statusLabel = getAdminJobStatusLabel;

  constructor() {
    effect(() => { this.checkSession(); });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.closeRequest?.unsubscribe();
      this.closeRequest = undefined;
      this.selectedJob.set(null);
      this.closeSuccess.set("");
      this.closeError.set("");
      this.closing.set(false);
      this.jobId.set(params.get("jobId") ?? "");
      this.loadJob();
    });
  }

  protected checkSession(): boolean {
    const current = this.auth.getAdminSessionKey();
    if (this.sessionEnded) return false;
    if (current !== null && current === this.sessionKey) return true;
    this.sessionEnded = true;
    this.activeRequest?.unsubscribe();
    this.closeRequest?.unsubscribe();
    this.activeRequest = undefined;
    this.closeRequest = undefined;
    this.job.set(null);
    this.selectedJob.set(null);
    this.loading.set(false);
    this.closing.set(false);
    this.error.set("");
    this.closeError.set("");
    this.closeSuccess.set("");
    void this.router.navigate([this.auth.hasAccessToken() ? "/dashboard" : "/login"], { replaceUrl: true });
    return false;
  }

  private redirectToLogin(): void {
    this.auth.clearSession();
    void this.router.navigate(["/login"], { replaceUrl: true });
  }

  private errorMessage(error: HttpErrorResponse): string {
    switch (error.status) {
      case 401: return "Phiên đăng nhập đã hết hạn.";
      case 403: return "Bạn không có quyền quản trị viên.";
      case 404: return "Không tìm thấy tin tuyển dụng.";
      case 409: return "Trạng thái tin tuyển dụng đã thay đổi. Dữ liệu sẽ được tải lại.";
      case 0: return "Không thể kết nối đến máy chủ. Vui lòng thử lại.";
      default: return "Không thể thực hiện yêu cầu. Vui lòng thử lại.";
    }
  }

  loadJob(): void {
    if (!this.checkSession()) return;
    const request = new Subscription();
    const previous = this.activeRequest;
    this.activeRequest = request;
    previous?.unsubscribe();
    this.job.set(null);
    this.error.set("");
    const id = this.jobId();
    if (!id) {
      this.loading.set(false);
      this.error.set("Mã tin tuyển dụng không hợp lệ.");
      this.activeRequest = undefined;
      return;
    }
    this.loading.set(true);
    request.add(this.service.getJobDetail(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (this.activeRequest === request) {
          this.activeRequest = undefined;
          this.loading.set(false);
        }
      })
    ).subscribe({
      next: result => {
        if (!this.checkSession()) return;
        if (this.activeRequest !== request) return;
        if (result.jobId !== id) {
          this.error.set("Phản hồi tin tuyển dụng không hợp lệ.");
          return;
        }
        this.job.set(result);
      },
      error: (error: HttpErrorResponse) => {
        if (!this.checkSession()) return;
        if (this.activeRequest !== request) return;
        this.error.set(this.errorMessage(error));
        if (error.status === 401) this.redirectToLogin();
      }
    }));
  }

  refresh(): void {
    if (this.closing() || this.selectedJob()) return;
    this.closeError.set("");
    this.closeSuccess.set("");
    this.loadJob();
  }

  openCloseModal(): void {
    if (!this.checkSession()) return;
    const job = this.job();
    if (!job || this.loading() || this.closing() || this.selectedJob() || !this.canClose()) return;
    this.selectedJob.set(job);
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
    if (!job || job.jobId !== this.jobId() || this.closing() || !canAdminCloseJob(job.status)) return;
    this.closing.set(true);
    this.closeError.set("");
    this.closeSuccess.set("");
    const request = new Subscription();
    this.closeRequest = request;
    request.add(this.service.closeJob(job.jobId, { expectedStatus: job.status }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (this.closeRequest === request) {
          this.closeRequest = undefined;
          this.closing.set(false);
        }
      })
    ).subscribe({
      next: response => {
        if (!this.checkSession()) return;
        if (this.closeRequest !== request || this.jobId() !== job.jobId) return;
        this.selectedJob.set(null);
        if (response.jobId !== job.jobId || response.status !== "CLOSED") {
          this.closeError.set("Phản hồi từ máy chủ không hợp lệ. Vui lòng kiểm tra lại.");
        } else {
          this.closeSuccess.set(response.alreadyClosed ? "Tin tuyển dụng đã được đóng trước đó." : "Đóng tin tuyển dụng thành công.");
        }
        this.loadJob();
      },
      error: (error: HttpErrorResponse) => {
        if (!this.checkSession()) return;
        if (this.closeRequest !== request || this.jobId() !== job.jobId) return;
        this.closeError.set(this.errorMessage(error));
        if (error.status === 401) {
          this.selectedJob.set(null);
          this.redirectToLogin();
        } else if (error.status === 409 || error.status === 404 || error.status === 403) {
          this.selectedJob.set(null);
          this.loadJob();
        }
      }
    }));
  }

  jobTypeLabel(type: string): string {
    const labels: Record<string, string> = { FULL_TIME: "Toàn thời gian", PART_TIME: "Bán thời gian", INTERNSHIP: "Thực tập", CONTRACT: "Hợp đồng", FREELANCE: "Freelance" };
    return labels[type] ?? type;
  }
}
