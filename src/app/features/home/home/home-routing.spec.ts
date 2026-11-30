import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { routes } from '../../../app.routes';
import { authGuard } from '../../../core/guards/auth-guard';
import { roleGuard } from '../../../core/guards/role-guard';
import { Auth } from '../../../core/services/auth';
import { JobService } from '../../../core/services/job';
import { SearchJobs } from '../../jobs/search-jobs/search-jobs';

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
});
