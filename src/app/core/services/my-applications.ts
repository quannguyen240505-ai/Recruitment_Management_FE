
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

export type ApplicationStatus =
    | 'APPLIED'
    | 'UNDER_REVIEW'
    | 'SHORTLISTED'
    | 'INTERVIEW'
    | 'ACCEPTED'
    | 'REJECTED'
    | 'CANCELLED';

export interface MyApplication {
    applicationId: string;
    jobId: string;
    jobTitle: string;
    companyName: string;
    cvId: string;
    status: ApplicationStatus;
    appliedAtUtc: string;
}

export interface MyApplicationsResponse {
    items: MyApplication[];
    totalCount: number;
    page: number;
    pageSize: number;
}

export interface MyApplicationDetail extends MyApplication {
    coverLetter: string | null;
}

@Injectable({
    providedIn: 'root'
})
export class MyApplicationsService {
    private readonly http = inject(HttpClient);

    private readonly apiUrl =
        `${environment.apiUrl}/candidate/applications`;

    getMyApplications(
        page: number = 1,
        pageSize: number = 10
    ): Observable<MyApplicationsResponse> {
        const params = new HttpParams()
            .set('page', String(page))
            .set('pageSize', String(pageSize));

        return this.http.get<MyApplicationsResponse>(
            this.apiUrl,
            { params }
        );
    }

    getMyApplicationDetail(
        applicationId: string
    ): Observable<MyApplicationDetail> {
        return this.http.get<MyApplicationDetail>(
            `${this.apiUrl}/${encodeURIComponent(applicationId)}`
        );
    }
}
