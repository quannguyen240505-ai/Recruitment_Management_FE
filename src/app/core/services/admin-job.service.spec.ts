import { HttpErrorResponse, provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { environment } from "../../../environments/environment";
import { Auth } from "./auth";
import { authInterceptor } from "../interceptors/auth-interceptor";
import { AdminJobService } from "./admin-job.service";
import { AdminJobsResponse, AdminJobDetail, AdminCloseJobResponse, AdminJobStatus } from "../models/admin-job.model";

describe("AdminJobService - SCRUM-20", () => {
  let service: AdminJobService;
  let http: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/admin/jobs`;

  const mockList: AdminJobsResponse = {
    items: [{ jobId: "JOB-01", title: "Backend Developer", companyName: "Alpha Technology", status: "OPEN", deadline: "2027-01-01", createdAt: "2026-12-01T08:00:00Z" }],
    totalCount: 1, page: 1, pageSize: 10, totalPages: 1
  };

  const mockDetail: AdminJobDetail = {
    jobId: "JOB-01", categoryId: "CAT-01", title: "Backend Developer",
    description: "Backend development", requirements: "CSharp", location: "Quy Nhon",
    jobType: "FULL_TIME", experience: "2 years", numberOfPositions: 2,
    salaryMin: 10000000, salaryMax: 15000000, deadline: "2027-01-01",
    status: "OPEN", createdAt: "2026-12-01T08:00:00Z",
    company: { companyId: "CO-01", name: "Alpha Technology", website: null, address: null, description: null },
    skills: [{ skillId: "SK-01", name: "CSharp" }]
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: Auth, useValue: { getAccessToken: () => "test-admin-token" } },
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting()
      ]
    });
    service = TestBed.inject(AdminJobService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("creates the service", () => {
    expect(service).toBeTruthy();
  });

  it("gets jobs with default pagination", () => {
    let result: AdminJobsResponse | undefined;
    service.getJobs().subscribe(data => result = data);
    const req = http.expectOne(r => r.url === baseUrl && r.method === "GET");
    expect(req.request.params.get("page")).toBe("1");
    expect(req.request.params.get("pageSize")).toBe("10");
    expect(req.request.params.has("search")).toBe(false);
    expect(req.request.params.has("status")).toBe(false);
    req.flush(mockList);
    expect(result).toEqual(mockList);
  });

  it("trims search text", () => {
    service.getJobs({ search: "  Backend  " }).subscribe();
    const req = http.expectOne(r => r.url === baseUrl);
    expect(req.request.params.get("search")).toBe("Backend");
    req.flush(mockList);
  });

  it("omits blank search", () => {
    service.getJobs({ search: "   " }).subscribe();
    const req = http.expectOne(r => r.url === baseUrl);
    expect(req.request.params.has("search")).toBe(false);
    req.flush(mockList);
  });

  it.each(["OPEN", "PAUSED", "CLOSED"] as AdminJobStatus[])("sends status filter %s", status => {
    service.getJobs({ status }).subscribe();
    const req = http.expectOne(r => r.url === baseUrl);
    expect(req.request.params.get("status")).toBe(status);
    req.flush(mockList);
  });

  it("sends custom pagination", () => {
    service.getJobs({ page: 3, pageSize: 20 }).subscribe();
    const req = http.expectOne(r => r.url === baseUrl);
    expect(req.request.params.get("page")).toBe("3");
    expect(req.request.params.get("pageSize")).toBe("20");
    req.flush(mockList);
  });

  it("sends combined search status and pagination", () => {
    service.getJobs({ search: "Alpha Technology", status: "PAUSED", page: 2, pageSize: 5 }).subscribe();
    const req = http.expectOne(r => r.url === baseUrl);
    expect(req.request.params.get("search")).toBe("Alpha Technology");
    expect(req.request.params.get("status")).toBe("PAUSED");
    expect(req.request.params.get("page")).toBe("2");
    expect(req.request.params.get("pageSize")).toBe("5");
    req.flush(mockList);
  });

  it("handles empty results", () => {
    let result: AdminJobsResponse | undefined;
    service.getJobs().subscribe(data => result = data);
    http.expectOne(r => r.url === baseUrl).flush({ items: [], totalCount: 0, page: 1, pageSize: 10, totalPages: 0 });
    expect(result?.items).toEqual([]);
    expect(result?.totalCount).toBe(0);
  });

  it("gets Admin job detail", () => {
    let result: AdminJobDetail | undefined;
    service.getJobDetail("JOB-01").subscribe(data => result = data);
    const req = http.expectOne(`${baseUrl}/JOB-01`);
    expect(req.request.method).toBe("GET");
    req.flush(mockDetail);
    expect(result).toEqual(mockDetail);
  });

  it("encodes job identifier in detail URL", () => {
    service.getJobDetail("job/001").subscribe();
    const req = http.expectOne(`${baseUrl}/job%2F001`);
    expect(req.request.method).toBe("GET");
    req.flush(mockDetail);
  });

  it.each(["OPEN", "PAUSED"] as AdminJobStatus[])("closes %s job with expected status", expectedStatus => {
    let result: AdminCloseJobResponse | undefined;
    service.closeJob("JOB-01", { expectedStatus }).subscribe(data => result = data);
    const req = http.expectOne(`${baseUrl}/JOB-01/close`);
    expect(req.request.method).toBe("PATCH");
    expect(req.request.body).toEqual({ expectedStatus });
    const response: AdminCloseJobResponse = { jobId: "JOB-01", status: "CLOSED", alreadyClosed: false };
    req.flush(response);
    expect(result).toEqual(response);
  });

  it("handles idempotent close response", () => {
    let result: AdminCloseJobResponse | undefined;
    service.closeJob("JOB-01", { expectedStatus: "OPEN" }).subscribe(data => result = data);
    http.expectOne(`${baseUrl}/JOB-01/close`).flush({ jobId: "JOB-01", status: "CLOSED", alreadyClosed: true });
    expect(result?.alreadyClosed).toBe(true);
  });

  it("encodes job identifier in close URL", () => {
    service.closeJob("job/001", { expectedStatus: "PAUSED" }).subscribe();
    const req = http.expectOne(`${baseUrl}/job%2F001/close`);
    expect(req.request.method).toBe("PATCH");
    expect(req.request.body).toEqual({ expectedStatus: "PAUSED" });
    req.flush({ jobId: "job/001", status: "CLOSED", alreadyClosed: false });
  });

  it("attaches JWT to Admin list request", () => {
    service.getJobs().subscribe();
    const req = http.expectOne(r => r.url === baseUrl);
    expect(req.request.headers.get("Authorization")).toBe("Bearer test-admin-token");
    expect(req.request.urlWithParams).not.toContain("test-admin-token");
    req.flush(mockList);
  });

  it("attaches JWT to Admin detail request", () => {
    service.getJobDetail("JOB-01").subscribe();
    const req = http.expectOne(`${baseUrl}/JOB-01`);
    expect(req.request.headers.get("Authorization")).toBe("Bearer test-admin-token");
    req.flush(mockDetail);
  });

  it("attaches JWT to Admin close request", () => {
    service.closeJob("JOB-01", { expectedStatus: "OPEN" }).subscribe();
    const req = http.expectOne(`${baseUrl}/JOB-01/close`);
    expect(req.request.headers.get("Authorization")).toBe("Bearer test-admin-token");
    req.flush({ jobId: "JOB-01", status: "CLOSED", alreadyClosed: false });
  });


  it.each([400, 401, 403, 500])("propagates list HTTP %s", status => {
    let received = -1;
    service.getJobs().subscribe({ error: (error: HttpErrorResponse) => received = error.status });
    http.expectOne(r => r.url === baseUrl).flush({ title: "Failed" }, { status, statusText: "Failed" });
    expect(received).toBe(status);
  });

  it.each([400, 401, 403, 404, 500])("propagates detail HTTP %s", status => {
    let received = -1;
    service.getJobDetail("JOB-01").subscribe({ error: (error: HttpErrorResponse) => received = error.status });
    http.expectOne(`${baseUrl}/JOB-01`).flush({ title: "Failed" }, { status, statusText: "Failed" });
    expect(received).toBe(status);
  });

  it.each([400, 401, 403, 404, 409, 415, 500])("propagates close HTTP %s", status => {
    let received = -1;
    service.closeJob("JOB-01", { expectedStatus: "OPEN" }).subscribe({ error: (error: HttpErrorResponse) => received = error.status });
    http.expectOne(`${baseUrl}/JOB-01/close`).flush({ title: "Failed" }, { status, statusText: "Failed" });
    expect(received).toBe(status);
  });

  it("propagates list network error", () => {
    let received = -1;
    service.getJobs().subscribe({ error: (error: HttpErrorResponse) => received = error.status });
    http.expectOne(r => r.url === baseUrl).error(new ProgressEvent("error"));
    expect(received).toBe(0);
  });

  it("propagates detail network error", () => {
    let received = -1;
    service.getJobDetail("JOB-01").subscribe({ error: (error: HttpErrorResponse) => received = error.status });
    http.expectOne(`${baseUrl}/JOB-01`).error(new ProgressEvent("error"));
    expect(received).toBe(0);
  });

  it("propagates close network error", () => {
    let received = -1;
    service.closeJob("JOB-01", { expectedStatus: "OPEN" }).subscribe({ error: (error: HttpErrorResponse) => received = error.status });
    http.expectOne(`${baseUrl}/JOB-01/close`).error(new ProgressEvent("error"));
    expect(received).toBe(0);
  });

});
