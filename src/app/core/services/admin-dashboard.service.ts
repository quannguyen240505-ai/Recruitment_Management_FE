import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AdminDashboardStatistics } from '../models/admin-dashboard.model';

@Injectable({ providedIn: 'root' })
export class AdminDashboardService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/admin/dashboard/statistics`;

  getStatistics(): Observable<AdminDashboardStatistics> {
    return this.http.get<AdminDashboardStatistics>(this.apiUrl).pipe(
      map(data => {
        const fields: (keyof AdminDashboardStatistics)[] = [
          'totalUsers', 'totalCandidates', 'totalRecruiters',
          'totalCompanies', 'totalJobs', 'totalApplications',
        ];
        if (!data || fields.some(field => !Number.isSafeInteger(data[field]) || data[field] < 0)) {
          throw new Error('Invalid dashboard statistics response');
        }
        return data;
      }),
    );
  }
}
