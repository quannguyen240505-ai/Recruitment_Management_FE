import { ApiDate } from '../../../shared/ui/api-date';
import { UiDialog } from '../../../shared/ui/dialog/ui-dialog';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { PageState } from '../../../shared/ui/page-state/page-state';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, Injector, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { Auth } from '../../../core/services/auth';
import { CandidateCv } from '../../../core/models/cv.models';
import { CvService } from '../../../core/services/cv';
import { JobApplication, JobApplicationsService } from '../../../core/services/job-applications';

type ViewerRole = 'GUEST' | 'CANDIDATE' | 'OTHER';

@Component({selector:'app-apply-job',standalone:true,imports:[ApiDate,RouterLink,UiDialog,RecruitlyButton,PageState],
  templateUrl:'./apply-job.html',styleUrl:'./apply-job.css'})
export class ApplyJob {
  statusLabel(status: string): string {
    switch (status) {
      case 'APPLIED': return 'Đã ứng tuyển';
      case 'UNDER_REVIEW': return 'Đang xem xét';
      case 'SHORTLISTED': return 'Đã vào danh sách chọn lọc';
      case 'INTERVIEW': return 'Phỏng vấn';
      case 'ACCEPTED': return 'Được chấp nhận';
      case 'REJECTED': return 'Bị từ chối';
      case 'CANCELLED': return 'Đã hủy';
      default: return status;
    }
  }

  readonly jobId = input.required<string>();
  readonly status = input<string>('OPEN');
  readonly deadline = input<string>('');
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private activeKey = '';
  private requests = new Subscription();
  private cvRequest?: Subscription;
  private readonly unavailable = signal(false);
  readonly viewer = signal<ViewerRole>('GUEST');
  readonly checking = signal(false);
  readonly checkError = signal('');
  readonly existing = signal<JobApplication | null>(null);
  readonly success = signal('');
  readonly dialogOpen = signal(false);
  readonly cvs = signal<CandidateCv[]>([]);
  readonly loadingCvs = signal(false);
  readonly cvError = signal('');
  readonly selectedCvId = signal('');
  readonly submitting = signal(false);
  readonly applyError = signal('');
  readonly available = computed(() => this.isAvailableNow());

  constructor() {
    effect(() => {
      const key = this.contextKey();
      untracked(() => this.syncContext(key));
    });
  }
  ngOnInit(): void { this.syncContext(this.contextKey()); }

  private isAvailableNow(): boolean {
    if (this.status() !== 'OPEN' || this.unavailable()) return false;
    const day = /^\d{4}-\d{2}-\d{2}/.exec(this.deadline())?.[0];
    return !!day && day > new Date().toISOString().slice(0, 10);
  }
  private currentViewer(): ViewerRole {
    if (!this.auth.isAuthenticated()) return 'GUEST';
    return this.auth.getCurrentRole() === 'CANDIDATE' && this.auth.getCandidateSessionKey()
      ? 'CANDIDATE' : 'OTHER';
  }
  private contextKey(): string {
    const viewer = this.currentViewer();
    return JSON.stringify([viewer, viewer === 'CANDIDATE' ? this.auth.getCandidateSessionKey() : null, this.jobId()]);
  }
  private isCurrent(key: string): boolean { return this.activeKey === key && this.contextKey() === key; }
  private syncContext(key: string): void {
    if (key === this.activeKey) return;
    this.activeKey = key;
    this.requests.unsubscribe(); this.requests = new Subscription(); this.cvRequest = undefined;
    this.viewer.set(this.currentViewer());
    this.checking.set(false); this.checkError.set(''); this.existing.set(null); this.success.set('');
    this.dialogOpen.set(false); this.cvs.set([]); this.loadingCvs.set(false); this.cvError.set('');
    this.selectedCvId.set(''); this.submitting.set(false); this.applyError.set(''); this.unavailable.set(false);
    if (this.viewer() === 'CANDIDATE') this.refreshStatus();
  }
  private expireSession(): void {
    this.auth.clearSession(); this.syncContext(this.contextKey());
    void this.router.navigate(['/login']);
  }

  refreshStatus(afterConflict = false): void {
    if (this.viewer() !== 'CANDIDATE' || !this.isCurrent(this.activeKey) || this.checking()) return;
    const key = this.activeKey;
    this.checking.set(true); this.checkError.set('');
    this.requests.add(this.injector.get(JobApplicationsService).listMine().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { if (this.isCurrent(key)) this.checking.set(false); })
    ).subscribe({
      next: rows => {
        if (!this.isCurrent(key)) return;
        const found = rows.find(a => a.jobId === this.jobId()) ?? null;
        this.existing.set(found);
        if (afterConflict) {
          if (found) {
            this.dialogOpen.set(false); this.applyError.set('');
            this.success.set('Bạn đã ứng tuyển công việc này trước đó.');
          } else {
            this.unavailable.set(true);
            this.applyError.set('Tin tuyển dụng đã đóng hoặc hết hạn. Không thể ứng tuyển.');
          }
        }
      },
      error: (error: HttpErrorResponse) => {
        if (!this.isCurrent(key)) return;
        if (error.status === 401) { this.expireSession(); return; }
        this.checkError.set(this.messageFor(error,'Không thể kiểm tra trạng thái ứng tuyển.'));
        if (afterConflict) {
          this.dialogOpen.set(false);
          this.applyError.set('Chưa xác minh được kết quả ứng tuyển. Hãy kiểm tra lại.');
        }
      }
    }));
  }
  openDialog(): void {
    if (this.viewer() !== 'CANDIDATE' || !this.isCurrent(this.activeKey) || this.checking() ||
        this.checkError() || this.existing() || !this.isAvailableNow() || this.dialogOpen()) return;
    this.dialogOpen.set(true); this.applyError.set(''); this.cvError.set(''); this.selectedCvId.set('');
    this.loadCvs();
  }
  loadCvs(): void {
    if (this.loadingCvs() || !this.dialogOpen() || !this.isCurrent(this.activeKey)) return;
    const key = this.activeKey;
    this.loadingCvs.set(true); this.cvError.set(''); this.cvs.set([]); this.selectedCvId.set('');
    this.cvRequest = this.injector.get(CvService).list().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { if (this.isCurrent(key)) this.loadingCvs.set(false); })
    ).subscribe({
      next: rows => { if (this.isCurrent(key) && this.dialogOpen()) this.cvs.set(rows); },
      error: (error: HttpErrorResponse) => {
        if (!this.isCurrent(key)) return;
        if (error.status === 401) { this.expireSession(); return; }
        this.cvError.set(this.messageFor(error,'Không thể tải danh sách CV.'));
      }
    });
    this.requests.add(this.cvRequest);
  }
  selectCv(cvId: string): void {
    if (this.submitting() || this.loadingCvs() || !this.isCurrent(this.activeKey) || !this.cvs().some(cv => cv.cvId === cvId)) return;
    this.selectedCvId.set(cvId); this.applyError.set('');
  }
  closeDialog(): void {
    if (this.submitting()) return;
    this.dialogOpen.set(false); this.cvRequest?.unsubscribe(); this.selectedCvId.set(''); this.applyError.set('');
  }
  submit(): void {
    if (!this.dialogOpen() || this.submitting() || this.loadingCvs() || this.checking() || this.checkError() ||
        this.viewer() !== 'CANDIDATE' || !this.isCurrent(this.activeKey) || !this.isAvailableNow() || this.existing()) return;
    const cvId = this.selectedCvId();
    if (!cvId || !this.cvs().some(cv => cv.cvId === cvId)) {
      this.applyError.set('Vui lòng chọn CV trước khi xác nhận ứng tuyển.'); return;
    }
    const key = this.activeKey;
    this.submitting.set(true); this.applyError.set(''); this.success.set('');
    this.requests.add(this.injector.get(JobApplicationsService).apply({jobId:this.jobId(),cvId}).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { if (this.isCurrent(key)) this.submitting.set(false); })
    ).subscribe({
      next: result => {
        if (!this.isCurrent(key)) return;
        this.existing.set(result); this.dialogOpen.set(false);
        this.success.set('Ứng tuyển thành công! Hồ sơ của bạn đã được ghi nhận.');
      },
      error: (error: HttpErrorResponse) => {
        if (!this.isCurrent(key)) return;
        if (error.status === 401) { this.expireSession(); return; }
        if (error.status === 409) {
          // Until the backend defines stable error codes, reconcile with server truth.
          this.applyError.set('Đang xác minh trạng thái ứng tuyển...');
          this.refreshStatus(true);
        } else if (error.status === 404) {
          this.applyError.set('CV hoặc công việc không còn tồn tại. Hãy chọn lại CV hợp lệ hoặc tải lại trang.');
          this.loadCvs();
        } else {
          this.applyError.set(this.messageFor(error,'Không thể gửi hồ sơ. Vui lòng thử lại.'));
        }
      }
    }));
  }
  private messageFor(error: HttpErrorResponse, fallback: string): string {
    if (error.status === 0) return 'Không thể kết nối Backend. Vui lòng kiểm tra máy chủ.';
    if (error.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    if (error.status === 403) return 'Tài khoản không có quyền ứng tuyển.';
    if (error.status === 404) return 'CV hoặc công việc không còn tồn tại. Hãy tải lại trang.';
    if (error.status === 400) return 'Dữ liệu ứng tuyển chưa hợp lệ. Vui lòng kiểm tra CV.';
    return fallback;
  }
}
