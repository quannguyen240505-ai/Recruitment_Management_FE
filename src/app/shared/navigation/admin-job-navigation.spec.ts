import { TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { beforeEach, describe, expect, it } from "vitest";
import { routes } from "../../app.routes";
import { createNavigationModel, createWorkspaceNavigationModel } from "./navigation";

describe("Admin Job Navigation - SCRUM-20", () => {
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    router = TestBed.inject(Router);
  });

  it("shows Admin jobs link in primary navigation", () => {
    const model = createNavigationModel(router, "/dashboard", true, "ADMIN");
    expect(model.primaryLinks.some(link => link.path === "/admin/jobs")).toBe(true);
  });

  it("shows Admin jobs link in workspace navigation", () => {
    const model = createWorkspaceNavigationModel(router, "/dashboard", true, "ADMIN");
    expect(model.primaryLinks.some(link => link.path === "/admin/jobs")).toBe(true);
  });

  it.each(["CANDIDATE", "RECRUITER", "UNKNOWN", null])("hides Admin jobs from role %s", role => {
    const primary = createNavigationModel(router, "/dashboard", true, role);
    const workspace = createWorkspaceNavigationModel(router, "/dashboard", true, role);
    expect(primary.primaryLinks.some(link => link.path === "/admin/jobs")).toBe(false);
    expect(workspace.primaryLinks.some(link => link.path === "/admin/jobs")).toBe(false);
  });

  it("hides Admin jobs from guest", () => {
    const model = createNavigationModel(router, "/", false, null);
    expect(model.primaryLinks.some(link => link.path === "/admin/jobs")).toBe(false);
  });

  it("marks Admin jobs list as active and current", () => {
    const model = createWorkspaceNavigationModel(router, "/admin/jobs", true, "ADMIN");
    const link = model.primaryLinks.find(item => item.path === "/admin/jobs");
    expect(link?.active).toBe(true);
    expect(link?.current).toBe(true);
  });

  it("keeps Admin jobs active on detail route", () => {
    const model = createWorkspaceNavigationModel(router, "/admin/jobs/JOB-01", true, "ADMIN");
    const link = model.primaryLinks.find(item => item.path === "/admin/jobs");
    expect(link?.active).toBe(true);
    expect(link?.current).toBe(false);
  });

  it("keeps Admin jobs active with search and pagination parameters", () => {
    const model = createWorkspaceNavigationModel(router, "/admin/jobs?search=Backend&status=OPEN&page=2", true, "ADMIN");
    const link = model.primaryLinks.find(item => item.path === "/admin/jobs");
    expect(link?.active).toBe(true);
    expect(link?.current).toBe(true);
  });

  it("does not mark Admin jobs active on dashboard", () => {
    const model = createWorkspaceNavigationModel(router, "/dashboard", true, "ADMIN");
    const link = model.primaryLinks.find(item => item.path === "/admin/jobs");
    expect(link?.active).toBe(false);
  });

  it("preserves Recruiter jobs navigation", () => {
    const model = createWorkspaceNavigationModel(router, "/recruiter/jobs", true, "RECRUITER");
    expect(model.primaryLinks.some(link => link.path === "/recruiter/jobs" && link.active)).toBe(true);
  });

  it("preserves Candidate application navigation", () => {
    const model = createWorkspaceNavigationModel(router, "/candidate/applications", true, "CANDIDATE");
    expect(model.primaryLinks.some(link => link.path === "/candidate/applications" && link.active)).toBe(true);
  });

  it("preserves the combined Admin and Interview navigation", () => {
    const model = createWorkspaceNavigationModel(router, "/admin/jobs", true, "ADMIN");
    for (const path of ["/admin/users", "/admin/jobs", "/admin/companies", "/notifications"]) {
      expect(model.primaryLinks.some(link => link.path === path)).toBe(true);
    }
    for (const [role, path] of [["CANDIDATE", "/candidate/interviews"], ["RECRUITER", "/recruiter/interviews"]]) {
      const roleModel = createWorkspaceNavigationModel(router, path, true, role);
      expect(roleModel.primaryLinks.some(link => link.path === path && link.active)).toBe(true);
      expect(roleModel.primaryLinks.some(link => link.path === "/admin/jobs")).toBe(false);
      expect(roleModel.primaryLinks.some(link => link.path === "/notifications")).toBe(true);
    }
  });

  it("does not expose Recruiter management links to Admin", () => {
    const model = createWorkspaceNavigationModel(router, "/admin/jobs", true, "ADMIN");
    expect(model.primaryLinks.some(link => link.path.startsWith("/recruiter/"))).toBe(false);
  });

  it("hides Admin jobs when its route is not registered", () => {
    router.resetConfig(routes.filter(route => route.path !== "admin/jobs"));
    const model = createWorkspaceNavigationModel(router, "/dashboard", true, "ADMIN");
    expect(model.primaryLinks.some(link => link.path === "/admin/jobs")).toBe(false);
  });
});
