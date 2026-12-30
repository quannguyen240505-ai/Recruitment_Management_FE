import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, finalize } from 'rxjs';
import { Auth } from '../../core/services/auth';
import { NotificationItem, NotificationsService, notificationTypeLabel } from '../../core/services/notifications';
import { WorkspaceLayout } from '../../shared/layout/workspace-layout/workspace-layout';
import { WorkspaceIcon } from '../../shared/layout/workspace-layout/workspace-icon';
import { PageState } from '../../shared/ui/page-state/page-state';
import { RecruitlyButton } from '../../shared/ui/recruitly-button';
import { Pagination } from '../../shared/ui/pagination/pagination';
import { ApiDate } from '../../shared/ui/api-date';

@Component({
  selector: 'app-notification-center',
  imports: [RouterLink, WorkspaceLayout, WorkspaceIcon, PageState, RecruitlyButton, Pagination, ApiDate],
  templateUrl: './notification-center.html',
  styleUrl: './notification-center.css',
})
export class NotificationCenter {
  private readonly api = inject(NotificationsService);
  private readonly auth = inject(Auth);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  private readonly session = computed(() => this.auth.getAuthenticatedSessionKey());
  readonly notificationId = computed(() => this.params().get('notificationId'));
  private readonly loadedSession = signal<string | null>(null);
  private readonly loadedId = signal<string | null>(null);
  private readonly itemsState = signal<NotificationItem[]>([]);
  private readonly detailState = signal<NotificationItem | null>(null);
  private readonly countState = signal(0);
  private readonly errorState = signal('');
  private readonly loadingState = signal(false);
  private readonly current = computed(() => !!this.session() && this.session() === this.loadedSession()
    && this.notificationId() === this.loadedId());
  readonly items = computed(() => this.current() ? this.itemsState() : []);
  readonly detail = computed(() => this.current() ? this.detailState() : null);
  readonly totalCount = computed(() => this.current() ? this.countState() : 0);
  readonly error = computed(() => this.current() ? this.errorState() : '');
  readonly loading = computed(() => !this.current() || this.loadingState());
  readonly page = signal(1);
  readonly pageSize = 10;
  readonly totalPages = computed(() => Math.ceil(this.totalCount() / this.pageSize));
  readonly canOpenApplication = computed(() => this.auth.currentRole() === 'CANDIDATE');
  readonly typeLabel = notificationTypeLabel;
  private request?: Subscription;
  private generation = 0;

  constructor() {
    effect(() => {
      const key = this.session();
      const id = this.notificationId();
      untracked(() => {
        this.generation++;
        this.request?.unsubscribe();
        this.loadedSession.set(key);
        this.loadedId.set(id);
        this.page.set(1);
        this.countState.set(0);
        this.itemsState.set([]);
        this.detailState.set(null);
        this.errorState.set('');
        if (key) this.load();
        else void this.router.navigate(['/login'], { replaceUrl: true });
      });
    });
    this.destroy.onDestroy(() => { this.generation++; this.request?.unsubscribe(); });
  }

  refresh(): void { if (this.current() && !this.loadingState()) this.load(); }
  goToPage(next: number): void {
    if (!this.current() || this.notificationId() || this.loading() || !Number.isSafeInteger(next)
      || next < 1 || next > this.totalPages() || next === this.page()) return;
    this.page.set(next);
    this.load();
  }
  private load(): void {
    const key = this.session();
    const id = this.notificationId();
    if (!key) return;
    const generation = ++this.generation;
    this.request?.unsubscribe();
    const valid = () => generation === this.generation && key === this.session() && id === this.notificationId();
    this.loadingState.set(true);
    this.errorState.set('');
    this.itemsState.set([]);
    this.detailState.set(null);
    const finish = () => { if (valid()) this.loadingState.set(false); };
    const error = (err: HttpErrorResponse) => {
      if (!valid()) return;
      if (err.status === 401) {
        this.errorState.set('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
        this.auth.clearSession();
        void this.router.navigate(['/login'], { replaceUrl: true });
      } else if (err.status === 403) this.errorState.set('Bạn không có quyền xem thông báo.');
      else if (err.status === 404) this.errorState.set('Không tìm thấy thông báo hoặc thông báo không còn khả dụng.');
      else if (err.status === 0) this.errorState.set('Không thể kết nối Backend. Vui lòng thử lại.');
      else this.errorState.set('Không thể tải thông báo. Vui lòng thử lại.');
    };
    if (id) {
      this.request = this.api.detail(id).pipe(takeUntilDestroyed(this.destroy), finalize(finish))
        .subscribe({ next: item => { if (valid()) this.detailState.set(item); }, error });
    } else {
      this.request = this.api.list(this.page(), this.pageSize).pipe(takeUntilDestroyed(this.destroy), finalize(finish))
        .subscribe({ next: result => {
          if (!valid()) return;
          this.countState.set(result.totalCount);
          this.itemsState.set(result.items);
          // If the total changes, recover from a now-empty last page.
          const last = Math.max(1, Math.ceil(result.totalCount / this.pageSize));
          if (this.page() > last) { this.page.set(last); queueMicrotask(() => { if (valid()) this.load(); }); }
        }, error });
    }
  }
}
