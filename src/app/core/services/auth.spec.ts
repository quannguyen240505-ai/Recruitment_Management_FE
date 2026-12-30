import { provideHttpClient } from '@angular/common/http';
import {
    HttpTestingController,
    provideHttpClientTesting
} from '@angular/common/http/testing';
import { computed } from '@angular/core';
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

    describe('cross-tab session synchronization', () => {
        function storageEvent(key: string | null, storageArea: Storage = localStorage): void {
            window.dispatchEvent(new StorageEvent('storage', { key, storageArea }));
        }

        function user(id: string, role: string, fullName: string): string {
            return JSON.stringify({ userId: id, username: id, role, fullName });
        }

        function localLogin(id: string, role: string, name: string, token: string): void {
            localStorage.setItem('auth_user', user(id, role, name));
            auth.setAccessToken(token);
        }

        it('updates a cached layout display name and credential key after another admin logs in', () => {
            localLogin('admin-a', 'ADMIN', 'Admin A', 'jwt-a');
            const layoutName = computed(() => auth.isAuthenticated() ? auth.getDisplayName() : '');
            const session = computed(() => auth.getAuthenticatedSessionKey());
            expect(layoutName()).toBe('Admin A');
            const previous = session();
            const previousAdmin = auth.getAdminSessionKey();

            localStorage.setItem('auth_user', user('admin-b', 'ADMIN', 'Admin B'));
            localStorage.setItem('access_token', 'jwt-b');
            storageEvent('auth_user');

            expect(layoutName()).toBe('Admin B');
            expect(auth.currentRole()).toBe('ADMIN');
            expect(session()).not.toBe(previous);
            expect(auth.getAdminSessionKey()).not.toBe(previousAdmin);
            const next = session();
            const nextAdmin = auth.getAdminSessionKey();

            // Both storage events may describe the same final login pair.
            storageEvent('access_token');
            expect(session()).toBe(next);
            expect(auth.getAdminSessionKey()).toBe(nextAdmin);
        });


        it('keeps the live Admin credential key stable when the matching external storage event arrives', () => {
            localLogin('admin-a', 'ADMIN', 'Admin A', 'jwt-a');
            const oldKey = auth.getAdminSessionKey();
            localStorage.setItem('auth_user', user('admin-b', 'ADMIN', 'Admin B'));
            localStorage.setItem('access_token', 'jwt-b');
            // A response guard can read the new credential before its storage event.
            const liveKey = auth.getAdminSessionKey();
            expect(liveKey).not.toBe(oldKey);
            storageEvent('auth_user');
            storageEvent('access_token');
            expect(auth.getAdminSessionKey()).toBe(liveKey);
            // A deliberate local re-login with the same token still rotates the key.
            auth.setAccessToken('jwt-b');
            expect(auth.getAdminSessionKey()).not.toBe(liveKey);
        });


        it('does not expose or refresh a replacement identity until the matching JWT arrives', () => {
            localLogin('admin-a', 'ADMIN', 'Admin A', 'jwt-a');
            const name = computed(() => auth.getDisplayName());
            const adminSession = computed(() => auth.getAdminDashboardSessionKey());
            const generalSession = computed(() => auth.getAuthenticatedSessionKey());
            expect(name()).toBe('Admin A');
            const oldAdminKey = adminSession();
            const oldKey = generalSession();

            // Real Chromium delivers the user write before the token write.
            localStorage.setItem('auth_user', user('admin-b', 'ADMIN', 'Admin B'));
            storageEvent('auth_user');
            expect(auth.getDisplayName()).toBe('Admin A');
            expect(name()).toBe('Admin A');
            expect(adminSession()).toBe(oldAdminKey);
            // Mutation/ownership guards still see the raw identity change immediately.
            expect(auth.getAdminSessionKey()).not.toBe(oldAdminKey);
            expect(auth.getAuthenticatedSessionKey()).not.toBe(oldKey);
            expect(auth.getAccessToken()).toBe('jwt-a');

            localStorage.setItem('access_token', 'jwt-b');
            storageEvent('access_token');
            expect(name()).toBe('Admin B');
            expect(adminSession()).not.toBe(oldAdminKey);
            expect(generalSession()).not.toBe(oldKey);
        });

        it('keeps the previous role until a cross-role login commits its new token', () => {
            localLogin('admin-a', 'ADMIN', 'Admin A', 'jwt-a');
            const oldAdminKey = auth.getAdminDashboardSessionKey();
            expect(auth.currentRole()).toBe('ADMIN');
            localStorage.setItem('auth_user', user('candidate-b', 'CANDIDATE', 'Candidate B'));
            storageEvent('auth_user');
            expect(auth.currentRole()).toBe('ADMIN');
            expect(auth.getCurrentRole()).toBe('CANDIDATE');
            expect(auth.getAdminDashboardSessionKey()).toBe(oldAdminKey);
            expect(auth.getAdminSessionKey()).toBeNull();

            localStorage.setItem('access_token', 'jwt-b');
            storageEvent('access_token');
            expect(auth.currentRole()).toBe('CANDIDATE');
            expect(auth.getAdminSessionKey()).toBeNull();
            expect(auth.getCandidateSessionKey()).not.toBeNull();
        });

        it('changes the reactive role and invalidates old role-specific session keys', () => {
            localLogin('one', 'CANDIDATE', 'Candidate', 'jwt-a');
            const candidate = computed(() => auth.getCandidateSessionKey());
            const recruiter = computed(() => auth.getRecruiterSessionKey());
            expect(candidate()).not.toBeNull();
            expect(recruiter()).toBeNull();
            expect(auth.currentRole()).toBe('CANDIDATE');

            localStorage.setItem('auth_user', user('two', 'RECRUITER', 'Recruiter'));
            localStorage.setItem('access_token', 'jwt-b');
            storageEvent('access_token');

            expect(candidate()).toBeNull();
            expect(recruiter()).not.toBeNull();
            expect(auth.currentRole()).toBe('RECRUITER');
        });

        it('clears the cached identity, role and session after a cross-tab logout and restores on login', () => {
            localLogin('admin-a', 'ADMIN', 'Admin A', 'jwt-a');
            const name = computed(() => auth.isAuthenticated() ? auth.getDisplayName() : '');
            const session = computed(() => auth.getAuthenticatedSessionKey());
            expect(name()).toBe('Admin A');
            expect(session()).not.toBeNull();
            expect(auth.currentRole()).toBe('ADMIN');

            localStorage.removeItem('access_token');
            localStorage.removeItem('auth_user');
            storageEvent('access_token');
            storageEvent('auth_user');
            expect(auth.isAuthenticated()).toBe(false);
            expect(name()).toBe('');
            expect(auth.currentRole()).toBeNull();
            expect(session()).toBeNull();

            localStorage.setItem('auth_user', user('candidate-b', 'CANDIDATE', 'Candidate B'));
            localStorage.setItem('access_token', 'jwt-b');
            storageEvent('auth_user');
            expect(auth.isAuthenticated()).toBe(true);
            expect(name()).toBe('Candidate B');
            expect(auth.currentRole()).toBe('CANDIDATE');
            expect(session()).not.toBeNull();

            localStorage.clear();
            storageEvent(null);
            expect(auth.isAuthenticated()).toBe(false);
            expect(name()).toBe('');
            expect(session()).toBeNull();
        });

        it('invalidates credential keys for a new token even when the account and role stay the same', () => {
            localLogin('candidate-a', 'CANDIDATE', 'Candidate A', 'jwt-a');
            const key = computed(() => auth.getCandidateSessionKey());
            const previous = key();
            localStorage.setItem('access_token', 'jwt-renewed');
            storageEvent('access_token');
            expect(key()).not.toBe(previous);
            const renewed = key();
            storageEvent('access_token');
            expect(key()).toBe(renewed);
        });

        it('refreshes the display name for profile-only changes without rotating the credential key', () => {
            localLogin('candidate-a', 'CANDIDATE', 'Old Name', 'jwt-a');
            const name = computed(() => auth.getDisplayName());
            const key = computed(() => auth.getCandidateSessionKey());
            const previous = key();
            expect(name()).toBe('Old Name');

            localStorage.setItem('auth_user', user('candidate-a', 'CANDIDATE', 'New Name'));
            storageEvent('auth_user');
            expect(name()).toBe('New Name');
            expect(key()).toBe(previous);
            expect(auth.getAccessToken()).toBe('jwt-a');
        });

        it('ignores unrelated keys and sessionStorage events and safely handles invalid stored identities', () => {
            localLogin('admin-a', 'ADMIN', 'Admin A', 'jwt-a');
            const name = computed(() => auth.getDisplayName());
            const key = computed(() => auth.getAuthenticatedSessionKey());
            expect(name()).toBe('Admin A');
            const previous = key();

            localStorage.setItem('auth_user', 'invalid-json');
            storageEvent('other-setting');
            storageEvent('auth_user', sessionStorage);
            expect(name()).toBe('Admin A');
            expect(key()).toBe(previous);

            storageEvent('auth_user');
            expect(name()).toBe('');
            expect(auth.currentRole()).toBeNull();
            expect(key()).toBeNull();
        });
    });

});
