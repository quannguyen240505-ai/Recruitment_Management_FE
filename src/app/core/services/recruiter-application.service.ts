
import {
    HttpClient,
    HttpParams,
    HttpResponse
} from '@angular/common/http';

import {
    inject,
    Injectable
} from '@angular/core';

import { Observable } from 'rxjs';

import {
    environment
} from '../../../environments/environment';

import {
    RecruiterApplicationFilters,
    RecruiterApplicationsResponse,
    RecruiterApplicationDetailResponse,
    UpdateApplicationStatusRequest,
    UpdateApplicationStatusResponse
} from '../models/recruiter-application.model';

@Injectable({
    providedIn: 'root'
})
export class RecruiterApplicationService {

    private readonly http = inject(HttpClient);

    private readonly apiUrl =
        `${environment.apiUrl}/recruiter/jobs`;

    getApplications(
        jobId: string,
        filters: RecruiterApplicationFilters = {}
    ): Observable<RecruiterApplicationsResponse> {

        let params = new HttpParams()
            .set('page', String(filters.page ?? 1))
            .set('pageSize', String(filters.pageSize ?? 10));

        if (filters.search?.trim()) {
            params = params.set(
                'search',
                filters.search.trim()
            );
        }

        if (filters.status) {
            params = params.set(
                'status',
                filters.status
            );
        }

        return this.http.get<RecruiterApplicationsResponse>(
            `${this.apiUrl}/${encodeURIComponent(jobId)}/applications`,
            { params }
        );
    }

    getApplicationDetail(
        jobId: string,
        applicationId: string
    ): Observable<RecruiterApplicationDetailResponse> {

        return this.http.get<RecruiterApplicationDetailResponse>(
            `${this.apiUrl}/${encodeURIComponent(jobId)}/applications/${encodeURIComponent(applicationId)}`
        );
    }

    // SCRUM-32 - Update application status.
    updateApplicationStatus(
        jobId: string,
        applicationId: string,
        request: UpdateApplicationStatusRequest
    ): Observable<UpdateApplicationStatusResponse> {
        return this.http.patch<UpdateApplicationStatusResponse>(
            `${this.apiUrl}/${encodeURIComponent(jobId)}/applications/${encodeURIComponent(applicationId)}/status`,
            request
        );
    }

    // SCRUM-186 - Secure Submitted CV Download
    downloadSubmittedCv(
        jobId: string,
        applicationId: string
    ): Observable<HttpResponse<Blob>> {

        return this.http.get(
            `${this.apiUrl}/${encodeURIComponent(jobId)}/applications/${encodeURIComponent(applicationId)}/cv/download`,
            {
                responseType: 'blob',
                observe: 'response'
            }
        );
    }
}
