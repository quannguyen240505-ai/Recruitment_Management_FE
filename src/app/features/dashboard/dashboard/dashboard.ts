import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { Auth } from '../../../core/services/auth';
import { JobService, JobStatus, RecruiterJobsResponse } from '../../../core/services/job';
import { hasRegisteredPrimaryRoute } from '../../../shared/navigation/navigation';
import { WorkspaceIcon } from '../../../shared/layout/workspace-layout/workspace-icon';
import { WorkspaceLayout } from '../../../shared/layout/workspace-layout/workspace-layout';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { UiCard } from '../../../shared/ui/card/ui-card';
import { PageState } from '../../../shared/ui/page-state/page-state';
import { AdminDashboard } from '../admin-dashboard/admin-dashboard';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, DatePipe, WorkspaceLayout, RecruitlyButton, UiCard, PageState, WorkspaceIcon, AdminDashboard],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  private readonly auth = inject(Auth);
  private readonly jobs = inject(JobService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly recent = signal<RecruiterJobsResponse | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadError = signal('');
  protected readonly canRetry = signal(true);
  protected readonly supportsApplications = hasRegisteredPrimaryRoute(this.router.config, 'recruiter/jobs/:jobId/applications');
  protected readonly candidateActions = [
    { title: 'Hồ sơ cá nhân', detail: 'Cập nhật thông tin, học vấn và kinh nghiệm.', link: '/candidate/profile', action: 'Mở hồ sơ', icon: 'profile' },
    { title: 'Quản lý CV', detail: 'Tải lên và cập nhật CV ứng tuyển.', link: '/candidate/cvs', action: 'Mở danh sách CV', icon: 'document' },
  ] as const;

  get isAdmin(): boolean {
    return this.auth.hasAccessToken() && this.auth.getCurrentRole() === 'ADMIN';
  }

  get isRecruiter(): boolean {
    return this.auth.hasAccessToken() && this.auth.getCurrentRole() === 'RECRUITER';
  }

  get isCandidate(): boolean {
    return this.auth.hasAccessToken() && this.auth.getCurrentRole() === 'CANDIDATE';
  }

  get displayName(): string { return this.auth.getDisplayName(); }

  ngOnInit(): void {
    this.loadRecentJobs();
  }

  protected loadRecentJobs(): void {
    if (!this.isRecruiter || this.loading()) return;
    this.loading.set(true);
    this.loadError.set('');
    this.jobs.getRecruiterJobs(1, 4).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)),
    ).subscribe({
      next: data => this.recent.set(data),
      error: error => {
        this.recent.set(null);
        this.canRetry.set(error.status !== 401 && error.status !== 403);
        if (error.status === 401) {
          this.loadError.set('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.');
          this.auth.clearSession();
          void this.router.navigate(['/login'], { replaceUrl: true });
        } else if (error.status === 403) {
          this.loadError.set('Bạn không có quyền xem danh sách tin tuyển dụng.');
        } else {
          this.loadError.set('Không thể tải danh sách tin tuyển dụng. Vui lòng thử lại.');
        }
      },
    });
  }

  protected statusLabel(status: JobStatus): string {
    const labels: Record<JobStatus, string> = { OPEN: 'Đang tuyển', CLOSED: 'Đã đóng', PAUSED: 'Tạm dừng' };
    return labels[status] ?? status;
  }
}
