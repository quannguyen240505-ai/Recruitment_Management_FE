import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../core/services/auth';
import { JobService, SearchJobsResponse } from '../../../core/services/job';
import { Home } from './home';

@Component({ standalone: true, template: '' })
class StubPage {}

const response: SearchJobsResponse = {
  items: [{ jobId: 'job-001', title: 'Angular Developer', companyId: 'c1',
    companyName: 'Recruitly Demo', categoryId: 'cat1', location: 'Quy Nhon',
    jobType: 'FULL_TIME', experience: '1', salaryMin: 10000000, salaryMax: null,
    deadline: '2027-01-01T00:00:00Z', createdAt: '2026-11-01T00:00:00Z' }],
  page: 0, size: 6, totalItems: 1
};

describe('Home - SCRUM-167', () => {
  let fixture: ComponentFixture<Home>;
  let component: Home;
  let router: Router;
  const state = signal(false);
  let role: string | null;
  const auth = { isAuthenticated: state, currentRole: () => role,
    logout: vi.fn(() => { role = null; state.set(false); }) };
  const searchJobs = vi.fn();

  beforeEach(async () => {
    vi.clearAllMocks();
    state.set(false); role = null;
    searchJobs.mockReset(); searchJobs.mockReturnValue(of(response));
    await TestBed.configureTestingModule({ imports: [Home], providers: [
      provideRouter([{path:'candidate/profile',component:StubPage}]),
      { provide: Auth, useValue: auth }, { provide: JobService, useValue: { searchJobs } }
    ] }).compileComponents();
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(Home); component = fixture.componentInstance;
  });
  function render() { fixture.detectChanges(); return fixture.nativeElement as HTMLElement; }
  it('requests first six real API jobs and renders their details link', () => {
    const el = render();
    expect(searchJobs).toHaveBeenCalledWith({ page: 0, size: 6 });
    expect(el.textContent).toContain('Angular Developer');
    expect(el.querySelector('.job-card a[href="/jobs/job-001"]')).not.toBeNull();
    expect(component.total()).toBe(1);
  });
  it('Guest sees Login and Register, not protected actions', () => {
    const el = render();
    expect(el.querySelector('a[href="/login"]')).not.toBeNull();
    expect(el.querySelector('a[href="/register"]')).not.toBeNull();
    expect(el.querySelector('a[href="/candidate/profile"]')).toBeNull();
    expect(el.querySelector('a[href="/recruiter/jobs"]')).toBeNull();
  });
  it('Candidate sees profile and no recruiter actions', () => {
    role = 'CANDIDATE'; state.set(true);
    const el = render();
    expect(el.querySelector('a[href="/candidate/profile"]')).not.toBeNull();
    expect(el.querySelector('a[href="/recruiter/jobs/create"]')).toBeNull();
    expect(el.querySelector('a[href="/login"]')).toBeNull();
  });
  it('Recruiter sees My Jobs and Create Job but no Candidate Profile', () => {
    role = 'RECRUITER'; state.set(true);
    const el = render();
    expect(el.querySelector('a[href="/recruiter/jobs"]')).not.toBeNull();
    expect(el.querySelector('a[href="/recruiter/jobs/create"]')).not.toBeNull();
    expect(el.querySelector('a[href="/candidate/profile"]')).toBeNull();
  });
  it('does not expose an unregistered profile link', () => {
    router.resetConfig([]);
    fixture.destroy();
    role = 'CANDIDATE'; state.set(true);
    fixture = TestBed.createComponent(Home); component = fixture.componentInstance;
    expect(render().querySelector('a[href="/candidate/profile"]')).toBeNull();
  });
  it('projects exactly one landing footer with public account links', () => {
    const el = render();
    expect(el.querySelectorAll('footer')).toHaveLength(1);
    expect(el.querySelector('footer a[href="/register"]')).not.toBeNull();
    expect(el.querySelector('.cta a[href="/register"]')).not.toBeNull();
  });
  it('links the recruiter call to action to job creation', () => {
    role = 'RECRUITER'; state.set(true);
    const el = render();
    expect(el.querySelector('.cta a[href="/recruiter/jobs/create"]')).not.toBeNull();
    expect(el.querySelector('footer a[href="/register"]')).toBeNull();
  });
  it('passes trimmed search parameters', () => {
    const navigate = vi.spyOn(router,'navigate').mockResolvedValue(true);
    component.searchForm.setValue({keyword:' Angular ',location:' Quy Nhon '});
    component.search();
    expect(navigate).toHaveBeenCalledWith(['/jobs/search'],{queryParams:{keyword:'Angular',location:'Quy Nhon'}});
  });
  it('omits blank search parameters', () => {
    const navigate = vi.spyOn(router,'navigate').mockResolvedValue(true);
    component.searchForm.setValue({keyword:' ',location:''}); component.search();
    expect(navigate).toHaveBeenCalledWith(['/jobs/search'],{queryParams:{}});
  });
  it('shows loading then real jobs and blocks duplicate load', () => {
    const pending = new Subject<SearchJobsResponse>(); searchJobs.mockReturnValue(pending);
    expect(render().textContent).toContain('Đang tải việc làm');
    component.loadJobs(); expect(searchJobs).toHaveBeenCalledTimes(1);
    pending.next(response); pending.complete();
    expect(render().textContent).toContain('Angular Developer'); expect(component.loading()).toBe(false);
  });
  it('shows empty results without invented jobs', () => {
    searchJobs.mockReturnValue(of({...response,items:[],totalItems:0}));
    expect(render().textContent).toContain('Hiện chưa có việc làm');
    expect(component.jobs()).toEqual([]);
  });
  it('shows error and retries successfully', () => {
    searchJobs.mockReturnValue(throwError(() => ({status:0})));
    expect(render().querySelector('[role="alert"]')).not.toBeNull();
    searchJobs.mockReturnValue(of(response)); component.loadJobs();
    expect(render().querySelector('[role="alert"]')).toBeNull();
    expect(component.jobs()).toHaveLength(1);
  });
  it('logout clears role and returns to Guest UI at Home', async () => {
    role = 'RECRUITER'; state.set(true); render();
    const navigate = vi.spyOn(router,'navigate').mockResolvedValue(true);
    render().querySelector<HTMLButtonElement>('#recruitly-account button')!.click();
    await fixture.whenStable();
    expect(auth.logout).toHaveBeenCalledOnce(); expect(navigate).toHaveBeenCalledWith(['/']);
    const el = render(); expect(el.querySelector('a[href="/login"]')).not.toBeNull();
    expect(el.querySelector('a[href="/recruiter/jobs"]')).toBeNull();
  });
});
