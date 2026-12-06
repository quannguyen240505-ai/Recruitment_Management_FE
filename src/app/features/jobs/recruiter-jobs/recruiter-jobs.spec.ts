import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Auth } from '../../../core/services/auth';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CloseJobResponse,
  JobService,
  RecruiterJobsResponse
} from '../../../core/services/job';

import { RecruiterJobs } from './recruiter-jobs';

describe('RecruiterJobs - SCRUM-141 / SCRUM-194', () => {
  let component: RecruiterJobs;
  let fixture: ComponentFixture<RecruiterJobs>;

  const getRecruiterJobs = vi.fn();
  const closeJob = vi.fn();
  const clearSession = vi.fn();

  let originalShowModal: PropertyDescriptor | undefined;
  let originalClose: PropertyDescriptor | undefined;

  function mockResponse(): RecruiterJobsResponse {
    return {
      items: [
        {
          jobId: 'job-001',
          title: 'Angular Developer',
          companyName: 'Recruitly Company',
          status: 'OPEN',
          createdAt: '2026-11-01T00:00:00Z',
          deadline: '2026-12-31T00:00:00Z'
        }
      ],
      totalCount: 1,
      page: 1,
      pageSize: 10,
      totalPages: 1
    };
  }

  beforeEach(async () => {
    originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
    originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');

    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      writable: true,
      value: function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
      }
    });

    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      writable: true,
      value: function (this: HTMLDialogElement) {
        this.removeAttribute('open');
      }
    });
    clearSession.mockReset();

    getRecruiterJobs.mockReset();
    getRecruiterJobs.mockReturnValue(of(mockResponse()));

    closeJob.mockReset();

    closeJob.mockReturnValue(
      of({
        jobId: 'job-001',
        status: 'CLOSED',
        alreadyClosed: false
      })
    );

    await TestBed.configureTestingModule({
      imports: [RecruiterJobs],
      providers: [
        provideRouter([]),
        {
          provide: Auth,
          useValue: {
            clearSession,
            isAuthenticated: vi.fn(() => true),
            currentRole: vi.fn(() => 'RECRUITER'), getDisplayName: () => "",
            logout: vi.fn()
          }
        },
        {
          provide: JobService,
          useValue: {
            getRecruiterJobs,
            closeJob
          }
        }
      ]
    }).compileComponents();

    vi.spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);

    fixture = TestBed.createComponent(RecruiterJobs);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });
  afterEach(() => {
    try {
      TestBed.resetTestingModule();
    } finally {
      if (originalShowModal) {
        Object.defineProperty(HTMLDialogElement.prototype, 'showModal', originalShowModal);
      } else {
        Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
      }

      if (originalClose) {
        Object.defineProperty(HTMLDialogElement.prototype, 'close', originalClose);
      } else {
        Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
      }

      vi.restoreAllMocks();
    }
  });

  // TEST 1 - Component
  it('should create component', () => {
    expect(component).toBeTruthy();
  });

  // TEST 2 - Initial API request
  it('should load recruiter jobs on initialization', () => {
    expect(getRecruiterJobs).toHaveBeenCalledWith(
      1,
      10,
      undefined
    );

    expect(component.jobs().length).toBe(1);

    expect(component.jobs()[0].title).toBe(
      'Angular Developer'
    );
  });

  // TEST 3 - Filter
  it('should filter jobs by status', () => {
    component.setFilter('PAUSED');

    expect(component.selectedStatus()).toBe('PAUSED');

    expect(getRecruiterJobs).toHaveBeenLastCalledWith(
      1,
      10,
      'PAUSED'
    );
  });

  // TEST 4 - Pagination
  it('should navigate to the next page', () => {
    component.result.set({
      ...mockResponse(),
      totalCount: 25,
      totalPages: 3
    });

    getRecruiterJobs.mockReturnValueOnce(
      of({
        ...mockResponse(),
        page: 2,
        totalCount: 25,
        totalPages: 3
      })
    );

    component.goToPage(2);

    expect(component.currentPage()).toBe(2);

    expect(getRecruiterJobs).toHaveBeenLastCalledWith(
      2,
      10,
      undefined
    );
  });

  // TEST 5 - Empty state
  it('should show empty state when no jobs exist', () => {
    getRecruiterJobs.mockReturnValue(
      of({
        ...mockResponse(),
        items: [],
        totalCount: 0,
        totalPages: 0
      })
    );

    component.refresh();
    fixture.detectChanges();

    expect(component.jobs().length).toBe(0);

    expect(
      fixture.nativeElement.textContent
    ).toContain('Chưa có tin tuyển dụng');
  });

  // TEST 6 - HTTP 401
  it('should clear session and redirect on list HTTP 401', () => {
    getRecruiterJobs.mockReturnValue(
      throwError(() => new HttpErrorResponse({
        status: 401
      }))
    );

    component.refresh();

    expect(component.error()).toContain(
      'Phiên đăng nhập'
    );

    expect(clearSession).toHaveBeenCalledTimes(1);

    expect(TestBed.inject(Router).navigate)
      .toHaveBeenCalledWith(
        ['/login'],
        { replaceUrl: true }
      );
  });

  // TEST 7 - HTTP 403
  it('should preserve session on list HTTP 403', () => {
    getRecruiterJobs.mockReturnValue(
      throwError(() => new HttpErrorResponse({
        status: 403
      }))
    );

    component.refresh();
    fixture.detectChanges();

    expect(component.error()).toContain('Recruiter');

    expect(
      fixture.nativeElement.textContent
    ).toContain('Không thể tải dữ liệu');

    expect(clearSession).not.toHaveBeenCalled();

    expect(TestBed.inject(Router).navigate)
      .not.toHaveBeenCalled();
  });

  // TEST 8 - Cancel stale requests
  it('should cancel an old request when filter changes', () => {
    const pendingRequest =
      new Subject<RecruiterJobsResponse>();

    getRecruiterJobs
      .mockReturnValueOnce(pendingRequest.asObservable())
      .mockReturnValueOnce(of(mockResponse()));

    component.refresh();

    expect(component.loading()).toBe(true);

    component.setFilter('OPEN');

    expect(component.loading()).toBe(false);
    expect(component.selectedStatus()).toBe('OPEN');

    pendingRequest.next({
      ...mockResponse(),
      items: []
    });

    expect(component.jobs().length).toBe(1);
  });

  // ============================================
  // SCRUM-194 - CLOSE JOB UI TESTS
  // ============================================

  // Integration: Edit, Applications and Close must coexist for every job state.
  it.each([
    { status: 'OPEN' as const, expired: false, edit: true, close: true },
    { status: 'OPEN' as const, expired: true, edit: false, close: true },
    { status: 'PAUSED' as const, expired: false, edit: true, close: false },
    { status: 'CLOSED' as const, expired: false, edit: false, close: false }
  ])('preserves job actions for $status (expired=$expired)', ({ status, expired, edit, close }) => {
    const deadline = new Date(Date.now() + (expired ? -30 : 30) * 86400000).toISOString();
    const response = mockResponse();
    component.result.set({ ...response, items: [{ ...response.items[0], status, deadline }] });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('a[href="/recruiter/jobs/job-001/applications"]')).not.toBeNull();
    expect(!!root.querySelector('a[href="/recruiter/jobs/job-001/edit"]')).toBe(edit);
    expect(!!root.querySelector('.close-job-button')).toBe(close);
    expect(!!root.querySelector('a[href="/jobs/job-001"]')).toBe(status === 'OPEN');
    expect(closeJob).not.toHaveBeenCalled();
  });

  // TEST 9 - Close button only for OPEN jobs
  it('should show Close button only for OPEN jobs', () => {
    fixture.detectChanges();

    expect(
      fixture.nativeElement
        .querySelectorAll('.close-job-button').length
    ).toBe(1);

    component.result.set({
      ...mockResponse(),
      items: [
        {
          ...mockResponse().items[0],
          status: 'CLOSED'
        }
      ]
    });

    fixture.detectChanges();

    expect(
      fixture.nativeElement
        .querySelector('.close-job-button')
    ).toBeNull();
  });

  // TEST 10 - Open confirmation modal
  it('should open confirmation modal before closing a job', () => {
    const button: HTMLButtonElement =
      fixture.nativeElement.querySelector(
        '.close-job-button'
      );

    button.click();
    fixture.detectChanges();

    expect(component.selectedJob()?.jobId).toBe('job-001');

    const dialog = fixture.nativeElement.querySelector('app-close-job-dialog dialog') as HTMLDialogElement;

    expect(dialog).not.toBeNull();
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('aria-labelledby')).toBe('close-modal-title');

    expect(closeJob).not.toHaveBeenCalled();
  });

  // TEST 11 - Cancel without calling API
  it('should cancel Close Job without calling API', () => {
    component.openCloseModal(component.jobs()[0]);
    fixture.detectChanges();

    const cancelButton: HTMLButtonElement =
      fixture.nativeElement.querySelector(
        '.close-cancel-button'
      );

    cancelButton.click();
    fixture.detectChanges();

    expect(component.selectedJob()).toBeNull();

    expect(closeJob).not.toHaveBeenCalled();

    expect(component.jobs()[0].status).toBe('OPEN');

    expect(
      fixture.nativeElement.querySelector('app-close-job-dialog dialog')
    ).toBeNull();
  });

  // TEST 12 - Successful confirmation
  it('should close job and update UI to CLOSED', () => {
    const closedJobs: RecruiterJobsResponse = {
      ...mockResponse(),
      items: [
        {
          ...mockResponse().items[0],
          status: 'CLOSED'
        }
      ]
    };

    getRecruiterJobs.mockReturnValueOnce(of(closedJobs));

    component.openCloseModal(component.jobs()[0]);
    fixture.detectChanges();

    const confirmButton: HTMLButtonElement =
      fixture.nativeElement.querySelector(
        '.close-confirm-button'
      );

    confirmButton.click();
    fixture.detectChanges();

    expect(closeJob).toHaveBeenCalledTimes(1);

    expect(closeJob).toHaveBeenCalledWith('job-001');

    expect(getRecruiterJobs).toHaveBeenCalledTimes(2);

    expect(component.jobs()[0].status).toBe('CLOSED');

    expect(component.selectedJob()).toBeNull();

    expect(component.closeSuccess()).toContain('thành công');

    expect(
      fixture.nativeElement.querySelector('.close-job-button')
    ).toBeNull();
  });

  // TEST 13 - Already closed response
  it('should handle alreadyClosed response', () => {
    closeJob.mockReturnValue(
      of({
        jobId: 'job-001',
        status: 'CLOSED',
        alreadyClosed: true
      })
    );

    component.openCloseModal(component.jobs()[0]);
    component.confirmClose();

    expect(closeJob).toHaveBeenCalledTimes(1);

    expect(component.closeSuccess()).toContain(
      'đã được đóng trước đó'
    );

    expect(component.selectedJob()).toBeNull();
  });

  // TEST 14 - Prevent duplicate submissions
  it('should prevent duplicate Close Job requests', () => {
    const pending = new Subject<CloseJobResponse>();

    closeJob.mockReturnValue(pending.asObservable());

    component.openCloseModal(component.jobs()[0]);

    component.confirmClose();
    component.confirmClose();

    expect(closeJob).toHaveBeenCalledTimes(1);

    expect(component.closing()).toBe(true);

    // Cannot dismiss while request is processing.
    component.cancelClose();

    expect(component.selectedJob()).not.toBeNull();

    pending.next({
      jobId: 'job-001',
      status: 'CLOSED',
      alreadyClosed: false
    });

    pending.complete();

    expect(component.closing()).toBe(false);

    expect(component.selectedJob()).toBeNull();
  });

  // TEST 15 - Prevent closing non-OPEN jobs
  it('should reject Close Job for CLOSED or PAUSED jobs', () => {
    for (const status of ['CLOSED', 'PAUSED'] as const) {
      component.openCloseModal({
        ...mockResponse().items[0],
        status
      });

      expect(component.selectedJob()).toBeNull();
    }

    component.confirmClose();

    expect(closeJob).not.toHaveBeenCalled();
  });

  // TEST 16-21 - Handle API errors
  it.each([
    {
      status: 401,
      message: 'Phiên đăng nhập đã hết hạn'
    },
    {
      status: 403,
      message: 'không có quyền đóng'
    },
    {
      status: 404,
      message: 'Không tìm thấy tin tuyển dụng'
    },
    {
      status: 409,
      message: 'không cho phép đóng'
    },
    {
      status: 0,
      message: 'Không thể kết nối'
    },
    {
      status: 500,
      message: 'Đóng tin tuyển dụng thất bại'
    }
  ])(
    'should handle Close Job HTTP $status without false success',
    ({ status, message }) => {
      closeJob.mockReturnValue(
        throwError(() => new HttpErrorResponse({
          status
        }))
      );

      component.openCloseModal(component.jobs()[0]);
      component.confirmClose();
      fixture.detectChanges();

      expect(closeJob).toHaveBeenCalledTimes(1);

      expect(component.closeError()).toContain(message);

      expect(component.closeSuccess()).toBe('');

      // HTTP 401: Clear session and redirect Login.
      if (status === 401) {
        expect(clearSession).toHaveBeenCalledTimes(1);

        expect(TestBed.inject(Router).navigate)
          .toHaveBeenCalledWith(
            ['/login'],
            { replaceUrl: true }
          );
      } else {
        // Other errors must preserve the session.
        expect(clearSession).not.toHaveBeenCalled();

        expect(TestBed.inject(Router).navigate)
          .not.toHaveBeenCalled();
      }

      // Keep the current job unchanged on failure.
      expect(component.jobs()[0].status).toBe('OPEN');

      expect(component.selectedJob()).not.toBeNull();

      expect(
        fixture.nativeElement.querySelector(
          '.close-error-message'
        )
      ).not.toBeNull();
    }
  );

  // TEST 22 - Reject invalid server response
  it('should not show success for invalid API response', () => {
    closeJob.mockReturnValue(
      of({
        jobId: 'unexpected-job-id',
        status: 'CLOSED',
        alreadyClosed: false
      })
    );

    component.openCloseModal(component.jobs()[0]);
    component.confirmClose();

    expect(component.closeError()).toContain(
      'Phản hồi từ máy chủ không hợp lệ'
    );

    expect(component.closeSuccess()).toBe('');

    expect(component.selectedJob()).not.toBeNull();

    expect(component.jobs()[0].status).toBe('OPEN');
  });

  // TEST 23 - Return to a valid page after Close Job
  it('should return to the previous valid page after closing the last OPEN job', () => {
    component.selectedStatus.set('OPEN');

    component.currentPage.set(2);

    component.result.set({
      ...mockResponse(),
      page: 2,
      totalCount: 11,
      totalPages: 2
    });

    getRecruiterJobs
      .mockReturnValueOnce(
        of({
          ...mockResponse(),
          items: [],
          page: 2,
          totalCount: 10,
          totalPages: 1
        })
      )
      .mockReturnValueOnce(
        of({
          ...mockResponse(),
          items: [
            {
              ...mockResponse().items[0],
              jobId: 'job-002'
            }
          ],
          page: 1,
          totalCount: 10,
          totalPages: 1
        })
      );

    component.openCloseModal(component.jobs()[0]);
    component.confirmClose();

    expect(closeJob).toHaveBeenCalledTimes(1);

    expect(closeJob).toHaveBeenCalledWith('job-001');

    expect(getRecruiterJobs).toHaveBeenCalledTimes(3);

    expect(getRecruiterJobs)
      .toHaveBeenNthCalledWith(2, 2, 10, 'OPEN');

    expect(getRecruiterJobs)
      .toHaveBeenLastCalledWith(1, 10, 'OPEN');

    expect(component.currentPage()).toBe(1);

    expect(component.selectedStatus()).toBe('OPEN');

    expect(component.jobs()[0].jobId).toBe('job-002');

    expect(component.closeSuccess()).toContain('thành công');

    expect(component.loading()).toBe(false);
  });

  // TEST 24 - No OPEN jobs remain
  it('should remain on page one when no OPEN jobs remain', () => {
    component.selectedStatus.set('OPEN');

    getRecruiterJobs.mockReturnValueOnce(
      of({
        ...mockResponse(),
        items: [],
        page: 1,
        totalCount: 0,
        totalPages: 0
      })
    );

    component.openCloseModal(component.jobs()[0]);
    component.confirmClose();

    expect(component.currentPage()).toBe(1);

    expect(component.jobs()).toHaveLength(0);

    expect(component.totalCount()).toBe(0);

    expect(component.selectedStatus()).toBe('OPEN');

    expect(getRecruiterJobs).toHaveBeenCalledTimes(2);

    expect(getRecruiterJobs)
      .toHaveBeenLastCalledWith(1, 10, 'OPEN');

    expect(component.loading()).toBe(false);
  });

  // Integration QA: nested pagination request lifecycle.
  it('should keep loading active while clamped page is pending', () => {
    const pending = new Subject<RecruiterJobsResponse>();

    component.currentPage.set(2);

    getRecruiterJobs
      .mockReturnValueOnce(of({
        ...mockResponse(),
        items: [],
        page: 2,
        totalPages: 1
      }))
      .mockReturnValueOnce(pending.asObservable());

    component.refresh();

    const loadingWhilePending = component.loading();

    pending.next(mockResponse());
    pending.complete();

    expect(loadingWhilePending).toBe(true);
    expect(component.currentPage()).toBe(1);
    expect(component.loading()).toBe(false);
    expect(component.jobs()).toHaveLength(1);
  });

  it('should cancel clamped page request when a newer refresh starts', () => {
    const stale = new Subject<RecruiterJobsResponse>();

    component.currentPage.set(2);

    getRecruiterJobs
      .mockReturnValueOnce(of({
        ...mockResponse(),
        items: [],
        page: 2,
        totalPages: 1
      }))
      .mockReturnValueOnce(stale.asObservable());

    component.refresh();

    const fresh = mockResponse();

    fresh.items[0] = {
      ...fresh.items[0],
      jobId: 'job-fresh'
    };

    getRecruiterJobs.mockReturnValueOnce(of(fresh));

    component.refresh();

    const old = mockResponse();

    old.items[0] = {
      ...old.items[0],
      jobId: 'job-stale'
    };

    stale.next(old);
    stale.complete();

    expect(component.jobs()[0].jobId).toBe('job-fresh');
    expect(component.loading()).toBe(false);
  });
});
