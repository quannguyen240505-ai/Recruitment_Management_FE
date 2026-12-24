import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../core/services/auth';
import { CandidateInterview, CandidateInterviewPage, CandidateInterviewsService } from '../../../core/services/candidate-interviews';
import { CandidateInterviews } from './candidate-interviews';

describe('SCRUM-223 CandidateInterviews UI', () => {
  const session = signal<string | null>('candidate-A');
  const list = vi.fn();
  const detail = vi.fn();
  const confirm = vi.fn();
  const clearSession = vi.fn();
  let row: CandidateInterview;
  let harness: RouterTestingHarness;
  const page = (items: CandidateInterview[], totalCount = items.length, index = 1): CandidateInterviewPage =>
    ({ items, totalCount, page: index, pageSize: 10 });
  const failure = (status: number) => throwError(() => new HttpErrorResponse({ status }));
  const open = (id = 'i1') => harness.navigateByUrl(`/candidate/interviews/${id}`, CandidateInterviews);
  const openList = () => harness.navigateByUrl('/candidate/interviews', CandidateInterviews);
  beforeEach(async () => {
    session.set('candidate-A');
    list.mockReset(); detail.mockReset(); confirm.mockReset(); clearSession.mockReset();
    row = { interviewId: 'i1', applicationId: 'a1', jobId: 'j1', jobTitle: 'Developer', companyName: 'QA Company',
      scheduledAtUtc: new Date(Date.now() + 86400000).toISOString(), mode: 'ONLINE', meetingLink: 'https://example.test/meet',
      location: null, confirmationStatus: 'PENDING', confirmedAtUtc: null, scheduleVersion: 3, hasResult: false };
    list.mockReturnValue(of(page([row]))); detail.mockReturnValue(of(row));
    confirm.mockReturnValue(of({ ...row, confirmationStatus: 'CONFIRMED', confirmedAtUtc: new Date().toISOString() }));
    await TestBed.configureTestingModule({ providers: [
      provideRouter([
        { path: 'candidate/interviews', component: CandidateInterviews },
        { path: 'candidate/interviews/:interviewId', component: CandidateInterviews },
      ]),
      { provide: Auth, useValue: { getCandidateSessionKey: () => session(), clearSession,
        isAuthenticated: () => !!session(), currentRole: () => 'CANDIDATE', getDisplayName: () => '', logout: vi.fn() } },
      { provide: CandidateInterviewsService, useValue: { list, detail, confirm } },
    ] }).compileComponents();
    harness = await RouterTestingHarness.create();
  });
  it('loads list and renders shared workspace and detail link', async () => {
    await openList();
    expect(list).toHaveBeenCalledWith(1, 10);
    expect(harness.routeNativeElement?.textContent).toContain('Developer');
    expect(harness.routeNativeElement?.querySelector('app-workspace-layout')).not.toBeNull();
    expect(harness.routeNativeElement?.querySelector('a[href="/candidate/interviews/i1"]')).not.toBeNull();
  });
  it('renders empty state', async () => {
    list.mockReturnValue(of(page([])));
    await openList();
    expect(harness.routeNativeElement?.textContent).toContain('Bạn chưa có lịch phỏng vấn');
  });
  it('keeps pagination mounted during load and prevents repeat', async () => {
    list.mockReturnValue(of(page([row], 25)));
    const c = await openList();
    const pending = new Subject<CandidateInterviewPage>();
    list.mockReturnValue(pending);
    c.goToPage(2); c.goToPage(3); harness.detectChanges();
    expect(c.loading()).toBe(true);
    expect(list).toHaveBeenCalledTimes(2);
    expect(list).toHaveBeenLastCalledWith(2, 10);
    expect(harness.routeNativeElement?.querySelector('app-pagination')).not.toBeNull();
    pending.next(page([row], 25, 2)); pending.complete();
    expect(c.loading()).toBe(false);
  });
  it('loads detail and shows meeting link', async () => {
    await open();
    expect(detail).toHaveBeenCalledWith('i1');
    expect(harness.routeNativeElement?.querySelector('a[href="https://example.test/meet"]')).not.toBeNull();
  });
  it('renders offline location', async () => {
    detail.mockReturnValue(of({ ...row, mode: 'OFFLINE', meetingLink: null, location: 'Room 101' }));
    await open();
    expect(harness.routeNativeElement?.textContent).toContain('Room 101');
  });
  it('cancels confirmation without calling API', async () => {
    const c = await open(); c.beginConfirm(); c.cancelConfirm(); c.confirm();
    expect(confirm).not.toHaveBeenCalled(); expect(c.asking()).toBe(false);
  });
  it('updates only from successful response with schedule version', async () => {
    const c = await open(); c.beginConfirm(); c.confirm();
    expect(confirm).toHaveBeenCalledWith('i1', 3);
    expect(c.selected()?.confirmationStatus).toBe('CONFIRMED');
    expect(c.success()).not.toBe('');
  });
  it('blocks duplicate submit while pending', async () => {
    const pending = new Subject<CandidateInterview>(); confirm.mockReturnValue(pending);
    const c = await open(); c.beginConfirm(); c.confirm(); c.beginConfirm(); c.confirm();
    expect(confirm).toHaveBeenCalledTimes(1); expect(c.success()).toBe('');
    expect(c.submitting()).toBe(true);
    pending.next({ ...row, confirmationStatus: 'CONFIRMED' }); pending.complete();
    expect(c.submitting()).toBe(false);
  });
  it.each([
    { confirmationStatus: 'CONFIRMED' }, { hasResult: true }, { scheduledAtUtc: '2000-01-01T00:00:00Z' },
  ])('blocks ineligible schedule %o', async changes => {
    detail.mockReturnValue(of({ ...row, ...changes }));
    const c = await open(); c.beginConfirm(); c.confirm();
    expect(confirm).not.toHaveBeenCalled(); expect(c.asking()).toBe(false);
  });
  it('reloads stale schedule on 409 and requires new confirmation', async () => {
    const c = await open();
    detail.mockReturnValue(of({ ...row, scheduleVersion: 4 })); confirm.mockReturnValue(failure(409));
    c.beginConfirm(); c.confirm();
    expect(c.selected()?.scheduleVersion).toBe(4); expect(c.success()).toBe('');
    expect(c.notice()).not.toBe(''); c.confirm(); expect(confirm).toHaveBeenCalledTimes(1);
  });
  it('does not show success on network error', async () => {
    const c = await open(); confirm.mockReturnValue(failure(0));
    c.beginConfirm(); c.confirm();
    expect(c.selected()?.confirmationStatus).toBe('PENDING'); expect(c.success()).toBe('');
    expect(c.notice()).not.toBe('');
  });
  it('handles 403 without logout', async () => {
    detail.mockReturnValue(failure(403)); const c = await open();
    expect(c.error()).toContain('không có quyền'); expect(clearSession).not.toHaveBeenCalled();
  });
  it('handles 404 without exposing old details', async () => {
    detail.mockReturnValue(failure(404)); const c = await open();
    expect(c.selected()).toBeNull(); expect(c.error()).toContain('Không tìm thấy');
  });
  it('handles current-session 401', async () => {
    const c = await open(); vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    detail.mockReturnValue(failure(401)); c.reload();
    expect(clearSession).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
  });
  it('ignores late 401 after candidate session changes', async () => {
    const c = await open(); const pending = new Subject<CandidateInterview>(); detail.mockReturnValue(pending);
    c.reload(); session.set('candidate-B'); pending.error(new HttpErrorResponse({ status: 401 }));
    expect(clearSession).not.toHaveBeenCalled(); expect(c.sameSession()).toBe(false);
    detail.mockReturnValue(of({ ...row, jobTitle: 'New session' })); harness.detectChanges();
    expect(c.selected()?.jobTitle).toBe('New session');
  });
  it('rejects unsafe meeting links', async () => {
    const c = await open(); expect(c.safeMeetingLink('javascript:alert(1)')).toBeNull();
  });
  it('reloads detail on route parameter change', async () => {
    await open(); detail.mockReturnValue(of({ ...row, interviewId: 'i2' }));
    const c = await open('i2'); expect(detail).toHaveBeenLastCalledWith('i2');
    expect(c.selected()?.interviewId).toBe('i2');
  });
});
