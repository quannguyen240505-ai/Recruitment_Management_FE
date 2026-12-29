import { HttpClient, HttpParams } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { Observable } from "rxjs";
import { environment } from "../../../environments/environment";
import {
  AdminJobFilters,
  AdminJobsResponse,
  AdminJobDetail,
  AdminCloseJobRequest,
  AdminCloseJobResponse
} from "../models/admin-job.model";

@Injectable({ providedIn: "root" })
export class AdminJobService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/admin/jobs`;

  getJobs(filters: AdminJobFilters = {}): Observable<AdminJobsResponse> {
    let params = new HttpParams()
      .set("page", String(filters.page ?? 1))
      .set("pageSize", String(filters.pageSize ?? 10));

    if (filters.search?.trim()) {
      params = params.set("search", filters.search.trim());
    }

    if (filters.status) {
      params = params.set("status", filters.status);
    }

    return this.http.get<AdminJobsResponse>(this.apiUrl, { params });
  }

  getJobDetail(jobId: string): Observable<AdminJobDetail> {
    return this.http.get<AdminJobDetail>(`${this.apiUrl}/${encodeURIComponent(jobId)}`);
  }

  closeJob(jobId: string, request: AdminCloseJobRequest): Observable<AdminCloseJobResponse> {
    return this.http.patch<AdminCloseJobResponse>(`${this.apiUrl}/${encodeURIComponent(jobId)}/close`, request);
  }
}
