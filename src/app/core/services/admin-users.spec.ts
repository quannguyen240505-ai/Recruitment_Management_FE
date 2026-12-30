import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { AdminUsersService } from './admin-users';

describe('SCRUM-244 Admin API contract', () => {
  const base = `${environment.apiUrl}/admin`;
  let api: AdminUsersService; let http: HttpTestingController;
  beforeEach(() => { TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }); api = TestBed.inject(AdminUsersService); http = TestBed.inject(HttpTestingController); });
  afterEach(() => http.verify());
  it('lists with search and both filters', () => {
    api.list({ search: '  An  ', role: 'CANDIDATE', accountStatus: 'LOCKED' }, 2, 10).subscribe();
    const r = http.expectOne(req => req.url === `${base}/users`);
    expect(r.request.method).toBe('GET'); expect(r.request.params.get('search')).toBe('An'); expect(r.request.params.get('role')).toBe('CANDIDATE'); expect(r.request.params.get('accountStatus')).toBe('LOCKED'); expect(r.request.params.get('page')).toBe('2'); r.flush({ items: [] });
  });
  it('omits empty filters', () => { api.list({ search: ' ', role: '', accountStatus: '' }).subscribe(); http.expectOne(`${base}/users?page=1&pageSize=10`).flush({ items: [] }); });
  it('encodes detail identifier', () => { api.detail('a/b').subscribe(); http.expectOne(`${base}/users/a%2Fb`).flush({}); });
  it('loads only assignable roles', () => { api.roles().subscribe(); http.expectOne(`${base}/assignable-roles`).flush(['CANDIDATE','RECRUITER']); });
  it('queries real company catalog with pagination', () => { api.companies('IT', 2).subscribe(); const r = http.expectOne(`${base}/companies?page=2&pageSize=20&search=IT`); expect(r.request.method).toBe('GET'); r.flush({ items: [] }); });
  it('patches status with expected version', () => { api.changeStatus('u1','LOCKED',7).subscribe(); const r = http.expectOne(`${base}/users/u1/status`); expect(r.request.method).toBe('PATCH'); expect(r.request.body).toEqual({ accountStatus:'LOCKED',expectedAuthVersion:7 }); r.flush({}); });
  it('patches role with company and expected version', () => { api.changeRole('u1','RECRUITER','co1',8).subscribe(); const r = http.expectOne(`${base}/users/u1/role`); expect(r.request.method).toBe('PATCH'); expect(r.request.body).toEqual({ role:'RECRUITER',companyId:'co1',expectedAuthVersion:8 }); r.flush({}); });
});
