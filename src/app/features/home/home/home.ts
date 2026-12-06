import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { AppShell } from '../../../shared/layout/app-shell/app-shell';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { Auth } from '../../../core/services/auth';
import { JobService, SearchJobItem } from '../../../core/services/job';

@Component({
  selector: 'app-home', standalone: true,
  imports: [RouterLink, ReactiveFormsModule, DatePipe, DecimalPipe, AppShell, RecruitlyButton],
  templateUrl: './home.html', styleUrl: './home.css'
})
export class Home implements OnInit {
  readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly jobService = inject(JobService);
  private readonly destroyRef = inject(DestroyRef);
  readonly searchForm = inject(FormBuilder).nonNullable.group({ keyword: '', location: '' });
  readonly jobs = signal<SearchJobItem[]>([]);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly role = this.auth.currentRole;
  readonly year = new Date().getFullYear();
  readonly candidateLinks = [
    { path: 'candidate/profile', label: 'Hồ sơ cá nhân' },
    { path: 'candidate/applications', label: 'Đơn ứng tuyển' },
    { path: 'candidate/cvs', label: 'Quản lý CV' },
    { path: 'candidate/favorites', label: 'Việc làm đã lưu' }
  ].filter(link => this.router.config.some(r => r.path === link.path && (r.component || r.loadComponent)));
  readonly hasRecruiterApplicationsRoute = this.router.config.some(r => r.path === 'recruiter/jobs/:jobId/applications' && (r.component || r.loadComponent));

  ngOnInit(): void { this.loadJobs(); }

  loadJobs(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.jobs.set([]);
    this.total.set(0);
    this.jobService.searchJobs({ page: 0, size: 6 }).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))
    ).subscribe({
      next: response => { this.jobs.set(response.items); this.total.set(response.totalItems); },
      error: () => this.error.set('Không thể tải việc làm. Vui lòng kiểm tra kết nối và thử lại.')
    });
  }

  search(): void {
    const { keyword, location } = this.searchForm.getRawValue();
    const queryParams: Record<string, string> = {};
    if (keyword.trim()) queryParams['keyword'] = keyword.trim();
    if (location.trim()) queryParams['location'] = location.trim();
    void this.router.navigate(['/jobs/search'], { queryParams });
  }

  formatSalary(min: number | null, max: number | null): string {
    const fmt = (v: number) => new Intl.NumberFormat('vi-VN').format(v);
    if (min != null && max != null) return `${fmt(min)} – ${fmt(max)} đ`;
    if (min != null) return `Từ ${fmt(min)} đ`;
    if (max != null) return `Đến ${fmt(max)} đ`;
    return 'Thỏa thuận';
  }

  jobTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      FULL_TIME: 'Toàn thời gian', PART_TIME: 'Bán thời gian', INTERNSHIP: 'Thực tập',
      CONTRACT: 'Hợp đồng', FREELANCE: 'Freelance'
    };
    return labels[type] ?? type;
  }
}
