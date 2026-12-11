import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface CandidateInterview {
  interviewId: string;
  applicationId: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  scheduledAtUtc: string;
  mode: 'ONLINE' | 'OFFLINE';
  meetingLink: string | null;
  location: string | null;
  confirmationStatus: 'PENDING' | 'CONFIRMED';
  confirmedAtUtc: string | null;
  scheduleVersion: number;
  hasResult: boolean;
}

export interface CandidateInterviewPage {
  items: CandidateInterview[];
  page: number;
  pageSize: number;
  totalCount: number;
}

@Injectable({ providedIn: 'root' })
export class CandidateInterviewsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/candidate/interviews`;

  list(page = 1, pageSize = 10): Observable<CandidateInterviewPage> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return this.http.get<CandidateInterviewPage>(this.url, { params });
  }

  detail(id: string): Observable<CandidateInterview> {
    return this.http.get<CandidateInterview>(`${this.url}/${encodeURIComponent(id)}`);
  }

  confirm(id: string, expectedScheduleVersion: number): Observable<CandidateInterview> {
    return this.http.patch<CandidateInterview>(`${this.url}/${encodeURIComponent(id)}/confirm`,
      { expectedScheduleVersion });
  }
}
