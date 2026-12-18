import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { Auth } from '../../../core/services/auth';
import { RecruiterInterview, RecruiterInterviewListItem, RecruiterInterviewPage, RecruiterInterviewsService } from '../../../core/services/recruiter-interviews';
import { WorkspaceLayout } from '../../../shared/layout/workspace-layout/workspace-layout';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { PageState } from '../../../shared/ui/page-state/page-state';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { ApiDate } from '../../../shared/ui/api-date';
import { InterviewActions } from '../interview-actions/interview-actions';

@Component({
  selector: 'app-recruiter-interviews', standalone: true,
  imports: [RouterLink, WorkspaceLayout, RecruitlyButton, PageState, Pagination, ApiDate, InterviewActions],
  templateUrl: './recruiter-interviews.html', styleUrl: './recruiter-interviews.css',
})
export class RecruiterInterviews {
  private readonly api = inject(RecruiterInterviewsService);
  private readonly auth = inject(Auth);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private generation = 0;
  private readonly owner = signal<string | null>(null);
  readonly sameSession = computed(() => !!this.owner() && this.owner() === this.auth.getRecruiterSessionKey());
  readonly interviewId = signal<string | null>(null);
  readonly page = signal(1);
  readonly pageSize = 10;
  readonly result = signal<RecruiterInterviewPage | null>(null);
  readonly selected = signal<RecruiterInterview | null>(null);
  readonly totalPages = computed(() => Math.ceil((this.result()?.totalCount ?? 0) / this.pageSize));
  readonly loading = signal(false);
  readonly error = signal('');

  constructor() {
    this.owner.set(this.auth.getRecruiterSessionKey());
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.invalidate();
      this.interviewId.set(params.get('interviewId'));
      this.page.set(1);
      this.result.set(null);
      this.reload();
    });
    effect(() => {
      const key = this.auth.getRecruiterSessionKey();
      if (key !== this.owner()) untracked(() => {
        // Destroy old data and invalidate pending callbacks before accepting another session.
        this.invalidate();
        this.owner.set(key);
        this.result.set(null);
        this.selected.set(null);
        this.error.set('');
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
  }

  private current(generation: number, owner: string): boolean {
    return generation === this.generation && owner === this.auth.getRecruiterSessionKey();
  }

  reload(): void {
    if (!this.sameSession()) return;
    this.invalidate();
    const generation = this.generation;
    const owner = this.owner()!;
    const id = this.interviewId();
    this.loading.set(true);
    this.selected.set(null);
    this.error.set('');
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

  private readError(err: HttpErrorResponse, generation: number, owner: string): void {
    if (!this.current(generation, owner)) return;
    this.loading.set(false);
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

  interviewSaved(row: RecruiterInterview): void {
    if (this.sameSession() && this.interviewId() === row.interviewId) this.selected.set(row);
  }

  status(row: RecruiterInterviewListItem): string {
    if (row.confirmationStatus === 'CONFIRMED') return 'Đã xác nhận';
    return 'Chưa xác nhận';
  }

  safeMeetingLink(value: string | null): string | null {
    if (!value) return null;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
    } catch { return null; }
  }
}
