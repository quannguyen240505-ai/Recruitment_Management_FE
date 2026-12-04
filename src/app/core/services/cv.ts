import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CandidateCv } from '../models/cv.models';

@Injectable({ providedIn: 'root' })
export class CvService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/cvs`;

  list(): Observable<CandidateCv[]> {
    return this.http.get<CandidateCv[]>(this.url);
  }

  upload(file: File): Observable<CandidateCv> {
    const data = new FormData();
    data.append('file', file, file.name);
    // Do not set Content-Type manually. Browser sets multipart boundary.
    return this.http.post<CandidateCv>(this.url, data);
  }

  download(cvId: string): Observable<Blob> {
    return this.http.get(`${this.url}/${encodeURIComponent(cvId)}/download`, {
      responseType: 'blob'
    });
  }

  replace(cvId: string, file: File): Observable<CandidateCv> {
    const data = new FormData();
    data.append('file', file, file.name);
    return this.http.put<CandidateCv>(`${this.url}/${encodeURIComponent(cvId)}`, data);
  }

  remove(cvId: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${encodeURIComponent(cvId)}`);
  }
}
