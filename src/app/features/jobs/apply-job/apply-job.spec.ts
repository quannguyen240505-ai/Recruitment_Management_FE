import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Auth } from '../../../core/services/auth';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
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
  afterEach(() => { http.verify(); vi.restoreAllMocks(); localStorage.clear(); });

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
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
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

  it.each([
    ['APPLIED', 'Đã ứng tuyển'],
    ['UNDER_REVIEW', 'Đang xem xét'],
    ['SHORTLISTED', 'Đã vào danh sách chọn lọc'],
    ['INTERVIEW', 'Phỏng vấn'],
    ['ACCEPTED', 'Được chấp nhận'],
    ['REJECTED', 'Bị từ chối'],
    ['CANCELLED', 'Đã hủy'],
    ['FUTURE_STATUS', 'FUTURE_STATUS']
  ])('renders application status %s without changing the API value', (status, label) => {
    candidate();
    const f = mount();
    http.expectOne(appUrl).flush([{ ...application, status }]);
    f.detectChanges();
    const text = f.nativeElement.querySelector('.applied-state span').textContent as string;
    expect(text).toContain('Trạng thái: ' + label + ' ·');
    expect(f.componentInstance.existing()?.status).toBe(status);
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
    http.expectOne(appUrl).flush([]);
    expect(f.componentInstance.applyError()).toContain('đã đóng');
    expect(f.componentInstance.existing()).toBeNull();
  });
  it('recognizes duplicate 409 only after confirming the Application from GET', () => {
    candidate(); const f=mount(); const c=f.componentInstance;
    http.expectOne(appUrl).flush([]); c.openDialog(); http.expectOne(cvUrl).flush([cv]);
    c.selectCv('cv1'); c.submit();
    http.expectOne(req=>req.method==='POST' && req.url===appUrl).flush({detail:'Conflict'}, {status:409,statusText:'Conflict'});
    expect(c.existing()).toBeNull(); expect(c.success()).toBe('');
    http.expectOne(appUrl).flush([{...application,cvId:null}]);
    expect(c.existing()?.applicationId).toBe('a1'); expect(c.existing()?.cvId).toBeNull();
    expect(c.success()).toContain('trước đó'); expect(c.dialogOpen()).toBe(false);
  });
  it('does not claim success when 409 reconciliation fails', () => {
    candidate(); const f=mount(); const c=f.componentInstance;
    http.expectOne(appUrl).flush([]); c.openDialog(); http.expectOne(cvUrl).flush([cv]); c.selectCv('cv1'); c.submit();
    http.expectOne(req=>req.method==='POST' && req.url===appUrl).flush({}, {status:409,statusText:'Conflict'});
    http.expectOne(appUrl).flush({}, {status:500,statusText:'Error'});
    expect(c.existing()).toBeNull(); expect(c.success()).toBe(''); expect(c.checkError()).not.toBe('');
    c.openDialog(); expect(c.dialogOpen()).toBe(false);
  });
  it('reloads active CVs on POST 404 and requires a new selection', () => {
    candidate(); const f=mount(); const c=f.componentInstance;
    http.expectOne(appUrl).flush([]); c.openDialog(); http.expectOne(cvUrl).flush([cv]); c.selectCv('cv1'); c.submit();
    http.expectOne(req=>req.method==='POST' && req.url===appUrl).flush({}, {status:404,statusText:'Not Found'});
    http.expectOne(cvUrl).flush([{...cv,cvId:'cv2'}]);
    expect(c.selectedCvId()).toBe(''); expect(c.cvs()[0].cvId).toBe('cv2'); expect(c.existing()).toBeNull();
    c.selectCv('cv1'); c.submit(); http.expectNone(req=>req.method==='POST');
    c.selectCv('cv2'); c.submit(); const req=http.expectOne(r=>r.method==='POST' && r.url===appUrl);
    expect(req.request.body.cvId).toBe('cv2'); req.flush({...application,cvId:'cv2'},{status:201,statusText:'Created'});
  });
  it('clears session and navigates to login on POST 401', () => {
    candidate(); const f=mount(); const c=f.componentInstance;
    const nav=vi.spyOn(TestBed.inject(Router),'navigate').mockResolvedValue(true);
    http.expectOne(appUrl).flush([]); c.openDialog(); http.expectOne(cvUrl).flush([cv]); c.selectCv('cv1'); c.submit();
    http.expectOne(req=>req.method==='POST' && req.url===appUrl).flush({}, {status:401,statusText:'Unauthorized'});
    expect(TestBed.inject(Auth).hasAccessToken()).toBe(false); expect(nav).toHaveBeenCalledWith(['/login']);
    expect(c.viewer()).toBe('GUEST'); expect(c.dialogOpen()).toBe(false); expect(c.existing()).toBeNull();
  });
  it('ignores old submission success when Candidate changes', () => {
    candidate(); const f=mount(); const c=f.componentInstance;
    http.expectOne(appUrl).flush([]); c.openDialog(); http.expectOne(cvUrl).flush([cv]); c.selectCv('cv1'); c.submit();
    const post=http.expectOne(req=>req.method==='POST' && req.url===appUrl);
    const auth=TestBed.inject(Auth); auth.clearSession();
    localStorage.setItem('auth_user',JSON.stringify({userId:'candidate-2',role:'CANDIDATE'})); auth.setAccessToken('test-token-b');
    // Response arrives before the component has synchronized the new context.
    post.flush(application,{status:201,statusText:'Created'});
    f.detectChanges(); http.expectOne(appUrl).flush([]);
    expect(c.existing()).toBeNull(); expect(c.success()).toBe(''); expect(c.dialogOpen()).toBe(false);
  });
  it('opens shared modal, focuses Cancel, and restores focus on Escape', () => {
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue({length:1} as DOMRectList);
    candidate();
    const f = mount();
    http.expectOne(appUrl).flush([]);
    f.detectChanges();
    const opener = f.nativeElement.querySelector('button.apply-button') as HTMLButtonElement;
    opener.focus(); opener.click();
    http.expectOne(cvUrl).flush([cv]);
    f.detectChanges();
    const dialog = f.nativeElement.querySelector('dialog') as HTMLDialogElement;
    const cancel = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Hủy')!;
    expect(dialog.open).toBe(true);
    expect(document.activeElement).toBe(cancel);
    expect(dialog.getAttribute('aria-labelledby')).toBe('apply-job-title');
    cancel.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true}));
    f.detectChanges();
    expect(f.componentInstance.dialogOpen()).toBe(false);
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(opener);
    http.expectNone(req => req.method === 'POST');
  });

  it('blocks shared modal dismissal while the application POST is pending', () => {
    candidate(); const f = mount(); const c = f.componentInstance;
    http.expectOne(appUrl).flush([]); c.openDialog(); http.expectOne(cvUrl).flush([cv]);
    c.selectCv('cv1'); f.detectChanges(); c.submit();
    const post = http.expectOne(req => req.method === 'POST' && req.url === appUrl);
    f.detectChanges();
    const dialog = f.nativeElement.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('aria-busy')).toBe('true');
    dialog.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true}));
    expect(c.dialogOpen()).toBe(true);
    expect(dialog.querySelector<HTMLButtonElement>('button[aria-label="Đóng hộp thoại"]')?.disabled).toBe(true);
    post.flush(application, {status:201,statusText:'Created'});
    f.detectChanges();
    expect(c.dialogOpen()).toBe(false);
    expect(dialog.open).toBe(false);
  });
  it('rejects a deadline equal to UTC today', () => {
    candidate(); const f=mount(); http.expectOne(appUrl).flush([]);
    f.componentRef.setInput('deadline',new Date().toISOString().slice(0,10)+'T00:00:00'); f.detectChanges();
    expect(f.componentInstance.available()).toBe(false); f.componentInstance.openDialog(); http.expectNone(cvUrl);
  });
});
