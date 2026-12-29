import { describe, expect, it } from "vitest";
import { ADMIN_JOB_STATUS_OPTIONS, canAdminCloseJob, getAdminJobStatusLabel } from "./admin-job.model";

describe("Admin Job Model - SCRUM-20", () => {
  it.each([
    ["OPEN", "Đang tuyển"],
    ["PAUSED", "Tạm dừng"],
    ["CLOSED", "Đã đóng"],
    ["ALL", "Tất cả"],
    ["UNKNOWN", "UNKNOWN"]
  ])("maps status %s to %s", (status, label) => {
    expect(getAdminJobStatusLabel(status)).toBe(label);
  });

  it.each(["OPEN", "PAUSED"])("allows Admin to close %s job", status => {
    expect(canAdminCloseJob(status)).toBe(true);
  });

  it.each(["CLOSED", "ALL", "UNKNOWN", ""])("does not allow closing %s", status => {
    expect(canAdminCloseJob(status)).toBe(false);
  });

  it("provides exactly four unique filter options", () => {
    const values = ADMIN_JOB_STATUS_OPTIONS.map(item => item.value);
    expect(values).toEqual(["ALL", "OPEN", "PAUSED", "CLOSED"]);
    expect(new Set(values).size).toBe(4);
  });
});
