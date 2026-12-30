import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export type AssignableRole = 'CANDIDATE' | 'RECRUITER';
export type MutableStatus = 'ACTIVE' | 'LOCKED';
export interface AdminUser {
  userId: string; username: string; email: string; fullName: string;
  role: string; accountStatus: string; companyId: string | null; companyName: string | null;
  authVersion: number; createdAtUtc: string; updatedAtUtc: string | null;
}
export interface AdminPage<T> { items: T[]; page: number; pageSize: number; totalCount: number; }
export interface CompanyOption { companyId: string; name: string; }
export interface UserFilters { search: string; role: string; accountStatus: string; }
export function adminRoleLabel(role: string): string {
  return ({ ADMIN: 'Quản trị viên', CANDIDATE: 'Ứng viên', RECRUITER: 'Nhà tuyển dụng' } as Record<string,string>)[role] ?? role;
}
export function adminStatusLabel(status: string): string {
  return ({ ACTIVE: 'Hoạt động', LOCKED: 'Đã khóa', DISABLED: 'Vô hiệu hóa' } as Record<string,string>)[status] ?? status;
}
@Injectable({ providedIn: 'root' })
export class AdminUsersService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/admin`;
  list(filters: UserFilters, page = 1, pageSize = 10): Observable<AdminPage<AdminUser>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (filters.search.trim()) params = params.set('search', filters.search.trim());
    if (filters.role) params = params.set('role', filters.role);
    if (filters.accountStatus) params = params.set('accountStatus', filters.accountStatus);
    return this.http.get<AdminPage<AdminUser>>(`${this.base}/users`, { params });
  }
  detail(id: string): Observable<AdminUser> { return this.http.get<AdminUser>(this.userUrl(id)); }
  roles(): Observable<AssignableRole[]> { return this.http.get<AssignableRole[]>(`${this.base}/assignable-roles`); }
  companies(search = '', page = 1): Observable<AdminPage<CompanyOption>> {
    let params = new HttpParams().set('page', page).set('pageSize', 20);
    if (search.trim()) params = params.set('search', search.trim());
    // Contract of SCRUM-228 PR #32; this catalog is unavailable until the team integrates it.
    return this.http.get<AdminPage<CompanyOption>>(`${this.base}/companies`, { params });
  }
  changeStatus(id: string, accountStatus: MutableStatus, expectedAuthVersion: number): Observable<AdminUser> {
    return this.http.patch<AdminUser>(`${this.userUrl(id)}/status`, { accountStatus, expectedAuthVersion });
  }
  changeRole(id: string, role: AssignableRole, companyId: string | null, expectedAuthVersion: number): Observable<AdminUser> {
    return this.http.patch<AdminUser>(`${this.userUrl(id)}/role`, { role, companyId, expectedAuthVersion });
  }
  private userUrl(id: string): string { return `${this.base}/users/${encodeURIComponent(id)}`; }
}
