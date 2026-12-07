import { provideHttpClient } from '@angular/common/http';
import {
    HttpTestingController,
    provideHttpClientTesting
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../environments/environment';
import { Auth } from './auth';

describe('Auth', () => {
    let auth: Auth;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        localStorage.clear();

        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideHttpClientTesting()
            ]
        });

        auth = TestBed.inject(Auth);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        httpMock.verify();
        localStorage.clear();
    });

    // TEST 1: Lưu JWT
    it('should store access token', () => {
        auth.setAccessToken('test-token');

        expect(auth.getAccessToken()).toBe('test-token');
        expect(auth.isAuthenticated()).toBe(true);
    });

    // TEST 2: Logout
    it('should remove access token when logout', () => {
        auth.setAccessToken('test-token');
        auth.logout();

        expect(auth.getAccessToken()).toBeNull();
        expect(auth.isAuthenticated()).toBe(false);
    });

    // TEST 3: Chưa đăng nhập
    it('should report unauthenticated when token does not exist', () => {
        expect(auth.hasAccessToken()).toBe(false);
        expect(auth.isAuthenticated()).toBe(false);
    });

    // TEST 4: Login thường thành công
    it('should login successfully and store JWT and user information', () => {
        const loginRequest = {
            username: 'thien_test_02',
            password: 'Thien@123'
        };

        const mockResponse = {
            accessToken: 'jwt-from-backend',
            tokenType: 'Bearer',
            expiresAtUtc: '2026-11-09T10:00:00Z',
            userId: 'user-123',
            username: 'thien_test_02',
            role: 'CANDIDATE'
        };

        let result: typeof mockResponse | undefined;

        auth.login(loginRequest).subscribe(response => {
            result = response;
        });

        const request = httpMock.expectOne(
            `${environment.apiUrl}/auth/login`
        );

        expect(request.request.method).toBe('POST');
        expect(request.request.body).toEqual(loginRequest);

        request.flush(mockResponse);

        expect(result).toEqual(mockResponse);
        expect(auth.getAccessToken()).toBe('jwt-from-backend');
        expect(auth.isAuthenticated()).toBe(true);
        expect(
            JSON.parse(localStorage.getItem('auth_user')!)
        ).toEqual({
            userId: 'user-123',
            username: 'thien_test_02',
            role: 'CANDIDATE'
        });
    });

    // TEST 5: Login thường thất bại
    it('should not store JWT when login fails with 401', () => {
        let errorStatus = 0;

        auth.login({
            username: 'wrong-user',
            password: 'wrong-password'
        }).subscribe({
            error: error => {
                errorStatus = error.status;
            }
        });

        const request = httpMock.expectOne(
            `${environment.apiUrl}/auth/login`
        );

        expect(request.request.method).toBe('POST');

        request.flush(
            { message: 'Invalid credentials' },
            { status: 401, statusText: 'Unauthorized' }
        );

        expect(errorStatus).toBe(401);
        expect(auth.getAccessToken()).toBeNull();
        expect(localStorage.getItem('auth_user')).toBeNull();
        expect(auth.isAuthenticated()).toBe(false);
    });

    // TEST 6: Google Login thành công
    it('should send Google ID Token and store JWT and user information', () => {
        const mockResponse = {
            accessToken: 'google-jwt-from-backend',
            tokenType: 'Bearer',
            expiresAtUtc: '2026-11-09T10:00:00Z',
            userId: 'google-user-123',
            username: 'google-user',
            role: 'CANDIDATE'
        };

        let result: typeof mockResponse | undefined;

        auth.googleLogin('google-id-token').subscribe(response => {
            result = response;
        });

        const request = httpMock.expectOne(
            `${environment.apiUrl}/auth/google-login`
        );

        expect(request.request.method).toBe('POST');
        expect(request.request.body).toEqual({ idToken: 'google-id-token' });

        request.flush(mockResponse);

        expect(result).toEqual(mockResponse);
        expect(auth.getAccessToken()).toBe('google-jwt-from-backend');
        expect(auth.isAuthenticated()).toBe(true);
        expect(
            JSON.parse(localStorage.getItem('auth_user')!)
        ).toEqual({
            userId: 'google-user-123',
            username: 'google-user',
            role: 'CANDIDATE'
        });
    });

    // TEST 7: Google Login thất bại
    it('should not store JWT when Google Login fails', () => {
        let errorStatus = 0;

        auth.googleLogin('invalid-token').subscribe({
            error: error => {
                errorStatus = error.status;
            }
        });

        const request = httpMock.expectOne(
            `${environment.apiUrl}/auth/google-login`
        );

        request.flush(
            { message: 'Google account conflict' },
            { status: 409, statusText: 'Conflict' }
        );

        expect(errorStatus).toBe(409);
        expect(auth.getAccessToken()).toBeNull();
        expect(localStorage.getItem('auth_user')).toBeNull();
        expect(auth.isAuthenticated()).toBe(false);
    });

    // TEST 8: Register thành công - HTTP 201
    it('should register successfully without storing JWT', () => {
        const registerRequest = {
            fullName: 'Candidate Test',
            username: 'candidate_test_119',
            email: 'candidate119@example.com',
            phoneNumber: '0912345678',
            password: 'Test@12345',
            confirmPassword: 'Test@12345'
        };

        const mockResponse = {
            userId: 'user-119',
            username: 'candidate_test_119',
            email: 'candidate119@example.com',
            fullName: 'Candidate Test',
            role: 'CANDIDATE'
        };

        let result: typeof mockResponse | undefined;

        auth.register(registerRequest).subscribe(response => {
            result = response;
        });

        const request = httpMock.expectOne(
            `${environment.apiUrl}/auth/register`
        );

        expect(request.request.method).toBe('POST');
        expect(request.request.body).toEqual(registerRequest);

        request.flush(mockResponse, {
            status: 201,
            statusText: 'Created'
        });

        expect(result).toEqual(mockResponse);
        expect(auth.getAccessToken()).toBeNull();
        expect(localStorage.getItem('auth_user')).toBeNull();
        expect(auth.isAuthenticated()).toBe(false);
    });

    // TEST 9-10: Register trả lỗi HTTP 400 hoặc 409
    it.each([
        [400, 'Bad Request'],
        [409, 'Conflict']
    ])(
        'should handle Register HTTP error %i',
        (status, statusText) => {
            const registerRequest = {
                fullName: 'Candidate Test',
                username: 'candidate_test_119',
                email: 'candidate119@example.com',
                phoneNumber: '0912345678',
                password: 'Test@12345',
                confirmPassword: 'Test@12345'
            };

            let receivedStatus: number | null = null;

            auth.register(registerRequest).subscribe({
                error: error => {
                    receivedStatus = error.status;
                }
            });

            const request = httpMock.expectOne(
                `${environment.apiUrl}/auth/register`
            );

            expect(request.request.method).toBe('POST');

            request.flush(
                { title: 'Registration failed' },
                { status, statusText }
            );

            expect(receivedStatus).toBe(status);
            expect(auth.getAccessToken()).toBeNull();
            expect(localStorage.getItem('auth_user')).toBeNull();
            expect(auth.isAuthenticated()).toBe(false);
        }
    );

    // TEST 11: Change Password thành công - HTTP 204
    it('should send PUT change-password request and handle 204', () => {
        const payload = {
            currentPassword: 'OldPass1!',
            newPassword: 'NewPass2!',
            confirmPassword: 'NewPass2!'
        };

        let succeeded = false;

        auth.changePassword(payload).subscribe({
            next: () => {
                succeeded = true;
            }
        });

        const request = httpMock.expectOne(
            `${environment.apiUrl}/auth/change-password`
        );

        expect(request.request.method).toBe('PUT');
        expect(request.request.body).toEqual(payload);

        request.flush(null, {
            status: 204,
            statusText: 'No Content'
        });

        expect(succeeded).toBe(true);
    });

    // TEST 12-14: Change Password lỗi - HTTP 400 / 401 / 409
    it.each([
        [400, 'Bad Request'],
        [401, 'Unauthorized'],
        [409, 'Conflict']
    ])(
        'should propagate Change Password HTTP error %i',
        (status, statusText) => {
            const payload = {
                currentPassword: 'OldPass1!',
                newPassword: 'NewPass2!',
                confirmPassword: 'NewPass2!'
            };

            let receivedStatus = 0;

            auth.changePassword(payload).subscribe({
                error: error => {
                    receivedStatus = error.status;
                }
            });

            const request = httpMock.expectOne(
                `${environment.apiUrl}/auth/change-password`
            );

            expect(request.request.method).toBe('PUT');
            expect(request.request.body).toEqual(payload);

            request.flush(
                { title: 'Change password failed' },
                { status, statusText }
            );

            expect(receivedStatus).toBe(status);
        }
    );

    it('displays the saved full name after Google login without replacing the internal username', () => {
        auth.googleLogin('verified-google-token').subscribe();
        httpMock.expectOne(`${environment.apiUrl}/auth/google-login`).flush({
            userId: 'google-qa-user',
            username: 'google_generated',
            fullName: 'Candidate QA',
            role: 'CANDIDATE',
            accessToken: 'qa-session'
        });

        expect(auth.getDisplayName()).toBe('Candidate QA');
        expect(JSON.parse(localStorage.getItem('auth_user')!).username).toBe('google_generated');
    });

    it('SCRUM-153: should preserve local UserId and Role on Google Login', () => {
        const existingAccount = {
            accessToken: 'jwt-existing-local',
            tokenType: 'Bearer',
            expiresAtUtc: '2026-11-16T13:00:00Z',
            userId: 'local-user-001',
            username: 'existing-recruiter',
            role: 'RECRUITER'
        };

        auth.googleLogin('verified-google-token').subscribe();

        const request = httpMock.expectOne(
            `${environment.apiUrl}/auth/google-login`
        );

        expect(request.request.method).toBe('POST');
        expect(request.request.body).toEqual({
            idToken: 'verified-google-token'
        });

        request.flush(existingAccount);

        expect(auth.getAccessToken())
            .toBe('jwt-existing-local');

        expect(
            JSON.parse(localStorage.getItem('auth_user')!)
        ).toEqual({
            userId: 'local-user-001',
            username: 'existing-recruiter',
            role: 'RECRUITER'
        });

        expect(auth.isAuthenticated()).toBe(true);
    });

    it('SCRUM-154: reads the current role from session', () => {
        localStorage.setItem(
            'auth_user',
            JSON.stringify({
                userId: 'user-001',
                username: 'recruiter-test',
                role: 'RECRUITER'
            })
        );

        expect(auth.getCurrentRole()).toBe('RECRUITER');
    });

    it('SCRUM-154: handles invalid session data', () => {
        localStorage.setItem('auth_user', 'invalid-json');

        expect(auth.getCurrentRole()).toBeNull();
    });

    it('should POST forgot-password payload and handle HTTP 202', () => {
        const payload = { email: 'candidate@example.com' };
        const body = { message: 'Accepted' };
        let result: unknown;
        auth.forgotPassword(payload).subscribe(response => result = response);
        const req = httpMock.expectOne(`${environment.apiUrl}/auth/forgot-password`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual(payload);
        req.flush(body, { status: 202, statusText: 'Accepted' });
        expect(result).toEqual(body);
    });

    it('should POST reset-password payload and clear session after HTTP 204', () => {
        auth.setAccessToken('old-token');
        localStorage.setItem('auth_user', JSON.stringify({ role: 'CANDIDATE' }));
        const payload = { token: 'A'.repeat(43), newPassword: 'NewPass2!', confirmPassword: 'NewPass2!' };
        let completed = false;
        auth.resetPassword(payload).subscribe(() => completed = true);
        const req = httpMock.expectOne(`${environment.apiUrl}/auth/reset-password`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual(payload);
        expect(auth.getAccessToken()).toBe('old-token');
        req.flush(null, { status: 204, statusText: 'No Content' });
        expect(completed).toBe(true);
        expect(auth.getAccessToken()).toBeNull();
        expect(localStorage.getItem('auth_user')).toBeNull();
        expect(auth.isAuthenticated()).toBe(false);
    });

    it('should propagate HTTP 429 from forgot-password', () => {
        let status = 0;
        auth.forgotPassword({ email: 'candidate@example.com' }).subscribe({ error: err => status = err.status });
        const req = httpMock.expectOne(`${environment.apiUrl}/auth/forgot-password`);
        req.flush(null, { status: 429, statusText: 'Too Many Requests' });
        expect(status).toBe(429);
    });

    it('should preserve session when reset-password returns HTTP 400', () => {
        auth.setAccessToken('old-token');
        let status = 0;
        auth.resetPassword({ token: 'A'.repeat(43), newPassword: 'NewPass2!', confirmPassword: 'NewPass2!' })
            .subscribe({ error: err => status = err.status });
        const req = httpMock.expectOne(`${environment.apiUrl}/auth/reset-password`);
        req.flush(null, { status: 400, statusText: 'Bad Request' });
        expect(status).toBe(400);
        expect(auth.getAccessToken()).toBe('old-token');
        expect(auth.isAuthenticated()).toBe(true);
    });

    it('syncs candidate identity without replacing JWT or role', () => {
        auth.setAccessToken('existing-token');
        localStorage.setItem('auth_user', JSON.stringify({ userId: 'u1', username: 'candidate', role: 'CANDIDATE' }));
        auth.updateProfileIdentity('New name', '0901234567');
        expect(auth.getDisplayName()).toBe('New name');
        expect(JSON.parse(localStorage.getItem('auth_user')!)).toEqual({ userId: 'u1', username: 'candidate', role: 'CANDIDATE', fullName: 'New name', phone: '0901234567' });
        expect(auth.getAccessToken()).toBe('existing-token');
        auth.clearSession(); expect(auth.getDisplayName()).toBe('');
    });
    it('does not update identity without a valid candidate session', () => {
        auth.updateProfileIdentity('New name', null);
        expect(localStorage.getItem('auth_user')).toBeNull();
        auth.setAccessToken('recruiter-token');
        const user = { userId: 'r1', username: 'recruiter', role: 'RECRUITER' };
        localStorage.setItem('auth_user', JSON.stringify(user));
        auth.updateProfileIdentity('New name', null);
        expect(JSON.parse(localStorage.getItem('auth_user')!)).toEqual(user);
    });

    it('updates the presentation role on credential changes and logout', () => {
        expect(auth.currentRole()).toBeNull();
        localStorage.setItem('auth_user', JSON.stringify({ role: 'CANDIDATE' }));
        auth.setAccessToken('candidate-token');
        expect(auth.currentRole()).toBe('CANDIDATE');

        localStorage.setItem('auth_user', JSON.stringify({ role: 'RECRUITER' }));
        auth.setAccessToken('recruiter-token');
        expect(auth.isAuthenticated()).toBe(true);
        expect(auth.currentRole()).toBe('RECRUITER');

        auth.logout();
        expect(auth.currentRole()).toBeNull();
    });

});
