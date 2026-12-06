import { WorkspaceLayout } from '../../../shared/layout/workspace-layout/workspace-layout';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { UiCard } from '../../../shared/ui/card/ui-card';
import { PageState } from '../../../shared/ui/page-state/page-state';
import { ApiDate } from '../../../shared/ui/api-date';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Auth } from '../../../core/services/auth';
import { finalize, Subscription } from 'rxjs';

import { CandidateCv } from '../../../core/models/cv.models';
import { CvService } from '../../../core/services/cv';

@Component({
  selector: 'app-cv-management',
  standalone: true,
  imports: [ApiDate, WorkspaceLayout, RecruitlyButton, UiCard, PageState],
  templateUrl: './cv-management.html',
  styleUrl: './cv-management.css'
})
export class CvManagement {
  private readonly service = inject(CvService);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private listSubscription?: Subscription;

  readonly maxBytes = 5 * 1024 * 1024;
  readonly loading = signal(false);
  readonly uploading = signal(false);
  readonly busyId = signal<string | null>(null);
  readonly cvs = signal<CandidateCv[]>([]);
  readonly selectedFile = signal<File | null>(null);
  readonly error = signal('');
  readonly success = signal('');

  constructor() {
    this.loadCvs();
  }

  loadCvs(keepNotice = false): void {
    if (!keepNotice && (this.uploading() || this.busyId())) return;
    this.listSubscription?.unsubscribe();
    this.loading.set(true);
    this.cvs.set([]);
    this.error.set('');
    if (!keepNotice) this.success.set('');

    this.listSubscription = this.service.list().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false))
    ).subscribe({
      next: items => this.cvs.set(items),
      error: (error: HttpErrorResponse) => {
        this.error.set(this.httpError(error, 'Không thể tải danh sách CV.'));
      }
    });
  }

  chooseFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.item(0) ?? null;
    if (this.loading() || this.uploading() || this.busyId()) { input.value = ''; return; }
    // Allows choosing the same filename again after validation/clear.
    input.value = '';
    this.error.set('');
    this.success.set('');
    this.selectedFile.set(null);
    if (file === null) return;
    const problem = this.validateFile(file);
    if (problem) {
      this.error.set(problem);
      return;
    }
    this.selectedFile.set(file);
  }

  clearSelection(): void {
    if (this.loading() || this.uploading() || this.busyId()) return;
    this.selectedFile.set(null);
  }

  upload(): void {
    if (this.loading() || this.uploading() || this.busyId()) return;
    const file = this.selectedFile();
    if (!file) {
      this.error.set('Vui lòng chọn CV để tải lên.');
      return;
    }
    const validationError = this.validateFile(file);
    if (validationError) {
      this.error.set(validationError);
      return;
    }
    this.uploading.set(true);
    this.error.set('');
    this.success.set('');

    this.service.upload(file).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.uploading.set(false))
    ).subscribe({
      next: () => {
        this.selectedFile.set(null);
        this.success.set('Đã tải CV lên thành công.');
        this.loadCvs(true);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.httpError(error, 'Tải CV lên thất bại.'));
      }
    });
  }

  replace(event: Event, cv: CandidateCv): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.item(0) ?? null;
    input.value = '';
    if (!file || this.loading() || this.busyId() || this.uploading()) return;
    const validationError = this.validateFile(file);
    if (validationError) {
      this.error.set(validationError);
      return;
    }
    if (!window.confirm(`Thay thế CV "${cv.originalFileName}" bằng "${file.name}"?`)) {
      return;
    }

    this.busyId.set(cv.cvId);
    this.error.set('');
    this.success.set('');
    this.service.replace(cv.cvId, file).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busyId.set(null))
    ).subscribe({
      next: () => {
        this.success.set('Đã thay thế CV. Phiên bản cũ không còn trong danh sách.');
        this.loadCvs(true);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.httpError(error, 'Không thể thay thế CV.'));
      }
    });
  }

  remove(cv: CandidateCv): void {
    if (this.loading() || this.busyId() || this.uploading()) return;
    if (!window.confirm(`Bạn chắc chắn muốn xóa CV "${cv.originalFileName}"?`)) {
      return;
    }

    this.busyId.set(cv.cvId);
    this.error.set('');
    this.success.set('');
    this.service.remove(cv.cvId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busyId.set(null))
    ).subscribe({
      next: () => {
        this.success.set('Đã xóa CV khỏi danh sách của bạn.');
        this.loadCvs(true);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.httpError(error, 'Không thể xóa CV.'));
      }
    });
  }

  download(cv: CandidateCv): void {
    if (this.loading() || this.busyId() || this.uploading()) return;
    this.busyId.set(cv.cvId);
    this.error.set('');
    this.service.download(cv.cvId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busyId.set(null))
    ).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = cv.originalFileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.httpError(error, 'Không thể tải CV xuống.'));
      }
    });
  }

  preview(cv: CandidateCv): void {
    if (this.loading() || this.busyId() || this.uploading() || cv.contentType !== 'application/pdf') return;
    const tab = window.open('about:blank', '_blank');
    if (!tab) {
      this.error.set('Trình duyệt chặn tab xem CV. Hãy dùng nút Tải xuống.');
      return;
    }
    tab.opener = null;
    let opened = false;
    this.busyId.set(cv.cvId);
    this.error.set('');
    this.service.download(cv.cvId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (!opened && !tab.closed) tab.close();
        this.busyId.set(null);
      })
    ).subscribe({
      next: blob => {
        if (tab.closed) return;
        const url = URL.createObjectURL(blob);
        try {
          tab.location.replace(url);
          opened = true;
          setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch {
          URL.revokeObjectURL(url);
          this.error.set('Không thể mở bản xem CV. Hãy dùng nút Tải xuống.');
        }
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.httpError(error, 'Không thể xem CV.'));
      }
    });
  }

  readonly formatSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  };

  private validateFile(file: File): string | null {
    const name = file.name.toLowerCase();
    if (!(name.endsWith('.pdf') || name.endsWith('.docx'))) {
      return 'Chỉ hỗ trợ CV định dạng PDF hoặc DOCX.';
    }
    if (file.size === 0) return 'Vui lòng chọn CV không rỗng.';
    if (file.size > this.maxBytes) return 'CV không được vượt quá 5 MB.';
    return null;
  }

  private httpError(error: HttpErrorResponse, fallback: string): string {
    if (error.status === 0) {
      return 'Không kết nối được Backend. Hãy kiểm tra kết nối và thử lại.';
    }
    if (error.status === 401) {
      this.auth.clearSession();
      void this.router.navigate(['/login'], { replaceUrl: true });
      return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.';
    }
    if (error.status === 403) return 'Tài khoản này không có quyền quản lý CV của Candidate.';
    if (error.status === 404) return 'CV không còn tồn tại hoặc không thuộc tài khoản của bạn.';
    if (error.status === 413) return 'Dung lượng tệp vượt giới hạn hệ thống.';
    const detail = error.error?.detail;
    if (typeof detail === 'string' && detail.trim()) return detail;
    return fallback;
  }
}
