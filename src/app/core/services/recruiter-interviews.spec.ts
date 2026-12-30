import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { Auth } from './auth';
import { RecruiterInterviewsService } from './recruiter-interviews';

describe('SCRUM-226 RecruiterInterviewsService', () => {
  let api: RecruiterInterviewsService;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/recruiter/interviews`;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(RecruiterInterviewsService);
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
  it('changes recruiter session identity on credential renewal and clears it on logout', () => {
    const auth = TestBed.inject(Auth);
    const oldUser = localStorage.getItem('auth_user');
    const oldToken = localStorage.getItem('access_token');
    try {
      localStorage.setItem('auth_user', JSON.stringify({ userId: 'r1', role: 'RECRUITER' }));
      auth.setAccessToken('qa-token');
      const first = auth.getRecruiterSessionKey();
      expect(first).not.toBeNull();
      auth.setAccessToken('qa-token');
      expect(auth.getRecruiterSessionKey()).not.toBe(first);
      auth.clearSession();
      expect(auth.getRecruiterSessionKey()).toBeNull();
    } finally {
      if (oldUser === null) localStorage.removeItem('auth_user'); else localStorage.setItem('auth_user', oldUser);
      if (oldToken === null) localStorage.removeItem('access_token'); else localStorage.setItem('access_token', oldToken);
    }
  });
});
