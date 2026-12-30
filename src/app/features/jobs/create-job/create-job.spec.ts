import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NEVER, of, Subject, throwError } from 'rxjs';
import { CandidateProfileApi } from '../../../core/services/candidate-profile';
import { Skill } from '../../../core/models/candidate-profile.models';
import { CreateJob } from './create-job';
import { JobService } from '../../../core/services/job';

describe('CreateJob (SCRUM-138)', () => {
  const createJob = vi.fn();
  const navigate = vi.fn();
  const searchSkills = vi.fn();
  const getJobCategories = vi.fn();
  const legacyKey = 'scrum138_create_job_draft';
  const draftA = `${legacyKey}:recruiter-a`;
  const draftB = `${legacyKey}:recruiter-b`;
  const loginAs = (userId: string, role = 'RECRUITER') => {
    localStorage.setItem('auth_user', JSON.stringify({ userId, role }));
    localStorage.setItem('access_token', 'test-token');
  };
  const clearStorage = () => {
    [legacyKey, draftA, draftB, 'auth_user', 'access_token'].forEach(key => localStorage.removeItem(key));
  };
  afterEach(clearStorage);

  const deadline = (): string => {
    const date = new Date(); date.setUTCDate(date.getUTCDate() + 5);
    return date.toISOString().slice(0, 10);
  };
  const fillValid = (component: CreateJob) => component.form.patchValue({
    title: 'Frontend Developer', categoryId: 'CAT-01', jobType: 'FULL_TIME',
    location: 'Huế', experience: '1 năm', numberOfPositions: 2,
    salaryMin: 10000000, salaryMax: 20000000,
    deadline: deadline(), skills: [{ skillId: 'SK-01', skillName: 'Angular' }, { skillId: 'SK-02', skillName: 'TypeScript' }],
    description: 'Mô tả công việc', requirements: 'Yêu cầu ứng viên'
  });


  beforeEach(() => {
    createJob.mockReset();
    navigate.mockReset();
    searchSkills.mockReset();
    getJobCategories.mockReset().mockReturnValue(of([{ categoryId: 'CAT-01', name: 'Engineering' }]));

    clearStorage();
    loginAs('recruiter-a');

    TestBed.configureTestingModule({
      imports: [CreateJob],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        { provide: CandidateProfileApi, useValue: { searchSkills } },
        {
          provide: JobService,
          useValue: { createJob, getJobCategories }
        }
      ]
    });

    vi.spyOn(TestBed.inject(Router), 'navigate')
      .mockImplementation((commands) => {
        navigate(commands);
        return Promise.resolve(true);
      });
  });


  it.each([[255, true], [256, false]] as const)('TC117: handles title length %i', (length, valid) => {
    const fixture = TestBed.createComponent(CreateJob);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    fillValid(component);
    createJob.mockReturnValue(NEVER);
    component.form.controls.title.setValue('T'.repeat(length));
    component.submit();
    expect(createJob).toHaveBeenCalledTimes(valid ? 1 : 0);
    expect(component.form.controls.title.hasError('maxlength')).toBe(!valid);
  });

  it.each([
    ['empty', '', false],
    ['whitespace', ' \t ', false],
    ['long', 'D'.repeat(1024), true],
  ] as const)('TC117: handles %s description', (_scenario, description, valid) => {
    const fixture = TestBed.createComponent(CreateJob);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    fillValid(component);
    createJob.mockReturnValue(NEVER);
    component.form.controls.description.setValue(description);
    component.submit();
    expect(createJob).toHaveBeenCalledTimes(valid ? 1 : 0);
    if (valid) expect(createJob.mock.calls[0].at(-1).description).toBe(description);
    else expect(component.errorMessage()).not.toBe('');
  });

  it('không gửi API nếu thiếu trường bắt buộc', () => {
    const fixture = TestBed.createComponent(CreateJob);
    fixture.componentInstance.submit();
    expect(createJob).not.toHaveBeenCalled();
    expect(fixture.componentInstance.errorMessage()).not.toBe('');
  });

  it('giữ bản nháp cũ qua loading, lỗi và danh mục rỗng, rồi gửi ID của danh mục được chọn', () => {
    const pending = new Subject<{ categoryId: string; name: string }[]>();
    getJobCategories.mockReset()
      .mockReturnValueOnce(pending)
      .mockReturnValueOnce(of([]))
      .mockReturnValueOnce(of([
        { categoryId: 'CAT-01', name: 'Engineering' },
        { categoryId: 'CAT-02', name: 'Design' },
      ]));
    createJob.mockReturnValue(NEVER);
    localStorage.setItem(draftA, JSON.stringify({ categoryId: 'CAT-01', title: 'Bản nháp' }));

    const fixture = TestBed.createComponent(CreateJob);
    const component = fixture.componentInstance;
    fillValid(component);
    component.restoreDraft();
    fixture.detectChanges();
    const field = (fixture.nativeElement as HTMLElement).querySelector('app-job-category-field')!;
    const select = field.querySelector('select')!;
    expect(select.disabled).toBe(true);
    expect(field.querySelector('[role=status]')?.textContent).toContain('Đang tải');
    component.submit();
    expect(createJob).not.toHaveBeenCalled();

    pending.error(new Error('offline'));
    fixture.detectChanges();
    expect(field.querySelector('[role=alert]')?.textContent).toContain('Không thể tải');
    field.querySelector('button')!.click();
    fixture.detectChanges();
    expect(field.querySelector('[role=status]')?.textContent).toContain('Chưa có danh mục');
    expect(component.form.controls.categoryId.value).toBe('CAT-01');
    field.querySelector('button')!.click();
    fixture.detectChanges();

    expect(select.disabled).toBe(false);
    expect(select.selectedOptions[0].textContent).toBe('Engineering');
    select.value = 'CAT-02';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    component.submit();
    expect(createJob).toHaveBeenCalledWith(expect.objectContaining({ title: 'Bản nháp', categoryId: 'CAT-02' }));
  });

  it('yêu cầu chọn lại khi danh mục đã lưu không còn trong catalog', () => {
    const fixture = TestBed.createComponent(CreateJob);
    const component = fixture.componentInstance;
    fillValid(component);
    component.form.patchValue({ categoryId: 'unavailable' });
    fixture.detectChanges();
    const field = (fixture.nativeElement as HTMLElement).querySelector('app-job-category-field')!;
    expect(field.querySelector('select')?.getAttribute('aria-invalid')).toBe('true');
    expect(component.form.controls.categoryId.value).toBe('unavailable');
    component.submit();
    expect(createJob).not.toHaveBeenCalled();
  });

  it('tìm, chọn và bỏ kỹ năng qua form mà không làm mất bản nháp', () => {
    const fixture = TestBed.createComponent(CreateJob);
    const component = fixture.componentInstance;
    fillValid(component);
    component.form.patchValue({ skills: [] });
    const request = new Subject<Skill[]>();
    searchSkills.mockReturnValueOnce(request);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const picker = root.querySelector('app-job-skill-picker')!;
    const query = picker.querySelector('input')!;
    query.value = '  Angular  ';
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    query.dispatchEvent(enter);
    fixture.detectChanges();

    expect(enter.defaultPrevented).toBe(true);
    expect(searchSkills).toHaveBeenCalledWith('Angular');
    expect(picker.querySelector('[role=status]')?.textContent).toContain('Đang tìm');
    request.next([{ skillId: 'SK-01', skillName: 'Angular' }]);
    request.complete();
    fixture.detectChanges();
    picker.querySelector<HTMLButtonElement>('.results button')!.click();
    fixture.detectChanges();

    expect(component.form.controls.skills.value).toEqual([{ skillId: 'SK-01', skillName: 'Angular' }]);
    expect(picker.querySelector('.results')).toBeNull();
    picker.querySelector<HTMLButtonElement>('.selection button')!.click();
    fixture.detectChanges();

    expect(component.form.controls.skills.value).toEqual([]);
    expect(picker.querySelector('#skill-ids-error')?.textContent).toContain('chọn ít nhất một kỹ năng');
    expect(component.form.controls.title.value).toBe('Frontend Developer');
    expect(createJob).not.toHaveBeenCalled();
  });

  it('phân biệt lỗi danh mục kỹ năng với kết quả rỗng và cho phép thử lại', () => {
    searchSkills.mockReturnValueOnce(throwError(() => new Error('offline'))).mockReturnValueOnce(of([]));
    const fixture = TestBed.createComponent(CreateJob);
    fixture.detectChanges();
    const picker = (fixture.nativeElement as HTMLElement).querySelector('app-job-skill-picker')!;
    const search = picker.querySelector<HTMLButtonElement>('.search button')!;
    search.click();
    fixture.detectChanges();
    expect(picker.querySelector('[role=alert]')?.textContent).toContain('Không thể tải kỹ năng');
    search.click();
    fixture.detectChanges();
    expect(picker.querySelector('[role=alert]')).toBeNull();
    expect(picker.querySelector('[role=status]')?.textContent).toContain('Không có kỹ năng');
  });

  it('khôi phục bản nháp cũ và giữ tên kỹ năng trong bản nháp mới', () => {
    const key = draftA;
    localStorage.setItem(key, JSON.stringify({ title: 'Nháp cũ', skillIdsText: 'SK-01, SK-01, SK-02' }));
    const fixture = TestBed.createComponent(CreateJob);
    fixture.componentInstance.restoreDraft();
    expect(fixture.componentInstance.form.value.title).toBe('Nháp cũ');
    expect(fixture.componentInstance.form.value.skills?.map(skill => skill.skillId)).toEqual(['SK-01', 'SK-02']);
    fixture.componentInstance.setSkills([{ skillId: 'SK-01', skillName: 'Angular' }]);
    fixture.componentInstance.saveDraft();

    const reopened = TestBed.createComponent(CreateJob);
    reopened.componentInstance.restoreDraft();
    expect(reopened.componentInstance.form.value.skills).toEqual([{ skillId: 'SK-01', skillName: 'Angular' }]);
  });

  it('isolates recruiter drafts and never restores the unowned legacy draft', () => {
    localStorage.setItem(legacyKey, JSON.stringify({ title: 'Unowned draft' }));
    const a = TestBed.createComponent(CreateJob).componentInstance;
    expect(a.hasDraft()).toBe(false);
    a.restoreDraft();
    expect(a.form.controls.title.value).toBe('');
    a.form.controls.title.setValue('Private A');
    a.saveDraft();

    loginAs('recruiter-b');
    const b = TestBed.createComponent(CreateJob).componentInstance;
    expect(b.hasDraft()).toBe(false);
    b.restoreDraft();
    expect(b.form.controls.title.value).toBe('');
    b.form.controls.title.setValue('Private B');
    b.saveDraft();

    loginAs('recruiter-a');
    const reopened = TestBed.createComponent(CreateJob).componentInstance;
    expect(reopened.hasDraft()).toBe(true);
    reopened.restoreDraft();
    expect(reopened.form.controls.title.value).toBe('Private A');
    expect(JSON.parse(localStorage.getItem(draftB)!).title).toBe('Private B');
    expect(localStorage.getItem(legacyKey)).not.toBeNull();
  });

  it('rejects draft operations after the account changes in an existing form', () => {
    const a = TestBed.createComponent(CreateJob).componentInstance;
    a.form.controls.title.setValue('Private A');
    a.saveDraft();
    loginAs('recruiter-b');
    a.form.controls.title.setValue('Changed');
    a.saveDraft();
    expect(a.errorMessage()).not.toBe('');
    a.restoreDraft();
    expect(a.form.controls.title.value).toBe('Changed');
    expect(JSON.parse(localStorage.getItem(draftA)!).title).toBe('Private A');
    expect(localStorage.getItem(draftB)).toBeNull();
  });

  it('does not read or save recruiter drafts without a valid recruiter identity', () => {
    localStorage.setItem(draftA, JSON.stringify({ title: 'Private A' }));
    loginAs('recruiter-a', 'CANDIDATE');
    const candidate = TestBed.createComponent(CreateJob).componentInstance;
    candidate.restoreDraft();
    expect(candidate.form.controls.title.value).toBe('');
    candidate.saveDraft();
    expect(candidate.errorMessage()).not.toBe('');
    loginAs('recruiter-a');
    localStorage.removeItem('access_token');
    const guest = TestBed.createComponent(CreateJob).componentInstance;
    guest.restoreDraft();
    expect(guest.form.controls.title.value).toBe('');
    guest.saveDraft();
    expect(guest.errorMessage()).not.toBe('');
    expect(JSON.parse(localStorage.getItem(draftA)!).title).toBe('Private A');
  });

  it.each(['different recruiter', 'logout', 'candidate', 'new token'])(
    'rejects a stale Create Job submission after %s', (change) => {
      const form = TestBed.createComponent(CreateJob).componentInstance;
      fillValid(form);
      form.saveDraft();
      const savedA = localStorage.getItem(draftA);
      expect(savedA).not.toBeNull();
      localStorage.setItem(draftB, 'other-draft');
      createJob.mockReturnValue(NEVER);

      if (change === 'different recruiter') loginAs('recruiter-b');
      if (change === 'logout') {
        localStorage.removeItem('access_token');
        localStorage.removeItem('auth_user');
      }
      if (change === 'candidate') loginAs('recruiter-a', 'CANDIDATE');
      if (change === 'new token') localStorage.setItem('access_token', 'new-token');

      form.submit();

      expect(createJob).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      expect(form.loading()).toBe(false);
      expect(form.errorMessage()).toContain('Phiên đăng nhập đã thay đổi');
      expect(localStorage.getItem(draftA)).toBe(savedA);
      expect(localStorage.getItem(draftB)).toBe('other-draft');
    }
  );

  it('does not navigate the new account when an earlier Create Job request succeeds', () => {
    const form = TestBed.createComponent(CreateJob).componentInstance;
    fillValid(form);
    form.saveDraft();
    expect(localStorage.getItem(draftA)).not.toBeNull();
    localStorage.setItem(draftB, 'other-draft');
    const response = new Subject<{ jobId: string }>();
    createJob.mockReturnValue(response);
    form.submit();
    expect(createJob).toHaveBeenCalledTimes(1);

    loginAs('recruiter-b');
    response.next({ jobId: 'job-a' });
    response.complete();

    expect(navigate).not.toHaveBeenCalled();
    expect(form.loading()).toBe(false);
    expect(form.infoMessage()).toContain('Tin đã được tạo');
    expect(localStorage.getItem(draftA)).toBeNull();
    expect(localStorage.getItem(draftB)).toBe('other-draft');
  });

  it('không gửi nếu lương tối đa nhỏ hơn tối thiểu', () => {
    const fixture = TestBed.createComponent(CreateJob);
    fillValid(fixture.componentInstance);
    fixture.componentInstance.form.patchValue({ salaryMax: 100 });
    fixture.componentInstance.submit();
    expect(createJob).not.toHaveBeenCalled();
  });

  it('không gửi nếu deadline là hôm nay UTC', () => {
    const fixture = TestBed.createComponent(CreateJob);
    fillValid(fixture.componentInstance);
    fixture.componentInstance.form.patchValue({ deadline: new Date().toISOString().slice(0, 10) });
    fixture.componentInstance.submit();
    expect(createJob).not.toHaveBeenCalled();
  });

  it('gửi skillIds và loại trùng ID', () => {
    const fixture = TestBed.createComponent(CreateJob);
    fillValid(fixture.componentInstance);
    fixture.componentInstance.form.patchValue({ skills: [...fixture.componentInstance.form.controls.skills.value, { skillId: 'SK-01', skillName: 'Angular' }] });
    createJob.mockReturnValue(NEVER);
    fixture.componentInstance.submit();
    expect(createJob).toHaveBeenCalledTimes(1);
    expect(createJob.mock.calls[0][0].skillIds).toEqual(['SK-01', 'SK-02']);
  });

  it('chỉ gửi một request khi đang loading', () => {
    const fixture = TestBed.createComponent(CreateJob);
    fillValid(fixture.componentInstance);
    createJob.mockReturnValue(NEVER);
    fixture.componentInstance.submit();
    fixture.componentInstance.submit();
    expect(createJob).toHaveBeenCalledTimes(1);
  });

  it('tạo thành công thì điều hướng tới trang chi tiết', () => {
    localStorage.setItem(draftA, 'own-draft');
    localStorage.setItem(draftB, 'other-recruiter-draft');
    const fixture = TestBed.createComponent(CreateJob);
    fillValid(fixture.componentInstance);
    createJob.mockReturnValue(of({ jobId: 'job-123', title: 'Frontend Developer', status: 'OPEN', createdAt: '2030-01-01' }));
    fixture.componentInstance.submit();
    expect(navigate).toHaveBeenCalledWith(['/jobs', 'job-123']);
    expect(localStorage.getItem(draftA)).toBeNull();
    expect(localStorage.getItem(draftB)).toBe('other-recruiter-draft');
  });

  it('API trả 400 thì hiển thị lỗi validation', () => {
    const fixture = TestBed.createComponent(CreateJob);
    fillValid(fixture.componentInstance);
    createJob.mockReturnValue(throwError(() => ({ status: 400, error: { detail: 'Category không hợp lệ.' } })));
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.errorMessage()).toBe('Category không hợp lệ.');
  });

  it('không gửi API nếu số lượng tuyển là số thập phân', () => {
    const fixture = TestBed.createComponent(CreateJob);
    const component = fixture.componentInstance;

    fillValid(component);

    component.form.patchValue({
      numberOfPositions: 1.5
    });

    expect(component.form.controls.numberOfPositions.invalid)
      .toBe(true);

    component.submit();

    expect(createJob).not.toHaveBeenCalled();
  });

});
