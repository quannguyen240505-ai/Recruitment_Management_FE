import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../core/services/auth';
import { RecruiterInterview, RecruiterInterviewsService } from '../../../core/services/recruiter-interviews';
import { InterviewActions, localTime, scheduleContext, schedulePayload } from './interview-actions';

const app = { jobId: 'j1', applicationId: 'a1', statusVersion: 2 };
const row: RecruiterInterview = { ...app, interviewId: 'i1', jobTitle: 'QA Job', companyName: 'QA', candidateName: 'QA Candidate',
  scheduledAtUtc: '2099-06-15T02:00:00Z', mode: 'ONLINE', meetingLink: 'https://meet.example.test/qa', location: null,
  confirmationStatus: 'CONFIRMED', confirmedAtUtc: '2026-12-01T01:00:00Z', version: 5, scheduleVersion: 3, hasResult: false, resultNote: null, resultRecordedAtUtc: null };

describe('SCRUM-220 schedule validation', () => {
  it('requires explicit scheduling permission and version', () => {
    expect(scheduleContext({ ...app, status: 'SHORTLISTED', canScheduleInterview: true, interviewId: null })).toEqual(app);
    expect(scheduleContext({ ...app, status: 'SHORTLISTED' })).toBeNull();
    expect(scheduleContext({ ...app, status: 'SHORTLISTED', canScheduleInterview: true, interviewId: null, statusVersion: undefined })).toBeNull();
  });
  it('rejects wrong status and already scheduled applications', () => {
    expect(scheduleContext({ ...app, status: 'INTERVIEW', canScheduleInterview: true, interviewId: null })).toBeNull();
    expect(scheduleContext({ ...app, status: 'SHORTLISTED', canScheduleInterview: true, interviewId: 'i1' })).toBeNull();
  });
  it('converts local date to UTC and strips unused location', () => {
    const utc = '2099-06-15T02:00:00.000Z';
    expect(schedulePayload(localTime(utc), 'ONLINE', ' https://meet.example.test/qa ', 'unused', 0)).toEqual({ scheduledAtUtc: utc, mode: 'ONLINE', meetingLink: 'https://meet.example.test/qa', location: null });
  });
  it('preserves unchanged timestamp and precision', () => {
    const utc = '2099-06-15T02:00:00.1234567Z';
    expect(schedulePayload(localTime(utc), 'OFFLINE', '', ' Office ', 0, utc)?.scheduledAtUtc).toBe(utc);
  });
  it('validates offline location and clears meeting link', () => {
    const time = localTime(row.scheduledAtUtc);
    expect(schedulePayload(time, 'OFFLINE', row.meetingLink!, ' Office ', 0)?.meetingLink).toBeNull();
    expect(schedulePayload(time, 'OFFLINE', '', ' ', 0)).toBeNull();
  });
  it('rejects past times, invalid dates and unsafe links', () => {
    expect(schedulePayload('2000-01-01T00:00', 'OFFLINE', '', 'Office', Date.now())).toBeNull();
    expect(schedulePayload('2099-02-30T00:00', 'OFFLINE', '', 'Office', 0)).toBeNull();
    expect(schedulePayload(localTime(row.scheduledAtUtc), 'ONLINE', 'javascript:alert(1)', '', 0)).toBeNull();
  });
});

describe('SCRUM-220 InterviewActions', () => {
  let fixture: ComponentFixture<InterviewActions>;
  let c: InterviewActions;
  const session = signal<string | null>('owner-A');
  const create = vi.fn(); const reschedule = vi.fn(); const recordResult = vi.fn(); const clearSession = vi.fn();
  beforeEach(async () => {
    session.set('owner-A'); create.mockReset(); reschedule.mockReset(); recordResult.mockReset(); clearSession.mockReset();
    await TestBed.configureTestingModule({ imports: [InterviewActions], providers: [provideRouter([]),
      { provide: Auth, useValue: { getRecruiterSessionKey: session, clearSession } },
      { provide: RecruiterInterviewsService, useValue: { create, reschedule, recordResult } }] }).compileComponents();
    fixture = TestBed.createComponent(InterviewActions); c = fixture.componentInstance;
  });
  function withApp() { fixture.componentRef.setInput('application', app); fixture.detectChanges(); }
  function withInterview(value = row) { fixture.componentRef.setInput('interview', value); fixture.detectChanges(); }
  function fill() { c.time.set(localTime(row.scheduledAtUtc)); c.meetingLink.set(row.meetingLink!); }
  it('renders create action and sends real application version', () => {
    withApp(); expect(fixture.nativeElement.textContent).toContain('Đặt lịch phỏng vấn');
    create.mockReturnValue(of(row)); const saved = vi.fn(); c.saved.subscribe(saved);
    c.open('create'); fill(); c.submit();
    expect(create).toHaveBeenCalledWith('j1', 'a1', expect.objectContaining({ expectedApplicationVersion: 2 }));
    expect(saved).toHaveBeenCalledWith(row);
  });
  it('cancel does not write', () => { withApp(); c.open('create'); fill(); c.cancel(); c.submit(); expect(create).not.toHaveBeenCalled(); });
  it('invalid form does not write', () => { withApp(); c.open('create'); c.submit(); expect(create).not.toHaveBeenCalled(); expect(c.error()).not.toBe(''); });
  it('prevents duplicate submission while busy', () => {
    withApp(); create.mockReturnValue(new Subject<RecruiterInterview>()); c.open('create'); fill(); c.submit(); c.submit(); expect(create).toHaveBeenCalledTimes(1); expect(c.busy()).toBe(true);
  });
  it('reschedules using interview version and preserves confirmation until response', () => {
    withInterview(); const updated = { ...row, confirmationStatus: 'PENDING' as const, confirmedAtUtc: null, version: 6, scheduleVersion: 4 };
    reschedule.mockReturnValue(of(updated)); const saved = vi.fn(); c.saved.subscribe(saved); c.open('schedule'); c.submit();
    expect(reschedule).toHaveBeenCalledWith('i1', expect.objectContaining({ expectedVersion: 5 })); expect(saved).toHaveBeenCalledWith(updated);
  });
  it('disables result before time and schedule after time or result', () => {
    withInterview(); expect(c.canOpen('result')).toBe(false);
    withInterview({ ...row, hasResult: true }); expect(c.canOpen('schedule')).toBe(false);
    withInterview({ ...row, scheduledAtUtc: '2000-01-01T00:00:00Z' }); expect(c.canOpen('schedule')).toBe(false); expect(c.canOpen('result')).toBe(true);
  });
  it('records result only with a valid note and version', () => {
    withInterview({ ...row, scheduledAtUtc: '2000-01-01T00:00:00Z' }); c.open('result'); c.note.set('  '); c.submit(); expect(recordResult).not.toHaveBeenCalled();
    recordResult.mockReturnValue(of({ ...row, hasResult: true, resultNote: 'QA result' })); c.note.set(' QA result '); c.submit(); expect(recordResult).toHaveBeenCalledWith('i1', { resultNote: 'QA result', expectedVersion: 5 });
  });
  it('409 requires refresh and never reports success', () => {
    withInterview(); reschedule.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 }))); const saved = vi.fn(); c.saved.subscribe(saved); c.open('schedule'); c.submit(); c.submit();
    expect(c.needsRefresh()).toBe(true); expect(reschedule).toHaveBeenCalledTimes(1); expect(saved).not.toHaveBeenCalled(); const refresh = vi.fn(); c.refreshRequested.subscribe(refresh); c.refresh(); expect(refresh).toHaveBeenCalledOnce();
  });
  it('network failure requires checking actual state before retry', () => {
    withApp(); create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 }))); c.open('create'); fill(); c.submit(); expect(c.needsRefresh()).toBe(true); expect(c.busy()).toBe(false);
  });
  it('ignores a late 401 from a previous session', () => {
    withApp(); const pending = new Subject<RecruiterInterview>(); create.mockReturnValue(pending); c.open('create'); fill(); c.submit(); session.set('owner-B'); pending.error(new HttpErrorResponse({ status: 401 })); expect(clearSession).not.toHaveBeenCalled();
  });
  it('ignores a response for another interview', () => {
    withInterview(); reschedule.mockReturnValue(of({ ...row, interviewId: 'other' })); const saved = vi.fn(); c.saved.subscribe(saved); c.open('schedule'); c.submit(); expect(saved).not.toHaveBeenCalled(); expect(c.needsRefresh()).toBe(true);
  });
});
