import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FavoriteJob } from '../../../core/models/favorite-job.models';
import { FavoriteJobsStore } from '../../../core/services/favorite-jobs';
import { Auth } from '../../../core/services/auth';
import { FavoriteJobs } from './favorite-jobs';

/** SCRUM-175: UI state/contract tests. All API data in this spec is mocked. */
describe('SCRUM-175 FavoriteJobs page QA', () => {
  let fixture: ComponentFixture<FavoriteJobs>;

  const openJob: FavoriteJob = {
    jobId: 'qa-job-001',
    title: 'Frontend Angular Developer',
    companyName: 'Recruitly QA Company',
    location: 'Quy Nhon',
    jobType: 'FULL_TIME',
    status: 'OPEN',
    deadline: '2026-12-30T00:00:00Z',
    savedAtUtc: '2026-11-30T00:00:00Z',
    isExpired: false,
    isDeleted: false,
    isAcceptingApplications: true
  };

  const store = {
    items: signal<FavoriteJob[]>([]),
    loading: signal(false),
    loaded: signal(true),
    loadError: signal(''),
    load: vi.fn(),
    isSaved: vi.fn(() => false),
    isBusy: vi.fn(() => false),
    toggle: vi.fn(() => of(undefined))
  };

  beforeEach(async () => {
    // Guest rendering avoids implicit API calls from nested FavoriteToggle.
    localStorage.clear();
    store.items.set([]);
    store.loading.set(false);
    store.loaded.set(true);
    store.loadError.set('');
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [FavoriteJobs],
      providers: [
        provideRouter([]), { provide: Auth, useValue: {
          isAuthenticated: () => !!localStorage.getItem('access_token'),
          getCurrentRole: () => JSON.parse(localStorage.getItem('auth_user') ?? 'null')?.role ?? null,
          getCandidateSessionKey: () => localStorage.getItem('auth_user'),
          currentRole: () => JSON.parse(localStorage.getItem('auth_user') ?? 'null')?.role ?? null,
          logout: vi.fn(),
          clearSession: vi.fn()
        } },
        { provide: FavoriteJobsStore, useValue: store }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(FavoriteJobs);
  });

  afterEach(() => localStorage.clear());

  it('renders one workspace topbar and main', () => {
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    for (const selector of ['app-workspace-layout', 'header', 'main']) {
      expect(root.querySelectorAll(selector)).toHaveLength(1);
    }
    expect(root.querySelectorAll("footer")).toHaveLength(0);
    expect(root.querySelector('.workspace-sidebar a.brand')?.getAttribute('href')).toBe('/');
  });

  it('requests the favorites list when the page is created', () => {
    fixture.detectChanges();
    expect(store.load).toHaveBeenCalledTimes(1);
    expect(store.load).toHaveBeenCalledWith(true);
  });

  it('renders the initial loading state', () => {
    store.loading.set(true);
    store.loaded.set(false);
    fixture.detectChanges();
    const status = fixture.nativeElement.querySelector('[role="status"]');
    expect(status).not.toBeNull();
    expect(status.textContent).toContain('Đang tải việc làm đã lưu');
  });

  it('renders the empty state with a discover-jobs link', () => {
    fixture.detectChanges();
    const content = fixture.nativeElement.textContent as string;
    expect(content).toContain('Chưa có việc làm nào được lưu');
    expect(fixture.nativeElement.querySelector('a[href="/jobs/search"]')).not.toBeNull();
  });

  it('renders the API error and retries with a forced reload', () => {
    store.loadError.set('Backend QA error');
    fixture.detectChanges();
    const alert = fixture.nativeElement.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert.textContent).toContain('Backend QA error');
    const retry = fixture.nativeElement.querySelector('app-page-state button') as HTMLButtonElement;
    retry.click();
    expect(store.load).toHaveBeenCalledWith(true);
  });

  it('disables the refresh button while loading', () => {
    store.loading.set(true);
    store.loaded.set(true);
    fixture.detectChanges();
    const refresh = fixture.nativeElement.querySelector('.refresh') as HTMLButtonElement;
    expect(refresh.disabled).toBe(true);
  });

  it('lists a saved OPEN job and provides a detail link', () => {
    store.items.set([openJob]);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('1 công việc đã lưu');
    expect(text).toContain('Frontend Angular Developer');
    expect(text).toContain('Recruitly QA Company');
    expect(text).toContain('Toàn thời gian');
    expect(text).toContain('Đang tuyển');
    expect(fixture.nativeElement.querySelector('a[href="/jobs/qa-job-001"]')).not.toBeNull();
  });

  it('keeps a CLOSED job visible and marks it unavailable', () => {
    store.items.set([{ ...openJob, status: 'CLOSED', isAcceptingApplications: false }]);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Frontend Angular Developer');
    expect(text).toContain('Đã đóng');
    expect(text).toContain('Không còn nhận hồ sơ');
    expect(fixture.nativeElement.querySelector('.saved-card a.detail')).toBeNull();
  });

  it('shows an expired favorite without hiding it', () => {
    store.items.set([{ ...openJob, isExpired: true, isAcceptingApplications: false }]);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Frontend Angular Developer');
    expect(text).toContain('Hết hạn');
  });

  it('labels a deleted job clearly while retaining it in the list', () => {
    store.items.set([{ ...openJob, isDeleted: true, isAcceptingApplications: false }]);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Tin đã gỡ');
    expect(text).toContain('Frontend Angular Developer');
  });
});
