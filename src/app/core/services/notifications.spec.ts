import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { NotificationsService, notificationTypeLabel } from './notifications';

describe('Notification API contract', () => {
  let api: NotificationsService;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/notifications`;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(NotificationsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses one-based GET pagination without a recipient parameter', () => {
    api.list(2, 10).subscribe(value => expect(value.totalCount).toBe(11));
    const request = http.expectOne(`${url}?page=2&pageSize=10`);
    expect(request.request.method).toBe('GET');
    request.flush({ items: [], page: 2, pageSize: 10, totalCount: 11 });
  });
  it('encodes the identifier as one URL segment', () => {
    api.detail('a/b?c').subscribe();
    const request = http.expectOne(`${url}/a%2Fb%3Fc`);
    expect(request.request.method).toBe('GET');
    request.flush({ notificationId: 'a/b?c' });
  });
  it.each([
    ['APPLICATION_SUBMITTED', 'Ứng tuyển thành công'],
    ['APPLICATION_STATUS_CHANGED', 'Cập nhật trạng thái'],
    ['INTERVIEW_SCHEDULED', 'Lịch phỏng vấn'],
    ['INTERVIEW_RESCHEDULED', 'Thay đổi lịch phỏng vấn'],
    ['UNKNOWN', 'Thông báo'],
  ])('labels %s', (type, label) => expect(notificationTypeLabel(type)).toBe(label));
});
