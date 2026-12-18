import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../core/services/auth';
import { RecruiterInterview, RecruiterInterviewListItem, RecruiterInterviewPage, RecruiterInterviewsService } from '../../../core/services/recruiter-interviews';
import { RecruiterInterviews } from './recruiter-interviews';

describe('SCRUM-226 RecruiterInterviews UI', () => {
  const session = signal<string | null>('recruiter-A');
  const list = vi.fn();
  const detail = vi.fn();
  const clearSession = vi.fn();
  let row: RecruiterInterview;
  let harness: RouterTestingHarness;
  const page = (items: RecruiterInterviewListItem[], totalCount = items.length, index = 1): RecruiterInterviewPage =>
    ({ items, totalCount, page: index, pageSize: 10 });
  const failure = (status: number) => throwError(() => new HttpErrorResponse({ status }));
  const open = (id = 'i1') => harness.navigateByUrl(`/recruiter/interviews/${id}`, RecruiterInterviews);
  const openList = () => harness.navigateByUrl('/recruiter/interviews', RecruiterInterviews);
  beforeEach(async () => {
    session.set('recruiter-A');
    list.mockReset(); detail.mockReset(); clearSession.mockReset();
    row = { interviewId: 'i1', applicationId: 'a1', jobId: 'j1', jobTitle: 'Developer', companyName: 'QA Company', candidateName: 'Candidate A',
      scheduledAtUtc: new Date(Date.now() + 86400000).toISOString(), mode: 'ONLINE', meetingLink: 'https://example.test/meet',
      location: null, confirmationStatus: 'PENDING', confirmedAtUtc: null, scheduleVersion: 3, version: 3, hasResult: false, resultNote: null, resultRecordedAtUtc: null };
    list.mockReturnValue(of(page([row]))); detail.mockReturnValue(of(row));
    await TestBed.configureTestingModule({ providers: [
      provideRouter([
        { path: 'recruiter/interviews', component: RecruiterInterviews },
        { path: 'recruiter/interviews/:interviewId', component: RecruiterInterviews },
      ]),
      { provide: Auth, useValue: { getRecruiterSessionKey: () => session(), clearSession,
        isAuthenticated: () => !!session(), currentRole: () => 'RECRUITER', getDisplayName: () => '', logout: vi.fn() } },
      { provide: RecruiterInterviewsService, useValue: { list, detail } },
    ] }).compileComponents();
    harness = await RouterTestingHarness.create();
  });
  it('loads list and renders shared workspace and detail link', async () => {
    await openList();
    expect(list).toHaveBeenCalledWith(1, 10);
    expect(harness.routeNativeElement?.textContent).toContain('Developer');
    expect(harness.routeNativeElement?.querySelector('app-workspace-layout')).not.toBeNull();
    expect(harness.routeNativeElement?.querySelector('a[href="/recruiter/interviews/i1"]')).not.toBeNull();
  });
  it('renders empty state', async () => {
    list.mockReturnValue(of(page([])));
    await openList();
    expect(harness.routeNativeElement?.textContent).toContain('Chưa có lịch phỏng vấn');
  });
  it('keeps pagination mounted during load and prevents repeat', async () => {
    list.mockReturnValue(of(page([row], 25)));
    const c = await openList();
    const pending = new Subject<RecruiterInterviewPage>();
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
  it('renders recorded result and candidate name on detail', async () => {
    detail.mockReturnValue(of({ ...row, hasResult: true, resultNote: 'Technical interview passed',
      resultRecordedAtUtc: '2026-12-10T09:00:00Z' }));
    await open();
    expect(harness.routeNativeElement?.textContent).toContain('Technical interview passed');
    expect(harness.routeNativeElement?.textContent).toContain('Candidate A');
    expect(harness.routeNativeElement?.querySelector('a[href="/recruiter/jobs/j1/applications/a1"]')).not.toBeNull();
  });
  it('refreshes confirmation status from server', async () => {
    const c = await open();
    detail.mockReturnValue(of({ ...row, confirmationStatus: 'CONFIRMED', confirmedAtUtc: new Date().toISOString() }));
    c.reload(); harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Đã xác nhận');
  });
  it('does not expose internal result note in list', async () => {
    list.mockReturnValue(of(page([{ ...row, hasResult: true, resultNote: 'Internal note' } as RecruiterInterview])));
    await openList();
    expect(harness.routeNativeElement?.textContent).toContain('Đã ghi nhận kết quả');
    expect(harness.routeNativeElement?.textContent).not.toContain('Internal note');
  });
  it('shows connection error and allows retry', async () => {
    detail.mockReturnValue(failure(0)); const c = await open();
    expect(c.error()).toContain('Không thể kết nối');
    detail.mockReturnValue(of(row)); c.reload();
    expect(c.error()).toBe(''); expect(c.selected()?.interviewId).toBe('i1');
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
  it('ignores late 401 after recruiter session changes', async () => {
    const c = await open(); const pending = new Subject<RecruiterInterview>(); detail.mockReturnValue(pending);
    c.reload(); session.set('recruiter-B'); pending.error(new HttpErrorResponse({ status: 401 }));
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
