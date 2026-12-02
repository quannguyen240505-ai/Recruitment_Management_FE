import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { FavoriteJobsStore } from '../../../core/services/favorite-jobs';
import { Auth } from '../../../core/services/auth';
import { FavoriteToggle } from './favorite-toggle';

describe('SCRUM-174 FavoriteToggle', () => {
  let fixture: ComponentFixture<FavoriteToggle>;
  const mockStore = {
    load: vi.fn(),
    loaded: signal(true),
    loading: signal(false),
    loadError: signal(''),
    isSaved: vi.fn(() => false),
    isBusy: vi.fn(() => false),
    toggle: vi.fn(() => of(undefined))
  };

  beforeEach(() => {
    localStorage.clear();
    mockStore.load.mockClear();
    mockStore.toggle.mockClear();
    mockStore.isSaved.mockReturnValue(false);
    TestBed.configureTestingModule({
      imports: [FavoriteToggle],
      providers: [provideRouter([]), { provide: Auth, useValue: {
          isAuthenticated: () => !!localStorage.getItem('access_token'),
          getCurrentRole: () => JSON.parse(localStorage.getItem('auth_user') ?? 'null')?.role ?? null,
          getCandidateSessionKey: () => localStorage.getItem('auth_user'),
          clearSession: vi.fn()
        } }, {provide:FavoriteJobsStore,useValue:mockStore}]
    });
    fixture = TestBed.createComponent(FavoriteToggle);
    fixture.componentRef.setInput('jobId', 'job-1');
  });
  afterEach(() => localStorage.clear());

  it('prompts Guest to log in without invoking Favorite API', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/login"]')).not.toBeNull();
    expect(mockStore.load).not.toHaveBeenCalled();
  });

  it('allows Candidate to save through shared store', () => {
    localStorage.setItem('access_token','fake-test-token');
    localStorage.setItem('auth_user',JSON.stringify({userId:'candidate-a',role:'CANDIDATE'}));
    fixture.detectChanges();
    expect(mockStore.load).toHaveBeenCalledTimes(1);
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button).not.toBeNull();
    button.click();
    expect(mockStore.toggle).toHaveBeenCalledWith('job-1');
  });

  it('does not render Candidate save action for Recruiter', () => {
    localStorage.setItem('access_token','fake-test-token');
    localStorage.setItem('auth_user',JSON.stringify({userId:'recruiter-a',role:'RECRUITER'}));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    expect(mockStore.load).not.toHaveBeenCalled();
  });
});
