import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender,
  computed, effect, inject, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, Subscription, dematerialize, filter, finalize, materialize } from 'rxjs';
import { AdminCompanies, AdminCompany, CompanyPage, CompanyUpdate } from '../../../core/services/admin-companies';
import { Auth } from '../../../core/services/auth';
import { WorkspaceLayout } from '../../../shared/layout/workspace-layout/workspace-layout';
import { UiDialog } from '../../../shared/ui/dialog/ui-dialog';
import { FormField } from '../../../shared/ui/form-field/form-field';
import { PageState } from '../../../shared/ui/page-state/page-state';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { TableFrame } from '../../../shared/ui/table-frame/table-frame';

const fields = [
  { key: 'name', label: 'Tên doanh nghiệp', limit: 200 },
  { key: 'website', label: 'Website', limit: 2048 },
  { key: 'address', label: 'Địa chỉ', limit: 500 },
  { key: 'description', label: 'Mô tả', limit: 2000 },
] as const;

type Field = typeof fields[number];
type DialogMode = 'detail' | 'edit' | 'confirm';
type LoadState<T> = { kind: 'loading' } | { kind: 'ready'; data: T } | { kind: 'error'; message: string };

function isHttpUrl(value: string): boolean {
  if (!/^https?:\/\/[^/?#]/i.test(value) || /[\s\\]|%(?![\da-f]{2})/i.test(value)) return false;
  try {
    return Boolean(new URL(value).hostname);
  } catch {
    return false;
  }
}

@Component({
  selector: 'app-manage-companies',
  imports: [ReactiveFormsModule, WorkspaceLayout, UiDialog, FormField, PageState,
    Pagination, RecruitlyButton, TableFrame],
  templateUrl: './manage-companies.html',
  styleUrl: './manage-companies.css',
  host: { '(window:storage)': 'checkSession()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManageCompanies {
  private readonly api = inject(AdminCompanies);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly sessionKey = this.auth.getAdminSessionKey();
  private readonly editor = viewChild<ElementRef<HTMLFormElement>>('editor');
  private readonly editButton = viewChild<ElementRef<HTMLButtonElement>>('editButton');
  private readonly confirmBack = viewChild<ElementRef<HTMLButtonElement>>('confirmBack');
  private sessionEnded = false;
  private listRequest?: Subscription;
  private detailRequest?: Subscription;
  private saveRequest?: Subscription;
  private search = '';
  private page = 1;
  private pageSize = 10;

  protected readonly searchInput = this.fb.control('', control => control.value.trim().length > 200 ? { maxlength: true } : null);
  protected readonly list = signal<LoadState<CompanyPage>>({ kind: 'loading' });
  protected readonly detail = signal<LoadState<AdminCompany>>({ kind: 'loading' });
  protected readonly selectedId = signal<string | null>(null);
  protected readonly mode = signal<DialogMode>('detail');
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly saveError = signal('');
  protected readonly fieldErrors = signal<Partial<Record<Field['key'], string>>>({});
  protected readonly fields = fields;
  protected readonly pageSizes = [10, 25, 50, 100];
  protected readonly dialogTitle = computed(() => ({
    detail: 'Chi tiết doanh nghiệp', edit: 'Chỉnh sửa doanh nghiệp', confirm: 'Xác nhận lưu thay đổi',
  })[this.mode()]);
  protected readonly form = this.fb.group({
    name: this.fb.control('', control => {
      const length = control.value.trim().length;
      if (length === 0) return { required: true };
      return length > 200 ? { maxlength: true } : null;
    }),
    website: this.fb.control('', [Validators.maxLength(2048),
      control => !control.value || isHttpUrl(control.value) ? null : { url: true }]),
    address: this.fb.control('', Validators.maxLength(500)),
    description: this.fb.control('', Validators.maxLength(2000)),
  });

  constructor() {
    effect(() => { this.checkSession(); });
    this.loadList();
  }

  protected checkSession(): boolean {
    const current = this.auth.getAdminSessionKey();
    if (this.sessionEnded) return false;
    if (current !== null && current === this.sessionKey) return true;
    this.endSession(this.auth.hasAccessToken() ? '/dashboard' : '/login');
    return false;
  }

  protected submitSearch(): void {
    this.searchInput.markAsTouched();
    if (this.searchInput.invalid) return;
    this.search = this.searchInput.value.trim();
    this.changePage(1);
  }

  protected changePage(page: number): void {
    this.page = page;
    this.loadList();
  }

  protected changePageSize(pageSize: number): void {
    this.pageSize = pageSize;
    this.changePage(1);
  }

  protected loadList(): void {
    if (!this.checkSession()) return;
    this.listRequest?.unsubscribe();
    this.list.set({ kind: 'loading' });
    this.listRequest = this.api.list(this.search, this.page, this.pageSize).pipe(this.forCurrentSession)
      .subscribe({
        next: data => {
          const lastPage = Math.max(1, this.totalPages(data));
          if (this.page > lastPage) {
            this.changePage(lastPage);
            return;
          }
          this.list.set({ kind: 'ready', data });
        },
        error: error => this.list.set({ kind: 'error', message: this.message(error, 'Không thể tải danh sách doanh nghiệp.') }),
      });
  }

  protected totalPages(data: CompanyPage): number {
    return Math.ceil(data.totalCount / data.pageSize);
  }

  protected openCompany(companyId: string): void {
    this.saved.set(false);
    this.selectedId.set(companyId);
    this.mode.set('detail');
    this.loadDetail();
  }

  protected loadDetail(): void {
    const companyId = this.selectedId();
    if (companyId === null || !this.checkSession()) return;
    this.detailRequest?.unsubscribe();
    this.detail.set({ kind: 'loading' });
    this.detailRequest = this.api.detail(companyId).pipe(this.forCurrentSession).subscribe({
      next: data => this.detail.set({ kind: 'ready', data }),
      error: error => this.detail.set({ kind: 'error', message: this.message(error, 'Không thể tải thông tin doanh nghiệp.') }),
    });
  }

  protected edit(company: AdminCompany): void {
    if (!this.checkSession()) return;
    this.form.reset({
      name: company.name, website: company.website ?? '',
      address: company.address ?? '', description: company.description ?? '',
    });
    this.saveError.set('');
    this.fieldErrors.set({});
    this.mode.set('edit');
    this.focusEditor();
  }

  protected dismissDialog(): void {
    if (this.saving()) return;
    if (this.mode() === 'confirm') {
      this.mode.set('edit');
      this.focusEditor();
    } else if (this.mode() === 'edit') {
      this.mode.set('detail');
      this.focusAfterRender(() => this.editButton()?.nativeElement);
    } else {
      this.detailRequest?.unsubscribe();
      this.selectedId.set(null);
    }
  }

  protected reviewChanges(): void {
    if (this.mode() !== 'edit' || !this.checkSession()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid || Object.keys(this.fieldErrors()).length) return;
    this.saveError.set('');
    this.mode.set('confirm');
    this.focusAfterRender(() => this.confirmBack()?.nativeElement);
  }

  protected save(): void {
    const companyId = this.selectedId();
    if (companyId === null || this.saving() || this.mode() !== 'confirm' || this.form.invalid || !this.checkSession()) return;
    this.saved.set(false);
    this.saving.set(true);
    const { name, website, address, description } = this.form.getRawValue();
    const update: CompanyUpdate = {
      name: name.trim(), website: website || null, address: address || null, description: description || null,
    };

    this.saveRequest = this.api.update(companyId, update).pipe(this.forCurrentSession, finalize(() => this.saving.set(false)))
      .subscribe({
        next: updated => {
          this.detail.set({ kind: 'ready', data: updated });
          this.mode.set('detail');
          this.selectedId.set(null);
          this.saved.set(true);
          this.loadList();
        },
        error: error => {
          this.mode.set('edit');
          this.focusEditor();
          if (error instanceof HttpErrorResponse && error.status === 400) {
            const errors: Partial<Record<Field['key'], string>> = {};
            for (const [key, values] of Object.entries(error.error?.errors ?? {})) {
              const field = fields.find(({ key: fieldKey }) => fieldKey === key.toLowerCase());
              if (field && Array.isArray(values) && typeof values[0] === 'string') errors[field.key] = values[0];
            }
            this.fieldErrors.set(errors);
          }
          this.saveError.set(this.message(error, 'Không thể lưu thay đổi. Vui lòng thử lại.'));
        },
      });
  }

  protected clearFieldError(key: Field['key']): void {
    const errors = { ...this.fieldErrors() };
    delete errors[key];
    this.fieldErrors.set(errors);
  }

  protected fieldError(field: Field): string | null {
    const control = this.form.controls[field.key];
    if (!control.touched || !control.errors) return this.fieldErrors()[field.key] ?? null;
    if (control.hasError('required')) return 'Vui lòng nhập tên doanh nghiệp.';
    if (control.hasError('url')) return 'Nhập URL đầy đủ bắt đầu bằng http:// hoặc https://.';
    return 'Tối đa ' + field.limit + ' ký tự.';
  }

  protected websiteLink(website: string): string | null {
    return isHttpUrl(website) ? website : null;
  }

  private readonly forCurrentSession = <T>(request: Observable<T>): Observable<T> => request.pipe(
    materialize(),
    filter(() => this.checkSession()),
    dematerialize(),
    takeUntilDestroyed(this.destroyRef),
  );

  private endSession(target: '/login' | '/dashboard'): void {
    this.sessionEnded = true;
    this.listRequest?.unsubscribe();
    this.detailRequest?.unsubscribe();
    this.saveRequest?.unsubscribe();
    this.list.set({ kind: 'loading' });
    this.detail.set({ kind: 'loading' });
    this.selectedId.set(null);
    this.form.reset();
    this.saved.set(false);
    void this.router.navigateByUrl(target);
  }

  private focusEditor(): void {
    this.focusAfterRender(() => {
      const form = this.editor()?.nativeElement;
      return form?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? form?.querySelector('input');
    });
  }

  private focusAfterRender(target: () => HTMLElement | null | undefined): void {
    afterNextRender({ write: () => target()?.focus() }, { injector: this.injector });
  }

  private message(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) {
        this.auth.clearSession();
        this.endSession('/login');
        return 'Phiên đăng nhập đã hết hạn.';
      }
      if (error.status === 403) {
        this.endSession('/dashboard');
        return 'Bạn không có quyền quản lý doanh nghiệp.';
      }
      if (error.status === 404) return 'Không tìm thấy doanh nghiệp.';
      if (error.status === 400) return 'Vui lòng kiểm tra lại thông tin đã nhập.';
    }
    return fallback;
  }
}
