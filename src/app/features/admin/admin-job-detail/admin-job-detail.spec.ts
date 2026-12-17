import { HttpErrorResponse } from "@angular/common/http";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from "@angular/router";
import { BehaviorSubject, of, Subject, throwError } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Auth } from "../../../core/services/auth";
import { AdminJobService } from "../../../core/services/admin-job.service";
import { AdminJobDetail, AdminCloseJobResponse } from "../../../core/models/admin-job.model";
import { AdminJobDetailPage } from "./admin-job-detail";

describe("AdminJobDetailPage - SCRUM-20", () => {
  let fixture: ComponentFixture<AdminJobDetailPage>;
  let component: AdminJobDetailPage;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const getJobDetail = vi.fn();
  const closeJob = vi.fn();
  const clearSession = vi.fn();
  const getAdminSessionKey = vi.fn();

  const openJob: AdminJobDetail = {
    jobId: "JOB-01", categoryId: "CAT-01", title: "Backend Developer",
    description: "Backend development", requirements: "CSharp", location: "Quy Nhon",
    jobType: "FULL_TIME", experience: "2 years", numberOfPositions: 2,
    salaryMin: 10000000, salaryMax: 15000000, deadline: "2027-01-01",
    status: "OPEN", createdAt: "2026-12-01T08:00:00Z",
    company: { companyId: "CO-01", name: "Alpha Technology", website: null, address: null, description: null },
    skills: [{ skillId: "SK-01", name: "CSharp" }]
  };

  function fail(status: number) {
    return throwError(() => new HttpErrorResponse({ status, statusText: "Failed" }));
  }

  beforeEach(async () => {
    vi.resetAllMocks();
    getAdminSessionKey.mockReturnValue('admin-session-A');
    params = new BehaviorSubject(convertToParamMap({ jobId: "JOB-01" }));
    getJobDetail.mockReturnValue(of(openJob));
    closeJob.mockReturnValue(of({ jobId: "JOB-01", status: "CLOSED", alreadyClosed: false }));
    await TestBed.configureTestingModule({
      imports: [AdminJobDetailPage],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params.asObservable() } },
        { provide: AdminJobService, useValue: { getJobDetail, closeJob } },
        { provide: Auth, useValue: { clearSession, getAdminSessionKey, hasAccessToken: () => getAdminSessionKey() !== null, isAuthenticated: () => true, currentRole: () => "ADMIN", getDisplayName: () => "Admin", logout: vi.fn() } }
      ]
    }).compileComponents();
    vi.spyOn(TestBed.inject(Router), "navigate").mockResolvedValue(true);
    fixture = TestBed.createComponent(AdminJobDetailPage);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it("creates the component", () => {
    expect(component).toBeTruthy();
  });

  it("loads job detail using the route identifier", () => {
    expect(getJobDetail).toHaveBeenCalledWith("JOB-01");
    expect(component.job()).toEqual(openJob);
    expect(component.jobId()).toBe("JOB-01");
  });

  it("loads another job when route changes", () => {
    const another = { ...openJob, jobId: "JOB-02", title: "Frontend Developer" };
    getJobDetail.mockReturnValueOnce(of(another));
    params.next(convertToParamMap({ jobId: "JOB-02" }));
    expect(getJobDetail).toHaveBeenLastCalledWith("JOB-02");
    expect(component.job()).toEqual(another);
  });

  it("rejects a missing job identifier", () => {
    getJobDetail.mockClear();
    params.next(convertToParamMap({}));
    expect(getJobDetail).not.toHaveBeenCalled();
    expect(component.job()).toBeNull();
    expect(component.error()).not.toBe("");
    expect(component.loading()).toBe(false);
  });

  it("shows loading until detail request completes", () => {
    const pending = new Subject<AdminJobDetail>();
    getJobDetail.mockReturnValueOnce(pending);
    component.loadJob();
    expect(component.loading()).toBe(true);
    expect(component.job()).toBeNull();
    pending.next(openJob);
    pending.complete();
    expect(component.loading()).toBe(false);
    expect(component.job()).toEqual(openJob);
  });

  it("cancels obsolete detail requests", () => {
    const oldRequest = new Subject<AdminJobDetail>();
    getJobDetail.mockReturnValueOnce(oldRequest);
    component.loadJob();
    const another = { ...openJob, jobId: "JOB-02" };
    getJobDetail.mockReturnValueOnce(of(another));
    params.next(convertToParamMap({ jobId: "JOB-02" }));
    expect(oldRequest.observed).toBe(false);
    oldRequest.next(openJob);
    expect(component.job()).toEqual(another);
  });

  it("rejects a mismatched detail response", () => {
    getJobDetail.mockReturnValueOnce(of({ ...openJob, jobId: "WRONG-ID" }));
    component.loadJob();
    expect(component.job()).toBeNull();
    expect(component.error()).toContain("không hợp lệ");
  });

  it.each(["OPEN", "PAUSED", "CLOSED"] as const)("loads detail for status %s", status => {
    getJobDetail.mockReturnValueOnce(of({ ...openJob, status }));
    component.loadJob();
    expect(component.job()?.status).toBe(status);
    expect(component.canClose()).toBe(status !== "CLOSED");
  });

  it("opens confirmation for OPEN job", () => {
    component.openCloseModal();
    expect(component.selectedJob()).toEqual(openJob);
    expect(closeJob).not.toHaveBeenCalled();
  });

  it("opens confirmation for PAUSED job", () => {
    const paused = { ...openJob, status: "PAUSED" as const };
    component.job.set(paused);
    component.openCloseModal();
    expect(component.selectedJob()).toEqual(paused);
  });

  it("does not open confirmation for CLOSED job", () => {
    component.job.set({ ...openJob, status: "CLOSED" });
    component.openCloseModal();
    expect(component.selectedJob()).toBeNull();
  });

  it("cancels confirmation without changing job", () => {
    component.openCloseModal();
    component.cancelClose();
    expect(component.selectedJob()).toBeNull();
    expect(component.job()?.status).toBe("OPEN");
    expect(closeJob).not.toHaveBeenCalled();
  });

  it("does not close without confirmation", () => {
    component.confirmClose();
    expect(closeJob).not.toHaveBeenCalled();
  });

  it.each(["OPEN", "PAUSED"] as const)("closes %s job and reloads detail", status => {
    component.job.set({ ...openJob, status });
    component.openCloseModal();
    getJobDetail.mockReturnValueOnce(of({ ...openJob, status: "CLOSED" }));
    component.confirmClose();
    expect(closeJob).toHaveBeenCalledWith("JOB-01", { expectedStatus: status });
    expect(component.selectedJob()).toBeNull();
    expect(component.job()?.status).toBe("CLOSED");
    expect(component.closeSuccess()).toContain("thành công");
  });

  it("handles idempotent close response", () => {
    closeJob.mockReturnValueOnce(of({ jobId: "JOB-01", status: "CLOSED", alreadyClosed: true }));
    getJobDetail.mockReturnValueOnce(of({ ...openJob, status: "CLOSED" }));
    component.openCloseModal();
    component.confirmClose();
    expect(component.closeSuccess()).toContain("đóng trước đó");
    expect(component.canClose()).toBe(false);
  });

  it("does not mutate job before server response", () => {
    const pending = new Subject<AdminCloseJobResponse>();
    closeJob.mockReturnValueOnce(pending);
    component.openCloseModal();
    component.confirmClose();
    expect(component.closing()).toBe(true);
    expect(component.job()?.status).toBe("OPEN");
    getJobDetail.mockReturnValueOnce(of({ ...openJob, status: "CLOSED" }));
    pending.next({ jobId: "JOB-01", status: "CLOSED", alreadyClosed: false });
    pending.complete();
    expect(component.closing()).toBe(false);
    expect(component.job()?.status).toBe("CLOSED");
  });

  it("prevents duplicate confirmation and cancellation during close", () => {
    const pending = new Subject<AdminCloseJobResponse>();
    closeJob.mockReturnValueOnce(pending);
    component.openCloseModal();
    component.confirmClose();
    component.confirmClose();
    component.cancelClose();
    expect(closeJob).toHaveBeenCalledTimes(1);
    expect(component.selectedJob()).toEqual(openJob);
    pending.next({ jobId: "JOB-01", status: "CLOSED", alreadyClosed: false });
    pending.complete();
  });

  it("rejects mismatched close response", () => {
    closeJob.mockReturnValueOnce(of({ jobId: "WRONG-ID", status: "CLOSED", alreadyClosed: false }));
    component.openCloseModal();
    component.confirmClose();
    expect(component.closeSuccess()).toBe("");
    expect(component.closeError()).toContain("không hợp lệ");
  });

  it("ignores obsolete close response after route changes", () => {
    const pending = new Subject<AdminCloseJobResponse>();
    closeJob.mockReturnValueOnce(pending);
    component.openCloseModal();
    component.confirmClose();
    const another = { ...openJob, jobId: "JOB-02" };
    getJobDetail.mockReturnValueOnce(of(another));
    params.next(convertToParamMap({ jobId: "JOB-02" }));
    expect(pending.observed).toBe(false);
    pending.next({ jobId: "JOB-01", status: "CLOSED", alreadyClosed: false });
    pending.complete();
    expect(component.job()).toEqual(another);
    expect(component.closeSuccess()).toBe("");
    expect(component.closing()).toBe(false);
  });


  it.each([0, 400, 403, 404, 500])("handles detail HTTP error %s", status => {
    getJobDetail.mockReturnValueOnce(fail(status));
    component.loadJob();
    expect(component.error()).not.toBe("");
    expect(component.job()).toBeNull();
    expect(component.loading()).toBe(false);
  });

  it("redirects to login on detail HTTP 401", () => {
    getJobDetail.mockReturnValueOnce(fail(401));
    component.loadJob();
    expect(clearSession).toHaveBeenCalled();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(["/login"], { replaceUrl: true });
  });

  it("retries a failed detail request", () => {
    getJobDetail.mockReturnValueOnce(fail(500));
    component.loadJob();
    expect(component.error()).not.toBe("");
    component.refresh();
    expect(component.error()).toBe("");
    expect(component.job()).toEqual(openJob);
  });

  it.each([0, 400, 500])("preserves job on close HTTP %s", status => {
    closeJob.mockReturnValueOnce(fail(status));
    component.openCloseModal();
    component.confirmClose();
    expect(component.closeError()).not.toBe("");
    expect(component.closeSuccess()).toBe("");
    expect(component.selectedJob()).toEqual(openJob);
    expect(component.job()?.status).toBe("OPEN");
    expect(component.closing()).toBe(false);
  });

  it("reloads detail after stale status conflict", () => {
    closeJob.mockReturnValueOnce(fail(409));
    getJobDetail.mockReturnValueOnce(of({ ...openJob, status: "PAUSED" }));
    component.openCloseModal();
    component.confirmClose();
    expect(component.closeError()).toContain("Trạng thái");
    expect(component.selectedJob()).toBeNull();
    expect(component.closeSuccess()).toBe("");
    expect(component.job()?.status).toBe("PAUSED");
  });

  it.each([403, 404])("dismisses confirmation and reloads after HTTP %s", status => {
    closeJob.mockReturnValueOnce(fail(status));
    component.openCloseModal();
    getJobDetail.mockClear();
    component.confirmClose();
    expect(component.selectedJob()).toBeNull();
    expect(component.closeError()).not.toBe("");
    expect(component.closeSuccess()).toBe("");
    expect(getJobDetail).toHaveBeenCalledTimes(1);
  });

  it("redirects to login on close HTTP 401", () => {
    closeJob.mockReturnValueOnce(fail(401));
    component.openCloseModal();
    component.confirmClose();
    expect(clearSession).toHaveBeenCalled();
    expect(component.selectedJob()).toBeNull();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(["/login"], { replaceUrl: true });
  });


  it.each([
    ["FULL_TIME", "Toàn thời gian"],
    ["PART_TIME", "Bán thời gian"],
    ["INTERNSHIP", "Thực tập"],
    ["CONTRACT", "Hợp đồng"],
    ["FREELANCE", "Freelance"],
    ["UNKNOWN", "UNKNOWN"]
  ])("maps job type %s to %s", (type, label) => {
    expect(component.jobTypeLabel(type)).toBe(label);
  });


  it("renders job detail information", () => {
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain("Backend Developer");
    expect(root.textContent).toContain("Alpha Technology");
    expect(root.textContent).toContain("Backend development");
    expect(root.textContent).toContain("CSharp");
    expect(root.textContent).toContain("Toàn thời gian");
  });

  it.each(["OPEN", "PAUSED"] as const)("renders close button for %s job", status => {
    component.job.set({ ...openJob, status });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const buttons = Array.from(root.querySelectorAll(".action-row button"));
    expect(buttons.some(button => button.textContent?.includes("Đóng tin tuyển dụng"))).toBe(true);
  });

  it("hides close button for CLOSED job", () => {
    component.job.set({ ...openJob, status: "CLOSED" });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const buttons = Array.from(root.querySelectorAll(".action-row button"));
    expect(buttons.some(button => button.textContent?.includes("Đóng tin tuyển dụng"))).toBe(false);
    expect(root.querySelector(".closed-note")).not.toBeNull();
  });

  it("renders missing salary as negotiable", () => {
    component.job.set({ ...openJob, salaryMin: null, salaryMax: null });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Thỏa thuận");
  });

  it("renders empty skill state", () => {
    component.job.set({ ...openJob, skills: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Chưa có kỹ năng được khai báo");
  });

  it("renders missing job error and retry action", () => {
    getJobDetail.mockReturnValueOnce(fail(404));
    component.loadJob();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Không tìm thấy tin tuyển dụng");
    expect(fixture.nativeElement.textContent).toContain("Thử lại");
  });

  it("renders loading state while fetching detail", () => {
    const pending = new Subject<AdminJobDetail>();
    getJobDetail.mockReturnValueOnce(pending);
    component.loadJob();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Đang tải tin tuyển dụng");
    expect(fixture.nativeElement.querySelector(".job-heading")).toBeNull();
    pending.next(openJob);
    pending.complete();
  });


  it.each([200, 401])("Session isolation: ignores old GET response %s after account change", status => {
    const pending = new Subject<AdminJobDetail>();
    getJobDetail.mockReturnValueOnce(pending);
    component.loadJob();
    expect(pending.observed).toBe(true);
    getAdminSessionKey.mockReturnValue("admin-session-B");
    if (status === 200) { pending.next(openJob); pending.complete(); }
    else pending.error(new HttpErrorResponse({ status: 401 }));
    expect(component.job()).toBeNull();
    expect(component.loading()).toBe(false);
    expect(clearSession).not.toHaveBeenCalled();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(["/dashboard"], { replaceUrl: true });
  });

  it.each([200, 401])("Session isolation: ignores old PATCH response %s after account change", status => {
    const pending = new Subject<AdminCloseJobResponse>();
    closeJob.mockReturnValueOnce(pending);
    component.openCloseModal();
    component.confirmClose();
    expect(pending.observed).toBe(true);
    const calls = getJobDetail.mock.calls.length;
    getAdminSessionKey.mockReturnValue("admin-session-B");
    if (status === 200) { pending.next({ jobId: openJob.jobId, status: "CLOSED", alreadyClosed: false }); pending.complete(); }
    else pending.error(new HttpErrorResponse({ status: 401 }));
    expect(component.job()).toBeNull();
    expect(component.selectedJob()).toBeNull();
    expect(component.closing()).toBe(false);
    expect(component.closeSuccess()).toBe("");
    expect(getJobDetail).toHaveBeenCalledTimes(calls);
    expect(clearSession).not.toHaveBeenCalled();
  });

  it("Session isolation: blocks stale close confirmation", () => {
    component.openCloseModal();
    getAdminSessionKey.mockReturnValue("admin-session-B");
    component.confirmClose();
    expect(closeJob).not.toHaveBeenCalled();
    expect(component.selectedJob()).toBeNull();
    expect(component.job()).toBeNull();
  });

  it("Session isolation: cancels GET after logout", () => {
    fixture.detectChanges();
    const pending = new Subject<AdminJobDetail>();
    getJobDetail.mockReturnValueOnce(pending);
    component.loadJob();
    expect(pending.observed).toBe(true);
    getAdminSessionKey.mockReturnValue(null);
    window.dispatchEvent(new Event("storage"));
    expect(pending.observed).toBe(false);
    expect(component.job()).toBeNull();
    expect(component.loading()).toBe(false);
    expect(clearSession).not.toHaveBeenCalled();
  });

  it("Session isolation: cancels PATCH after logout", () => {
    fixture.detectChanges();
    const pending = new Subject<AdminCloseJobResponse>();
    closeJob.mockReturnValueOnce(pending);
    component.openCloseModal();
    component.confirmClose();
    expect(pending.observed).toBe(true);
    getAdminSessionKey.mockReturnValue(null);
    window.dispatchEvent(new Event("storage"));
    expect(pending.observed).toBe(false);
    expect(component.selectedJob()).toBeNull();
    expect(component.closing()).toBe(false);
    expect(clearSession).not.toHaveBeenCalled();
  });

  it("Session isolation: clears loaded detail after account change", () => {
    fixture.detectChanges();
    expect(component.job()).toEqual(openJob);
    getAdminSessionKey.mockReturnValue("admin-session-B");
    window.dispatchEvent(new Event("storage"));
    expect(component.job()).toBeNull();
    expect(component.selectedJob()).toBeNull();
    expect(clearSession).not.toHaveBeenCalled();
  });

});
