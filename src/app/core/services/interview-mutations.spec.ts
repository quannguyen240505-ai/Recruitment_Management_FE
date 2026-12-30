import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { RecruiterInterviewsService, InterviewSchedulePayload } from './recruiter-interviews';

describe('SCRUM-220 interview mutation API', () => {
  let api: RecruiterInterviewsService; let http: HttpTestingController;
  const schedule: InterviewSchedulePayload = { scheduledAtUtc: '2099-06-15T02:00:00Z', mode: 'ONLINE', meetingLink: 'https://meet.example.test/qa', location: null };
  beforeEach(() => { TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }); api = TestBed.inject(RecruiterInterviewsService); http = TestBed.inject(HttpTestingController); });
  afterEach(() => http.verify());
  it('POST create with encoded ids and application version', () => {
    const body = { ...schedule, expectedApplicationVersion: 2 }; api.create('job 1', 'app/2', body).subscribe();
    const req = http.expectOne(`${environment.apiUrl}/recruiter/jobs/job%201/applications/app%2F2/interview`); expect(req.request.method).toBe('POST'); expect(req.request.body).toEqual(body); req.flush({});
  });
  it('PATCH schedule with interview version', () => {
    const body = { ...schedule, expectedVersion: 5 }; api.reschedule('int/1', body).subscribe();
    const req = http.expectOne(`${environment.apiUrl}/recruiter/interviews/int%2F1/schedule`); expect(req.request.method).toBe('PATCH'); expect(req.request.body).toEqual(body); req.flush({});
  });
  it('PATCH result with note and version', () => {
    const body = { resultNote: 'QA result', expectedVersion: 5 }; api.recordResult('int/1', body).subscribe();
    const req = http.expectOne(`${environment.apiUrl}/recruiter/interviews/int%2F1/result`); expect(req.request.method).toBe('PATCH'); expect(req.request.body).toEqual(body); req.flush({});
  });
});
