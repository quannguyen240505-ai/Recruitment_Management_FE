import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { Auth } from '../../../core/services/auth';
import { AdminDashboardService } from '../../../core/services/admin-dashboard.service';
import { AdminDashboardStatistics } from '../../../core/models/admin-dashboard.model';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { UiCard } from '../../../shared/ui/card/ui-card';
import { PageState } from '../../../shared/ui/page-state/page-state';
import { WorkspaceIcon } from '../../../shared/layout/workspace-layout/workspace-icon';

@Component({
  selector: 'app-admin-dashboard',
  host: { "(window:storage)": "checkSession()" },
  imports: [DecimalPipe, RecruitlyButton, UiCard, PageState, WorkspaceIcon],
  templateUrl: './admin-dashboard.html',
  styleUrl: './admin-dashboard.css',
})
export class AdminDashboard implements OnInit {
  private readonly auth = inject(Auth);
  private readonly service = inject(AdminDashboardService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private sessionKey = this.auth.getAdminDashboardSessionKey();
  private activeRequest?: Subscription;

  readonly statistics = signal<AdminDashboardStatistics | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal(this.sessionKey === null ? 'Phiên đăng nhập đã thay đổi.' : '');
  readonly canRetry = signal(this.sessionKey !== null);

  readonly metrics = [
    { key: 'totalUsers', label: 'Tổng người dùng', icon: 'profile', description: 'Tài khoản chưa bị xóa mềm' },
    { key: 'totalCandidates', label: 'Tổng ứng viên', icon: 'profile', description: 'Người dùng có vai trò ứng viên' },
    { key: 'totalRecruiters', label: 'Tổng nhà tuyển dụng', icon: 'jobs', description: 'Người dùng có vai trò nhà tuyển dụng' },
    { key: 'totalCompanies', label: 'Tổng công ty', icon: 'home', description: 'Công ty hiện có trong hệ thống' },
    { key: 'totalJobs', label: 'Tổng tin tuyển dụng', icon: 'document', description: 'Tin chưa bị xóa mềm, kể cả tin đã đóng' },
    { key: 'totalApplications', label: 'Tổng hồ sơ ứng tuyển', icon: 'applications', description: 'Tất cả hồ sơ ứng tuyển' },
  ] as const;

  get displayName(): string { return this.auth.getDisplayName(); }

  constructor() {
    effect(() => { this.checkSession(); });
  }

  protected checkSession(): boolean {
    const current = this.auth.getAdminDashboardSessionKey();
    if (current === this.sessionKey) return current !== null;

    this.sessionKey = current;
    this.activeRequest?.unsubscribe();
    this.activeRequest = undefined;
    this.statistics.set(null);
    this.loading.set(false);

    if (current !== null) {
      this.requestStatistics();
    } else {
      this.canRetry.set(false);
      this.loadError.set('Phiên đăng nhập đã thay đổi.');
      void this.router.navigate([this.auth.hasAccessToken() ? '/dashboard' : '/login'], { replaceUrl: true });
    }
    return false;
  }

  ngOnInit(): void {
    this.loadStatistics();
  }

  loadStatistics(): void {
    if (!this.checkSession() || this.loading()) return;
    this.requestStatistics();
  }

  private requestStatistics(): void {
    if (!this.auth.hasAccessToken() || this.auth.getCurrentRole() !== 'ADMIN') {
      this.statistics.set(null);
      this.canRetry.set(false);
      this.loadError.set('Bạn không có quyền xem thống kê hệ thống.');
      return;
    }

    this.loading.set(true);
    this.statistics.set(null);
    this.loadError.set('');
    this.canRetry.set(true);

    const request = new Subscription();
    this.activeRequest = request;
    request.add(this.service.getStatistics().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (this.activeRequest === request) {
          this.activeRequest = undefined;
          this.loading.set(false);
        }
      }),
    ).subscribe({
      next: data => {
        if (this.activeRequest !== request || !this.checkSession()) return;
        if (this.auth.hasAccessToken() && this.auth.getCurrentRole() === 'ADMIN') {
          this.statistics.set(data);
        } else {
          this.statistics.set(null);
          this.canRetry.set(false);
          this.loadError.set('Bạn không có quyền xem thống kê hệ thống.');
        }
      },
      error: error => {
        if (this.activeRequest !== request || !this.checkSession()) return;
        this.statistics.set(null);
        if (error.status === 401) {
          this.canRetry.set(false);
          this.loadError.set('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
          this.auth.clearSession();
          void this.router.navigate(['/login'], { replaceUrl: true });
        } else if (error.status === 403) {
          this.canRetry.set(false);
          this.loadError.set('Bạn không có quyền xem thống kê hệ thống.');
        } else {
          this.loadError.set('Không thể tải thống kê hệ thống. Vui lòng thử lại.');
        }
      },
    }));
  }
}
