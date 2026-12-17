import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FavoriteJobsStore } from '../../../core/services/favorite-jobs';
import { Auth } from '../../../core/services/auth';
import { FavoriteToggle } from './favorite-toggle';

/** SCRUM-175: UI toggle state, error and Unsave tests. */
describe('SCRUM-175 FavoriteToggle QA', () => {
  let fixture: ComponentFixture<FavoriteToggle>;

  const store = {
    load: vi.fn(),
    loaded: signal(true),
    loading: signal(false),
    loadError: signal(''),
    isSaved: vi.fn(() => false),
    isBusy: vi.fn(() => false),
    toggle: vi.fn(() => of(undefined))
  };

  const candidateLogin = () => {
    localStorage.setItem('access_token', 'qa-test-token-not-real');
    localStorage.setItem('auth_user', JSON.stringify({
      userId: 'candidate-qa', role: 'CANDIDATE'
    }));
  };

  beforeEach(async () => {
    localStorage.clear();
    store.loaded.set(true);
    store.loading.set(false);
    store.loadError.set('');
    vi.clearAllMocks();
    store.isSaved.mockReturnValue(false);
    store.isBusy.mockReturnValue(false);
    store.toggle.mockReturnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [FavoriteToggle],
      providers: [
        provideRouter([]), { provide: Auth, useValue: {
          isAuthenticated: () => !!localStorage.getItem('access_token'),
          getCurrentRole: () => JSON.parse(localStorage.getItem('auth_user') ?? 'null')?.role ?? null,
          getCandidateSessionKey: () => localStorage.getItem('auth_user'),
          clearSession: vi.fn()
        } },
        { provide: FavoriteJobsStore, useValue: store }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(FavoriteToggle);
    fixture.componentRef.setInput('jobId', 'qa-job-001');
  });

  afterEach(() => localStorage.clear());

  it('shows saved/pressed state and allows Unsave through the store', () => {
    candidateLogin();
    store.isSaved.mockReturnValue(true);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button.textContent).toContain('Đã lưu');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    button.click();
    expect(store.toggle).toHaveBeenCalledWith('qa-job-001');
  });

  it('disables Save/Unsave while the list is loading', () => {
    candidateLogin();
    store.loading.set(true);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('disables the button while this job is being saved', () => {
    candidateLogin();
    store.isBusy.mockReturnValue(true);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Đang xử lý');
  });

  it('shows a clear conflict error for CLOSED or expired jobs', () => {
    candidateLogin();
    store.toggle.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const alert = fixture.nativeElement.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert.textContent).toContain('đã đóng hoặc hết hạn');
  });

  it('shows a session-expired error on HTTP 401', () => {
    candidateLogin();
    store.toggle.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent)
      .toContain('Phiên đăng nhập đã hết hạn');
  });

  it('shows a generic retry message on HTTP 500', () => {
    candidateLogin();
    store.toggle.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent)
      .toContain('Không thể cập nhật');
  });

  it('refreshes stale list data instead of attempting a blind mutation', () => {
    candidateLogin();
    store.loaded.set(false);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    expect(store.load).toHaveBeenCalledWith(true);
    expect(store.toggle).not.toHaveBeenCalled();
  });
});
