import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { CandidateInterviewsService } from './candidate-interviews';

describe('SCRUM-223 CandidateInterviewsService', () => {
  let api: CandidateInterviewsService;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/candidate/interviews`;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(CandidateInterviewsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses one-based pagination', () => {
    api.list(2, 10).subscribe();
    const req = http.expectOne(r => r.url === url);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('pageSize')).toBe('10');
    req.flush({ items: [], page: 2, pageSize: 10, totalCount: 0 });
  });
  it('encodes the detail identifier', () => {
    api.detail('a/b').subscribe();
    const req = http.expectOne(`${url}/a%2Fb`);
    expect(req.request.method).toBe('GET');
    req.flush({});
  });
  it('sends only the expected schedule version', () => {
    api.confirm('i1', 7).subscribe();
    const req = http.expectOne(`${url}/i1/confirm`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ expectedScheduleVersion: 7 });
    req.flush({});
  });
});
