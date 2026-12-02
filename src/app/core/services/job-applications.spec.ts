import type { JobApplication } from './job-applications';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { environment } from '../../../environments/environment';
import { JobApplicationsService } from './job-applications';

describe('SCRUM-178 JobApplicationsService', () => {
  let service: JobApplicationsService;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/applications`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(JobApplicationsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists only applications returned for current JWT', () => {
    const rows = [{ applicationId:'a', jobId:'j', cvId:'c', status:'APPLIED', appliedAtUtc:'2026-12-01T01:00:00Z' }];
    let result: JobApplication[] = [];
    service.listMine().subscribe(value => result = value);
    const req = http.expectOne(url);
    expect(req.request.method).toBe('GET');
    req.flush(rows);
    expect(result).toEqual(rows);
  });

  it('posts exact jobId and cvId and returns created Application', () => {
    let result: unknown;
    service.apply({jobId:'job-1', cvId:'cv-1'}).subscribe(value => result = value);
    const req = http.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({jobId:'job-1', cvId:'cv-1'});
    const created = { applicationId:'a', jobId:'job-1', cvId:'cv-1', status:'APPLIED', appliedAtUtc:'2026-12-01T01:00:00Z' };
    req.flush(created,{status:201,statusText:'Created'});
    expect(result).toEqual(created);
  });

  it('propagates duplicate 409 for UI handling', () => {
    let status = 0;
    service.apply({jobId:'j',cvId:'c'}).subscribe({error: error => status = error.status});
    http.expectOne(url).flush({detail:'You have already applied for this Job.'},{status:409,statusText:'Conflict'});
    expect(status).toBe(409);
  });
});
