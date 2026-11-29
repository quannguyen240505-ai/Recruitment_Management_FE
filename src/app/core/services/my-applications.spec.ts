
import {
    HttpErrorResponse,
    provideHttpClient
} from '@angular/common/http';

import {
    HttpTestingController,
    provideHttpClientTesting
} from '@angular/common/http/testing';

import { TestBed } from '@angular/core/testing';

import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it
} from 'vitest';

import { environment } from '../../../environments/environment';

import {
    MyApplication,
    MyApplicationDetail,
    MyApplicationsResponse,
    MyApplicationsService
} from './my-applications';

describe('SCRUM-182: MyApplicationsService', () => {
    let service: MyApplicationsService;
    let http: HttpTestingController;

    const apiUrl =
        `${environment.apiUrl}/candidate/applications`;

    const mockApplication: MyApplication = {
        applicationId: 'APP-001',
        jobId: 'JOB-001',
        jobTitle: 'Frontend Developer',
        companyName: 'ABC Company',
        cvId: 'CV-001',
        status: 'APPLIED',
        appliedAtUtc: '2026-11-20T08:00:00Z'
    };

    const mockList: MyApplicationsResponse = {
        items: [mockApplication],
        totalCount: 1,
        page: 1,
        pageSize: 10
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideHttpClientTesting()
            ]
        });

        service = TestBed.inject(MyApplicationsService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        http.verify();
    });

    // TEST 1: Lấy danh sách mặc định
    it('should GET applications with default pagination', () => {
        let result: MyApplicationsResponse | undefined;

        service.getMyApplications().subscribe(response => {
            result = response;
        });

        const req = http.expectOne(
            request =>
                request.method === 'GET' &&
                request.url === apiUrl
        );

        expect(req.request.params.get('page')).toBe('1');
        expect(req.request.params.get('pageSize')).toBe('10');

        req.flush(mockList);

        expect(result).toEqual(mockList);
        expect(result?.items.length).toBe(1);
    });

    // TEST 2: Phân trang
    it('should send custom page and pageSize', () => {
        service.getMyApplications(2, 5).subscribe();

        const req = http.expectOne(request =>
            request.method === 'GET' &&
            request.url === apiUrl
        );

        expect(req.request.method).toBe('GET');
        expect(req.request.params.get('page')).toBe('2');
        expect(req.request.params.get('pageSize')).toBe('5');

        req.flush({
            items: [],
            totalCount: 6,
            page: 2,
            pageSize: 5
        });
    });

    // TEST 3: Chưa có hồ sơ
    it('should handle empty applications list', () => {
        let result: MyApplicationsResponse | undefined;

        service.getMyApplications().subscribe(response => {
            result = response;
        });

        const req = http.expectOne(request =>
            request.method === 'GET' &&
            request.url === apiUrl
        );

        req.flush({
            items: [],
            totalCount: 0,
            page: 1,
            pageSize: 10
        });

        expect(result?.items).toEqual([]);
        expect(result?.totalCount).toBe(0);
    });

    // TEST 4: Xem chi tiết hồ sơ
    it('should GET application detail by ID', () => {
        const mockDetail: MyApplicationDetail = {
            ...mockApplication,
            coverLetter: 'Tôi muốn ứng tuyển vị trí này.'
        };

        let result: MyApplicationDetail | undefined;

        service
            .getMyApplicationDetail('APP-001')
            .subscribe(response => {
                result = response;
            });

        const req = http.expectOne(`${apiUrl}/APP-001`);

        expect(req.request.method).toBe('GET');

        req.flush(mockDetail);

        expect(result).toEqual(mockDetail);
        expect(result?.coverLetter).toBe(
            'Tôi muốn ứng tuyển vị trí này.'
        );
    });

    // TEST 5: Mã hồ sơ có ký tự đặc biệt
    it('should encode application ID in detail URL', () => {
        const id = 'APP/001';

        service.getMyApplicationDetail(id).subscribe();

        const req = http.expectOne(
            `${apiUrl}/${encodeURIComponent(id)}`
        );

        expect(req.request.method).toBe('GET');

        req.flush({
            ...mockApplication,
            applicationId: id,
            coverLetter: null
        });
    });

    // TEST 6: Chưa đăng nhập
    it('should propagate HTTP 401', () => {
        let status = 0;

        service.getMyApplications().subscribe({
            error: (error: HttpErrorResponse) => {
                status = error.status;
            }
        });

        const req = http.expectOne(request =>
            request.method === 'GET' &&
            request.url === apiUrl
        );

        req.flush(
            { message: 'Unauthorized' },
            {
                status: 401,
                statusText: 'Unauthorized'
            }
        );

        expect(status).toBe(401);
    });

    // TEST 7: Không có quyền Candidate
    it('should propagate HTTP 403', () => {
        let status = 0;

        service.getMyApplications().subscribe({
            error: (error: HttpErrorResponse) => {
                status = error.status;
            }
        });

        const req = http.expectOne(request =>
            request.method === 'GET' &&
            request.url === apiUrl
        );

        req.flush(
            { message: 'Forbidden' },
            {
                status: 403,
                statusText: 'Forbidden'
            }
        );

        expect(status).toBe(403);
    });

    // TEST 8: Không tìm thấy hồ sơ
    it('should propagate HTTP 404 for missing detail', () => {
        let status = 0;

        service.getMyApplicationDetail('INVALID').subscribe({
            error: (error: HttpErrorResponse) => {
                status = error.status;
            }
        });

        const req = http.expectOne(`${apiUrl}/INVALID`);

        req.flush(
            { message: 'Not Found' },
            {
                status: 404,
                statusText: 'Not Found'
            }
        );

        expect(status).toBe(404);
    });

    // TEST 9: Lỗi Backend
    it('should propagate HTTP 500', () => {
        let status = 0;

        service.getMyApplications().subscribe({
            error: (error: HttpErrorResponse) => {
                status = error.status;
            }
        });

        const req = http.expectOne(request =>
            request.method === 'GET' &&
            request.url === apiUrl
        );

        req.flush(
            { message: 'Internal Server Error' },
            {
                status: 500,
                statusText: 'Internal Server Error'
            }
        );

        expect(status).toBe(500);
    });
});
