
import { ApiDate } from '../../../shared/ui/api-date';
import { computed } from '@angular/core';
import { InterviewActions, scheduleContext } from '../interview-actions/interview-actions';
import { RecruiterInterview } from '../../../core/services/recruiter-interviews';
import {
    HttpErrorResponse,
    HttpResponse
} from '@angular/common/http';

import {
    Component,
    DestroyRef,
    inject,
    signal
} from '@angular/core';

import {
    ActivatedRoute,
    Router,
    RouterLink
} from '@angular/router';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Subscription } from 'rxjs';
import { Auth } from '../../../core/services/auth';

import {
    RecruiterApplicationDetailResponse,
    ApplicationStatus,
    getAllowedApplicationTransitions,
    canTransitionApplicationStatus,
    getApplicationStatusLabel
} from '../../../core/models/recruiter-application.model';

import {
    RecruiterApplicationService
} from '../../../core/services/recruiter-application.service';

import { WorkspaceLayout } from '../../../shared/layout/workspace-layout/workspace-layout';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { UiCard } from '../../../shared/ui/card/ui-card';
import { PageState } from '../../../shared/ui/page-state/page-state';
import { UiDialog } from '../../../shared/ui/dialog/ui-dialog';

@Component({
    selector: 'app-recruiter-application-detail',
    standalone: true,
    imports: [RouterLink, ApiDate, WorkspaceLayout, RecruitlyButton, UiCard, PageState, UiDialog, InterviewActions],
    templateUrl: './recruiter-application-detail.html',
    styleUrl: './recruiter-application-detail.css'
})
export class RecruiterApplicationDetail {

    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly auth = inject(Auth);
    private readonly service = inject(RecruiterApplicationService);
    private readonly destroyRef = inject(DestroyRef);

    private activeRequest?: Subscription;
    private activeDownloadRequest?: Subscription;
    private activeStatusRequest?: Subscription;

    jobId = '';
    applicationId = '';

    readonly loading = signal(false);
    readonly error = signal('');

    readonly updatingStatus = signal(false);
    readonly statusError = signal("");
    readonly statusSuccess = signal("");
    readonly pendingTransition = signal<{ expectedStatus: ApplicationStatus; targetStatus: ApplicationStatus; expectedVersion: number } | null>(null);

    readonly downloading = signal(false);
    readonly downloadError = signal('');

    readonly application =
        signal<RecruiterApplicationDetailResponse | null>(null);

    private readonly applicationSession = signal<string | null>(null);
    readonly scheduling = computed(() => {
        const key = this.auth.getRecruiterSessionKey?.();
        const row = this.application();
        return key && key === this.applicationSession() && row?.jobId === this.jobId && row?.applicationId === this.applicationId
            ? scheduleContext(row) : null;
    });

    interviewCreated(row: RecruiterInterview): void {
        if (this.scheduling()?.jobId !== row.jobId || this.scheduling()?.applicationId !== row.applicationId) return;
        this.load();
        void this.router.navigate(['/recruiter/interviews', row.interviewId]);
    }

    constructor() {
        this.route.paramMap
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(params => {

                this.activeDownloadRequest?.unsubscribe();

                this.activeStatusRequest?.unsubscribe();
                this.pendingTransition.set(null);
                this.statusError.set("");
                this.statusSuccess.set("");

                this.jobId = params.get('jobId') ?? '';

                this.applicationId =
                    params.get('applicationId') ?? '';

                this.load();
            });
    }

    load(): void {
        this.applicationSession.set(this.auth.getRecruiterSessionKey?.() ?? null);
        this.activeRequest?.unsubscribe();
        this.activeDownloadRequest?.unsubscribe();

        this.error.set('');
        this.downloadError.set('');
        this.application.set(null);

        if (!this.jobId || !this.applicationId) {
            this.error.set(
                'Thông tin hồ sơ không hợp lệ.'
            );

            this.loading.set(false);
            return;
        }

        this.loading.set(true);

        this.activeRequest = this.service
            .getApplicationDetail(
                this.jobId,
                this.applicationId
            )
            .pipe(
                takeUntilDestroyed(this.destroyRef),
                finalize(() => this.loading.set(false))
            )
            .subscribe({
                next: response => {
                    this.application.set(response);
                },

                error: (err: HttpErrorResponse) => {
                    switch (err.status) {
                        case 401:
                            this.error.set(
                                'Phiên đăng nhập đã hết hạn.'
                            );

                            this.handleUnauthorized();
                            break;

                        case 403:
                            this.error.set(
                                'Bạn không có quyền xem hồ sơ này.'
                            );
                            break;

                        case 404:
                            this.error.set(
                                'Không tìm thấy hồ sơ hoặc bạn không có quyền truy cập.'
                            );
                            break;

                        case 0:
                            this.error.set(
                                'Không thể kết nối đến Backend.'
                            );
                            break;

                        default:
                            this.error.set(
                                'Không thể tải chi tiết hồ sơ. Vui lòng thử lại.'
                            );
                    }
                }
            });
    }

    getStatusLabel(status: string): string {
        return getApplicationStatusLabel(status);
    }

    getAllowedTransitions(status: ApplicationStatus, hasInterviewResult: boolean): ApplicationStatus[] {
        return getAllowedApplicationTransitions(status, hasInterviewResult === true);
    }

    getActionLabel(target: ApplicationStatus): string {
        switch (target) {
            case "UNDER_REVIEW": return "Xem xét hồ sơ";
            case "SHORTLISTED": return "Sơ tuyển";
            case "REJECTED": return "Từ chối";
            case "ACCEPTED": return "Chấp nhận";
            default: return this.getStatusLabel(target);
        }
    }

    requestStatusUpdate(target: ApplicationStatus): void {
        const item = this.application();
        if (!item || this.loading() || this.updatingStatus() || this.pendingTransition() ||
            item.jobId !== this.jobId || item.applicationId !== this.applicationId ||
            !canTransitionApplicationStatus(item.status, target, item.hasInterviewResult === true)) return;

        if (!Number.isSafeInteger(item.statusVersion) || item.statusVersion < 0) {
            this.statusError.set("Phi\u00ean b\u1ea3n h\u1ed3 s\u01a1 kh\u00f4ng h\u1ee3p l\u1ec7. Vui l\u00f2ng t\u1ea3i l\u1ea1i.");
            this.statusSuccess.set("");
            return;
        }

        this.statusError.set("");
        this.statusSuccess.set("");
        this.pendingTransition.set({ expectedStatus: item.status, targetStatus: target, expectedVersion: item.statusVersion });
    }

    cancelStatusUpdate(): void {
        if (!this.updatingStatus()) this.pendingTransition.set(null);
    }

    confirmStatusUpdate(): void {
        const item = this.application();
        const transition = this.pendingTransition();
        if (!item || !transition || this.loading() || this.updatingStatus() ||
            item.jobId !== this.jobId || item.applicationId !== this.applicationId) return;

        if (!Number.isSafeInteger(item.statusVersion) || item.statusVersion < 0 ||
            item.statusVersion !== transition.expectedVersion ||
            item.status !== transition.expectedStatus ||
            !canTransitionApplicationStatus(item.status, transition.targetStatus, item.hasInterviewResult === true)) {
            this.pendingTransition.set(null);
            this.statusSuccess.set("");
            this.statusError.set("D\u1eef li\u1ec7u h\u1ed3 s\u01a1 \u0111\u00e3 thay \u0111\u1ed5i. Vui l\u00f2ng x\u00e1c nh\u1eadn l\u1ea1i.");
            this.load();
            return;
        }

        this.statusError.set("");
        this.statusSuccess.set("");
        this.updatingStatus.set(true);

        this.activeStatusRequest = this.service.updateApplicationStatus(
            this.jobId, this.applicationId, transition
        ).pipe(
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.updatingStatus.set(false))
        ).subscribe({
            next: () => {
                this.pendingTransition.set(null);
                this.statusSuccess.set("Cập nhật trạng thái hồ sơ thành công.");
                this.load();
            },
            error: (err: HttpErrorResponse) => {
                this.pendingTransition.set(null);
                switch (err.status) {
                    case 401:
                        this.statusError.set("Phiên đăng nhập đã hết hạn.");
                        this.handleUnauthorized();
                        break;
                    case 403:
                        this.statusError.set("Bạn không có quyền cập nhật hồ sơ này.");
                        this.load();
                        break;
                    case 404:
                        this.statusError.set("Không tìm thấy hồ sơ hoặc hồ sơ không thuộc quyền truy cập.");
                        this.load();
                        break;
                    case 409:
                        this.statusError.set("Trạng thái hồ sơ đã thay đổi hoặc thao tác không hợp lệ. Vui lòng kiểm tra lại dữ liệu.");
                        this.load();
                        break;
                    case 400:
                        this.statusError.set("Yêu cầu cập nhật trạng thái không hợp lệ.");
                        break;
                    case 0:
                        this.statusError.set("Mất kết nối. Chưa thể xác nhận kết quả cập nhật. Vui lòng kiểm tra lại trạng thái.");
                        this.load();
                        break;
                    default:
                        this.statusError.set("Không thể xác nhận kết quả cập nhật. Vui lòng kiểm tra lại hồ sơ.");
                        this.load();
                }
            }
        });
    }

    private handleUnauthorized(): void {
        this.auth.clearSession();

        void this.router.navigate(['/login'], {
            replaceUrl: true
        });
    }

    // SCRUM-186 - Secure Submitted CV Download
    downloadCv(): void {
        const item = this.application();

        if (
            !item ||
            !item.cvId ||
            this.loading() ||
            this.downloading() ||
            !this.jobId ||
            !this.applicationId ||
            item.applicationId !== this.applicationId ||
            item.jobId !== this.jobId
        ) {
            return;
        }

        const requestedJobId = this.jobId;
        const requestedApplicationId = this.applicationId;

        this.downloadError.set('');
        this.downloading.set(true);

        this.activeDownloadRequest = this.service
            .downloadSubmittedCv(
                requestedJobId,
                requestedApplicationId
            )
            .pipe(
                takeUntilDestroyed(this.destroyRef),
                finalize(() => this.downloading.set(false))
            )
            .subscribe({
                next: response => {
                    if (
                        requestedJobId !== this.jobId ||
                        requestedApplicationId !== this.applicationId
                    ) {
                        return;
                    }

                    if (!response.body || response.body.size === 0) {
                        this.downloadError.set(
                            'File CV không có dữ liệu.'
                        );
                        return;
                    }

                    this.saveCvFile(
                        response,
                        requestedApplicationId
                    );
                },

                error: (err: HttpErrorResponse) => {
                    switch (err.status) {
                        case 401:
                            this.downloadError.set(
                                'Phiên đăng nhập đã hết hạn.'
                            );

                            this.handleUnauthorized();
                            break;

                        case 403:
                            this.downloadError.set(
                                'Bạn không có quyền tải CV này.'
                            );
                            break;

                        case 404:
                            this.downloadError.set(
                                'Không tìm thấy CV đã nộp hoặc CV không khả dụng.'
                            );
                            break;

                        case 0:
                            this.downloadError.set(
                                'Không thể kết nối đến Backend.'
                            );
                            break;

                        default:
                            this.downloadError.set(
                                'Không thể tải CV. Vui lòng thử lại.'
                            );
                    }
                }
            });
    }

    private saveCvFile(
        response: HttpResponse<Blob>,
        applicationId: string
    ): void {
        const blob = response.body;

        if (!blob) {
            return;
        }

        const filename = this.resolveFilename(
            response,
            applicationId
        );

        let objectUrl: string | undefined;
        let link: HTMLAnchorElement | undefined;

        try {
            objectUrl = URL.createObjectURL(blob);

            link = document.createElement('a');

            link.href = objectUrl;
            link.download = filename;
            link.style.display = 'none';

            document.body.appendChild(link);

            link.click();
        } catch {
            this.downloadError.set(
                'Không thể lưu file CV trên thiết bị.'
            );
        } finally {
            link?.remove();

            if (objectUrl) {
                const url = objectUrl;

                setTimeout(() => {
                    URL.revokeObjectURL(url);
                }, 1000);
            }
        }
    }

    private resolveFilename(
        response: HttpResponse<Blob>,
        applicationId: string
    ): string {

        const disposition =
            response.headers.get('Content-Disposition') ?? '';

        const contentType =
            response.headers.get('Content-Type') ||
            response.body?.type ||
            '';

        let filename = '';

        const utf8Match = disposition.match(
            /filename\*\s*=\s*UTF-8''([^;]+)/i
        );

        if (utf8Match?.[1]) {
            try {
                filename = decodeURIComponent(
                    utf8Match[1].trim()
                );
            } catch {
                filename = '';
            }
        }

        if (!filename) {
            const normalMatch = disposition.match(
                /filename\s*=\s*(?:"([^"]+)"|([^;]+))/i
            );

            filename =
                normalMatch?.[1] ||
                normalMatch?.[2]?.trim() ||
                '';
        }

        filename = filename
            .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
            .trim();

        if (
            filename &&
            filename !== '.' &&
            filename !== '..'
        ) {
            return filename;
        }

        const mime = contentType
            .split(';')[0]
            .trim()
            .toLowerCase();

        let extension = '';

        if (mime === 'application/pdf') {
            extension = '.pdf';
        } else if (
            mime ===
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        ) {
            extension = '.docx';
        }

        const safeId = applicationId.replace(
            /[^a-zA-Z0-9_-]/g,
            '_'
        );
        return `CV-${safeId}${extension}`;
    }
}
