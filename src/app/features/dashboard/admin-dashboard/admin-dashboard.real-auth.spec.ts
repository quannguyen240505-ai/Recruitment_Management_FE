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
    const next = http.expectOne(url);
    expect(next.request.headers.get("Authorization")).toBe("Bearer token-B");
    next.flush({ ...data, totalJobs: 23 });
    expect(fixture.componentInstance.statistics()?.totalJobs).toBe(23);
    expect(router.navigate).not.toHaveBeenCalled();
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
    const next = http.expectOne(url);
    expect(next.request.headers.get("Authorization")).toBe(`Bearer ${token}`);
    next.flush(data);
    expect(fixture.componentInstance.statistics()).toEqual(data);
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
    const next = http.expectOne(url);
    expect(next.request.headers.get("Authorization")).toBe("Bearer token-B");
    next.flush(data);
  });

  it("loads fresh statistics after another tab replaces the admin session", () => {
    mount();
    const previous = http.expectOne(url);
    previous.flush(data);
    expect(fixture.componentInstance.statistics()).toEqual(data);

    localStorage.setItem("auth_user", JSON.stringify({ userId: "ADMIN-B", role: "ADMIN" }));
    localStorage.setItem("access_token", "token-B");
    window.dispatchEvent(new Event("storage"));

    expect(fixture.componentInstance.statistics()).toBeNull();
    const next = http.expectOne(url);
    expect(next.request.headers.get("Authorization")).toBe("Bearer token-B");
    const freshData = { ...data, totalJobs: 23 };
    next.flush(freshData);
    expect(fixture.componentInstance.statistics()).toEqual(freshData);
    expect(router.navigate).not.toHaveBeenCalled();
  });


  it.each([
    [200, 401],
    [401, 200],
  ])("keeps Admin C active after stale Admin A HTTP %s and Admin B HTTP %s", (aStatus, bStatus) => {
    mount();
    const dashboard = fixture.componentInstance;
    const first = http.expectOne(url);
    expect(first.request.headers.get("Authorization")).toBe("Bearer token-A");

    signIn("ADMIN-B", "token-B");
    first.flush(data, { status: aStatus, statusText: aStatus === 200 ? "OK" : "Unauthorized" });

    const second = http.expectOne(url);
    expect(second.request.headers.get("Authorization")).toBe("Bearer token-B");
    expect(dashboard.statistics()).toBeNull();
    expect(dashboard.loading()).toBe(true);

    signIn("ADMIN-C", "token-C");
    const currentKey = auth.getAdminSessionKey();
    second.flush({ ...data, totalJobs: 23 }, {
      status: bStatus,
      statusText: bStatus === 200 ? "OK" : "Unauthorized",
    });

    const third = http.expectOne(url);
    expect(third.request.headers.get("Authorization")).toBe("Bearer token-C");
    fixture.detectChanges();
    expect(auth.getAdminSessionKey()).toBe(currentKey);
    expect(auth.getAccessToken()).toBe("token-C");
    expect(dashboard.displayName).toBe("ADMIN-C");
    expect(dashboard.statistics()).toBeNull();
    expect(dashboard.loading()).toBe(true);
    expect(dashboard.loadError()).toBe("");
    expect(router.navigate).not.toHaveBeenCalled();

    const currentData = { ...data, totalJobs: 37 };
    third.flush(currentData);
    fixture.detectChanges();
    expect(dashboard.statistics()).toEqual(currentData);
    expect(dashboard.loading()).toBe(false);
    http.expectNone(url);
  });

  it("clears loaded statistics on logout and cancels the next login's request on destroy", () => {
    mount();
    const dashboard = fixture.componentInstance;
    http.expectOne(url).flush(data);
    expect(dashboard.statistics()).toEqual(data);

    auth.logout();
    fixture.detectChanges();
    expect(dashboard.statistics()).toBeNull();
    expect(dashboard.canRetry()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(["/login"], { replaceUrl: true });

    signIn("ADMIN-B", "token-B");
    fixture.detectChanges();
    const pending = http.expectOne(url);
    expect(pending.request.headers.get("Authorization")).toBe("Bearer token-B");
    expect(dashboard.loading()).toBe(true);

    fixture.destroy();
    expect(pending.cancelled).toBe(true);
    expect(dashboard.loading()).toBe(false);
    expect(dashboard.statistics()).toBeNull();

    signIn("ADMIN-C", "token-C");
    window.dispatchEvent(new Event("storage"));
    TestBed.tick();
    http.expectNone(url);
    expect(auth.getAccessToken()).toBe("token-C");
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
