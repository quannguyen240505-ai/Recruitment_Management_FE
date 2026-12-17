import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { Auth } from '../../../core/services/auth';
import { InterviewSchedulePayload, RecruiterInterview, RecruiterInterviewsService } from '../../../core/services/recruiter-interviews';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';

export interface ScheduleContext { jobId: string; applicationId: string; statusVersion: number; }
export function scheduleContext(value: unknown): ScheduleContext | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const version = row['statusVersion'];
  if (row['status'] !== 'SHORTLISTED' || row['canScheduleInterview'] !== true || row['interviewId'] !== null ||
      typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0 ||
      typeof row['jobId'] !== 'string' || !row['jobId'].trim() ||
      typeof row['applicationId'] !== 'string' || !row['applicationId'].trim()) return null;
  return { jobId: row['jobId'], applicationId: row['applicationId'], statusVersion: version };
}

export function localTime(utc: string): string {
  const date = new Date(utc);
  return Number.isFinite(date.getTime()) ? new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 23) : '';
}

export function schedulePayload(time: string, mode: 'ONLINE' | 'OFFLINE', link: string, location: string,
  now: number, original?: string): InterviewSchedulePayload | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/.test(time)) return null;
  const date = new Date(time);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= now) return null;
  // Reject invalid calendar dates and local times normalized by Date (e.g. a DST gap).
  const normalized = time.length === 16 ? time + ':00.000' : time.length === 19 ? time + '.000' : time.padEnd(23, '0');
  if (localTime(date.toISOString()) !== normalized) return null;
  const scheduledAtUtc = original && localTime(original) === normalized ? original : date.toISOString();
  if (mode === 'ONLINE') {
    const meetingLink = link.trim();
    if (meetingLink.length > 2048 || !/^https?:\/\//i.test(meetingLink) || /\s/.test(meetingLink)) return null;
    try { const parsed = new URL(meetingLink); if (!parsed.hostname || !['http:', 'https:'].includes(parsed.protocol)) return null; } catch { return null; }
    return { scheduledAtUtc, mode, meetingLink, location: null };
  }
  const address = location.trim();
  return address && address.length <= 500 ? { scheduledAtUtc, mode, meetingLink: null, location: address } : null;
}

type Action = 'create' | 'schedule' | 'result';
@Component({
  selector: 'app-interview-actions', standalone: true, imports: [RecruitlyButton],
  templateUrl: './interview-actions.html', styleUrl: './interview-actions.css',
})
export class InterviewActions {
  readonly application = input<ScheduleContext | null>(null);
  readonly interview = input<RecruiterInterview | null>(null);
  readonly saved = output<RecruiterInterview>();
  readonly refreshRequested = output<void>();
  private readonly api = inject(RecruiterInterviewsService);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private generation = 0;
  private readonly owner = this.auth.getRecruiterSessionKey();
  readonly sameSession = computed(() => !!this.owner && this.auth.getRecruiterSessionKey() === this.owner);
  readonly action = signal<Action | null>(null);
  readonly time = signal('');
  readonly mode = signal<'ONLINE' | 'OFFLINE'>('ONLINE');
  readonly meetingLink = signal('');
  readonly location = signal('');
  readonly note = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly needsRefresh = signal(false);
  private openedApplication: ScheduleContext | null = null;
  private openedInterview: RecruiterInterview | null = null;

  constructor() {
    effect(() => {
      this.application(); this.interview(); this.sameSession();
      untracked(() => this.reset());
    });
    this.destroyRef.onDestroy(() => { this.generation++; this.request?.unsubscribe(); });
  }

  canOpen(action: Action): boolean {
    if (!this.sameSession() || this.busy() || this.needsRefresh()) return false;
    if (action === 'create') return !!this.application();
    const row = this.interview();
    if (!row || !Number.isSafeInteger(row.version) || row.version < 1) return false;
    const time = Date.parse(row.scheduledAtUtc);
    return Number.isFinite(time) && (action === 'schedule' ? !row.hasResult && time > Date.now() : time < Date.now());
  }

  open(action: Action): void {
    if (this.action() || !this.canOpen(action)) return;
    const row = this.interview();
    this.openedApplication = this.application(); this.openedInterview = row;
    this.time.set(row ? localTime(row.scheduledAtUtc) : '');
    this.mode.set(row?.mode ?? 'ONLINE');
    this.meetingLink.set(row?.meetingLink ?? ''); this.location.set(row?.location ?? '');
    this.note.set(row?.resultNote ?? ''); this.error.set(''); this.action.set(action);
  }

  setMode(value: string): void { if (value === 'ONLINE' || value === 'OFFLINE') this.mode.set(value); }
  cancel(): void { if (!this.busy()) this.reset(); }
  refresh(): void { if (!this.busy() && this.sameSession()) { this.reset(); this.refreshRequested.emit(); } }
  private reset(): void {
    this.generation++; this.request?.unsubscribe(); this.busy.set(false);
    this.action.set(null); this.error.set(''); this.needsRefresh.set(false);
    this.openedApplication = null; this.openedInterview = null;
  }

  submit(): void {
    const action = this.action();
    if (!action || this.busy() || this.needsRefresh() || !this.sameSession()) return;
    if (this.openedApplication !== this.application() || this.openedInterview !== this.interview()) {
      this.error.set('Dữ liệu đã thay đổi. Vui lòng tải lại.'); this.needsRefresh.set(true); return;
    }
    if (!this.canOpen(action)) { this.error.set('Lịch không còn đủ điều kiện thao tác. Vui lòng tải lại.'); this.needsRefresh.set(true); return; }
    const row = this.openedInterview;
    const context = this.openedApplication;
    let body: InterviewSchedulePayload | null = null;
    const note = this.note().trim();
    if (action === 'result') {
      if (!note || note.length > 2000) { this.error.set('Ghi chú kết quả cần từ 1 đến 2000 ký tự.'); return; }
    } else {
      body = schedulePayload(this.time(), this.mode(), this.meetingLink(), this.location(), Date.now(), row?.scheduledAtUtc);
      if (!body) { this.error.set('Chọn thời gian trong tương lai và nhập liên kết HTTP(S) hoặc địa điểm hợp lệ.'); return; }
    }
    this.error.set(''); this.busy.set(true);
    const generation = ++this.generation;
    const current = () => generation === this.generation && this.sameSession() &&
      context === this.application() && row === this.interview();
    const request = action === 'create' ? this.api.create(context!.jobId, context!.applicationId, { ...body!, expectedApplicationVersion: context!.statusVersion }) :
      action === 'schedule' ? this.api.reschedule(row!.interviewId, { ...body!, expectedVersion: row!.version }) :
      this.api.recordResult(row!.interviewId, { resultNote: note, expectedVersion: row!.version });
    this.request = request.subscribe({
      next: response => {
        if (!current()) return;
        this.busy.set(false);
        if (!response?.interviewId || response.jobId !== (row?.jobId ?? context?.jobId) ||
            response.applicationId !== (row?.applicationId ?? context?.applicationId) || (row && response.interviewId !== row.interviewId)) {
          this.error.set('Phản hồi không khớp dữ liệu. Vui lòng tải lại.'); this.needsRefresh.set(true); return;
        }
        this.reset(); this.saved.emit(response);
      },
      error: (err: HttpErrorResponse) => {
        if (!current()) return;
        this.busy.set(false);
        if (err.status === 401) { this.auth.clearSession(); void this.router.navigate(['/login'], { replaceUrl: true }); }
        else if (err.status === 409 || err.status === 404 || err.status === 403) {
          this.error.set(err.status === 409 ? 'Lịch hoặc hồ sơ đã thay đổi. Vui lòng tải lại trước khi thao tác.' : 'Không tìm thấy hoặc không có quyền thao tác. Vui lòng tải lại.');
          this.needsRefresh.set(true);
        } else if (err.status === 400) this.error.set('Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.');
        else this.error.set('Không thể xác nhận kết quả thao tác. Vui lòng tải lại để kiểm tra trước khi thử lại.');
        if (err.status === 0 || err.status >= 500) this.needsRefresh.set(true);
      },
    });
  }
}
