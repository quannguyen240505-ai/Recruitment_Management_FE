
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  ActivatedRoute,
  convertToParamMap,
  Router,
  provideRouter
} from '@angular/router';

import {
  BehaviorSubject,
  NEVER,
  of,
  Subject,
  throwError
} from 'rxjs';

import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import { Auth } from '../../../core/services/auth';

import {
  JobService,
  RecruiterJobEditDetail,
  JobStatus
} from '../../../core/services/job';

import { EditJob } from './edit-job';

describe('EditJob - SCRUM-190/191', () => {
  const getRecruiterJobDetail = vi.fn();
  const updateJob = vi.fn();
  const navigate = vi.fn();
  const clearSession = vi.fn();

  let fixture: ComponentFixture<EditJob>;
  let component: EditJob;

  let routeParams: BehaviorSubject<
    ReturnType<typeof convertToParamMap>
  >;

  const future = (days: number): string => {
    const date = new Date();

    date.setUTCDate(date.getUTCDate() + days);

    return `${date.toISOString().slice(0, 10)}T00:00:00Z`;
  };

  const detail = (
    overrides: Partial<RecruiterJobEditDetail> = {}
  ): RecruiterJobEditDetail => ({
    jobId: 'job-001',
    title: 'Backend Developer',
    description: 'Mo ta cu',
    requirements: 'Yeu cau cu',
    location: 'Da Nang',
    jobType: 'FULL_TIME',
    experience: '2 years',
    numberOfPositions: 2,
    salaryMin: 100,
    salaryMax: 300,
    deadline: future(30),
    status: 'OPEN',
    createdAt: '2026-11-20T00:00:00Z',
    categoryId: 'CAT-IT',

    company: {
      companyId: 'COMP-01',
      name: 'Company',
      website: null,
      address: null
    },

    skills: [
      {
        skillId: 'SK-CSHARP',
        name: 'C#'
      }
    ],

    ...overrides
  });

  const setup = (
    response: RecruiterJobEditDetail = detail()
  ): void => {
    getRecruiterJobDetail.mockReturnValue(of(response));

    fixture = TestBed.createComponent(EditJob);
    component = fixture.componentInstance;

    fixture.detectChanges();
  };

  beforeEach(() => {
    getRecruiterJobDetail.mockReset();
    updateJob.mockReset();
    navigate.mockReset();
    clearSession.mockReset();

    routeParams = new BehaviorSubject(
      convertToParamMap({
        jobId: 'job-001'
      })
    );

    updateJob.mockReturnValue(
      of({
        jobId: 'job-001',
        title: 'Updated',
        status: 'OPEN',
        createdAt: '2026-11-20'
      })
    );

    TestBed.configureTestingModule({
      imports: [EditJob],

      providers: [
        provideRouter([]),

        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: routeParams.asObservable(),
            snapshot: { queryParamMap: convertToParamMap({}) }
          }
        },

        {
          provide: Auth,
          useValue: {
            clearSession,
            isAuthenticated: () => true,
            currentRole: () => 'RECRUITER', getDisplayName: () => "",
            logout: vi.fn()
          }
        },

        {
          provide: JobService,
          useValue: {
            getJobCategories: () => of([{ categoryId: 'CAT-IT', name: 'Technology' }]),
            getRecruiterJobDetail,
            updateJob
          }
        }
      ]
    });

    vi.spyOn(
      TestBed.inject(Router),
      'navigate'
    ).mockImplementation((commands, extras) => {
      if (extras === undefined) {
        navigate(commands);
      } else {
        navigate(commands, extras);
      }

      return Promise.resolve(true);
    });
  });

  // ============================================
  // SCRUM-190 - EDIT JOB TESTS
  // ============================================

  it('tạo component EditJob', () => {
    setup();

    expect(component).toBeTruthy();
  });

  it('gọi GET với jobId trong route', () => {
    setup();

    expect(getRecruiterJobDetail)
      .toHaveBeenCalledWith('job-001');
  });

  it('preload title, CategoryId và jobType', () => {
    setup();

    const v = component.form.getRawValue();

    expect(v.title).toBe('Backend Developer');
    expect(v.categoryId).toBe('CAT-IT');
    expect(v.jobType).toBe('FULL_TIME');
  });

  it('preload salary, vị trí và Location', () => {
    setup();

    const v = component.form.getRawValue();

    expect(v.salaryMin).toBe(100);
    expect(v.salaryMax).toBe(300);
    expect(v.numberOfPositions).toBe(2);
    expect(v.location).toBe('Da Nang');
  });

  it('preload Skills và deadline', () => {
    setup();

    const v = component.form.getRawValue();

    expect(v.skills).toEqual([{ skillId: 'SK-CSHARP', skillName: detail().skills[0].name }]);
    const category = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('#edit-category');
    expect(category?.value).toBe('CAT-IT');
    expect(category?.selectedOptions[0]?.textContent).toBe('Technology');

    expect(v.deadline)
      .toBe(detail().deadline.slice(0, 10));
  });

  it('preload description, requirements và experience', () => {
    setup();

    const v = component.form.getRawValue();

    expect(v.description).toBe('Mo ta cu');
    expect(v.requirements).toBe('Yeu cau cu');
    expect(v.experience).toBe('2 years');
  });

  it('preload nhiều kỹ năng', () => {
    setup(
      detail({
        skills: [
          {
            skillId: 'SK-CSHARP',
            name: 'C#'
          },
          {
            skillId: 'SK-JAVA',
            name: 'Java'
          }
        ]
      })
    );

    expect(component.form.value.skills?.map(skill => skill.skillId))
      .toEqual(['SK-CSHARP', 'SK-JAVA']);
  });

  it('không gửi PUT khi chưa hoàn tất GET', () => {
    getRecruiterJobDetail.mockReturnValue(NEVER);

    fixture = TestBed.createComponent(EditJob);
    component = fixture.componentInstance;

    component.submit();

    expect(component.loading()).toBe(true);
    expect(updateJob).not.toHaveBeenCalled();
  });

  it.each([[255, true], [256, false]] as const)('TC117: handles title length %i', (length, valid) => {
    setup();
    updateJob.mockReturnValue(NEVER);
    component.form.controls.title.setValue('T'.repeat(length));
    component.submit();
    expect(updateJob).toHaveBeenCalledTimes(valid ? 1 : 0);
    expect(component.form.controls.title.hasError('maxlength')).toBe(!valid);
  });

  it.each([
    ['empty', '', false],
    ['whitespace', ' \t ', false],
    ['long', 'D'.repeat(1024), true],
  ] as const)('TC117: handles %s description', (_scenario, description, valid) => {
    setup();
    updateJob.mockReturnValue(NEVER);
    component.form.controls.description.setValue(description);
    component.submit();
    expect(updateJob).toHaveBeenCalledTimes(valid ? 1 : 0);
    if (valid) expect(updateJob.mock.calls[0].at(-1).description).toBe(description);
    else expect(component.errorMessage()).not.toBe('');
  });

  it('không gửi PUT nếu thiếu title', () => {
    setup();

    component.form.patchValue({
      title: ''
    });

    component.submit();

    expect(updateJob).not.toHaveBeenCalled();
  });

  it.each([
    'title',
    'categoryId',
    'location',
    'experience',
    'description',
    'requirements'
  ] as const)(
    'không chấp nhận %s chỉ gồm khoảng trắng',
    field => {
      setup();

      component.form.controls[field].setValue('   ');

      component.submit();

      expect(updateJob).not.toHaveBeenCalled();
      expect(component.errorMessage()).not.toBe('');
    }
  );

  it('không gửi nếu JobType thiếu', () => {
    setup();

    component.form.patchValue({
      jobType: ''
    });

    component.submit();

    expect(updateJob).not.toHaveBeenCalled();
  });

  it('không gửi nếu JobType không hợp lệ', () => {
    setup();

    component.form.patchValue({
      jobType: 'INVALID' as any
    });

    component.submit();

    expect(updateJob).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, 2.2])(
    'không gửi khi numberOfPositions=%s',
    positions => {
      setup();

      component.form.patchValue({
        numberOfPositions: positions
      });

      component.submit();

      expect(updateJob).not.toHaveBeenCalled();
    }
  );

  it.each([
    { salaryMin: -1 },
    { salaryMax: -1 },
    { salaryMin: 400, salaryMax: 300 }
  ])(
    'không gửi khi salary sai: %o',
    patch => {
      setup();

      component.form.patchValue(patch);

      component.submit();

      expect(updateJob).not.toHaveBeenCalled();
    }
  );

  it('không gửi khi deadline hôm nay UTC', () => {
    setup();

    component.form.patchValue({
      deadline: new Date().toISOString().slice(0, 10)
    });

    component.submit();

    expect(updateJob).not.toHaveBeenCalled();
  });

  it('không gửi khi deadline trong quá khứ', () => {
    setup();

    component.form.patchValue({
      deadline: '2020-01-01'
    });

    component.submit();

    expect(updateJob).not.toHaveBeenCalled();
  });

  it('không gửi nếu SkillIds trống', () => {
    setup();

    component.form.patchValue({
      skills: []
    });

    component.submit();

    expect(updateJob).not.toHaveBeenCalled();
  });

  it('không gửi nếu SkillIds bị trùng', () => {
    setup();

    component.form.patchValue({
      skills: [{ skillId: 'SK-CSHARP', skillName: 'C#' }, { skillId: 'SK-CSHARP', skillName: 'C#' }]
    });

    component.submit();

    expect(updateJob).not.toHaveBeenCalled();
  });

  it('gửi PUT đúng jobId và payload được trim', () => {
    setup();

    component.form.patchValue({
      title: ' New Title ',
      skills: [{ skillId: ' SK-CSHARP ', skillName: 'C#' }, { skillId: 'SK-JAVA ', skillName: 'Java' }]
    });

    component.submit();

    expect(updateJob).toHaveBeenCalledOnce();

    const [id, payload] = updateJob.mock.calls[0];

    expect(id).toBe('job-001');
    expect(payload.title).toBe('New Title');

    expect(payload.skillIds)
      .toEqual(['SK-CSHARP', 'SK-JAVA']);

    expect(payload.status).toBeUndefined();
    expect(payload.companyId).toBeUndefined();
    expect(payload.recruiterId).toBeUndefined();
  });

  it('gửi deadline theo UTC và nullable salary', () => {
    setup();

    component.form.patchValue({
      salaryMin: null,
      salaryMax: null
    });

    component.submit();

    const payload = updateJob.mock.calls[0][1];

    expect(payload.deadline)
      .toMatch(/^\d{4}-\d{2}-\d{2}T00:00:00Z$/);

    expect(payload.salaryMin).toBeNull();
    expect(payload.salaryMax).toBeNull();
  });

  it('sau PUT thành công quay lại My Jobs', () => {
    setup();

    component.submit();

    expect(navigate)
      .toHaveBeenCalledWith(['/recruiter/jobs']);
  });

  it('không gửi nhiều PUT khi saving', () => {
    setup();

    updateJob.mockReturnValue(NEVER);

    component.submit();
    component.submit();

    expect(updateJob).toHaveBeenCalledTimes(1);
    expect(component.saving()).toBe(true);
  });

  it('Cancel không gọi PUT', () => {
    setup();

    component.cancel();

    expect(updateJob).not.toHaveBeenCalled();

    expect(navigate)
      .toHaveBeenCalledWith(['/recruiter/jobs']);
  });

  it('Cancel khi đang saving không điều hướng', () => {
    setup();

    updateJob.mockReturnValue(NEVER);

    component.submit();
    component.cancel();

    expect(navigate).not.toHaveBeenCalled();
  });

  it.each(['CLOSED'] as JobStatus[])(
    'Job %s không cho lưu',
    status => {
      setup(detail({ status }));

      component.submit();

      expect(component.canEdit()).toBe(false);
      expect(updateJob).not.toHaveBeenCalled();
    }
  );

  it('Job hết hạn không cho lưu', () => {
    setup(
      detail({
        deadline: '2020-01-01T00:00:00Z'
      })
    );

    component.submit();

    expect(updateJob).not.toHaveBeenCalled();
  });

  it('Job PAUSED còn hạn được phép chỉnh sửa, giữ nguyên Status', () => {
    setup(detail({ status: 'PAUSED' }));

    component.submit();

    expect(component.canEdit()).toBe(true);
    expect(updateJob).toHaveBeenCalledOnce();

    expect(updateJob.mock.calls[0][1].status)
      .toBeUndefined();
  });

  it('Backend thiếu CategoryId không cho hiển thị form sửa', () => {
    setup(detail({ categoryId: '' }));

    expect(component.job()).toBeNull();

    expect(component.loadError())
      .toContain('CategoryId');
  });

  it('GET 404 hiển thị không thuộc quyền', () => {
    getRecruiterJobDetail.mockReturnValue(
      throwError(() => new HttpErrorResponse({
        status: 404
      }))
    );

    fixture = TestBed.createComponent(EditJob);
    component = fixture.componentInstance;

    expect(component.loadError())
      .toContain('không thuộc quyền');

    expect(clearSession).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  // GET: Session handling
  it.each([401, 403, 0, 500])(
    'GET lỗi HTTP %s xử lý session đúng',
    status => {
      getRecruiterJobDetail.mockReturnValue(
        throwError(() => new HttpErrorResponse({
          status
        }))
      );

      fixture = TestBed.createComponent(EditJob);
      component = fixture.componentInstance;

      expect(component.loadError()).not.toBe('');
      expect(component.loading()).toBe(false);
      expect(component.job()).toBeNull();

      if (status === 401) {
        expect(clearSession).toHaveBeenCalledTimes(1);

        expect(navigate).toHaveBeenCalledWith(
          ['/login'],
          { replaceUrl: true }
        );
      } else {
        expect(clearSession).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
      }
    }
  );

  it('Retry gọi lại GET khi đã lỗi', () => {
    getRecruiterJobDetail
      .mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({
          status: 500
        }))
      )
      .mockReturnValueOnce(of(detail()));

    fixture = TestBed.createComponent(EditJob);
    component = fixture.componentInstance;

    component.load();

    expect(getRecruiterJobDetail)
      .toHaveBeenCalledTimes(2);

    expect(component.job()?.jobId)
      .toBe('job-001');
  });

  // PUT: Session handling and business errors
  it.each([400, 401, 403, 404, 409, 0, 500])(
    'PUT HTTP %s xử lý lỗi và session đúng',
    status => {
      setup();

      updateJob.mockReturnValue(
        throwError(() => new HttpErrorResponse({
          status,
          error: {
            detail: 'Loi nghiep vu'
          }
        }))
      );

      component.submit();

      expect(component.errorMessage()).not.toBe('');
      expect(component.saving()).toBe(false);

      if (status === 401) {
        expect(clearSession).toHaveBeenCalledTimes(1);

        expect(navigate).toHaveBeenCalledWith(
          ['/login'],
          { replaceUrl: true }
        );
      } else {
        expect(clearSession).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
      }

      if (status === 409) {
        expect(getRecruiterJobDetail)
          .toHaveBeenCalledTimes(2);
      }
    }
  );

  it('GET xong form pristine', () => {
    setup();

    expect(component.form.pristine).toBe(true);
    expect(component.form.untouched).toBe(true);
  });

  it('giao diện hiển thị tiêu đề và nút Lưu', () => {
    setup();

    expect(fixture.nativeElement.textContent)
      .toContain('Chỉnh sửa tin tuyển dụng');

    expect(fixture.nativeElement.textContent)
      .toContain('Lưu thay đổi');
  });

  // ============================================
  // SCRUM-191 - ADDITIONAL TESTS
  // ============================================

  it('SCRUM-191: renders preloaded location in input', () => {
    setup();

    const input = fixture.nativeElement.querySelector(
      '#edit-location'
    ) as HTMLInputElement;

    expect(input).not.toBeNull();
    expect(input.value).toBe('Da Nang');
  });

  it('SCRUM-191: updates form from DOM input', () => {
    setup();

    const input = fixture.nativeElement.querySelector(
      '#edit-location'
    ) as HTMLInputElement;

    input.value = 'Ha Noi';

    input.dispatchEvent(new Event('input'));

    fixture.detectChanges();

    expect(component.form.controls.location.value)
      .toBe('Ha Noi');
  });

  it('SCRUM-191: submits updated data through HTML form', () => {
    setup();

    const input = fixture.nativeElement.querySelector(
      '#edit-location'
    ) as HTMLInputElement;

    input.value = 'Ha Noi';

    input.dispatchEvent(new Event('input'));

    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector(
      'form'
    ) as HTMLFormElement;

    expect(form).not.toBeNull();

    form.dispatchEvent(
      new Event('submit', {
        bubbles: true,
        cancelable: true
      })
    );

    expect(updateJob).toHaveBeenCalledOnce();

    expect(updateJob).toHaveBeenCalledWith(
      'job-001',
      expect.objectContaining({
        location: 'Ha Noi'
      })
    );
  });

  it('SCRUM-191: invalid DOM input prevents submission', () => {
    setup();

    const input = fixture.nativeElement.querySelector(
      '#edit-location'
    ) as HTMLInputElement;

    input.value = '';

    input.dispatchEvent(new Event('input'));

    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector(
      'form'
    ) as HTMLFormElement;

    form.dispatchEvent(
      new Event('submit', {
        bubbles: true,
        cancelable: true
      })
    );

    fixture.detectChanges();

    expect(updateJob).not.toHaveBeenCalled();

    expect(component.form.controls.location.touched)
      .toBe(true);

    expect(component.errorMessage()).not.toBe('');

    expect(input.classList.contains('field-invalid'))
      .toBe(true);
  });

  it('SCRUM-191: resets saving state after successful response', () => {
    setup();

    const response$ = new Subject<{
      jobId: string;
      title: string;
      status: string;
      createdAt: string;
    }>();

    updateJob.mockReturnValue(response$);

    component.submit();

    expect(component.saving()).toBe(true);
    expect(navigate).not.toHaveBeenCalled();

    response$.next({
      jobId: 'job-001',
      title: 'Updated Job',
      status: 'OPEN',
      createdAt: '2026-11-20'
    });

    response$.complete();

    expect(component.saving()).toBe(false);

    expect(navigate).toHaveBeenCalledWith([
      '/recruiter/jobs'
    ]);
  });

  it('SCRUM-191: preserves edited values after API failure', () => {
    setup();

    component.form.patchValue({
      title: 'Edited Job',
      location: 'Ha Noi'
    });

    updateJob.mockReturnValue(
      throwError(() => new HttpErrorResponse({
        status: 500
      }))
    );

    component.submit();

    expect(component.form.controls.title.value)
      .toBe('Edited Job');

    expect(component.form.controls.location.value)
      .toBe('Ha Noi');

    expect(component.saving()).toBe(false);
    expect(component.errorMessage()).not.toBe('');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('SCRUM-191: allows retry after failed update', () => {
    setup();

    updateJob
      .mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({
          status: 500
        }))
      )
      .mockReturnValueOnce(
        of({
          jobId: 'job-001',
          title: 'Updated',
          status: 'OPEN',
          createdAt: '2026-11-20'
        })
      );

    component.submit();

    expect(component.saving()).toBe(false);
    expect(component.errorMessage()).not.toBe('');

    component.submit();

    expect(updateJob).toHaveBeenCalledTimes(2);
    expect(component.errorMessage()).toBe('');

    expect(navigate).toHaveBeenCalledTimes(1);

    expect(navigate).toHaveBeenCalledWith([
      '/recruiter/jobs'
    ]);
  });

  // ============================================
  // REVIEW FIX - ROUTE AND JOB STATE CONSISTENCY
  // ============================================

  // NEW TEST 1: Route parameter synchronization
  it('should load the correct job when route parameters change', () => {
    setup();

    getRecruiterJobDetail.mockReturnValue(
      of(
        detail({
          jobId: 'job-002',
          title: 'Frontend Developer'
        })
      )
    );

    routeParams.next(
      convertToParamMap({
        jobId: 'job-002'
      })
    );

    fixture.detectChanges();

    expect(component.jobId).toBe('job-002');

    expect(getRecruiterJobDetail)
      .toHaveBeenLastCalledWith('job-002');

    expect(component.job()?.jobId)
      .toBe('job-002');

    expect(component.form.controls.title.value)
      .toBe('Frontend Developer');

    expect(component.loading()).toBe(false);
  });

  // NEW TEST 2: Cancel stale GET request
  it('should cancel the old GET request when navigating to another job', () => {
    const oldRequest =
      new Subject<RecruiterJobEditDetail>();

    getRecruiterJobDetail.mockReturnValue(
      oldRequest.asObservable()
    );

    fixture = TestBed.createComponent(EditJob);
    component = fixture.componentInstance;

    expect(component.loading()).toBe(true);

    expect(oldRequest.observers.length).toBe(1);

    getRecruiterJobDetail.mockReturnValue(
      of(
        detail({
          jobId: 'job-002',
          title: 'New Job'
        })
      )
    );

    routeParams.next(
      convertToParamMap({
        jobId: 'job-002'
      })
    );

    expect(oldRequest.observers.length).toBe(0);

    oldRequest.next(
      detail({
        jobId: 'job-001',
        title: 'Stale Job'
      })
    );

    oldRequest.complete();

    expect(component.job()?.jobId)
      .toBe('job-002');

    expect(component.form.controls.title.value)
      .toBe('New Job');

    expect(component.loading()).toBe(false);
  });

  // NEW TEST 3: PUT must target the new job
  it('should submit the current job ID after route changes', () => {
    setup();

    getRecruiterJobDetail.mockReturnValue(
      of(
        detail({
          jobId: 'job-002',
          title: 'Second Job'
        })
      )
    );

    routeParams.next(
      convertToParamMap({
        jobId: 'job-002'
      })
    );

    component.form.patchValue({
      title: 'Updated Second Job'
    });

    component.submit();

    expect(updateJob).toHaveBeenCalledTimes(1);

    expect(updateJob).toHaveBeenCalledWith(
      'job-002',
      expect.objectContaining({
        title: 'Updated Second Job'
      })
    );
  });

  // NEW TEST 4: HTTP 409 - Job CLOSED
  it('should reload CLOSED job after HTTP 409 and prevent further updates', () => {
    setup();

    getRecruiterJobDetail.mockReturnValue(
      of(
        detail({
          status: 'CLOSED'
        })
      )
    );

    updateJob.mockReturnValue(
      throwError(() => new HttpErrorResponse({
        status: 409,
        error: {
          detail: 'Job đã đóng.'
        }
      }))
    );

    component.submit();

    expect(getRecruiterJobDetail)
      .toHaveBeenCalledTimes(2);

    expect(component.job()?.status)
      .toBe('CLOSED');

    expect(component.canEdit()).toBe(false);
    expect(component.saving()).toBe(false);
    expect(component.loading()).toBe(false);

    expect(component.errorMessage())
      .toContain('Job đã đóng');

    expect(clearSession).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();

    component.submit();

    expect(updateJob).toHaveBeenCalledTimes(1);
  });

  // NEW TEST 5: HTTP 409 - Expired Job
  it('should reload expired job after HTTP 409 and block further updates', () => {
    setup();

    getRecruiterJobDetail.mockReturnValue(
      of(
        detail({
          deadline: '2020-01-01T00:00:00Z'
        })
      )
    );

    updateJob.mockReturnValue(
      throwError(() => new HttpErrorResponse({
        status: 409,
        error: {
          detail: 'Job đã hết hạn.'
        }
      }))
    );

    component.submit();

    expect(getRecruiterJobDetail)
      .toHaveBeenCalledTimes(2);

    expect(component.canEdit()).toBe(false);

    expect(component.errorMessage())
      .toContain('Job đã hết hạn');

    expect(clearSession).not.toHaveBeenCalled();

    component.submit();

    expect(updateJob).toHaveBeenCalledTimes(1);
  });

  // NEW TEST 6: Block saving while conflict reload is pending
  it('should prevent another PUT while reloading after HTTP 409', () => {
    setup();

    const pending =
      new Subject<RecruiterJobEditDetail>();

    getRecruiterJobDetail.mockReturnValue(
      pending.asObservable()
    );

    updateJob.mockReturnValue(
      throwError(() => new HttpErrorResponse({
        status: 409
      }))
    );

    component.submit();

    expect(component.loading()).toBe(true);
    expect(component.job()).toBeNull();

    component.submit();

    expect(updateJob).toHaveBeenCalledTimes(1);

    pending.next(
      detail({
        status: 'CLOSED'
      })
    );

    pending.complete();

    expect(component.loading()).toBe(false);
    expect(component.canEdit()).toBe(false);
  });

  // NEW TEST 7: Stale PUT success must not navigate away
  it('should not navigate away from a new job when the old PUT completes', () => {
    setup();

    const pendingUpdate = new Subject<{
      jobId: string;
      title: string;
      status: string;
      createdAt: string;
    }>();

    updateJob.mockReturnValue(pendingUpdate);

    component.submit();

    expect(component.saving()).toBe(true);

    getRecruiterJobDetail.mockReturnValue(
      of(
        detail({
          jobId: 'job-002',
          title: 'New Job'
        })
      )
    );

    routeParams.next(
      convertToParamMap({
        jobId: 'job-002'
      })
    );

    pendingUpdate.next({
      jobId: 'job-001',
      title: 'Old Job Updated',
      status: 'OPEN',
      createdAt: '2026-11-20'
    });

    pendingUpdate.complete();

    expect(component.jobId).toBe('job-002');

    expect(component.form.controls.title.value)
      .toBe('New Job');

    expect(component.saving()).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  // NEW TEST 8: Missing job ID
  it('should not request job detail when route has no job ID', () => {
    routeParams.next(convertToParamMap({}));

    fixture = TestBed.createComponent(EditJob);
    component = fixture.componentInstance;

    expect(getRecruiterJobDetail)
      .not.toHaveBeenCalled();

    expect(component.loadError())
      .toContain('Thiếu mã tin tuyển dụng');

    expect(component.loading()).toBe(false);

    component.submit();

    expect(updateJob).not.toHaveBeenCalled();
  });
});
