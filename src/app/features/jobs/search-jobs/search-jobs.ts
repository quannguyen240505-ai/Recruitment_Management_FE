import { DatePipe } from '@angular/common';
import { FavoriteToggle } from '../favorite-toggle/favorite-toggle';
import { HttpErrorResponse } from '@angular/common/http';
import { Auth } from '../../../core/services/auth';

import {
  Component,
  DestroyRef,
  computed,
  inject,
  signal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';

import {
  JobService,
  JobType,
  SearchJobItem,
  SearchJobsFilters,
  SearchJobsResponse
} from '../../../core/services/job';

@Component({
  selector: 'app-search-jobs',
  standalone: true,
  imports: [FormsModule, RouterLink, DatePipe, FavoriteToggle],
  templateUrl: './search-jobs.html',
  styleUrl: './search-jobs.css'
})
export class SearchJobs {
  private readonly jobService = inject(JobService);
  private readonly destroyRef = inject(DestroyRef);

  readonly auth = inject(Auth);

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
  salaryDisplay = '';

  readonly jobs = computed(() => this.result()?.items ?? []);
  readonly totalItems = computed(
    () => this.result()?.totalItems ?? 0
  );
  readonly totalPages = computed(
    () => Math.ceil(this.totalItems() / this.pageSize)
  );

  // SCRUM-178 UX: preserve the applied filters, draft input and current page.
  // sessionStorage survives back-navigation and refresh, but not a new browser session.
  private readonly searchStateKey = 'recruitly.jobs.search.v2';

  private restoreSearchState(): void {
    try {
      const raw = sessionStorage.getItem(this.searchStateKey);
      if (!raw) return;
      const state: unknown = JSON.parse(raw);
      if (!state || typeof state !== 'object') return;
      const saved = state as Record<string, unknown>;
      const draft = saved['draft'];
      if (!draft || typeof draft !== 'object') return;
      const d = draft as Record<string, unknown>;
      const text = (value: unknown): string =>
        typeof value === 'string' ? value.slice(0, 200) : '';
      const validTypes: string[] = ['', 'FULL_TIME', 'PART_TIME',
        'INTERNSHIP', 'CONTRACT', 'FREELANCE'];
      const normalizeJobType = (value: unknown): JobType | '' => {
        const candidate = text(value);
        return validTypes.includes(candidate) ? candidate as JobType | '' : '';
      };
      const normalizeSalary = (value: unknown): number | null =>
        typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
          ? value : null;

      this.filters = {
        keyword: text(d['keyword']),
        location: text(d['location']),
        jobType: normalizeJobType(d['jobType']),
        experience: text(d['experience']),
        salaryMin: normalizeSalary(d['salaryMin'])
      };
      this.salaryDisplay = this.filters.salaryMin === null
        ? '' : this.filters.salaryMin.toLocaleString('vi-VN');

      const applied = saved['applied'];
      if (applied && typeof applied === 'object') {
        const a = applied as Record<string, unknown>;
        this.appliedFilters = {
          keyword: text(a['keyword']),
          location: text(a['location']),
          jobType: normalizeJobType(a['jobType']) || undefined,
          experience: text(a['experience']),
          salaryMin: normalizeSalary(a['salaryMin']) ?? undefined
        };
      }
      const savedPage = saved['page'];
      if (typeof savedPage === 'number' && Number.isSafeInteger(savedPage) &&
          savedPage >= 0 && savedPage <= 10000) {
        this.page.set(savedPage);
      }
    } catch {
      // Browsers may disable storage. Search must continue to work normally.
    }
  }

  rememberSearchState(): void {
    try {
      sessionStorage.setItem(this.searchStateKey, JSON.stringify({
        draft: this.filters,
        applied: this.appliedFilters,
        page: this.page()
      }));
    } catch { /* Storage is optional. */ }
  }

  private forgetSearchState(): void {
    try { sessionStorage.removeItem(this.searchStateKey); }
    catch { /* Storage is optional. */ }
  }

  constructor() {
    this.restoreSearchState();
    this.loadJobs();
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
    if (candidateYears &&
        (!/^(0|[1-9][0-9]?)$/.test(candidateYears) || Number(candidateYears) > 60)) {
      this.error.set('Kinh nghiệm phải là số năm từ 0 đến 60.');
      return;
    }
    if (
      this.filters.salaryMin !== null &&
      (!Number.isFinite(this.filters.salaryMin) ||
        this.filters.salaryMin < 0)
    ) {
      this.error.set('Mức lương tối thiểu không hợp lệ.');
      return;
    }

    this.appliedFilters = {
      keyword: this.filters.keyword.trim(),
      location: this.filters.location.trim(),
      jobType: this.filters.jobType || undefined,
      experience: this.filters.experience.trim(),
      salaryMin: this.filters.salaryMin ?? undefined
    };

    this.page.set(0);
    this.rememberSearchState();
    this.loadJobs();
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
    this.appliedFilters = {};
    this.page.set(0);
    this.forgetSearchState();
    this.loadJobs();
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

    this.page.set(nextPage);
    this.rememberSearchState();
    this.loadJobs();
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
