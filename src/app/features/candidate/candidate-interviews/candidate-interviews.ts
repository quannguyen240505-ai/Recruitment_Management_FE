import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { Auth } from '../../../core/services/auth';
import { CandidateInterview, CandidateInterviewPage, CandidateInterviewsService } from '../../../core/services/candidate-interviews';
import { WorkspaceLayout } from '../../../shared/layout/workspace-layout/workspace-layout';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { PageState } from '../../../shared/ui/page-state/page-state';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { ApiDate } from '../../../shared/ui/api-date';

@Component({
  selector: 'app-candidate-interviews', standalone: true,
  imports: [RouterLink, WorkspaceLayout, RecruitlyButton, PageState, Pagination, ApiDate],
  templateUrl: './candidate-interviews.html', styleUrl: './candidate-interviews.css',
})
export class CandidateInterviews {
  private readonly api = inject(CandidateInterviewsService);
  private readonly auth = inject(Auth);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private generation = 0;
  private readonly owner = signal<string | null>(null);
  readonly sameSession = computed(() => !!this.owner() && this.owner() === this.auth.getCandidateSessionKey());
  readonly interviewId = signal<string | null>(null);
  readonly page = signal(1);
  readonly pageSize = 10;
  readonly result = signal<CandidateInterviewPage | null>(null);
  readonly selected = signal<CandidateInterview | null>(null);
  readonly totalPages = computed(() => Math.ceil((this.result()?.totalCount ?? 0) / this.pageSize));
  readonly loading = signal(false);
  readonly submitting = signal(false);
  readonly asking = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly success = signal('');

  constructor() {
    this.owner.set(this.auth.getCandidateSessionKey());
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.invalidate();
      this.interviewId.set(params.get('interviewId'));
      this.page.set(1);
      this.result.set(null);
      this.reload();
    });
    effect(() => {
      const key = this.auth.getCandidateSessionKey();
      if (key !== this.owner()) untracked(() => {
        // Destroy old data and invalidate pending callbacks before accepting another session.
        this.invalidate();
        this.owner.set(key);
        this.result.set(null);
        this.selected.set(null);
        this.asking.set(false);
        this.error.set('');
        this.notice.set('');
        this.success.set('');
        this.page.set(1);
        if (key) this.reload();
      });
    });
    this.destroyRef.onDestroy(() => this.invalidate());
  }

  private invalidate(): void {
    this.generation++;
    this.request?.unsubscribe();
    this.loading.set(false);
    this.submitting.set(false);
  }

  private current(generation: number, owner: string): boolean {
    return generation === this.generation && owner === this.auth.getCandidateSessionKey();
  }

  reload(preserveNotice = false): void {
    if (this.submitting() || !this.sameSession()) return;
    this.invalidate();
    const generation = this.generation;
    const owner = this.owner()!;
    const id = this.interviewId();
    this.loading.set(true);
    this.asking.set(false);
    this.selected.set(null);
    this.error.set('');
    this.success.set('');
    if (!preserveNotice) this.notice.set('');
    if (id) {
      this.request = this.api.detail(id).subscribe({
        next: row => {
          if (!this.current(generation, owner)) return;
          this.selected.set(row);
          this.loading.set(false);
        },
        error: err => this.readError(err, generation, owner),
      });
    } else {
      this.request = this.api.list(this.page(), this.pageSize).subscribe({
        next: response => {
          if (!this.current(generation, owner)) return;
          this.result.set(response);
          this.loading.set(false);
        },
        error: err => this.readError(err, generation, owner),
      });
    }
  }

  goToPage(next: number): void {
    if (this.loading() || !this.sameSession() || !Number.isInteger(next) || next < 1 ||
        next > this.totalPages() || next === this.page()) return;
    this.page.set(next);
    this.reload();
  }

  canConfirm(row: CandidateInterview): boolean {
    return this.sameSession() && row.confirmationStatus === 'PENDING' && !row.hasResult &&
      Date.parse(row.scheduledAtUtc) > Date.now() && Number.isSafeInteger(row.scheduleVersion) && row.scheduleVersion > 0;
  }

  beginConfirm(): void {
    const row = this.selected();
    if (row && this.canConfirm(row) && !this.loading() && !this.submitting()) {
      this.asking.set(true);
      this.notice.set('');
      this.success.set('');
    }
  }

  cancelConfirm(): void {
    if (!this.submitting()) this.asking.set(false);
  }

  confirm(): void {
    const row = this.selected();
    if (!row || !this.asking() || this.submitting() || this.loading() || !this.canConfirm(row)) return;
    const owner = this.owner()!;
    const generation = ++this.generation;
    this.submitting.set(true);
    this.asking.set(false);
    this.notice.set('');
    this.success.set('');
    const request = this.api.confirm(row.interviewId, row.scheduleVersion).subscribe({
      next: updated => {
        if (!this.current(generation, owner)) return;
        this.submitting.set(false);
        this.selected.set(updated);
        if (updated.interviewId === row.interviewId && updated.scheduleVersion === row.scheduleVersion &&
            updated.confirmationStatus === 'CONFIRMED') {
          this.success.set('Đã xác nhận tham gia phỏng vấn.');
        } else {
          this.notice.set('Lịch phỏng vấn đã thay đổi. Vui lòng kiểm tra lại.');
          this.reload(true);
        }
      },
      error: (err: HttpErrorResponse) => {
        if (!this.current(generation, owner)) return;
        this.submitting.set(false);
        if (err.status === 409) {
          this.notice.set('Không thể xác nhận lịch hiện tại. Lịch có thể đã thay đổi hoặc hết hạn. Vui lòng kiểm tra lại.');
          this.reload(true);
        } else if (err.status === 401 || err.status === 403 || err.status === 404) {
          this.readError(err, generation, owner);
        } else {
          this.notice.set('Chưa thể xác nhận. Vui lòng tải lại để kiểm tra trạng thái trước khi thử lại.');
          this.reload(true);
        }
      },
    });
    if (this.current(generation, owner)) this.request = request;
    else request.unsubscribe();
  }

  private readError(err: HttpErrorResponse, generation: number, owner: string): void {
    if (!this.current(generation, owner)) return;
    this.loading.set(false);
    this.submitting.set(false);
    this.asking.set(false);
    this.result.set(null);
    this.selected.set(null);
    if (err.status === 401) {
      this.error.set('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      this.auth.clearSession();
      void this.router.navigate(['/login'], { replaceUrl: true });
    } else if (err.status === 403) {
      this.error.set('Bạn không có quyền xem lịch phỏng vấn.');
    } else if (err.status === 404) {
      this.error.set('Không tìm thấy lịch phỏng vấn.');
    } else if (err.status === 0) {
      this.error.set('Không thể kết nối Backend. Vui lòng thử lại.');
    } else {
      this.error.set('Không thể tải lịch phỏng vấn. Vui lòng thử lại.');
    }
  }

  status(row: CandidateInterview): string {
    if (row.confirmationStatus === 'CONFIRMED') return 'Đã xác nhận';
    return this.canConfirm(row) ? 'Chờ xác nhận' : 'Không thể xác nhận';
  }

  safeMeetingLink(value: string | null): string | null {
    if (!value) return null;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
    } catch { return null; }
  }
}
