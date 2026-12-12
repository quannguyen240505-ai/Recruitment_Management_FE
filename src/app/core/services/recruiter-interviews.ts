import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface RecruiterInterviewListItem {
  interviewId: string;
  applicationId: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  candidateName: string;
  scheduledAtUtc: string;
  mode: 'ONLINE' | 'OFFLINE';
  confirmationStatus: 'PENDING' | 'CONFIRMED';
  confirmedAtUtc: string | null;
  scheduleVersion: number;
  version: number;
  hasResult: boolean;
}

export interface RecruiterInterview extends RecruiterInterviewListItem {
  meetingLink: string | null;
  location: string | null;
  resultNote: string | null;
  resultRecordedAtUtc: string | null;
}

export interface RecruiterInterviewPage {
  items: RecruiterInterviewListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
}

@Injectable({ providedIn: 'root' })
export class RecruiterInterviewsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/recruiter/interviews`;

  list(page = 1, pageSize = 10): Observable<RecruiterInterviewPage> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return this.http.get<RecruiterInterviewPage>(this.url, { params });
  }

  detail(id: string): Observable<RecruiterInterview> {
    return this.http.get<RecruiterInterview>(`${this.url}/${encodeURIComponent(id)}`);
  }

}
