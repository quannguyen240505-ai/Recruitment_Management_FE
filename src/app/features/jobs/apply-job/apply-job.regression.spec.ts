import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../environments/environment';
import { Auth } from '../../../core/services/auth';
import { ApplyJob } from './apply-job';

const appUrl = `${environment.apiUrl}/applications`;
const cvUrl = `${environment.apiUrl}/cvs`;
const cv = {
  cvId: 'cv-a', originalFileName: 'candidate.pdf', contentType: 'application/pdf',
  fileSizeBytes: 512, uploadedAtUtc: '2026-12-01T02:00:00Z'
};
const application = {
  applicationId: 'app-a', jobId: 'job-a', cvId: 'cv-a',
  status: 'APPLIED', appliedAtUtc: '2026-12-01T02:00:00Z'
};

describe('SCRUM-179 ApplyJob regression tests', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('access_token', 'test-token');
    localStorage.setItem('auth_user', JSON.stringify({userId: 'candidate-a', role: 'CANDIDATE'}));
    TestBed.configureTestingModule({
      imports: [ApplyJob],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => { http.verify(); vi.restoreAllMocks(); localStorage.clear(); });

  function mount(status = 'OPEN', deadline = '2099-12-31T00:00:00Z') {
    const fixture = TestBed.createComponent(ApplyJob);
    fixture.componentRef.setInput('jobId', 'job-a');
    fixture.componentRef.setInput('status', status);
    fixture.componentRef.setInput('deadline', deadline);
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
    return fixture;
  }

  function readyToSubmit() {
    const fixture = mount();
    const c = fixture.componentInstance;
    http.expectOne(appUrl).flush([]);
    c.openDialog();
    http.expectOne(cvUrl).flush([cv]);
    c.selectCv('cv-a');
    return c;
  }

  function expectPost() {
    return http.expectOne(req => req.method === 'POST' && req.url === appUrl);
  }

  function expectNoPost() {
    http.expectNone(req => req.method === 'POST' && req.url === appUrl);
  }

  function expectExpiredSession(c: ApplyJob) {
    expect(TestBed.inject(Auth).isAuthenticated()).toBe(false);
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('auth_user')).toBeNull();
    expect(c.viewer()).toBe('GUEST');
    expect(c.existing()).toBeNull();
    expect(c.success()).toBe('');
    expect(c.dialogOpen()).toBe(false);
    expect(c.selectedCvId()).toBe('');
  }

  it('does not POST when no CV is selected', () => {
    const c = mount().componentInstance;
    http.expectOne(appUrl).flush([]);
    c.openDialog();
    http.expectOne(cvUrl).flush([cv]);
    c.submit();
    expect(c.applyError()).toContain('chọn CV');
    expectNoPost();
  });

  it('prevents repeated submission while first request is pending', () => {
    const c = readyToSubmit();
    c.submit();
    c.submit();
    const request = expectPost();
    expect(request.request.body).toEqual({jobId: 'job-a', cvId: 'cv-a'});
    expect(c.submitting()).toBe(true);
    request.flush(application, {status: 201, statusText: 'Created'});
    expect(c.existing()?.applicationId).toBe('app-a');
    expect(c.submitting()).toBe(false);
    expect(c.dialogOpen()).toBe(false);
    c.submit();
    expectNoPost();
  });

  it('clears an expired session and redirects on GET applications 401', () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const c = mount().componentInstance;
    http.expectOne(appUrl).flush({}, {status: 401, statusText: 'Unauthorized'});
    expectExpiredSession(c);
    expect(nav).toHaveBeenCalledWith(['/login']);
    c.openDialog();
    expect(c.dialogOpen()).toBe(false);
    http.expectNone(cvUrl);
    expectNoPost();
  });

  it('blocks expired jobs without opening CV dialog', () => {
    const c = mount('OPEN', '2020-01-01T00:00:00Z').componentInstance;
    http.expectOne(appUrl).flush([]);
    expect(c.available()).toBe(false);
    c.openDialog();
    expect(c.dialogOpen()).toBe(false);
    http.expectNone(cvUrl);
    expectNoPost();
  });

  it('keeps dialog open on POST 404 and reloads CVs before allowing retry', () => {
    const c = readyToSubmit();
    c.submit();
    expectPost().flush({detail: 'CV not found.'}, {status: 404, statusText: 'Not Found'});
    expect(c.applyError()).toContain('không còn tồn tại');
    expect(c.existing()).toBeNull();
    expect(c.success()).toBe('');
    expect(c.dialogOpen()).toBe(true);
    const reload = http.expectOne(req => req.method === 'GET' && req.url === cvUrl);
    expect(c.loadingCvs()).toBe(true);
    c.submit();
    expectNoPost();
    reload.flush([{...cv, cvId: 'cv-b'}]);
    expect(c.selectedCvId()).toBe('');
    expect(c.cvs().map(row => row.cvId)).toEqual(['cv-b']);
    c.selectCv('cv-a');
    c.submit();
    expectNoPost();
    c.selectCv('cv-b');
    c.submit();
    const retry = expectPost();
    expect(retry.request.body).toEqual({jobId: 'job-a', cvId: 'cv-b'});
    retry.flush({...application, cvId: 'cv-b'}, {status: 201, statusText: 'Created'});
    expect(c.existing()?.cvId).toBe('cv-b');
  });

  it('recovers an existing Application only after duplicate 409 reconciliation', () => {
    const c = readyToSubmit();
    c.submit();
    expectPost().flush({detail: 'You have already applied for this Job.'},
      {status: 409, statusText: 'Conflict'});
    expect(c.existing()).toBeNull();
    expect(c.success()).toBe('');
    const reread = http.expectOne(req => req.method === 'GET' && req.url === appUrl);
    c.submit();
    expectNoPost();
    reread.flush([application]);
    expect(c.dialogOpen()).toBe(false);
    expect(c.existing()?.applicationId).toBe('app-a');
    expect(c.success()).toContain('trước đó');
    expect(c.success()).not.toContain('Ứng tuyển thành công');
  });

  it.each(['Job is closed.', 'Job has expired.'])('blocks a 409 unavailable job: %s', detail => {
    const c = readyToSubmit();
    c.submit();
    expectPost().flush({detail}, {status: 409, statusText: 'Conflict'});
    const reread = http.expectOne(req => req.method === 'GET' && req.url === appUrl);
    expect(c.checking()).toBe(true);
    c.submit();
    expectNoPost();
    reread.flush([]);
    expect(c.available()).toBe(false);
    expect(c.existing()).toBeNull();
    expect(c.success()).toBe('');
    expect(c.applyError()).toContain('đã đóng hoặc hết hạn');
    c.submit();
    expectNoPost();
    c.closeDialog();
    c.openDialog();
    expect(c.dialogOpen()).toBe(false);
    http.expectNone(cvUrl);
  });

  it('clears the session on POST 401 without claiming application success', () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const c = readyToSubmit();
    c.submit();
    expectPost().flush({}, {status: 401, statusText: 'Unauthorized'});
    expectExpiredSession(c);
    expect(nav).toHaveBeenCalledWith(['/login']);
    expect(c.submitting()).toBe(false);
    c.submit();
    expectNoPost();
  });

  it('clears the session if GET CVs returns 401', () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const c = mount().componentInstance;
    http.expectOne(appUrl).flush([]);
    c.openDialog();
    http.expectOne(cvUrl).flush({}, {status: 401, statusText: 'Unauthorized'});
    expectExpiredSession(c);
    expect(nav).toHaveBeenCalledWith(['/login']);
    expect(c.loadingCvs()).toBe(false);
    c.submit();
    expectNoPost();
  });

  it('does not clear the authenticated session on POST 403', () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const c = readyToSubmit();
    c.submit();
    expectPost().flush({}, {status: 403, statusText: 'Forbidden'});
    expect(TestBed.inject(Auth).isAuthenticated()).toBe(true);
    expect(localStorage.getItem('access_token')).toBe('test-token');
    expect(nav).not.toHaveBeenCalled();
    expect(c.existing()).toBeNull();
    expect(c.success()).toBe('');
    expect(c.applyError()).toContain('không có quyền');
  });
});
