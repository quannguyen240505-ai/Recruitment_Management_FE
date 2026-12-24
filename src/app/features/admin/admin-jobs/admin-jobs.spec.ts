import { HttpErrorResponse } from "@angular/common/http";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from "@angular/router";
import { BehaviorSubject, of, Subject, throwError } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Auth } from "../../../core/services/auth";
import { AdminJobService } from "../../../core/services/admin-job.service";
import { AdminJobSummary, AdminJobsResponse, AdminCloseJobResponse } from "../../../core/models/admin-job.model";
import { AdminJobs } from "./admin-jobs";

describe("AdminJobs - SCRUM-20", () => {
  let fixture: ComponentFixture<AdminJobs>;
  let component: AdminJobs;
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const getJobs = vi.fn();
  const closeJob = vi.fn();
  const clearSession = vi.fn();
  const getAdminSessionKey = vi.fn();

  const openJob: AdminJobSummary = { jobId: "JOB-01", title: "Backend Developer", companyName: "Alpha Technology", status: "OPEN", createdAt: "2026-12-01T08:00:00Z", deadline: "2027-01-01" };
  const pausedJob: AdminJobSummary = { ...openJob, jobId: "JOB-02", title: "Frontend Developer", companyName: "Beta Software", status: "PAUSED" };
  const closedJob: AdminJobSummary = { ...openJob, jobId: "JOB-03", title: "QA Engineer", status: "CLOSED" };

  function response(items = [openJob, pausedJob, closedJob], totalCount = items.length, page = 1): AdminJobsResponse {
    return { items, totalCount, page, pageSize: 10, totalPages: Math.ceil(totalCount / 10) };
  }

  function fail(status: number) {
    return throwError(() => new HttpErrorResponse({ status, statusText: "Failed" }));
  }

  beforeEach(async () => {
    vi.resetAllMocks();
    getAdminSessionKey.mockReturnValue('admin-session-A');
    queryParams = new BehaviorSubject(convertToParamMap({}));
    getJobs.mockReturnValue(of(response()));
    closeJob.mockReturnValue(of({ jobId: "JOB-01", status: "CLOSED", alreadyClosed: false }));

    await TestBed.configureTestingModule({
      imports: [AdminJobs],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: queryParams.asObservable() } },
        { provide: AdminJobService, useValue: { getJobs, closeJob } },
        { provide: Auth, useValue: { clearSession, getAdminSessionKey, hasAccessToken: () => getAdminSessionKey() !== null, isAuthenticated: () => true, currentRole: () => "ADMIN", getDisplayName: () => "Admin", logout: vi.fn() } }
      ]
    }).compileComponents();

    vi.spyOn(TestBed.inject(Router), "navigate").mockResolvedValue(true);
    fixture = TestBed.createComponent(AdminJobs);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it("creates the component", () => {
    expect(component).toBeTruthy();
  });

  it("loads jobs from all companies on initialization", () => {
    expect(getJobs).toHaveBeenCalledWith({ search: "", status: undefined, page: 1, pageSize: 10 });
    expect(component.jobs()).toEqual([openJob, pausedJob, closedJob]);
    expect(component.totalCount()).toBe(3);
  });

  it("calculates pagination range", () => {
    expect(component.startItem()).toBe(1);
    expect(component.endItem()).toBe(3);
    expect(component.totalPages()).toBe(1);
  });

  it("handles an empty result", () => {
    getJobs.mockReturnValueOnce(of(response([])));
    component.loadJobs();
    expect(component.jobs()).toEqual([]);
    expect(component.totalCount()).toBe(0);
    expect(component.totalPages()).toBe(0);
    expect(component.startItem()).toBe(0);
    expect(component.endItem()).toBe(0);
  });

  it("shows loading until the request completes", () => {
    const pending = new Subject<AdminJobsResponse>();
    getJobs.mockReturnValueOnce(pending);
    component.loadJobs();
    expect(component.loading()).toBe(true);
    pending.next(response());
    pending.complete();
    expect(component.loading()).toBe(false);
  });

  it("cancels obsolete list requests", () => {
    const oldRequest = new Subject<AdminJobsResponse>();
    const newRequest = new Subject<AdminJobsResponse>();
    getJobs.mockReturnValueOnce(oldRequest).mockReturnValueOnce(newRequest);
    component.loadJobs();
    component.loadJobs();
    expect(oldRequest.observed).toBe(false);
    newRequest.next(response([pausedJob]));
    newRequest.complete();
    oldRequest.next(response([openJob]));
    expect(component.jobs()).toEqual([pausedJob]);
  });

  it("trims search and resets pagination", () => {
    component.currentPage.set(2);
    component.searchInput.set("  Backend  ");
    component.applySearch();
    expect(component.search()).toBe("Backend");
    expect(component.currentPage()).toBe(1);
    expect(getJobs).toHaveBeenLastCalledWith({ search: "Backend", status: undefined, page: 1, pageSize: 10 });
  });

  it.each(["OPEN", "PAUSED", "CLOSED"] as const)("filters status %s", status => {
    component.setFilter(status);
    expect(component.selectedStatus()).toBe(status);
    expect(getJobs).toHaveBeenLastCalledWith({ search: "", status, page: 1, pageSize: 10 });
  });

  it("combines search and status filters", () => {
    component.searchInput.set("Alpha");
    component.applySearch();
    component.setFilter("OPEN");
    expect(getJobs).toHaveBeenLastCalledWith({ search: "Alpha", status: "OPEN", page: 1, pageSize: 10 });
  });

  it("does not reload an unchanged status filter", () => {
    getJobs.mockClear();
    component.setFilter("ALL");
    expect(getJobs).not.toHaveBeenCalled();
  });

  it("resets all filters", () => {
    component.searchInput.set("Backend");
    component.applySearch();
    component.setFilter("OPEN");
    component.resetFilters();
    expect(component.searchInput()).toBe("");
    expect(component.search()).toBe("");
    expect(component.selectedStatus()).toBe("ALL");
    expect(component.currentPage()).toBe(1);
  });

  it("changes page with valid pagination", () => {
    component.result.set(response([openJob], 25));
    getJobs.mockReturnValueOnce(of(response([pausedJob], 25, 2)));
    component.goToPage(2);
    expect(component.currentPage()).toBe(2);
    expect(component.startItem()).toBe(11);
    expect(getJobs).toHaveBeenLastCalledWith({ search: "", status: undefined, page: 2, pageSize: 10 });
  });

  it.each([0, -1, 4, 1.5, NaN])("rejects invalid page %s", page => {
    component.result.set(response([openJob], 25));
    getJobs.mockClear();
    component.goToPage(page);
    expect(component.currentPage()).toBe(1);
    expect(getJobs).not.toHaveBeenCalled();
  });

  it("corrects page when the last page disappears", () => {
    component.currentPage.set(3);
    getJobs.mockReturnValueOnce(of(response([], 11, 3))).mockReturnValueOnce(of(response([openJob], 11, 2)));
    component.loadJobs();
    expect(component.currentPage()).toBe(2);
    expect(component.jobs()).toEqual([openJob]);
    expect(getJobs).toHaveBeenLastCalledWith({ search: "", status: undefined, page: 2, pageSize: 10 });
  });

  it("restores filters from query parameters", () => {
    getJobs.mockReturnValueOnce(of(response([openJob], 25, 2)));
    queryParams.next(convertToParamMap({ search: "Backend", status: "OPEN", page: "2" }));
    expect(component.searchInput()).toBe("Backend");
    expect(component.search()).toBe("Backend");
    expect(component.selectedStatus()).toBe("OPEN");
    expect(component.currentPage()).toBe(2);
  });

  it("normalizes invalid query parameters", () => {
    queryParams.next(convertToParamMap({ search: "  Alpha  ", status: "INVALID", page: "-5" }));
    expect(component.search()).toBe("Alpha");
    expect(component.selectedStatus()).toBe("ALL");
    expect(component.currentPage()).toBe(1);
  });

  it("synchronizes search with the URL", () => {
    component.searchInput.set("Backend");
    component.applySearch();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { search: "Backend", status: null, page: null } }));
  });

  it("refreshes the current filters", () => {
    component.setFilter("PAUSED");
    getJobs.mockClear();
    component.refresh();
    expect(getJobs).toHaveBeenCalledWith({ search: "", status: "PAUSED", page: 1, pageSize: 10 });
  });


  it("opens confirmation for an OPEN job", () => {
    component.openCloseModal(openJob);
    expect(component.selectedJob()).toEqual(openJob);
    expect(closeJob).not.toHaveBeenCalled();
  });

  it("opens confirmation for a PAUSED job", () => {
    component.openCloseModal(pausedJob);
    expect(component.selectedJob()).toEqual(pausedJob);
    expect(closeJob).not.toHaveBeenCalled();
  });

  it("does not open confirmation for a CLOSED job", () => {
    component.openCloseModal(closedJob);
    expect(component.selectedJob()).toBeNull();
    expect(closeJob).not.toHaveBeenCalled();
  });

  it("rejects a job outside the current list", () => {
    component.openCloseModal({ ...openJob, jobId: "UNKNOWN" });
    expect(component.selectedJob()).toBeNull();
  });

  it("cancels confirmation without changing data", () => {
    component.openCloseModal(openJob);
    component.cancelClose();
    expect(component.selectedJob()).toBeNull();
    expect(component.jobs()[0].status).toBe("OPEN");
    expect(closeJob).not.toHaveBeenCalled();
  });

  it("does not close without confirmation", () => {
    component.confirmClose();
    expect(closeJob).not.toHaveBeenCalled();
  });

  it("closes OPEN job with expected status and reloads", () => {
    component.openCloseModal(openJob);
    getJobs.mockReturnValueOnce(of(response([{ ...openJob, status: "CLOSED" }, pausedJob, closedJob])));
    component.confirmClose();
    expect(closeJob).toHaveBeenCalledWith("JOB-01", { expectedStatus: "OPEN" });
    expect(component.jobs()[0].status).toBe("CLOSED");
    expect(component.selectedJob()).toBeNull();
    expect(component.closeSuccess()).toContain("thành công");
  });

  it("closes PAUSED job with expected status", () => {
    closeJob.mockReturnValueOnce(of({ jobId: "JOB-02", status: "CLOSED", alreadyClosed: false }));
    component.openCloseModal(pausedJob);
    component.confirmClose();
    expect(closeJob).toHaveBeenCalledWith("JOB-02", { expectedStatus: "PAUSED" });
    expect(component.selectedJob()).toBeNull();
  });

  it("handles an already closed response", () => {
    closeJob.mockReturnValueOnce(of({ jobId: "JOB-01", status: "CLOSED", alreadyClosed: true }));
    component.openCloseModal(openJob);
    component.confirmClose();
    expect(component.closeSuccess()).toContain("đóng trước đó");
  });

  it("does not update status before the server responds", () => {
    const pending = new Subject<AdminCloseJobResponse>();
    closeJob.mockReturnValueOnce(pending);
    component.openCloseModal(openJob);
    component.confirmClose();
    expect(component.closing()).toBe(true);
    expect(component.jobs()[0].status).toBe("OPEN");
    pending.next({ jobId: "JOB-01", status: "CLOSED", alreadyClosed: false });
    pending.complete();
    expect(component.closing()).toBe(false);
  });

  it("prevents duplicate confirmation and cancellation while closing", () => {
    const pending = new Subject<AdminCloseJobResponse>();
    closeJob.mockReturnValueOnce(pending);
    component.openCloseModal(openJob);
    component.confirmClose();
    component.confirmClose();
    component.cancelClose();
    expect(closeJob).toHaveBeenCalledTimes(1);
    expect(component.selectedJob()).toEqual(openJob);
    pending.next({ jobId: "JOB-01", status: "CLOSED", alreadyClosed: false });
    pending.complete();
  });

  it("rejects a mismatched close response", () => {
    closeJob.mockReturnValueOnce(of({ jobId: "WRONG-ID", status: "CLOSED", alreadyClosed: false }));
    component.openCloseModal(openJob);
    component.confirmClose();
    expect(component.closeSuccess()).toBe("");
    expect(component.closeError()).toContain("không hợp lệ");
    expect(component.jobs()[0].status).toBe("OPEN");
  });


  it.each([0, 400, 403, 500])("handles list HTTP error %s", status => {
    getJobs.mockReturnValueOnce(fail(status));
    component.loadJobs();
    expect(component.error()).not.toBe("");
    expect(component.loading()).toBe(false);
    expect(component.jobs()).toEqual([]);
  });

  it("clears session and redirects on list HTTP 401", () => {
    getJobs.mockReturnValueOnce(fail(401));
    component.loadJobs();
    expect(clearSession).toHaveBeenCalled();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(["/login"], { replaceUrl: true });
  });

  it("retries a failed list request", () => {
    getJobs.mockReturnValueOnce(fail(500));
    component.loadJobs();
    expect(component.error()).not.toBe("");
    component.refresh();
    expect(component.error()).toBe("");
    expect(component.jobs().length).toBe(3);
  });

  it.each([0, 400, 500])("keeps close confirmation on HTTP %s without mutating job", status => {
    closeJob.mockReturnValueOnce(fail(status));
    component.openCloseModal(openJob);
    component.confirmClose();
    expect(component.closeError()).not.toBe("");
    expect(component.closeSuccess()).toBe("");
    expect(component.selectedJob()).toEqual(openJob);
    expect(component.jobs()[0].status).toBe("OPEN");
    expect(component.closing()).toBe(false);
  });

  it("reloads current data after a stale status conflict", () => {
    closeJob.mockReturnValueOnce(fail(409));
    getJobs.mockReturnValueOnce(of(response([{ ...openJob, status: "PAUSED" }])));
    component.openCloseModal(openJob);
    component.confirmClose();
    expect(component.closeError()).toContain("Trạng thái");
    expect(component.selectedJob()).toBeNull();
    expect(component.closeSuccess()).toBe("");
    expect(component.jobs()[0].status).toBe("PAUSED");
  });

  it.each([403, 404])("dismisses confirmation and reloads after HTTP %s", status => {
    closeJob.mockReturnValueOnce(fail(status));
    component.openCloseModal(openJob);
    getJobs.mockClear();
    component.confirmClose();
    expect(component.selectedJob()).toBeNull();
    expect(component.closeError()).not.toBe("");
    expect(component.closeSuccess()).toBe("");
    expect(getJobs).toHaveBeenCalledTimes(1);
  });

  it("clears session and redirects on close HTTP 401", () => {
    closeJob.mockReturnValueOnce(fail(401));
    component.openCloseModal(openJob);
    component.confirmClose();
    expect(clearSession).toHaveBeenCalled();
    expect(component.selectedJob()).toBeNull();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(["/login"], { replaceUrl: true });
  });


  it("renders all job rows and company names", () => {
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll(".jobs-table tbody tr").length).toBe(3);
    expect(root.textContent).toContain("Backend Developer");
    expect(root.textContent).toContain("Frontend Developer");
    expect(root.textContent).toContain("Alpha Technology");
    expect(root.textContent).toContain("Beta Software");
  });

  it("renders the correct status labels", () => {
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const labels = Array.from(root.querySelectorAll(".status-badge")).map(node => node.textContent?.trim());
    expect(labels).toEqual(["Đang tuyển", "Tạm dừng", "Đã đóng"]);
  });

  it("renders close buttons only for OPEN and PAUSED jobs", () => {
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const rows = Array.from(root.querySelectorAll(".jobs-table tbody tr"));
    expect(rows[0].querySelector("button")?.textContent).toContain("Đóng tin");
    expect(rows[1].querySelector("button")?.textContent).toContain("Đóng tin");
    expect(rows[2].querySelector("button")).toBeNull();
  });

  it("renders detail links for all job statuses", () => {
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll(".job-actions a").length).toBe(3);
  });

  it("renders empty state without job rows", () => {
    getJobs.mockReturnValueOnce(of(response([])));
    component.loadJobs();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain("Không tìm thấy tin tuyển dụng");
    expect(root.querySelector(".jobs-table")).toBeNull();
  });

  it("renders error state with retry action", () => {
    getJobs.mockReturnValueOnce(fail(500));
    component.loadJobs();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain("Không thể tải dữ liệu");
    expect(root.textContent).toContain("Thử lại");
  });

  it("renders loading state without stale rows", () => {
    const pending = new Subject<AdminJobsResponse>();
    getJobs.mockReturnValueOnce(pending);
    component.loadJobs();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain("Đang tải tin tuyển dụng");
    expect(root.querySelector(".jobs-table")).toBeNull();
    pending.next(response());
    pending.complete();
  });

  it("submits search using the HTML form", () => {
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const input = root.querySelector<HTMLInputElement>("#admin-job-search")!;
    input.value = "Backend";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    root.querySelector("form.search-form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(getJobs).toHaveBeenLastCalledWith({ search: "Backend", status: undefined, page: 1, pageSize: 10 });
  });


  it.each([200, 401])("Session isolation: ignores old GET response %s after account change", status => {
    const pending = new Subject<AdminJobsResponse>();
    getJobs.mockReturnValueOnce(pending);
    component.loadJobs();
    getAdminSessionKey.mockReturnValue("admin-session-B");
    if (status === 200) { pending.next(response()); pending.complete(); }
    else pending.error(new HttpErrorResponse({ status: 401 }));
    expect(component.result()).toBeNull();
    expect(component.loading()).toBe(false);
    expect(clearSession).not.toHaveBeenCalled();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(["/dashboard"], { replaceUrl: true });
  });

  it.each([200, 401])("Session isolation: ignores old PATCH response %s after account change", status => {
    const pending = new Subject<AdminCloseJobResponse>();
    closeJob.mockReturnValueOnce(pending);
    component.openCloseModal(openJob);
    component.confirmClose();
    const calls = getJobs.mock.calls.length;
    getAdminSessionKey.mockReturnValue("admin-session-B");
    if (status === 200) { pending.next({ jobId: openJob.jobId, status: "CLOSED", alreadyClosed: false }); pending.complete(); }
    else pending.error(new HttpErrorResponse({ status: 401 }));
    expect(component.result()).toBeNull();
    expect(component.selectedJob()).toBeNull();
    expect(component.closing()).toBe(false);
    expect(component.closeSuccess()).toBe("");
    expect(getJobs).toHaveBeenCalledTimes(calls);
    expect(clearSession).not.toHaveBeenCalled();
  });

  it("Session isolation: blocks stale close confirmation", () => {
    component.openCloseModal(openJob);
    getAdminSessionKey.mockReturnValue("admin-session-B");
    component.confirmClose();
    expect(closeJob).not.toHaveBeenCalled();
    expect(component.selectedJob()).toBeNull();
    expect(component.result()).toBeNull();
  });

  it("Session isolation: cancels GET after logout", () => {
    const pending = new Subject<AdminJobsResponse>();
    getJobs.mockReturnValueOnce(pending);
    component.loadJobs();
    fixture.detectChanges();
    getAdminSessionKey.mockReturnValue(null);
    window.dispatchEvent(new Event("storage"));
    expect(pending.observed).toBe(false);
    expect(component.result()).toBeNull();
    expect(component.loading()).toBe(false);
    expect(clearSession).not.toHaveBeenCalled();
  });

  it("Session isolation: cancels PATCH after logout", () => {
    fixture.detectChanges();
    const pending = new Subject<AdminCloseJobResponse>();
    closeJob.mockReturnValueOnce(pending);
    component.openCloseModal(openJob);
    component.confirmClose();
    expect(pending.observed).toBe(true);
    getAdminSessionKey.mockReturnValue(null);
    window.dispatchEvent(new Event("storage"));
    expect(pending.observed).toBe(false);
    expect(component.selectedJob()).toBeNull();
    expect(component.closing()).toBe(false);
    expect(clearSession).not.toHaveBeenCalled();
  });

  it("Session isolation: clears loaded jobs after account change", () => {
    fixture.detectChanges();
    expect(component.jobs().length).toBeGreaterThan(0);
    getAdminSessionKey.mockReturnValue("admin-session-B");
    window.dispatchEvent(new Event("storage"));
    expect(component.jobs()).toEqual([]);
    expect(component.result()).toBeNull();
    expect(clearSession).not.toHaveBeenCalled();
  });

});
