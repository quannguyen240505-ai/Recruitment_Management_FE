import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { finalize, Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FavoriteJob } from '../models/favorite-job.models';

/** One shared store keeps Search, Detail and Favorites pages in sync. */
@Injectable({ providedIn: 'root' })
export class FavoriteJobsStore {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/favorite-jobs`;
  private ownerId: string | null = null;
  private epoch = 0;

  readonly items = signal<FavoriteJob[]>([]);
  readonly loaded = signal(false);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly busyIds = signal<ReadonlySet<string>>(new Set<string>());

  private currentUserId(): string | null {
    try {
      const raw = localStorage.getItem('auth_user');
      const user: unknown = raw ? JSON.parse(raw) : null;
      if (user && typeof user === 'object' && 'userId' in user &&
          typeof user.userId === 'string') return user.userId;
    } catch { /* Malformed local storage is treated as signed-out. */ }
    return null;
  }

  /** Never let a different signed-in user see the previous user's cached favorites. */
  private ensureOwner(): void {
    const userId = this.currentUserId();
    if (this.ownerId === userId) return;
    this.ownerId = userId;
    this.epoch++;
    this.items.set([]);
    this.loaded.set(false);
    this.loading.set(false);
    this.loadError.set('');
    this.busyIds.set(new Set<string>());
  }

  isSaved(jobId: string): boolean {
    this.ensureOwner();
    return this.items().some(x => x.jobId === jobId);
  }

  isBusy(jobId: string): boolean { return this.busyIds().has(jobId); }

  load(force = false): void {
    this.ensureOwner();
    if (!this.ownerId) return;
    if (this.loading() || (this.loaded() && !force)) return;

    const requestEpoch = this.epoch;
    this.loading.set(true);
    this.loadError.set('');
    this.http.get<FavoriteJob[]>(this.url)
      .pipe(finalize(() => {
        if (this.epoch === requestEpoch) this.loading.set(false);
      }))
      .subscribe({
        next: rows => {
          if (this.epoch !== requestEpoch) return;
          this.items.set(rows);
          this.loaded.set(true);
        },
        error: () => {
          if (this.epoch !== requestEpoch) return;
          this.loadError.set('Không thể tải việc làm đã lưu. Hãy thử lại.');
        }
      });
  }

  /** POST returns 201 on first save, 200 for an already-saved job. */
  save(jobId: string): Observable<FavoriteJob> {
    this.ensureOwner();
    return this.http.post<FavoriteJob>(`${this.url}/${encodeURIComponent(jobId)}`, {}).pipe(
      tap(item => {
        this.items.update(rows => [item, ...rows.filter(x => x.jobId !== jobId)]);
        this.loaded.set(true);
      })
    );
  }

  /** DELETE is idempotent (204) and scoped to the JWT's Candidate. */
  remove(jobId: string): Observable<void> {
    this.ensureOwner();
    return this.http.delete<void>(`${this.url}/${encodeURIComponent(jobId)}`).pipe(
      tap(() => this.items.update(rows => rows.filter(x => x.jobId !== jobId)))
    );
  }

  toggle(jobId: string): Observable<FavoriteJob | void> {
    this.ensureOwner();
    this.busyIds.update(old => new Set([...old, jobId]));
    const request: Observable<FavoriteJob | void> = this.isSaved(jobId)
      ? this.remove(jobId)
      : this.save(jobId);
    return request.pipe(finalize(() => {
      this.busyIds.update(old => {
        const next = new Set(old);
        next.delete(jobId);
        return next;
      });
    }));
  }
}
