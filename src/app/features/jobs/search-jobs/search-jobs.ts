import type { SearchJobItem } from '../../../core/services/job';
import { ApiDate } from '../../../shared/ui/api-date';
import { FavoriteToggle } from '../favorite-toggle/favorite-toggle';
import { HttpErrorResponse } from '@angular/common/http';
import { PublicWorkspaceLayout } from '../../../shared/layout/workspace-layout/public-workspace-layout';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { FormField } from '../../../shared/ui/form-field/form-field';
import { UiCard } from '../../../shared/ui/card/ui-card';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { PageState } from '../../../shared/ui/page-state/page-state';

import {
  Component,
  DestroyRef,
  computed,
  inject,
  signal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';

import {
  JobService,
  JobType,
  SearchJobsFilters,
  SearchJobsResponse
} from '../../../core/services/job';

@Component({
  selector: 'app-search-jobs',
  standalone: true,
  imports: [FormsModule, RouterLink, ApiDate, FavoriteToggle, PublicWorkspaceLayout,
    RecruitlyButton, FormField, UiCard, Pagination, PageState],
  templateUrl: './search-jobs.html',
  styleUrl: './search-jobs.css'
})
export class SearchJobs {
  private readonly jobService = inject(JobService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private activeRequest?: Subscription;

  readonly loading = signal(false);
  readonly error = signal('');
  readonly result = signal<SearchJobsResponse | null>(null);
  readonly page = signal(0);
  readonly pageSize = 10;

  filters = {
    keyword: '',
    location: '',
    jobType: '' as JobType | '',
    experience: '',
    salaryMin: null as number | null
  };

  private appliedFilters: SearchJobsFilters = {};
  private searchKey: string | undefined;
  salaryDisplay = '';
  private readonly jobTypes: JobType[] = ['FULL_TIME', 'PART_TIME', 'INTERNSHIP', 'CONTRACT', 'FREELANCE'];

  readonly jobs = computed(() => this.result()?.items ?? []);
  readonly totalItems = computed(
    () => this.result()?.totalItems ?? 0
  );
  readonly totalPages = computed(
    () => Math.ceil(this.totalItems() / this.pageSize)
  );

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const keyword = (params.get('keyword') ?? '').trim();
      const location = (params.get('location') ?? '').trim();
      const rawExperience = (params.get('experience') ?? '').trim();
      const experience = /^(0|[1-9][0-9]?)$/.test(rawExperience) && Number(rawExperience) <= 60 ? rawExperience : '';
      const type = params.get('jobType') as JobType | null;
      const rawSalary = params.get('salaryMin');
      const salary = rawSalary?.trim() ? Number(rawSalary) : NaN;
      const rawPage = params.get('page') ?? '0';
      const page = /^\d+$/.test(rawPage) && Number.isSafeInteger(Number(rawPage)) ? Number(rawPage) : 0;
      const next = {
        ...(keyword ? { keyword } : {}),
        ...(location ? { location } : {}),
        ...(type && this.jobTypes.includes(type) ? { jobType: type } : {}),
        ...(experience ? { experience } : {}),
        ...(Number.isSafeInteger(salary) && salary >= 0 ? { salaryMin: salary } : {})
      };
      // Router echoes our own URL update. Only a different effective search reloads.
      if (this.searchKey === JSON.stringify([next, page])) return;
      this.filters = { keyword, location, jobType: next.jobType ?? '', experience, salaryMin: next.salaryMin ?? null };
      this.salaryDisplay = next.salaryMin == null ? '' : next.salaryMin.toLocaleString('vi-VN');
      this.applySearch(next, page);
    });
  }

  private applySearch(filters: SearchJobsFilters, page: number): void {
    this.appliedFilters = filters;
    this.page.set(page);
    this.searchKey = JSON.stringify([filters, page]);
    this.loadJobs();
  }

  get detailQueryParams(): Record<string, string | number> {
    const { keyword, location, jobType, experience, salaryMin } = this.appliedFilters;
    return {
      ...(keyword ? { keyword } : {}),
      ...(location ? { location } : {}),
      ...(jobType ? { jobType } : {}),
      ...(experience ? { experience } : {}),
      ...(salaryMin != null ? { salaryMin } : {}),
      ...(this.page() > 0 ? { page: this.page() } : {})
    };
  }

  private syncSearchUrl(): void {
    if (this.route.routeConfig?.path !== 'jobs/search') return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        keyword: null, location: null, jobType: null, experience: null, salaryMin: null, page: null,
        ...this.detailQueryParams
      },
      queryParamsHandling: 'merge', replaceUrl: true
    });
  }

  onSalaryInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const leftDigits = input.value.slice(0, input.selectionStart ?? input.value.length)
      .replace(/\D/g, '').length;
    const digits = input.value.replace(/\D/g, '').slice(0, 15);
    this.filters.salaryMin = digits ? Number(digits) : null;
    this.salaryDisplay = digits
      ? Number(digits).toLocaleString('vi-VN')
      : '';
    input.value = this.salaryDisplay;

    // Preserve caret position when '.' separators are added while typing.
    let cursor = 0;
    let passed = 0;
    while (cursor < input.value.length && passed < leftDigits) {
      if (/\d/.test(input.value[cursor])) passed++;
      cursor++;
    }
    input.setSelectionRange(cursor, cursor);
  }

  displayCompanyName(name: string): string {
    // (LOCAL) is an internal label for the demo account, not an address.
    return name.replace(/\s*\(LOCAL\)\s*$/i, '').trim();
  }

  companySubtitle(job: SearchJobItem): string {
    // Every demo Job has its own workplace, while the company can be shared.
    const location = job.location?.trim() || 'Chưa cập nhật';
    const address = job.companyAddress?.trim();
    if (address && !/^(test environment|local|test)$/i.test(address)) {
      return `Nơi làm việc: ${location} · Trụ sở: ${address}`;
    }
    return `Nơi làm việc: ${location}`;
  }

  search(): void {
    const candidateYears = this.filters.experience.trim();
    if (candidateYears && (!/^(0|[1-9][0-9]?)$/.test(candidateYears) || Number(candidateYears) > 60)) {
      this.error.set('Kinh nghiệm phải là số năm từ 0 đến 60.');
      return;
    }
    if (
      this.filters.salaryMin !== null &&
      (!Number.isSafeInteger(this.filters.salaryMin) ||
        this.filters.salaryMin < 0)
    ) {
      this.error.set('Mức lương tối thiểu không hợp lệ.');
      return;
    }

    const { keyword, location, jobType, experience, salaryMin } = this.filters;
    this.applySearch({
      ...(keyword.trim() ? { keyword: keyword.trim() } : {}),
      ...(location.trim() ? { location: location.trim() } : {}),
      ...(jobType ? { jobType } : {}),
      ...(experience.trim() ? { experience: experience.trim() } : {}),
      ...(salaryMin != null ? { salaryMin } : {})
    }, 0);
    this.syncSearchUrl();
  }

  clearFilters(): void {
    this.filters = {
      keyword: '',
      location: '',
      jobType: '',
      experience: '',
      salaryMin: null
    };

    this.salaryDisplay = '';
    this.applySearch({}, 0);
    this.syncSearchUrl();
  }

  loadJobs(): void {
    this.activeRequest?.unsubscribe();

    this.loading.set(true);
    this.error.set('');
    this.result.set(null);

    this.activeRequest = this.jobService
      .searchJobs({
        ...this.appliedFilters,
        page: this.page(),
        size: this.pageSize
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false))
      )
      .subscribe({
        next: response => {
          this.result.set(response);
        },
        error: (err: HttpErrorResponse) => {
          if (err.status === 400) {
            this.error.set(
              'Bộ lọc không hợp lệ. Vui lòng kiểm tra thông tin.'
            );
          } else if (err.status === 0) {
            this.error.set(
              'Không thể kết nối Backend. Vui lòng kiểm tra máy chủ.'
            );
          } else {
            this.error.set(
              'Không thể tải danh sách công việc. Vui lòng thử lại.'
            );
          }
        }
      });
  }

  goToPage(nextPage: number): void {
    if (
      this.loading() ||
      nextPage < 0 ||
      nextPage >= this.totalPages() ||
      nextPage === this.page()
    ) {
      return;
    }

    this.applySearch(this.appliedFilters, nextPage);
    this.syncSearchUrl();
  }

  jobTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      FULL_TIME: 'Toàn thời gian', PART_TIME: 'Bán thời gian',
      INTERNSHIP: 'Thực tập', CONTRACT: 'Hợp đồng', FREELANCE: 'Freelance'
    };
    return labels[type] ?? type;
  }

  experienceLabel(experience: string | number | null | undefined): string {
    const value = String(experience ?? '').trim();
    if (!value) return 'Chưa cập nhật';
    if (/^\d+$/.test(value)) return Number(value) === 0 ? 'Không yêu cầu' : `${value} năm`;
    return value;
  }

  formatSalary(
    min: number | null,
    max: number | null
  ): string {
    const format = (value: number) =>
      new Intl.NumberFormat('vi-VN').format(value);

    if (min != null && max != null) {
      return `${format(min)} – ${format(max)} VNĐ`;
    }

    if (min != null) {
      return `Từ ${format(min)} VNĐ`;
    }

    if (max != null) {
      return `Đến ${format(max)} VNĐ`;
    }

    return 'Thỏa thuận';
  }
}
