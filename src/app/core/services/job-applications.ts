import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** SCRUM-178 - JSON contract of SCRUM-177 (camelCase ASP.NET responses). */
export interface JobApplication {
  applicationId: string;
  jobId: string;
  cvId: string | null;
  status: string;
  appliedAtUtc: string;
}

export interface ApplyJobRequest {
  jobId: string;
  cvId: string;
}

@Injectable({ providedIn: 'root' })
export class JobApplicationsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/applications`;

  listMine(): Observable<JobApplication[]> {
    return this.http.get<JobApplication[]>(this.url);
  }

  apply(request: ApplyJobRequest): Observable<JobApplication> {
    return this.http.post<JobApplication>(this.url, request);
  }
}
