import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminDashboard } from "./admin-dashboard";
import { Auth } from "../../../core/services/auth";
import { authInterceptor } from "../../../core/interceptors/auth-interceptor";
import { environment } from "../../../../environments/environment";

describe("AdminDashboard - real Auth session isolation", () => {
  let auth: Auth;
  let http: HttpTestingController;
  let router: Router;
  let fixture: ComponentFixture<AdminDashboard>;
  const url = `${environment.apiUrl}/admin/dashboard/statistics`;
  const data = { totalUsers: 10, totalCandidates: 5, totalRecruiters: 3, totalCompanies: 2, totalJobs: 15, totalApplications: 20 };

  function signIn(userId: string, token: string): void {
    localStorage.setItem("auth_user", JSON.stringify({ userId, username: userId, fullName: userId, role: "ADMIN" }));
    auth.setAccessToken(token);
  }

  function mount(): void {
    fixture = TestBed.createComponent(AdminDashboard);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("auth_user");
    await TestBed.configureTestingModule({
      imports: [AdminDashboard],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()]
    }).compileComponents();
    auth = TestBed.inject(Auth);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, "navigate").mockResolvedValue(true);
    signIn("ADMIN-A", "token-A");
  });

  afterEach(() => {
    try { http.verify(); } finally {
      TestBed.resetTestingModule();
      localStorage.removeItem("access_token");
      localStorage.removeItem("auth_user");
      vi.restoreAllMocks();
    }
  });

  it("AUTH-01: loads statistics with real admin credentials", () => {
    mount();
    const req = http.expectOne(url);
    expect(req.request.headers.get("Authorization")).toBe("Bearer token-A");
    req.flush(data);
    expect(fixture.componentInstance.statistics()).toEqual(data);
  });

  it("AUTH-02: cancels pending request after real logout", () => {
    mount();
    const req = http.expectOne(url);
    auth.logout();
    fixture.detectChanges();
    expect(req.cancelled).toBe(true);
    expect(auth.getAdminSessionKey()).toBeNull();
    expect(fixture.componentInstance.statistics()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(["/login"], { replaceUrl: true });
  });

  it.each([200, 401])("AUTH-03/04: ignores old HTTP %s after account replacement", status => {
    mount();
    const req = http.expectOne(url);
    signIn("ADMIN-B", "token-B");
    const replacementKey = auth.getAdminSessionKey();
    if (status === 200) req.flush(data);
    else req.flush({}, { status: 401, statusText: "Unauthorized" });
    expect(auth.getAdminSessionKey()).toBe(replacementKey);
    expect(auth.getAccessToken()).toBe("token-B");
    expect(auth.getDisplayName()).toBe("ADMIN-B");
    expect(fixture.componentInstance.statistics()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(["/dashboard"], { replaceUrl: true });
  });

  it.each(["token-new", "token-A"])("AUTH-05/06: detects renewed credentials with %s", token => {
    mount();
    const req = http.expectOne(url);
    const oldKey = auth.getAdminSessionKey();
    auth.logout();
    signIn("ADMIN-A", token);
    expect(auth.getAdminSessionKey()).not.toBe(oldKey);
    fixture.detectChanges();
    expect(req.cancelled).toBe(true);
    expect(auth.getAccessToken()).toBe(token);
    expect(fixture.componentInstance.statistics()).toBeNull();
  });

  it("AUTH-07: detects credentials replaced by another tab", () => {
    mount();
    const req = http.expectOne(url);
    localStorage.setItem("auth_user", JSON.stringify({ userId: "ADMIN-B", role: "ADMIN" }));
    localStorage.setItem("access_token", "token-B");
    window.dispatchEvent(new Event("storage"));
    expect(req.cancelled).toBe(true);
    expect(auth.getAccessToken()).toBe("token-B");
    expect(fixture.componentInstance.statistics()).toBeNull();
  });

  it("AUTH-08: clears the current session on genuine HTTP 401", () => {
    mount();
    http.expectOne(url).flush({}, { status: 401, statusText: "Unauthorized" });
    expect(auth.getAccessToken()).toBeNull();
    expect(auth.getAdminSessionKey()).toBeNull();
    expect(fixture.componentInstance.statistics()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(["/login"], { replaceUrl: true });
  });
});
