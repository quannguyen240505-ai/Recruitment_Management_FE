import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  HostListener,
  Injector,
  computed,
  inject,
  input,
  signal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { CandidateCv } from '../../../core/models/cv.models';
import { CvService } from '../../../core/services/cv';
import {
  JobApplication,
  JobApplicationsService
} from '../../../core/services/job-applications';

type ViewerRole = 'GUEST' | 'CANDIDATE' | 'OTHER';

@Component({
  selector: 'app-apply-job',
  standalone: true,
  imports: [DatePipe, RouterLink],
  templateUrl: './apply-job.html',
  styleUrl: './apply-job.css'
})
export class ApplyJob {
  readonly jobId = input.required<string>();
  readonly status = input<string>('OPEN');
  readonly deadline = input<string>('');

  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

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

  /** Same date-only availability check as backend (deadline must exceed UTC today). */
  readonly available = computed(() => {
    if (this.status() !== 'OPEN') return false;
    // ASP.NET DateTime may serialize without Z. Compare its date portion directly
    // to avoid shifting midnight into the previous day in Vietnam's timezone.
    const day = /^\d{4}-\d{2}-\d{2}/.exec(this.deadline())?.[0];
    return !!day && day > new Date().toISOString().slice(0, 10);
  });

  ngOnInit(): void {
    this.viewer.set(this.currentViewer());
    if (this.viewer() === 'CANDIDATE') this.refreshStatus();
  }

  private currentViewer(): ViewerRole {
    try {
      if (!localStorage.getItem('access_token')) return 'GUEST';
      const user: unknown = JSON.parse(localStorage.getItem('auth_user') ?? 'null');
      if (!user || typeof user !== 'object' || !('role' in user)) return 'GUEST';
      return user.role === 'CANDIDATE' ? 'CANDIDATE' : 'OTHER';
    } catch {
      return 'GUEST';
    }
  }

  refreshStatus(): void {
    if (this.viewer() !== 'CANDIDATE' || this.checking()) return;
    this.checking.set(true);
    this.checkError.set('');
    this.injector.get(JobApplicationsService).listMine().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.checking.set(false))
    ).subscribe({
      next: rows => {
        this.existing.set(rows.find(a => a.jobId === this.jobId()) ?? null);
      },
      error: (error: HttpErrorResponse) => {
        this.checkError.set(this.messageFor(error, 'Không thể kiểm tra trạng thái ứng tuyển.'));
      }
    });
  }

  openDialog(): void {
    if (this.viewer() !== 'CANDIDATE' || this.checking() ||
        this.checkError() || this.existing() || !this.available() ||
        this.dialogOpen()) return;

    this.dialogOpen.set(true);
    this.applyError.set('');
    this.cvError.set('');
    this.selectedCvId.set('');
    this.loadCvs();
  }

  loadCvs(): void {
    if (this.loadingCvs() || !this.dialogOpen()) return;
    this.loadingCvs.set(true);
    this.cvError.set('');
    this.cvs.set([]);
    this.injector.get(CvService).list().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loadingCvs.set(false))
    ).subscribe({
      next: rows => this.cvs.set(rows),
      error: (error: HttpErrorResponse) => {
        this.cvError.set(this.messageFor(error, 'Không thể tải danh sách CV.'));
      }
    });
  }

  selectCv(cvId: string): void {
    if (this.submitting()) return;
    this.selectedCvId.set(cvId);
    this.applyError.set('');
  }

  closeDialog(): void {
    if (this.submitting()) return;
    this.dialogOpen.set(false);
    this.applyError.set('');
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.dialogOpen()) this.closeDialog();
  }

  submit(): void {
    if (!this.dialogOpen() || this.submitting() || this.loadingCvs() ||
        this.viewer() !== 'CANDIDATE' || !this.available() || this.existing()) return;
    const cvId = this.selectedCvId();
    if (!cvId || !this.cvs().some(cv => cv.cvId === cvId)) {
      this.applyError.set('Vui lòng chọn CV trước khi xác nhận ứng tuyển.');
      return;
    }

    this.submitting.set(true);
    this.applyError.set('');
    this.injector.get(JobApplicationsService).apply({ jobId: this.jobId(), cvId }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.submitting.set(false))
    ).subscribe({
      next: result => {
        this.existing.set(result);
        this.dialogOpen.set(false);
        this.success.set('Ứng tuyển thành công! Hồ sơ của bạn đã được ghi nhận.');
      },
      error: (error: HttpErrorResponse) => {
        const detail = typeof error.error?.detail === 'string'
          ? error.error.detail.toLowerCase() : '';
        if (error.status === 409 && detail.includes('already applied')) {
          this.dialogOpen.set(false);
          this.success.set('Bạn đã ứng tuyển công việc này trước đó.');
          this.refreshStatus();
        } else if (error.status === 409) {
          this.applyError.set('Tin tuyển dụng đã đóng hoặc hết hạn. Không thể ứng tuyển.');
        } else {
          this.applyError.set(this.messageFor(error, 'Không thể gửi hồ sơ. Vui lòng thử lại.'));
        }
      }
    });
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
