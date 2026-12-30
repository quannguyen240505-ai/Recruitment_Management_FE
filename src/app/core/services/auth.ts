import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  GoogleLoginRequest,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  RegisterResponse,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  ForgotPasswordResponse,
  ResetPasswordRequest
} from '../models/auth.models';

@Injectable({
  providedIn: 'root'
})
export class Auth {
  private readonly http = inject(HttpClient);

  private readonly accessTokenKey = 'access_token';
  private readonly userKey = 'auth_user';
  private readonly sessionRevision = signal(0);
  private readonly credentialRevision = signal(0);
  private localCredentialRevision = 0;
  private storedToken = this.getAccessToken();
  private storedUser = localStorage.getItem(this.userKey);

  /** Identity of the current authenticated Candidate session, not just the user ID. */
  getCandidateSessionKey(): string | null {
    const revision = this.credentialRevision();
    const user = this.readSessionUser();
    const id = user?.['userId'];
    return this.hasAccessToken() && user?.['role'] === 'CANDIDATE' && typeof id === 'string' && id.trim()
      ? JSON.stringify([revision, id]) : null;
  }

  /** Opaque, reactive identity of the current credential session, for all roles. */
  getAuthenticatedSessionKey(): string | null {
    const revision = this.credentialRevision();
    const user = this.readSessionUser();
    const id = user?.['userId'];
    return this.isAuthenticated() && this.hasAccessToken() && typeof id === 'string' && id.trim()
      ? JSON.stringify([revision, id]) : null;
  }

  /** Identity of the authenticated Recruiter session, including credential changes. */
  getRecruiterSessionKey(): string | null {
    const revision = this.credentialRevision();
    const id = this.getRecruiterUserId();
    return id ? JSON.stringify([revision, id]) : null;
  }

  /** Strict live credential key for Admin request/mutation isolation. */
  getAdminSessionKey(): string | null {
    this.credentialRevision();
    return this.adminSessionKey(this.readSessionUser(), this.getAccessToken());
  }

  /** Only for read-only dashboard refresh/presentation, never for mutation guards. */
  getAdminDashboardSessionKey(): string | null {
    this.credentialRevision();
    const token = this.getAccessToken();
    return this.adminSessionKey(this.readPresentationUser(token), token);
  }

  private adminSessionKey(user: Record<string, unknown> | null, token: string | null): string | null {
    const id = user?.['userId'];
    // The token and user identify the credential; a delayed external notification
    // must not rotate a key that has already observed the replacement token.
    return token && user?.['role'] === 'ADMIN' && typeof id === 'string' && id.trim()
      ? JSON.stringify([this.localCredentialRevision, id, token]) : null;
  }

  /** Stable account identity for recruiter-owned local drafts. */
  getRecruiterUserId(): string | null {
    const user = this.readSessionUser();
    const id = user?.['userId'];
    return this.hasAccessToken() && user?.['role'] === 'RECRUITER' && typeof id === 'string' && id.trim()
      ? id.trim() : null;
  }

  readonly isAuthenticated = signal<boolean>(
    this.hasAccessToken()
  );
  /** Reactive role for presentation; guards continue to use the existing role check. */
  readonly currentRole = computed(() => {
    this.sessionRevision();
    this.credentialRevision();
    const role = this.isAuthenticated() ? this.readPresentationUser()?.['role'] : null;
    return typeof role === 'string' ? role : null;
  });


  constructor() {
    const view = inject(DOCUMENT).defaultView;
    const destroy = inject(DestroyRef);
    if (!view) return;

    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== view.localStorage ||
          (event.key !== null && event.key !== this.accessTokenKey && event.key !== this.userKey)) return;
      this.syncExternalSession();
    };
    // Reconcile once before component listeners process the same storage event.
    view.addEventListener('storage', onStorage, true);
    destroy.onDestroy(() => view.removeEventListener('storage', onStorage, true));
  }

  /** Track the actual storage pair, not individual events from a single login/logout. */
  private rememberStoredSession(): void {
    this.storedToken = this.getAccessToken();
    this.storedUser = localStorage.getItem(this.userKey);
  }

  private syncExternalSession(): void {
    const token = this.getAccessToken();
    const user = this.coherentStoredUser(token);
    const userChanged = user !== this.storedUser;
    const credentialChanged = token !== this.storedToken ||
      (userChanged && this.identityKey(user) !== this.identityKey(this.storedUser));

    this.storedToken = token;
    this.storedUser = user;
    if (credentialChanged) this.credentialRevision.update(n => n + 1);
    if (userChanged) this.sessionRevision.update(n => n + 1);
    this.isAuthenticated.set(!!token);
  }

  private identityKey(raw: string | null): string | null {
    const user = this.parseSessionUser(raw);
    const id = user?.['userId'];
    const role = user?.['role'];
    return typeof id === 'string' && id.trim() && typeof role === 'string' && role.trim()
      ? JSON.stringify([id, role]) : null;
  }

  /**
   * Login writes user metadata first and then its JWT. Other tabs can observe
   * the intermediate write. Keep the identity bound to the previous token
   * until the new token arrives; profile edits for the same identity are live.
   */
  private coherentStoredUser(token: string | null): string | null {
    const nextUser = localStorage.getItem(this.userKey);
    if (token && token === this.storedToken && nextUser !== this.storedUser) {
      const previousIdentity = this.identityKey(this.storedUser);
      const nextIdentity = this.identityKey(nextUser);
      if (previousIdentity !== null && nextIdentity !== null && previousIdentity !== nextIdentity) {
        return this.storedUser;
      }
    }
    return nextUser;
  }

  // 1. Login bằng Username/Password
  login(request: LoginRequest): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>(
        `${environment.apiUrl}/auth/login`,
        request
      )
      .pipe(
        tap(response => this.saveSession(response))
      );
  }

  // 2. Google Login
  googleLogin(idToken: string): Observable<LoginResponse> {
    const request: GoogleLoginRequest = { idToken };

    return this.http
      .post<LoginResponse>(
        `${environment.apiUrl}/auth/google-login`,
        request
      )
      .pipe(
        tap(response => this.saveSession(response))
      );
  }

  // 3. Register
  register(
    request: RegisterRequest
  ): Observable<RegisterResponse> {
    return this.http.post<RegisterResponse>(
      `${environment.apiUrl}/auth/register`,
      request
    );
  }

  // 4. Change Password
  changePassword(
    request: ChangePasswordRequest
  ): Observable<void> {
    return this.http.put<void>(
      `${environment.apiUrl}/auth/change-password`,
      request
    );
  }
  // SCRUM-158: Forgot Password
  forgotPassword(
    request: ForgotPasswordRequest
  ): Observable<ForgotPasswordResponse> {
    return this.http.post<ForgotPasswordResponse>(
      `${environment.apiUrl}/auth/forgot-password`,
      request
    );
  }

  // SCRUM-158: Reset Password
  resetPassword(
    request: ResetPasswordRequest
  ): Observable<void> {
    return this.http.post<void>(
      `${environment.apiUrl}/auth/reset-password`,
      request
    ).pipe(tap(() => this.clearSession()));
  }

  // 5. Lưu phiên đăng nhập
  private saveSession(response: LoginResponse): void {
    localStorage.setItem(
      this.userKey,
      JSON.stringify({
        userId: response.userId,
        username: response.username,
        fullName: response.fullName,
        role: response.role
      })
    );

    this.setAccessToken(response.accessToken);
    this.sessionRevision.update(n => n + 1);
  }

  // 6. Quản lý Access Token
  setAccessToken(token: string): void {
    localStorage.setItem(this.accessTokenKey, token);
    this.rememberStoredSession();
    this.localCredentialRevision++;
    this.credentialRevision.update(n => n + 1);
    this.isAuthenticated.set(true);
  }

  getAccessToken(): string | null {
    return localStorage.getItem(this.accessTokenKey);
  }

  hasAccessToken(): boolean {
    return !!this.getAccessToken();
  }

  // 7. Đọc Role của người dùng
  // SCRUM-154: Dùng cho giao diện và Role Guard
  getCurrentRole(): string | null {
    const role = this.readSessionUser()?.['role'];
    return typeof role === 'string' ? role : null;
  }

  private readSessionUser(): Record<string, unknown> | null {
    this.sessionRevision();
    return this.parseSessionUser(localStorage.getItem(this.userKey));
  }

  private readPresentationUser(token = this.getAccessToken()): Record<string, unknown> | null {
    this.sessionRevision();
    return this.parseSessionUser(this.coherentStoredUser(token));
  }

  private parseSessionUser(raw: string | null): Record<string, unknown> | null {
    try {
      const user: unknown = JSON.parse(raw ?? 'null');
      return user !== null && typeof user === 'object' && !Array.isArray(user)
        ? user as Record<string, unknown> : null;
    } catch { return null; }
  }

  updateProfileIdentity(fullName: string, phone: string | null): void {
    const user = this.readSessionUser();
    if (!this.hasAccessToken() || !user || user['role'] !== 'CANDIDATE') return;
    localStorage.setItem(this.userKey, JSON.stringify({ ...user, fullName, phone }));
    this.rememberStoredSession();
    this.sessionRevision.update(n => n + 1);
  }

  getDisplayName(): string {
    if (!this.hasAccessToken()) return '';
    const user = this.readPresentationUser();
    const name = user?.['fullName'];
    const username = user?.['username'];
    return typeof name === 'string' && name.trim() ? name : typeof username === 'string' ? username : '';
  }

  // 8. Xóa phiên đăng nhập
  clearSession(): void {
    localStorage.removeItem(this.accessTokenKey);
    localStorage.removeItem(this.userKey);
    this.rememberStoredSession();
    this.localCredentialRevision++;
    this.credentialRevision.update(n => n + 1);
    this.isAuthenticated.set(false);
    this.sessionRevision.update(n => n + 1);
  }

  // 9. Logout
  logout(): void {
    this.clearSession();
  }
}
