import { TestBed } from "@angular/core/testing";
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree, provideRouter } from "@angular/router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Auth } from "../services/auth";
import { adminGuard } from "./admin-guard";
import { routes } from "../../app.routes";

describe("Admin Guard - SCRUM-20", () => {
  const auth = { hasAccessToken: vi.fn(), getCurrentRole: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Auth, useValue: auth }]
    });
  });

  function executeGuard() {
    return TestBed.runInInjectionContext(() =>
      adminGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));
  }

  it("redirects guest to login", () => {
    auth.hasAccessToken.mockReturnValue(false);
    expect((executeGuard() as UrlTree).toString()).toBe("/login");
    expect(auth.getCurrentRole).not.toHaveBeenCalled();
  });

  it("allows authenticated Admin", () => {
    auth.hasAccessToken.mockReturnValue(true);
    auth.getCurrentRole.mockReturnValue("ADMIN");
    expect(executeGuard()).toBe(true);
  });

  it.each(["CANDIDATE", "RECRUITER", "UNKNOWN", null])("blocks role %s", role => {
    auth.hasAccessToken.mockReturnValue(true);
    auth.getCurrentRole.mockReturnValue(role);
    expect((executeGuard() as UrlTree).toString()).toBe("/dashboard");
  });

  it("blocks Admin without access token", () => {
    auth.hasAccessToken.mockReturnValue(false);
    auth.getCurrentRole.mockReturnValue("ADMIN");
    expect((executeGuard() as UrlTree).toString()).toBe("/login");
  });

  it.each(["admin/jobs", "admin/jobs/:jobId"])("protects route %s", path => {
    const route = routes.find(item => item.path === path);
    expect(route).toBeDefined();
    expect(route?.canActivate).toContain(adminGuard);
    expect(route?.loadComponent).toBeDefined();
  });
});
