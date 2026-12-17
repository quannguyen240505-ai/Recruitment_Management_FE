import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { AdminCompanies } from './admin-companies';

describe('AdminCompanies API', () => {
  const url = environment.apiUrl + '/admin/companies';
  const company = {
    companyId: 'company #1', name: 'Company', website: 'https://example.test',
    address: 'Quy Nhon', description: 'Description',
  };
  let api: AdminCompanies;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(AdminCompanies);
  });

  afterEach(() => http.verify());

  it('sends trimmed search and one-based server pagination', () => {
    const response = { items: [company], page: 2, pageSize: 25, totalCount: 26 };
    let received: unknown;
    api.list(' A&B ', 2, 25).subscribe(result => received = result);
    const call = http.expectOne(req => req.url === url && req.method === 'GET');
    const request = call.request;
    expect(request.params.keys().sort()).toEqual(['page', 'pageSize', 'search']);
    expect(request.params.get('search')).toBe('A&B');
    expect(request.params.get('page')).toBe('2');
    expect(request.params.get('pageSize')).toBe('25');
    call.flush(response);
    expect(received).toEqual(response);
  });

  it('reads Company detail using an encoded opaque ID', () => {
    let received: unknown;
    api.detail(company.companyId).subscribe(result => received = result);
    const request = http.expectOne({ method: 'GET', url: url + '/company%20%231' });
    request.flush(company);
    expect(received).toEqual(company);
  });

  it('sends exactly the four mutable fields in PUT', () => {
    api.update(company.companyId, company).subscribe();
    const request = http.expectOne({ method: 'PUT', url: url + '/company%20%231' });
    expect(request.request.body).toEqual({
      name: company.name, website: company.website, address: company.address, description: company.description,
    });
    request.flush(company);
  });
});
