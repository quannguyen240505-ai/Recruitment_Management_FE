import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface NotificationItem {
  notificationId: string;
  type: string;
  title: string;
  message: string;
  applicationId: string;
  interviewId: string | null;
  createdAtUtc: string;
}
export interface NotificationPage {
  items: NotificationItem[];
  page: number;
  pageSize: number;
  totalCount: number;
}
export function notificationTypeLabel(type: string): string {
  switch (type) {
    case 'APPLICATION_SUBMITTED': return 'Ứng tuyển thành công';
    case 'APPLICATION_STATUS_CHANGED': return 'Cập nhật trạng thái';
    case 'INTERVIEW_SCHEDULED': return 'Lịch phỏng vấn';
    case 'INTERVIEW_RESCHEDULED': return 'Thay đổi lịch phỏng vấn';
    default: return 'Thông báo';
  }
}
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/notifications`;
  list(page = 1, pageSize = 10): Observable<NotificationPage> {
    return this.http.get<NotificationPage>(this.url, {
      params: new HttpParams().set('page', page).set('pageSize', pageSize),
    });
  }
  detail(id: string): Observable<NotificationItem> {
    return this.http.get<NotificationItem>(`${this.url}/${encodeURIComponent(id)}`);
  }
}
