import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface CompanyUpdate {
  name: string;
  website: string | null;
  address: string | null;
  description: string | null;
}

export interface AdminCompany extends CompanyUpdate {
  companyId: string;
}

export interface CompanyPage {
  items: AdminCompany[];
  page: number;
  pageSize: number;
  totalCount: number;
}

@Injectable({ providedIn: 'root' })
export class AdminCompanies {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/admin/companies`;

  list(search: string, page: number, pageSize: number) {
    const params = new HttpParams().set('search', search.trim()).set('page', page).set('pageSize', pageSize);
    return this.http.get<CompanyPage>(this.url, { params });
  }

  detail(companyId: string) {
    return this.http.get<AdminCompany>(this.companyUrl(companyId));
  }

  update(companyId: string, { name, website, address, description }: CompanyUpdate) {
    return this.http.put<AdminCompany>(this.companyUrl(companyId), { name, website, address, description });
  }

  private companyUrl(companyId: string): string {
    return `${this.url}/${encodeURIComponent(companyId)}`;
  }
}
