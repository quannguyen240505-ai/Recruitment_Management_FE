import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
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

  afterEach(() => { http.verify(); localStorage.clear(); });

  function mount(status = 'OPEN', deadline = '2099-12-31T00:00:00Z') {
    const fixture = TestBed.createComponent(ApplyJob);
    fixture.componentRef.setInput('jobId', 'job-a');
    fixture.componentRef.setInput('status', status);
    fixture.componentRef.setInput('deadline', deadline);
    fixture.detectChanges();
    return fixture;
  }

  it('does not POST when no CV is selected', () => {
    const fixture = mount();
    http.expectOne(appUrl).flush([]);
    fixture.componentInstance.openDialog();
    http.expectOne(cvUrl).flush([cv]);
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.applyError()).toContain('chọn CV');
    http.expectNone(req => req.method === 'POST' && req.url === appUrl);
  });

  it('prevents repeated submission while first request is pending', () => {
    const fixture = mount();
    http.expectOne(appUrl).flush([]);
    fixture.componentInstance.openDialog();
    http.expectOne(cvUrl).flush([cv]);
    fixture.componentInstance.selectCv('cv-a');
    fixture.componentInstance.submit();
    fixture.componentInstance.submit();
    const request = http.expectOne(req => req.method === 'POST' && req.url === appUrl);
    expect(fixture.componentInstance.submitting()).toBe(true);
    request.flush(application, {status: 201, statusText: 'Created'});
    expect(fixture.componentInstance.existing()?.applicationId).toBe('app-a');
    expect(fixture.componentInstance.submitting()).toBe(false);
  });

  it('shows expired JWT error instead of enabling apply', () => {
    const fixture = mount();
    http.expectOne(appUrl).flush({}, {status: 401, statusText: 'Unauthorized'});
    expect(fixture.componentInstance.checkError()).toContain('hết hạn');
    fixture.componentInstance.openDialog();
    expect(fixture.componentInstance.dialogOpen()).toBe(false);
    http.expectNone(cvUrl);
  });

  it('blocks expired jobs without opening CV dialog', () => {
    const fixture = mount('OPEN', '2020-01-01T00:00:00Z');
    http.expectOne(appUrl).flush([]);
    expect(fixture.componentInstance.available()).toBe(false);
    fixture.componentInstance.openDialog();
    expect(fixture.componentInstance.dialogOpen()).toBe(false);
    http.expectNone(cvUrl);
  });

  it('keeps dialog open on 404 and never reports success', () => {
    const fixture = mount();
    http.expectOne(appUrl).flush([]);
    fixture.componentInstance.openDialog();
    http.expectOne(cvUrl).flush([cv]);
    fixture.componentInstance.selectCv('cv-a');
    fixture.componentInstance.submit();
    http.expectOne(req => req.method === 'POST' && req.url === appUrl)
      .flush({detail: 'CV not found.'}, {status: 404, statusText: 'Not Found'});
    expect(fixture.componentInstance.applyError()).toContain('không còn tồn tại');
    expect(fixture.componentInstance.existing()).toBeNull();
    expect(fixture.componentInstance.success()).toBe('');
    expect(fixture.componentInstance.dialogOpen()).toBe(true);
  });

  it('recovers existing Application on duplicate 409 from Backend', () => {
    const fixture = mount();
    http.expectOne(appUrl).flush([]);
    fixture.componentInstance.openDialog();
    http.expectOne(cvUrl).flush([cv]);
    fixture.componentInstance.selectCv('cv-a');
    fixture.componentInstance.submit();
    http.expectOne(req => req.method === 'POST' && req.url === appUrl)
      .flush({detail: 'You have already applied for this Job.'},
        {status: 409, statusText: 'Conflict'});
    const reread = http.expectOne(req => req.method === 'GET' && req.url === appUrl);
    reread.flush([application]);
    expect(fixture.componentInstance.dialogOpen()).toBe(false);
    expect(fixture.componentInstance.existing()?.applicationId).toBe('app-a');
  });
});
