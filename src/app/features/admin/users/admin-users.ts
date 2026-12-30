import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, Subscription, finalize } from 'rxjs';
import { Auth } from '../../../core/services/auth';
import { AdminUser, AdminUsersService, AssignableRole, CompanyOption, MutableStatus, UserFilters, adminRoleLabel, adminStatusLabel } from '../../../core/services/admin-users';
import { WorkspaceLayout } from '../../../shared/layout/workspace-layout/workspace-layout';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { PageState } from '../../../shared/ui/page-state/page-state';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { ApiDate } from '../../../shared/ui/api-date';

const emptyFilters = (): UserFilters => ({ search: '', role: '', accountStatus: '' });
@Component({
  selector: 'app-admin-users', imports: [WorkspaceLayout, RecruitlyButton, PageState, Pagination, ApiDate],
  templateUrl: './admin-users.html', styleUrl: './admin-users.css',
})
export class AdminUsers {
  private readonly api = inject(AdminUsersService);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly session = computed(() => this.auth.currentRole() === 'ADMIN' ? this.auth.getAuthenticatedSessionKey() : null);
  private readonly loaded = signal<string | null>(null);
  readonly current = computed(() => !!this.session() && this.session() === this.loaded());
  private readonly rowState = signal<AdminUser[]>([]);
  private readonly detailState = signal<AdminUser | null>(null);
  private readonly countState = signal(0);
  private readonly busyState = signal(false);
  private readonly errorState = signal('');
  private readonly noticeState = signal('');
  readonly items = computed(() => this.current() ? this.rowState() : []);
  readonly detail = computed(() => this.current() ? this.detailState() : null);
  readonly total = computed(() => this.current() ? this.countState() : 0);
  readonly busy = computed(() => !this.current() || this.busyState());
  readonly error = computed(() => this.current() ? this.errorState() : '');
  readonly notice = computed(() => this.current() ? this.noticeState() : '');
  readonly selectedId = signal<string | null>(null);
  readonly draft = signal<UserFilters>(emptyFilters());
  private filters: UserFilters = emptyFilters();
  readonly page = signal(1);
  readonly totalPages = computed(() => Math.ceil(this.total() / 10));
  readonly editor = signal<'status' | 'role' | null>(null);
  readonly needsRefresh = signal(false);
  readonly roles = signal<AssignableRole[]>([]);
  readonly desiredRole = signal<AssignableRole | ''>('');
  readonly companySearch = signal('');
  readonly companyPage = signal(1);
  readonly companyTotal = signal(0);
  readonly companyPageCount = computed(() => Math.ceil(this.companyTotal() / 20));
  readonly companies = signal<CompanyOption[]>([]);
  readonly companyId = signal('');
  readonly roleLabel = adminRoleLabel;
  readonly statusLabel = adminStatusLabel;
  readonly canManage = computed(() => {
    const row = this.detail();
    return !!row && !this.needsRefresh() && (row.role === 'CANDIDATE' || row.role === 'RECRUITER')
      && (row.accountStatus === 'ACTIVE' || row.accountStatus === 'LOCKED')
      && Number.isSafeInteger(row.authVersion) && row.authVersion >= 0;
  });
  readonly canChangeRole = computed(() => this.canManage() && this.detail()?.accountStatus === 'ACTIVE');
  readonly canConfirmRole = computed(() => this.canChangeRole() && this.editor() === 'role' && !!this.desiredRole()
    && this.roles().includes(this.desiredRole() as AssignableRole) && this.desiredRole() !== this.detail()?.role
    && (this.desiredRole() === 'CANDIDATE' || this.companies().some(c => c.companyId === this.companyId())));
  private request?: Subscription;
  private generation = 0;

  constructor() {
    effect(() => {
      const key = this.session();
      untracked(() => {
        this.generation++; this.request?.unsubscribe();
        this.loaded.set(key); this.busyState.set(false); this.rowState.set([]); this.countState.set(0);
        this.detailState.set(null); this.selectedId.set(null); this.errorState.set(''); this.noticeState.set('');
        this.draft.set(emptyFilters()); this.filters = emptyFilters(); this.page.set(1); this.resetEditor();
        this.needsRefresh.set(false);
        if (key) this.loadList();
        else void this.router.navigate([this.auth.hasAccessToken() ? '/dashboard' : '/login'], { replaceUrl: true });
      });
    });
    this.destroy.onDestroy(() => { this.generation++; this.request?.unsubscribe(); });
  }
  setFilter(field: keyof UserFilters, value: string): void { this.draft.update(f => ({ ...f, [field]: value })); }
  applyFilters(): void {
    if (this.busy() || this.selectedId()) return;
    this.filters = { ...this.draft(), search: this.draft().search.trim() };
    this.page.set(1); this.noticeState.set(''); this.loadList();
  }
  clearFilters(): void { if (!this.busy() && !this.selectedId()) { this.draft.set(emptyFilters()); this.applyFilters(); } }
  goToPage(page: number): void {
    if (this.busy() || this.selectedId() || !Number.isSafeInteger(page) || page < 1 || page > this.totalPages() || page === this.page()) return;
    this.page.set(page); this.loadList();
  }
  openDetail(id: string): void {
    if (this.busy()) return;
    this.selectedId.set(id); this.noticeState.set(''); this.loadDetail(id);
  }
  back(): void {
    if (this.busy()) return;
    this.selectedId.set(null); this.detailState.set(null); this.resetEditor(); this.loadList();
  }
  refresh(): void {
    if (this.busy()) return;
    const id = this.selectedId();
    if (id) this.loadDetail(id); else this.loadList();
  }
  beginStatus(): void { if (!this.busy() && this.canManage()) { this.resetEditor(); this.errorState.set(''); this.editor.set('status'); } }
  beginRole(): void {
    if (this.busy() || !this.canChangeRole()) return;
    this.resetEditor(); this.editor.set('role');
    this.run(this.api.roles(), roles => this.roles.set(roles.filter(r => r === 'CANDIDATE' || r === 'RECRUITER')));
  }
  selectRole(value: string): void {
    if (this.busy() || this.editor() !== 'role') return;
    this.desiredRole.set(this.roles().includes(value as AssignableRole) ? value as AssignableRole : '');
    this.companies.set([]); this.companyId.set(''); this.companySearch.set(''); this.companyPage.set(1); this.companyTotal.set(0);
    this.errorState.set('');
    if (this.desiredRole() === 'RECRUITER') this.loadCompanies(1);
  }
  loadCompanies(page = 1): void {
    if (this.busy() || this.editor() !== 'role' || this.desiredRole() !== 'RECRUITER' || !Number.isSafeInteger(page) || page < 1) return;
    this.companyId.set(''); this.companies.set([]); this.companyPage.set(page);
    this.run(this.api.companies(this.companySearch(), page), data => {
      this.companies.set(data.items); this.companyTotal.set(data.totalCount);
    }, false, true);
  }
  cancel(): void { if (!this.busy()) { this.resetEditor(); this.errorState.set(''); } }
  confirmStatus(): void {
    const row = this.detail();
    if (this.busy() || !row || this.editor() !== 'status' || !this.canManage()) return;
    const desired: MutableStatus = row.accountStatus === 'ACTIVE' ? 'LOCKED' : 'ACTIVE';
    this.mutate(this.api.changeStatus(row.userId, desired, row.authVersion));
  }
  confirmRole(): void {
    const row = this.detail();
    if (this.busy() || !row || !this.canConfirmRole()) return;
    const role = this.desiredRole() as AssignableRole;
    this.mutate(this.api.changeRole(row.userId, role, role === 'RECRUITER' ? this.companyId() : null, row.authVersion));
  }
  private mutate(request: Observable<AdminUser>): void {
    this.run(request, row => {
      this.detailState.set(row); this.resetEditor(); this.noticeState.set('Đã cập nhật tài khoản.');
    }, true);
  }
  private loadList(): void {
    this.rowState.set([]);
    this.run(this.api.list(this.filters, this.page(), 10), data => {
      this.rowState.set(data.items); this.countState.set(data.totalCount);
      const last = Math.max(1, Math.ceil(data.totalCount / 10));
      if (this.page() > last) {
        this.page.set(last); const key = this.session(); const g = this.generation;
        queueMicrotask(() => { if (key === this.session() && g === this.generation) this.loadList(); });
      }
    });
  }
  private loadDetail(id: string): void {
    this.resetEditor(); this.detailState.set(null); this.needsRefresh.set(false); this.noticeState.set('');
    this.run(this.api.detail(id), row => this.detailState.set(row));
  }
  private resetEditor(): void {
    this.editor.set(null); this.roles.set([]); this.desiredRole.set(''); this.companyId.set('');
    this.companies.set([]); this.companySearch.set(''); this.companyPage.set(1); this.companyTotal.set(0);
  }
  private run<T>(request: Observable<T>, next: (data: T) => void, mutation = false, catalog = false): void {
    const key = this.session();
    if (!key || !this.current()) return;
    const g = ++this.generation; this.request?.unsubscribe();
    const valid = () => g === this.generation && key === this.session();
    this.busyState.set(true); this.errorState.set('');
    this.request = request.pipe(finalize(() => { if (valid()) this.busyState.set(false); })).subscribe({
      next: data => { if (valid()) next(data); },
      error: (e: HttpErrorResponse) => {
        if (!valid()) return;
        if (mutation) { this.resetEditor(); this.needsRefresh.set(true); this.noticeState.set(''); }
        if (e.status === 401) {
          this.auth.clearSession(); void this.router.navigate(['/login'], { replaceUrl: true }); return;
        }
        if (e.status === 403) { this.errorState.set('Bạn không có quyền thực hiện thao tác này.'); this.detailState.set(null); this.rowState.set([]); this.resetEditor(); }
        else if (catalog) this.errorState.set('Không tải được danh mục công ty. Hãy thử lại khi API quản lý công ty đã sẵn sàng.');
        else if (e.status === 409) this.errorState.set('Tài khoản đã thay đổi hoặc không đủ điều kiện cập nhật. Hãy làm mới và kiểm tra lại.');
        else if (e.status === 404) { this.detailState.set(null); this.errorState.set('Không tìm thấy tài khoản.'); }
        else if (e.status === 400) this.errorState.set('Dữ liệu không hợp lệ. Hãy kiểm tra lại.');
        else if (e.status === 0) this.errorState.set('Không thể kết nối Backend.');
        else this.errorState.set('Không thể hoàn thành yêu cầu. Vui lòng thử lại.');
      },
    });
  }
}
