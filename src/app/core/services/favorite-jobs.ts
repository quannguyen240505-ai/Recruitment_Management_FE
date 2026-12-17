import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { defer, filter, finalize, Observable, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FavoriteJob } from '../models/favorite-job.models';
import { Auth } from './auth';

@Injectable({ providedIn: 'root' })
export class FavoriteJobsStore {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(Auth);
  private readonly url = `${environment.apiUrl}/favorite-jobs`;
  private readonly owner = signal<string | null>(null);
  private epoch = 0;
  private refreshQueued = false;
  private readonly rows = signal<FavoriteJob[]>([]);
  private readonly ready = signal(false);
  private readonly pending = signal(false);
  private readonly failure = signal('');
  private readonly busy = signal<ReadonlySet<string>>(new Set());
  private readonly ownsState = computed(() => {
    const key = this.auth.getCandidateSessionKey();
    return key !== null && key === this.owner();
  });
  readonly items = computed(() => this.ownsState() ? this.rows() : []);
  readonly loaded = computed(() => this.ownsState() && this.ready());
  readonly loading = computed(() => this.ownsState() && this.pending());
  readonly loadError = computed(() => this.ownsState() ? this.failure() : '');
  readonly busyIds = computed(() => this.ownsState() ? this.busy() : new Set<string>());

  private ensureOwner(): string | null {
    const key = this.auth.getCandidateSessionKey();
    if (this.owner() !== key) {
      this.owner.set(key);
      this.epoch++;
      this.refreshQueued = false;
      this.rows.set([]);
      this.ready.set(false);
      this.pending.set(false);
      this.failure.set('');
      this.busy.set(new Set());
    }
    return key;
  }
  private current(key: string, epoch: number): boolean {
    return this.auth.getCandidateSessionKey() === key && this.owner() === key && this.epoch === epoch;
  }
  isSaved(jobId: string): boolean { return this.items().some(x => x.jobId === jobId); }
  isBusy(jobId: string): boolean { return this.busyIds().has(jobId); }

  load(force = false): void {
    const key = this.ensureOwner();
    if (!key) return;
    if (this.busy().size) { if (force) this.refreshQueued = true; return; }
    if (this.pending() || (this.ready() && !force)) return;
    const epoch = this.epoch;
    this.pending.set(true);
    this.failure.set('');
    this.http.get<FavoriteJob[]>(this.url).pipe(finalize(() => {
      if (this.current(key, epoch)) this.pending.set(false);
    })).subscribe({
      next: rows => {
        if (!this.current(key, epoch)) return;
        this.rows.set(rows);
        this.ready.set(true);
      },
      error: (err: HttpErrorResponse) => {
        if (!this.current(key, epoch)) return;
        this.ready.set(false);
        this.failure.set('Không thể tải việc làm đã lưu. Hãy thử lại.');
        if (err.status === 401) this.auth.clearSession();
      }
    });
  }

  private mutate<T>(jobId: string, request: () => Observable<T>, apply: (value: T) => void): Observable<T> {
    return defer(() => {
      const key = this.ensureOwner();
      if (!key || this.pending() || !this.ready() || this.busy().has(jobId))
        return throwError(() => new HttpErrorResponse({status: key ? 409 : 401}));
      const epoch = this.epoch;
      this.busy.update(old => new Set([...old, jobId]));
      let completed = false;
      return request().pipe(
        filter(() => this.current(key, epoch)),
        tap(value => { apply(value); completed = true; }),
        finalize(() => {
          if (!this.current(key, epoch)) return;
          this.busy.update(old => { const next = new Set(old); next.delete(jobId); return next; });
          // An interrupted/failed mutation may have committed on the server.
          if (!completed) { this.ready.set(false); this.refreshQueued = true; }
          if (!this.busy().size && this.refreshQueued) {
            this.refreshQueued = false;
            this.load(true);
          }
        })
      );
    });
  }
  save(jobId: string): Observable<FavoriteJob> {
    return this.mutate(jobId,
      () => this.http.post<FavoriteJob>(`${this.url}/${encodeURIComponent(jobId)}`, {}),
      item => this.rows.update(rows => [item, ...rows.filter(x => x.jobId !== jobId)]));
  }
  remove(jobId: string): Observable<void> {
    return this.mutate(jobId,
      () => this.http.delete<void>(`${this.url}/${encodeURIComponent(jobId)}`),
      () => this.rows.update(rows => rows.filter(x => x.jobId !== jobId)));
  }
  toggle(jobId: string): Observable<FavoriteJob | void> {
    return defer(() => this.isSaved(jobId) ? this.remove(jobId) : this.save(jobId));
  }
}
