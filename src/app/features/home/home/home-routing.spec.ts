import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { routes } from '../../../app.routes';
import { authGuard } from '../../../core/guards/auth-guard';
import { roleGuard } from '../../../core/guards/role-guard';
import { Auth } from '../../../core/services/auth';
import { JobService } from '../../../core/services/job';
import { SearchJobs } from '../../jobs/search-jobs/search-jobs';
import { JobDetail } from '../../jobs/job-detail/job-detail';
import { Home } from './home';
import { Dashboard } from '../../dashboard/dashboard/dashboard';

@Component({ standalone: true, template: '' })
class StubPage {}

describe('Home routing - SCRUM-167', () => {
  it('Home is public and loads a component, not a Login redirect', () => {
    const root = routes.find(r => r.path === '');
    expect(root?.loadComponent).toBeDefined(); expect(root?.redirectTo).toBeUndefined();
    expect(root?.canActivate ?? []).toHaveLength(0);
  });
  it('keeps legacy Dashboard protected without a redirect loop', () => {
    const dashboard = routes.find(r => r.path === 'dashboard');
    expect(dashboard?.canActivate).toContain(authGuard);
    expect(dashboard?.loadComponent).toBeDefined(); expect(dashboard?.redirectTo).toBeUndefined();
  });
  it.each(['jobs/search','jobs/:jobId'])('keeps %s public', path => {
    const route = routes.find(r => r.path === path);
    expect(route?.loadComponent).toBeDefined(); expect(route?.canActivate ?? []).toHaveLength(0);
  });
  it.each(['recruiter/jobs','recruiter/jobs/create'])('keeps %s protected', path => {
    expect(routes.find(r => r.path === path)?.canActivate).toContain(roleGuard);
  });
  it('actually loads Home search query into SearchJobs and its API request', async () => {
    const searchJobs = vi.fn().mockReturnValue(of({items:[],page:0,size:10,totalItems:0}));
    TestBed.configureTestingModule({ providers: [
      provideRouter([{path:'jobs/search',component:SearchJobs}]),
      {provide:JobService,useValue:{searchJobs}},
      {provide:Auth,useValue:{isAuthenticated:signal(false),logout:vi.fn()}}
    ] });
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/jobs/search?keyword=Angular&location=Quy%20Nhon',SearchJobs);
    expect(component.filters.keyword).toBe('Angular'); expect(component.filters.location).toBe('Quy Nhon');
    expect(searchJobs).toHaveBeenCalledWith({keyword:'Angular',location:'Quy Nhon',page:0,size:10});
  });

  it('preserves the original Dashboard component and guard', async () => {
    const route = routes.find(r => r.path === 'dashboard')!;
    expect(await route.loadComponent!()).toBe(Dashboard);
    expect(route.canActivate).toContain(authGuard);
  });

  it('reloads once when search query changes on the reused component', async () => {
    const searchJobs = vi.fn().mockReturnValue(of({items:[],page:0,size:10,totalItems:30}));
    TestBed.configureTestingModule({ providers: [
      provideRouter([{path:'jobs/search',component:SearchJobs}]),
      {provide:JobService,useValue:{searchJobs}},
      {provide:Auth,useValue:{isAuthenticated:signal(false),logout:vi.fn()}}
    ] });
    const harness = await RouterTestingHarness.create();
    const first = await harness.navigateByUrl('/jobs/search?keyword=Angular', SearchJobs);
    const second = await harness.navigateByUrl('/jobs/search?keyword=Java&location=Quy%20Nhon', SearchJobs);
    expect(second).toBe(first);
    expect(second.filters.keyword).toBe('Java');
    expect(searchJobs).toHaveBeenCalledTimes(2);
    expect(searchJobs).toHaveBeenLastCalledWith({keyword:'Java',location:'Quy Nhon',page:0,size:10});
    second.filters.experience = '2'; second.search();
    await harness.fixture.whenStable();
    expect(searchJobs).toHaveBeenCalledTimes(3);
    expect(TestBed.inject(Router).url).toContain('experience=2');
  });

  it('keeps all filters and pagination on details and explicit return link', async () => {
    const searchJobs = vi.fn().mockReturnValue(of({items:[],page:1,size:10,totalItems:30}));
    TestBed.configureTestingModule({ providers: [
      provideRouter([{path:'jobs/search',component:SearchJobs},{path:'jobs/:jobId',component:JobDetail}]),
      {provide:JobService,useValue:{searchJobs,getJobDetail:vi.fn().mockReturnValue(throwError(() => ({status:404})))}},
      {provide:Auth,useValue:{isAuthenticated:signal(false),logout:vi.fn()}}
    ] });
    const harness = await RouterTestingHarness.create();
    const search = await harness.navigateByUrl('/jobs/search?keyword=Java&location=Quy%20Nhon&jobType=FULL_TIME&experience=2&salaryMin=10000000&page=1', SearchJobs);
    const router = TestBed.inject(Router);
    const detailUrl = router.serializeUrl(router.createUrlTree(['/jobs','job-001'], {queryParams:search.detailQueryParams}));
    await harness.navigateByUrl(detailUrl, JobDetail);
    const back = harness.routeNativeElement!.querySelector('a.back-link')!.getAttribute('href')!;
    const restored = await harness.navigateByUrl(back, SearchJobs);
    expect(restored.page()).toBe(1);
    expect(restored.filters).toEqual({keyword:'Java',location:'Quy Nhon',jobType:'FULL_TIME',experience:'2',salaryMin:10000000});
    expect(searchJobs).toHaveBeenLastCalledWith({keyword:'Java',location:'Quy Nhon',jobType:'FULL_TIME',experience:'2',salaryMin:10000000,page:1,size:10});
  });

  it('normalizes invalid salary, job type and page from URL', async () => {
    const searchJobs = vi.fn().mockReturnValue(of({items:[],page:0,size:10,totalItems:0}));
    TestBed.configureTestingModule({ providers: [
      provideRouter([{path:'jobs/search',component:SearchJobs}]),
      {provide:JobService,useValue:{searchJobs}},
      {provide:Auth,useValue:{isAuthenticated:signal(false),logout:vi.fn()}}
    ] });
    const harness = await RouterTestingHarness.create();
    const search = await harness.navigateByUrl('/jobs/search?jobType=INVALID&salaryMin=-1&page=-2', SearchJobs);
    expect(search.page()).toBe(0);
    expect(searchJobs).toHaveBeenCalledWith({page:0,size:10});
  });

  it.each([
    [null, '/dashboard', '/login'],
    [null, '/recruiter/jobs', '/login'],
    ['CANDIDATE', '/recruiter/jobs', '/dashboard'],
    ['RECRUITER', '/recruiter/jobs', '/recruiter/jobs']
  ] as const)('applies real route guards for role %s on %s', async (role, url, expected) => {
    // Use the actual route definitions and guards with lightweight target components.
    const testRoutes = routes.filter(r => ['login','dashboard','recruiter/jobs'].includes(r.path ?? ''))
      .map(r => ({...r, loadComponent: undefined, component: StubPage}));
    TestBed.configureTestingModule({ providers: [
      provideRouter(testRoutes),
      {provide:Auth,useValue:{hasAccessToken:()=>role !== null,getCurrentRole:()=>role}}
    ] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, StubPage);
    expect(TestBed.inject(Router).url).toBe(expected);
  });

  it('shows only registered candidate modules and navigates to My Applications', async () => {
    const auth = {isAuthenticated:signal(true),getCurrentRole:()=> 'CANDIDATE',logout:vi.fn()};
    const searchJobs = vi.fn().mockReturnValue(of({items:[],page:0,size:6,totalItems:0}));
    TestBed.configureTestingModule({providers:[
      provideRouter([{path:'',component:Home},{path:'candidate/applications',component:StubPage},
        {path:'candidate/cvs',component:StubPage},{path:'candidate/favorites',component:StubPage}]),
      {provide:Auth,useValue:auth},{provide:JobService,useValue:{searchJobs}}
    ]});
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/', Home);
    const el = harness.routeNativeElement!;
    expect(el.querySelector('a[href="/candidate/profile"]')).toBeNull();
    expect(el.querySelector('a[href="/candidate/cvs"]')).not.toBeNull();
    expect(el.querySelector('a[href="/candidate/favorites"]')).not.toBeNull();
    const href = el.querySelector('a[href="/candidate/applications"]')!.getAttribute('href')!;
    await harness.navigateByUrl(href, StubPage);
    expect(TestBed.inject(Router).url).toBe('/candidate/applications');
  });
});
