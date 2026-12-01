import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { ApplyJob } from './apply-job';

const cv = { cvId:'cv1', originalFileName:'profile.pdf', contentType:'application/pdf', fileSizeBytes:1234, uploadedAtUtc:'2026-12-01T02:00:00Z' };
const application = { applicationId:'a1', jobId:'job1', cvId:'cv1', status:'APPLIED', appliedAtUtc:'2026-12-01T02:00:00Z' };
const appUrl = `${environment.apiUrl}/applications`;
const cvUrl = `${environment.apiUrl}/cvs`;

describe('SCRUM-178 ApplyJob modal', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports:[ApplyJob],
      providers:[provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); localStorage.clear(); });

  function candidate(): void {
    localStorage.setItem('access_token','test-token');
    localStorage.setItem('auth_user',JSON.stringify({userId:'candidate-1',role:'CANDIDATE'}));
  }
  function mount() {
    const fixture = TestBed.createComponent(ApplyJob);
    fixture.componentRef.setInput('jobId','job1');
    fixture.componentRef.setInput('status','OPEN');
    fixture.componentRef.setInput('deadline','2099-12-31T00:00:00Z');
    fixture.detectChanges();
    return fixture;
  }

  it('prompts guest to log in without calling APIs', () => {
    const f = mount();
    expect(f.componentInstance.viewer()).toBe('GUEST');
    expect(f.nativeElement.textContent).toContain('Đăng nhập để ứng tuyển');
    http.expectNone(appUrl);
  });

  it('does not expose apply button to Recruiter', () => {
    localStorage.setItem('access_token','test-token');
    localStorage.setItem('auth_user',JSON.stringify({role:'RECRUITER'}));
    const f = mount();
    expect(f.componentInstance.viewer()).toBe('OTHER');
    http.expectNone(appUrl);
  });

  it('shows already-applied state from server', () => {
    candidate();
    const f = mount();
    http.expectOne(appUrl).flush([application]);
    f.detectChanges();
    expect(f.componentInstance.existing()?.status).toBe('APPLIED');
    expect(f.nativeElement.textContent).toContain('Đã ứng tuyển');
  });

  it('does not show submission for closed job', () => {
    candidate();
    const f = TestBed.createComponent(ApplyJob);
    f.componentRef.setInput('jobId','job1');
    f.componentRef.setInput('status','CLOSED');
    f.componentRef.setInput('deadline','2099-12-31T00:00:00Z');
    f.detectChanges();
    http.expectOne(appUrl).flush([]);
    f.detectChanges();
    expect(f.componentInstance.available()).toBe(false);
  });

  it('shows CV upload shortcut when no CV available', () => {
    candidate();
    const f = mount();
    http.expectOne(appUrl).flush([]);
    f.componentInstance.openDialog();
    http.expectOne(cvUrl).flush([]);
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Bạn chưa có CV');
    expect(f.nativeElement.textContent).toContain('Quản lý CV');
  });

  it('allows cancel without submitting', () => {
    candidate();
    const f = mount();
    http.expectOne(appUrl).flush([]);
    f.componentInstance.openDialog();
    http.expectOne(cvUrl).flush([cv]);
    f.componentInstance.closeDialog();
    expect(f.componentInstance.dialogOpen()).toBe(false);
    http.expectNone(req => req.method === 'POST' && req.url === appUrl);
  });

  it('confirms selected CV and switches to applied after HTTP 201', () => {
    candidate();
    const f = mount();
    http.expectOne(appUrl).flush([]);
    f.componentInstance.openDialog();
    http.expectOne(cvUrl).flush([cv]);
    f.componentInstance.selectCv('cv1');
    f.componentInstance.submit();
    const req = http.expectOne(req => req.method === 'POST' && req.url === appUrl);
    expect(req.request.body).toEqual({jobId:'job1',cvId:'cv1'});
    req.flush(application,{status:201,statusText:'Created'});
    f.detectChanges();
    expect(f.componentInstance.dialogOpen()).toBe(false);
    expect(f.componentInstance.existing()?.applicationId).toBe('a1');
    expect(f.nativeElement.textContent).toContain('Ứng tuyển thành công');
  });

  it('shows 409 closed-job response without falsely marking applied', () => {
    candidate();
    const f = mount();
    http.expectOne(appUrl).flush([]);
    f.componentInstance.openDialog();
    http.expectOne(cvUrl).flush([cv]);
    f.componentInstance.selectCv('cv1');
    f.componentInstance.submit();
    http.expectOne(req => req.method === 'POST' && req.url === appUrl).flush(
      {detail:'Job is closed or expired.'},{status:409,statusText:'Conflict'}
    );
    expect(f.componentInstance.applyError()).toContain('đã đóng');
    expect(f.componentInstance.existing()).toBeNull();
  });
});
