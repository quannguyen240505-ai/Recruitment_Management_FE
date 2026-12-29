export type AdminJobStatus = "OPEN" | "PAUSED" | "CLOSED";

export type AdminJobStatusFilter = AdminJobStatus | "ALL";

export interface AdminJobSummary {
  jobId: string;
  title: string;
  companyName: string;
  status: AdminJobStatus;
  deadline: string;
  createdAt: string;
}

export interface AdminJobsResponse {
  items: AdminJobSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminJobFilters {
  search?: string;
  status?: AdminJobStatus;
  page?: number;
  pageSize?: number;
}

export interface AdminJobCompany {
  companyId: string;
  name: string;
  website: string | null;
  address: string | null;
  description: string | null;
}

export interface AdminJobSkill {
  skillId: string;
  name: string;
}

export interface AdminJobDetail {
  jobId: string;
  categoryId: string;
  title: string;
  description: string;
  requirements: string;
  location: string;
  jobType: string;
  experience: string;
  numberOfPositions: number;
  salaryMin: number | null;
  salaryMax: number | null;
  deadline: string;
  status: AdminJobStatus;
  createdAt: string;
  company: AdminJobCompany;
  skills: AdminJobSkill[];
}

export interface AdminCloseJobRequest {
  expectedStatus: AdminJobStatus;
}

export interface AdminCloseJobResponse {
  jobId: string;
  status: "CLOSED";
  alreadyClosed: boolean;
}

export const ADMIN_JOB_STATUS_OPTIONS: { value: AdminJobStatusFilter; label: string }[] = [
  { value: "ALL", label: "Tất cả" },
  { value: "OPEN", label: "Đang tuyển" },
  { value: "PAUSED", label: "Tạm dừng" },
  { value: "CLOSED", label: "Đã đóng" }
 ];

export function getAdminJobStatusLabel(status: string): string {
  return ADMIN_JOB_STATUS_OPTIONS.find(item => item.value === status)?.label ?? status;
}

export function canAdminCloseJob(status: string): boolean {
  return status === "OPEN" || status === "PAUSED";
}
