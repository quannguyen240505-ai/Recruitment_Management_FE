import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';

import {
    Component,
    DestroyRef,
    inject,
    signal
} from '@angular/core';

import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Subscription } from 'rxjs';

import {
    RecruiterApplicationDetailResponse,
    getApplicationStatusLabel
} from '../../../core/models/recruiter-application.model';

import {
    RecruiterApplicationService
} from '../../../core/services/recruiter-application.service';

@Component({
    selector: 'app-recruiter-application-detail',
    standalone: true,
    imports: [RouterLink, DatePipe],
    templateUrl: './recruiter-application-detail.html',
    styleUrl: './recruiter-application-detail.css'
})
export class RecruiterApplicationDetail {

    private readonly route = inject(ActivatedRoute);
    private readonly service = inject(RecruiterApplicationService);
    private readonly destroyRef = inject(DestroyRef);

    private activeRequest?: Subscription;

    readonly jobId =
        this.route.snapshot.paramMap.get('jobId') ?? '';

    readonly applicationId =
        this.route.snapshot.paramMap.get('applicationId') ?? '';

    readonly loading = signal(false);
    readonly error = signal('');

    readonly application =
        signal<RecruiterApplicationDetailResponse | null>(null);

    constructor() {
        this.load();
    }

    load(): void {
        this.activeRequest?.unsubscribe();

        this.error.set('');
        this.application.set(null);

        if (!this.jobId || !this.applicationId) {
            this.error.set('Thông tin hồ sơ không hợp lệ.');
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
                            this.error.set('Phiên đăng nhập đã hết hạn.');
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
}