import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { AdminDashboardService } from './admin-dashboard.service';
import { AdminDashboardStatistics } from '../models/admin-dashboard.model';

describe('AdminDashboardService - SCRUM-75', () => {
  let service: AdminDashboardService;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/admin/dashboard/statistics`;

  const statistics: AdminDashboardStatistics = {
    totalUsers: 10,
    totalCandidates: 5,
    totalRecruiters: 3,
    totalCompanies: 2,
    totalJobs: 15,
    totalApplications: 20,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdminDashboardService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('should GET the exact admin statistics endpoint', () => {
    const next = vi.fn();
    service.getStatistics().subscribe(next);
    const req = http.expectOne(url);
    expect(req.request.method).toBe('GET');
    expect(req.request.body).toBeNull();
    expect(req.request.params.keys()).toHaveLength(0);
    req.flush(statistics);
    expect(next).toHaveBeenCalledExactlyOnceWith(statistics);
  });

  it('should return all six statistics without modifying them', () => {
    let result: AdminDashboardStatistics | undefined;
    service.getStatistics().subscribe(data => result = data);
    http.expectOne(url).flush(statistics);
    expect(result).toEqual(statistics);
    expect(Object.keys(result!)).toHaveLength(6);
  });

  it('should preserve zero values', () => {
    const zero = { totalUsers: 0, totalCandidates: 0, totalRecruiters: 0, totalCompanies: 0, totalJobs: 0, totalApplications: 0 };
    const next = vi.fn();
    service.getStatistics().subscribe(next);
    http.expectOne(url).flush(zero);
    expect(next).toHaveBeenCalledExactlyOnceWith(zero);
  });

  it('should accept large safe integer counts', () => {
    const data = { ...statistics, totalApplications: Number.MAX_SAFE_INTEGER };
    const next = vi.fn();
    service.getStatistics().subscribe(next);
    http.expectOne(url).flush(data);
    expect(next).toHaveBeenCalledExactlyOnceWith(data);
  });

  it('should send a new request for every refresh', () => {
    const next = vi.fn();
    service.getStatistics().subscribe(next);
    http.expectOne(url).flush(statistics);
    const updated = { ...statistics, totalUsers: 11, totalCandidates: 6 };
    service.getStatistics().subscribe(next);
    http.expectOne(url).flush(updated);
    expect(next).toHaveBeenNthCalledWith(1, statistics);
    expect(next).toHaveBeenNthCalledWith(2, updated);
  });

  it.each(Object.keys(statistics) as (keyof AdminDashboardStatistics)[])('should reject missing field %s', field => {
    const invalid: Partial<AdminDashboardStatistics> = { ...statistics };
    delete invalid[field];
    const next = vi.fn();
    const error = vi.fn();
    service.getStatistics().subscribe({ next, error });
    http.expectOne(url).flush(invalid);
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
    expect(error.mock.calls[0][0]).toBeInstanceOf(Error);
    expect(error.mock.calls[0][0].message).toBe('Invalid dashboard statistics response');
  });

  it.each([-1, 1.5, '10', true, false, null, Number.MAX_SAFE_INTEGER + 1])('should reject invalid count %s', value => {
    const next = vi.fn();
    const error = vi.fn();
    service.getStatistics().subscribe({ next, error });
    http.expectOne(url).flush({ ...statistics, totalUsers: value });
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
    expect(error.mock.calls[0][0].message).toBe('Invalid dashboard statistics response');
  });

  it.each([null, {}, [], 'invalid response'])('should reject malformed response %j', body => {
    const next = vi.fn();
    const error = vi.fn();
    service.getStatistics().subscribe({ next, error });
    http.expectOne(url).flush(body, { status: 200, statusText: 'OK' });
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
    expect(error.mock.calls[0][0].message).toBe('Invalid dashboard statistics response');
  });

  it.each([400, 401, 403, 404, 429, 500, 503])('should propagate HTTP %s without fake statistics', status => {
    const next = vi.fn();
    const error = vi.fn();
    service.getStatistics().subscribe({ next, error });
    http.expectOne(url).flush({ detail: 'QA error' }, { status, statusText: 'QA Error' });
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
    const response = error.mock.calls[0][0] as HttpErrorResponse;
    expect(response).toBeInstanceOf(HttpErrorResponse);
    expect(response.status).toBe(status);
  });

  it('should propagate network failure', () => {
    const next = vi.fn();
    const error = vi.fn();
    service.getStatistics().subscribe({ next, error });
    http.expectOne(url).error(new ProgressEvent('error'));
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
    expect(error.mock.calls[0][0].status).toBe(0);
  });

  it('should cancel the request when unsubscribed', () => {
    const next = vi.fn();
    const subscription = service.getStatistics().subscribe(next);
    const req = http.expectOne(url);
    expect(req.cancelled).toBe(false);
    subscription.unsubscribe();
    expect(req.cancelled).toBe(true);
    expect(next).not.toHaveBeenCalled();
  });

  // TEST_METHODS
});
