import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Auth } from '../../../core/services/auth';
import { JobService, SearchJobsResponse } from '../../../core/services/job';
import { SearchJobs } from './search-jobs';

const storageKey = 'recruitly.jobs.search.v2';
const result: SearchJobsResponse = {
  items: [{
    jobId: 'demo-j1', title: 'Angular Developer', companyId: 'demo-c',
    companyName: 'Recruitly Test Company (LOCAL)', companyAddress: 'Test Environment',
    categoryId: 'demo-category', location: 'Quy Nhơn', jobType: 'FULL_TIME',
    experience: '2 năm', salaryMin: 10000000, salaryMax: 20000000,
    deadline: '2027-02-14T00:00:00Z', createdAt: '2026-12-01T00:00:00Z'
  }],
  page: 0, size: 10, totalItems: 27
};

describe('SCRUM-178 search location and navigation persistence', () => {
  const searchJobs = vi.fn();
  const auth = { isAuthenticated: signal(false), logout: vi.fn() };

  beforeEach(async () => {
    sessionStorage.removeItem(storageKey);
    searchJobs.mockReset();
    searchJobs.mockReturnValue(of(result));
    await TestBed.configureTestingModule({
      imports: [SearchJobs],
      providers: [
        provideRouter([]),
        { provide: JobService, useValue: { searchJobs } },
        { provide: Auth, useValue: auth }
      ]
    }).compileComponents();
  });

  function create(): { fixture: ComponentFixture<SearchJobs>; component: SearchJobs } {
    const fixture = TestBed.createComponent(SearchJobs);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance };
  }

  it('shows per-Job workplace, not shared demo Company address', () => {
    const { fixture, component } = create();
    expect(component.companySubtitle(result.items[0])).toContain('Quy Nhơn');
    expect(component.companySubtitle(result.items[0])).not.toContain('Test Environment');
    expect(fixture.nativeElement.querySelector('.company-address').textContent)
      .toContain('Quy Nhơn');
  });

  it('preserves applied search, draft input, salary and page on remount', () => {
    const first = create();
    first.component.filters.keyword = 'Angular';
    first.component.filters.location = 'Đà Nẵng';
    first.component.filters.experience = '10';
    first.component.filters.salaryMin = 10000000;
    first.component.salaryDisplay = '10.000.000';
    first.component.search();
    first.component.goToPage(1);
    first.component.filters.keyword = 'Draft editing';
    first.component.rememberSearchState();
    first.fixture.destroy();

    const second = create();
    expect(second.component.filters.keyword).toBe('Draft editing');
    expect(second.component.filters.location).toBe('Đà Nẵng');
    expect(second.component.filters.experience).toBe('10');
    expect(second.component.salaryDisplay).toBe('10.000.000');
    expect(second.component.page()).toBe(1);
    expect(searchJobs).toHaveBeenLastCalledWith(expect.objectContaining({
      keyword: 'Angular', location: 'Đà Nẵng', experience: '10',
      salaryMin: 10000000, page: 1, size: 10
    }));
  });

  it('clearing filters removes stored state', () => {
    const { component } = create();
    component.filters.keyword = 'Java';
    component.search();
    expect(sessionStorage.getItem(storageKey)).not.toBeNull();
    component.clearFilters();
    expect(sessionStorage.getItem(storageKey)).toBeNull();
    expect(component.filters.keyword).toBe('');
    expect(component.page()).toBe(0);
  });

  it('ignores malformed saved state safely', () => {
    sessionStorage.setItem(storageKey, '{not json');
    const { component } = create();
    expect(component.filters.keyword).toBe('');
    expect(searchJobs).toHaveBeenLastCalledWith({ page: 0, size: 10 });
  });
});
