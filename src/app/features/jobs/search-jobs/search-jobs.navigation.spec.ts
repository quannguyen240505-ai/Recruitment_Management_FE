import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../core/services/auth';
import { JobService, SearchJobsResponse } from '../../../core/services/job';
import { SearchJobs } from './search-jobs';

@Component({standalone:true,template:''})
class StubPage {}
const result: SearchJobsResponse = {
  items: [{jobId:'demo-j1',title:'Angular Developer',companyId:'demo-c',
    companyName:'Recruitly Test Company (LOCAL)',companyAddress:'Test Environment',
    categoryId:'demo-category',location:'Quy Nhơn',jobType:'FULL_TIME',
    experience:'2 năm',salaryMin:10000000,salaryMax:20000000,
    deadline:'2099-02-14T00:00:00Z',createdAt:'2026-12-01T00:00:00Z'}],
  page:0,size:10,totalItems:27
};
describe('SCRUM-178 search location and URL persistence', () => {
  const searchJobs = vi.fn();
  beforeEach(() => {
    searchJobs.mockReset(); searchJobs.mockReturnValue(of(result));
    TestBed.configureTestingModule({providers:[
      provideRouter([{path:'jobs/search',component:SearchJobs},{path:'jobs/:jobId',component:StubPage}]),
      {provide:JobService,useValue:{searchJobs}},
      {provide:Auth,useValue:{isAuthenticated:signal(false),logout:vi.fn()}}
    ]});
  });
  it('shows per-Job workplace instead of demo Company address', async () => {
    const harness = await RouterTestingHarness.create();
    const c = await harness.navigateByUrl('/jobs/search',SearchJobs);
    expect(c.companySubtitle(result.items[0])).toContain('Quy Nhơn');
    expect(c.companySubtitle(result.items[0])).not.toContain('Test Environment');
    expect(harness.routeNativeElement?.querySelector('.company-address')?.textContent).toContain('Quy Nhơn');
  });
  it('restores applied filters, formatted salary and page from URL after remount', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    const c = await harness.navigateByUrl('/jobs/search?keyword=Angular&location=Quy%20Nhon&experience=10&salaryMin=10000000&page=1',SearchJobs);
    const back = router.url;
    expect(c.salaryDisplay).toBe('10.000.000'); expect(c.page()).toBe(1);
    const link = harness.routeNativeElement!.querySelector('a.detail-link')!.getAttribute('href')!;
    expect(link).toContain('salaryMin=10000000'); expect(link).toContain('page=1');
    await harness.navigateByUrl(link,StubPage);
    const restored = await harness.navigateByUrl(back,SearchJobs);
    expect(restored.filters.keyword).toBe('Angular'); expect(restored.salaryDisplay).toBe('10.000.000');
    expect(restored.page()).toBe(1);
    expect(searchJobs).toHaveBeenLastCalledWith(expect.objectContaining({keyword:'Angular',experience:'10',salaryMin:10000000,page:1,size:10}));
  });

  it('pagination preserves filters and issues exactly one API request', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);

    const component = await harness.navigateByUrl(
      '/jobs/search?keyword=Angular&location=Quy%20Nhon&jobType=FULL_TIME&experience=10&salaryMin=10000000',
      SearchJobs
    );

    const before = searchJobs.mock.calls.length;

    searchJobs.mockReturnValue(of({
      ...result,
      page: 1
    }));

    const next = harness.routeNativeElement!
      .querySelector<HTMLButtonElement>('app-pagination .page-buttons button:last-child')!;

    next.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(component.page()).toBe(1);

    expect(searchJobs).toHaveBeenCalledTimes(before + 1);

    expect(searchJobs).toHaveBeenLastCalledWith({
      keyword: 'Angular',
      location: 'Quy Nhon',
      jobType: 'FULL_TIME',
      experience: '10',
      salaryMin: 10000000,
      page: 1,
      size: 10
    });

    const params = router.parseUrl(router.url).queryParams;

    expect(params).toMatchObject({
      keyword: 'Angular',
      location: 'Quy Nhon',
      jobType: 'FULL_TIME',
      experience: '10',
      salaryMin: '10000000',
      page: '1'
    });
  });
  it('clearing filters clears the URL and formatted salary', async () => {
    const harness = await RouterTestingHarness.create();
    const c = await harness.navigateByUrl('/jobs/search?keyword=Java&salaryMin=1000000&page=2',SearchJobs);
    c.clearFilters(); await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/jobs/search'); expect(c.salaryDisplay).toBe('');
    expect(c.filters.keyword).toBe(''); expect(c.page()).toBe(0);
    expect(searchJobs).toHaveBeenLastCalledWith({page:0,size:10});
  });
  it('normalizes invalid experience and salary in a direct URL', async () => {
    const harness = await RouterTestingHarness.create();
    const c = await harness.navigateByUrl('/jobs/search?experience=100&salaryMin=-1&page=-2',SearchJobs);
    expect(c.filters.experience).toBe(''); expect(c.salaryDisplay).toBe('');
    expect(searchJobs).toHaveBeenLastCalledWith({page:0,size:10});
  });
});
