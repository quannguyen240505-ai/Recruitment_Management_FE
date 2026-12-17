export type ApplicationStatus =
    | 'APPLIED'
    | 'UNDER_REVIEW'
    | 'SHORTLISTED'
    | 'INTERVIEW'
    | 'ACCEPTED'
    | 'REJECTED'
    | 'CANCELLED';

export interface RecruiterApplicationResponse {
    statusVersion: number;
    applicationId: string;
    jobId: string;
    candidateId: string;
    candidateName: string;
    candidateEmail: string;
    cvId: string | null;
    status: ApplicationStatus;
    appliedAtUtc: string;
}

export interface RecruiterApplicationDetailResponse
    extends RecruiterApplicationResponse {
    canScheduleInterview: boolean;
    interviewId: string | null;
    hasInterviewResult: boolean;

    jobTitle: string;
    candidatePhoneNumber: string | null;
    coverLetter: string | null;
}

export interface RecruiterApplicationsResponse {
    jobId: string;
    jobTitle: string;
    items: RecruiterApplicationResponse[];
    totalCount: number;
    page: number;
    pageSize: number;
    totalPages: number;
}

export interface RecruiterApplicationFilters {
    search?: string;
    status?: ApplicationStatus;
    page?: number;
    pageSize?: number;
}

export const APPLICATION_STATUS_OPTIONS: {
    value: ApplicationStatus;
    label: string;
}[] = [
        { value: 'APPLIED', label: 'Đã ứng tuyển' },
        { value: 'UNDER_REVIEW', label: 'Đang xem xét' },
        { value: 'SHORTLISTED', label: 'Đã sơ tuyển' },
        { value: 'INTERVIEW', label: 'Phỏng vấn' },
        { value: 'ACCEPTED', label: 'Được chấp nhận' },
        { value: 'REJECTED', label: 'Bị từ chối' },
        { value: 'CANCELLED', label: 'Đã hủy' }
    ];

export function getApplicationStatusLabel(
    status: string
): string {
    return APPLICATION_STATUS_OPTIONS.find(
        item => item.value === status
    )?.label ?? status;
}

export interface UpdateApplicationStatusRequest {
    expectedStatus: ApplicationStatus;
    targetStatus: ApplicationStatus;
    expectedVersion: number;
}

export interface UpdateApplicationStatusResponse {
    statusVersion: number;
    applicationId: string;
    jobId: string;
    previousStatus: ApplicationStatus;
    status: ApplicationStatus;
    changedByUserId: string;
    changedAtUtc: string;
}

// SCRUM-32: Allowed recruiter actions for the current workflow.
export function getAllowedApplicationTransitions(
    status: ApplicationStatus,
    hasInterviewResult = false
): ApplicationStatus[] {
    switch (status) {
        case "APPLIED":
            return ["UNDER_REVIEW"];
        case "UNDER_REVIEW":
            return ["SHORTLISTED", "REJECTED"];
        case "SHORTLISTED":
            return ["REJECTED"];
        case "INTERVIEW":
            return hasInterviewResult === true ? ["ACCEPTED", "REJECTED"] : [];
        default:
            return [];
    }
}

export function canTransitionApplicationStatus(
    current: ApplicationStatus,
    target: ApplicationStatus,
    hasInterviewResult = false
): boolean {
    return getAllowedApplicationTransitions(current, hasInterviewResult).includes(target);
}
