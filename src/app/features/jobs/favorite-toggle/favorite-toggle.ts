import { Component, DestroyRef, Injector, inject, input, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { FavoriteJobsStore } from '../../../core/services/favorite-jobs';
import { Auth } from '../../../core/services/auth';

@Component({
  selector: 'app-favorite-toggle',
  standalone: true,
  imports: [RouterLink],
  template: `
    @if (!isAuthenticated()) {
      <a class="fav-action" routerLink="/login" aria-label="Đăng nhập để lưu việc làm">
        <span aria-hidden="true">☆</span> Lưu tin
      </a>
    } @else if (isCandidate()) {
      <div class="fav-wrap">
        <button type="button" class="fav-action" [class.saved]="isSaved()"
                [disabled]="isLoading() || isBusy()"
                [attr.aria-pressed]="isSaved()"
                (click)="toggle()">
          <span aria-hidden="true">{{ isSaved() ? '★' : '☆' }}</span>
          {{ label() }}
        </button>
        @if (error()) { <small class="fav-error" role="alert">{{ error() }}</small> }
      </div>
    }
  `,
  styles: [`
    :host { display:inline-flex; max-width:100%; }
    .fav-wrap { display:inline-flex; flex-direction:column; align-items:flex-start; gap:5px; }
    .fav-action { display:inline-flex; align-items:center; justify-content:center; gap:7px;
      padding:10px 15px; border:1px solid #d3d9e1; border-radius:11px; background:#fff;
      color:#273247; font:600 13px Inter,system-ui,sans-serif; cursor:pointer;
      text-decoration:none; transition:background .15s,border-color .15s; white-space:nowrap; }
    .fav-action span { color:#d49521; font-size:19px; line-height:1; }
    .fav-action:hover { border-color:#d4a450; background:#fffcf5; }
    .fav-action.saved { background:#fffae9; border-color:#e5bd66; color:#715216; }
    .fav-action:disabled { opacity:.62; cursor:wait; }
    .fav-action:focus-visible { outline:3px solid #7c91d9; outline-offset:2px; }
    .fav-error { color:#b42318; font:12px system-ui,sans-serif; max-width:250px; }
  `]
})
export class FavoriteToggle implements OnInit {
  readonly jobId = input.required<string>();
  readonly error = signal('');
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private storeRef?: FavoriteJobsStore;

  // Lazy acquisition keeps legacy public Job Detail tests independent of HttpClient.
  private get store(): FavoriteJobsStore {
    return this.storeRef ??= this.injector.get(FavoriteJobsStore);
  }

  isAuthenticated(): boolean { return this.auth.isAuthenticated(); }
  isCandidate(): boolean { return this.isAuthenticated() && this.auth.getCurrentRole() === 'CANDIDATE'; }

  ngOnInit(): void { if (this.isAuthenticated() && this.isCandidate()) this.store.load(); }
  isSaved(): boolean { return this.isCandidate() && this.store.isSaved(this.jobId()); }
  isBusy(): boolean { return this.isCandidate() && this.store.isBusy(this.jobId()); }
  isLoading(): boolean { return this.isCandidate() && this.store.loading(); }

  label(): string {
    if (!this.store.loaded()) return this.store.loadError() ? 'Thử tải lại' : 'Đang đồng bộ';
    if (this.isBusy()) return 'Đang xử lý';
    return this.isSaved() ? 'Đã lưu' : 'Lưu tin';
  }

  toggle(): void {
    if (!this.isAuthenticated() || !this.isCandidate() || this.isBusy() || this.isLoading()) return;
    this.error.set('');
    if (!this.store.loaded()) { this.store.load(true); return; }

    const session = this.auth.getCandidateSessionKey();
    this.store.toggle(this.jobId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      error: (err: HttpErrorResponse) => {
        if (this.auth.getCandidateSessionKey() !== session) return;
        if (err.status === 401) this.auth.clearSession();
        this.error.set(err.status === 409
          ? 'Tin này đã đóng hoặc hết hạn, không thể lưu mới.'
          : err.status === 401 ? 'Phiên đăng nhập đã hết hạn.'
          : err.status === 403 ? 'Chỉ ứng viên được lưu việc làm.'
          : 'Không thể cập nhật việc làm đã lưu. Vui lòng thử lại.');
      }
    });
  }
}
