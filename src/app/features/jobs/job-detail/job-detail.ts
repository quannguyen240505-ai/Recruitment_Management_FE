import { ApiDate } from '../../../shared/ui/api-date';
import { PublicWorkspaceLayout } from '../../../shared/layout/workspace-layout/public-workspace-layout';
import { UiCard } from '../../../shared/ui/card/ui-card';
import { PageState } from '../../../shared/ui/page-state/page-state';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { FavoriteToggle } from '../favorite-toggle/favorite-toggle';
import { ApplyJob } from '../apply-job/apply-job';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  inject,
  signal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  catchError,
  combineLatest,
  EMPTY,
  finalize,
  startWith,
  Subject,
  switchMap
} from 'rxjs';

import {
  JobDetailResponse,
  JobService
} from '../../../core/services/job';

import { Auth } from '../../../core/services/auth';
import { RECRUITER_JOB_LIST, readRecruiterListState, recruiterListQuery } from '../recruiter-jobs/recruiter-list-navigation';

@Component({
  selector: 'app-job-detail',
  standalone: true,
  imports: [RouterLink, ApiDate, FavoriteToggle, ApplyJob, PublicWorkspaceLayout, UiCard, PageState, RecruitlyButton],
  templateUrl: './job-detail.html',
  styleUrl: './job-detail.css'
})
export class JobDetail {
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(Auth);
  private readonly jobService = inject(JobService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reloadTrigger = new Subject<void>();

  readonly loading = signal(true);
  readonly error = signal('');
  readonly job = signal<JobDetailResponse | null>(null);

  constructor() {
    combineLatest([
      this.route.paramMap,
      this.reloadTrigger.pipe(startWith(undefined))
    ])
      .pipe(
        switchMap(([params]) => {
          const jobId = params.get('jobId');

          this.loading.set(true);
          this.error.set('');
          this.job.set(null);

          if (!jobId) {
            this.error.set('Thiếu mã tin tuyển dụng.');
            this.loading.set(false);
            return EMPTY;
          }

          return this.jobService.getJobDetail(jobId).pipe(
            catchError((err: HttpErrorResponse) => {
              if (err.status === 404) {
                this.error.set(
                  'Không tìm thấy hoặc không thể xem công việc này.'
                );
              } else if (err.status === 0) {
                this.error.set(
                  'Không thể kết nối Backend. Vui lòng kiểm tra máy chủ.'
                );
              } else {
                this.error.set(
                  'Không thể tải chi tiết công việc. Vui lòng thử lại.'
                );
              }

              return EMPTY;
            }),
            finalize(() => this.loading.set(false))
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(result => this.job.set(result));
  }

  get recruiterReturn(): boolean {
    return this.auth.isAuthenticated() && this.auth.currentRole() === 'RECRUITER' &&
      this.route.snapshot.queryParamMap.get('from') === 'recruiter-jobs';
  }

  get returnPath(): string { return this.recruiterReturn ? RECRUITER_JOB_LIST : '/jobs/search'; }

  get returnQuery() {
    return this.recruiterReturn
      ? recruiterListQuery(readRecruiterListState(this.route.snapshot.queryParamMap))
      : this.searchQueryParams;
  }

  get searchQueryParams(): Record<string, string> {
    const result: Record<string, string> = {};
    const params = this.route.snapshot.queryParamMap;
    for (const key of ['keyword', 'location', 'jobType', 'experience', 'salaryMin', 'page']) {
      const value = params.get(key);
      if (value !== null) result[key] = value;
    }
    return result;
  }

  retry(): void {
    this.reloadTrigger.next();
  }

  displayCompanyName(name: string): string {
    return name.replace(/\s*\(LOCAL\)\s*$/i, '').trim();
  }

  hasRealCompanyAddress(address: string | null): boolean {
    return !!address?.trim() && !/^(test environment|local|test)$/i.test(address.trim());
  }

  getJobTypeLabel(jobType: string): string {
    const labels: Record<string, string> = {
      FULL_TIME: 'Toàn thời gian',
      PART_TIME: 'Bán thời gian',
      INTERNSHIP: 'Thực tập',
      CONTRACT: 'Hợp đồng',
      FREELANCE: 'Tự do'
    };

    return labels[jobType] ?? jobType;
  }

  experienceLabel(experience: string): string {
    const value = experience?.trim() ?? '';
    if (value === '0') return 'Không yêu cầu';
    return /^\d+$/.test(value) ? `${value} năm` : value || 'Chưa cập nhật';
  }

  getStatusLabel(status: string): string {
    switch (status) {
      case 'OPEN':
        return 'Đang tuyển';
      case 'PAUSED':
        return 'Tạm dừng';
      case 'CLOSED':
        return 'Đã đóng';
      default:
        return status;
    }
  }

  formatSalary(
    min: number | null,
    max: number | null
  ): string {
    const format = (amount: number) =>
      new Intl.NumberFormat('vi-VN').format(amount);

    if (min !== null && max !== null) {
      return `${format(min)} - ${format(max)} VNĐ`;
    }

    if (min !== null) {
      return `Từ ${format(min)} VNĐ`;
    }

    if (max !== null) {
      return `Đến ${format(max)} VNĐ`;
    }

    return 'Thỏa thuận';
  }
}
