import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signal } from '@angular/core';
import { Auth } from '../../../core/services/auth';

import {
  JobService,
  SearchJobsResponse
} from '../../../core/services/job';

import { SearchJobs } from './search-jobs';

describe('SearchJobs - SCRUM-144', () => {
  let component: SearchJobs;
  let fixture: ComponentFixture<SearchJobs>;

  const searchJobsMock = vi.fn();
  const authState = signal(false);

  const logoutMock = vi.fn(() => {
    authState.set(false);
  });

  const mockResponse: SearchJobsResponse = {
    items: [
      {
        jobId: 'job-001',
        title: 'Frontend Angular Developer',
        companyId: 'company-001',
        companyName: 'Recruitly Test Company',
        categoryId: 'category-001',
        location: 'Quy Nhơn',
        jobType: 'FULL_TIME',
        experience: '1',
        salaryMin: 10000000,
        salaryMax: 20000000,
        deadline: '2026-12-30T00:00:00Z',
        createdAt: '2026-11-10T00:00:00Z'
      }
    ],
    page: 0,
    size: 10,
    totalItems: 1
  };

  beforeEach(async () => {
    authState.set(false);
    logoutMock.mockClear();
    searchJobsMock.mockReset();
    searchJobsMock.mockReturnValue(of(mockResponse));

    await TestBed.configureTestingModule({
      imports: [SearchJobs],

      providers: [
        provideRouter([]),
        {
          provide: JobService,
          useValue: {
            searchJobs: searchJobsMock
          }
        },
        {
          provide: Auth,
          useValue: {
            isAuthenticated: authState,
            getCurrentRole: () => null,
            currentRole: () => authState() ? 'CANDIDATE' : null,
            getDisplayName: () => "",
            logout: logoutMock
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SearchJobs);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders one shared header and footer with brand linking to Home', () => {
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('app-shell')).toHaveLength(1);
    expect(root.querySelectorAll('header')).toHaveLength(1);
    expect(root.querySelectorAll('footer')).toHaveLength(1);
    expect(root.querySelector('app-shared-header .brand')?.getAttribute('href')).toBe('/');
  });

  it('localizes job types and normalizes numeric experience for display only', () => {
    expect(component.jobTypeLabel('FULL_TIME')).toBe('Toàn thời gian');
    expect(component.jobTypeLabel('INTERNSHIP')).toBe('Thực tập');
    expect(component.experienceLabel('1')).toBe('1 năm');
    expect(component.experienceLabel('3 năm')).toBe('3 năm');
    expect(component.experienceLabel('0')).toBe('Không yêu cầu');
  });

  // TEST 1: Component initialization
  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  // TEST 2: Default API request
  it('should load jobs on initialization', () => {
    expect(searchJobsMock).toHaveBeenCalledWith({
      page: 0,
      size: 10
    });

    expect(component.jobs()).toHaveLength(1);
    expect(component.totalItems()).toBe(1);
  });

  // TEST 3: Display real response data
  it('should render job information', () => {
    const content = fixture.nativeElement.textContent;

    expect(content).toContain('Frontend Angular Developer');
    expect(content).toContain('Recruitly Test Company');
    expect(content).toContain('Quy Nhơn');
    expect(content).toContain('10.000.000');
  });

  // TEST 4: Combined search filters
  it('should apply keyword and multiple filters', () => {
    component.filters.keyword = ' Angular ';
    component.filters.location = ' Quy Nhơn ';
    component.filters.jobType = 'FULL_TIME';
    component.filters.salaryMin = 10000000;

    component.search();

    expect(searchJobsMock).toHaveBeenLastCalledWith({
      keyword: 'Angular',
      location: 'Quy Nhơn',
      jobType: 'FULL_TIME',
      salaryMin: 10000000,
      page: 0,
      size: 10
    });
  });

  // TEST 5: Clear filters
  it('should clear filters and reload jobs', () => {
    component.filters.keyword = 'Angular';
    component.filters.location = 'Quy Nhơn';

    component.search();
    component.clearFilters();

    expect(component.filters.keyword).toBe('');
    expect(component.filters.location).toBe('');
    expect(component.page()).toBe(0);

    expect(searchJobsMock).toHaveBeenLastCalledWith({
      page: 0,
      size: 10
    });
  });

  // TEST 6: Empty state
  it('should display empty state', () => {
    searchJobsMock.mockReturnValue(
      of({
        items: [],
        page: 0,
        size: 10,
        totalItems: 0
      })
    );

    component.loadJobs();
    fixture.detectChanges();

    expect(component.jobs()).toHaveLength(0);

    expect(
      fixture.nativeElement.textContent
    ).toContain('Không tìm thấy công việc phù hợp');
  });

  // TEST 7: Pagination
  it('should navigate to the next page', () => {
    component.result.set({
      ...mockResponse,
      totalItems: 25
    });

    component.goToPage(1);

    expect(component.page()).toBe(1);

    expect(searchJobsMock).toHaveBeenLastCalledWith({
      page: 1,
      size: 10
    });
  });


  it('preserves Next button focus during pagination requests', () => {
    component.result.set({
      ...mockResponse,
      totalItems: 25
    });
    fixture.detectChanges();

    const next: HTMLButtonElement =
      fixture.nativeElement.querySelector('app-pagination .page-buttons button:last-child');

    const pending = new Subject<SearchJobsResponse>();
    searchJobsMock.mockReturnValue(pending.asObservable());

    const before = searchJobsMock.mock.calls.length;

    next.focus();
    expect(document.activeElement).toBe(next);

    next.click();
    fixture.detectChanges();

    expect(component.loading()).toBe(true);
    expect(document.activeElement).toBe(next);

    expect(
      fixture.nativeElement.querySelector('app-pagination .page-buttons button:last-child')
    ).toBe(next);

    expect(next.getAttribute('aria-disabled')).toBe('true');
    expect(next.disabled).toBe(false);

    // Block repeated activation while loading.
    next.click();

    expect(searchJobsMock).toHaveBeenCalledTimes(before + 1);

    pending.next({
      ...mockResponse,
      page: 1,
      totalItems: 25
    });
    pending.complete();
    fixture.detectChanges();

    expect(component.loading()).toBe(false);
    expect(component.page()).toBe(1);
    expect(document.activeElement).toBe(next);
    expect(next.getAttribute('aria-disabled')).toBe('false');
  });

  it('preserves Previous button focus when returning to the first page', () => {
    component.page.set(1);
    component.result.set({
      ...mockResponse,
      page: 1,
      totalItems: 25
    });
    fixture.detectChanges();

    const previous: HTMLButtonElement =
      fixture.nativeElement.querySelector('app-pagination .page-buttons button:first-child');

    const pending = new Subject<SearchJobsResponse>();
    searchJobsMock.mockReturnValue(pending.asObservable());

    previous.focus();
    previous.click();
    fixture.detectChanges();

    expect(document.activeElement).toBe(previous);
    expect(previous.getAttribute('aria-disabled')).toBe('true');

    pending.next({
      ...mockResponse,
      page: 0,
      totalItems: 25
    });
    pending.complete();
    fixture.detectChanges();

    expect(component.page()).toBe(0);
    expect(document.activeElement).toBe(previous);
    expect(previous.getAttribute('aria-disabled')).toBe('true');
    expect(previous.disabled).toBe(false);

    const before = searchJobsMock.mock.calls.length;
    previous.click();

    expect(searchJobsMock).toHaveBeenCalledTimes(before);
  });

  it('preserves pagination focus when a request fails', () => {
    component.result.set({
      ...mockResponse,
      totalItems: 25
    });
    fixture.detectChanges();

    const next: HTMLButtonElement =
      fixture.nativeElement.querySelector('app-pagination .page-buttons button:last-child');

    const pending = new Subject<SearchJobsResponse>();
    searchJobsMock.mockReturnValue(pending.asObservable());

    next.focus();
    next.click();
    fixture.detectChanges();

    pending.error(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();

    expect(component.loading()).toBe(false);
    expect(component.error()).toBeTruthy();
    expect(document.activeElement).toBe(next);
    expect(next.getAttribute('aria-disabled')).toBe('true');

    const before = searchJobsMock.mock.calls.length;
    next.click();

    expect(searchJobsMock).toHaveBeenCalledTimes(before);
  });

  it('keeps focus on Next when reaching the final page', () => {
    component.page.set(1);
    component.result.set({
      ...mockResponse,
      page: 1,
      totalItems: 25
    });
    fixture.detectChanges();

    const next: HTMLButtonElement =
      fixture.nativeElement.querySelector('app-pagination .page-buttons button:last-child');

    searchJobsMock.mockReturnValue(of({
      ...mockResponse,
      page: 2,
      totalItems: 25
    }));

    next.focus();
    next.click();
    fixture.detectChanges();

    expect(component.page()).toBe(2);
    expect(document.activeElement).toBe(next);
    expect(next.getAttribute('aria-disabled')).toBe('true');

    const before = searchJobsMock.mock.calls.length;
    next.click();

    expect(searchJobsMock).toHaveBeenCalledTimes(before);
  });

  it('does not steal focus after the user moves to another control', () => {
    component.result.set({
      ...mockResponse,
      totalItems: 25
    });
    fixture.detectChanges();

    const next: HTMLButtonElement =
      fixture.nativeElement.querySelector('app-pagination .page-buttons button:last-child');

    const keyword: HTMLInputElement =
      fixture.nativeElement.querySelector('#keyword');

    const pending = new Subject<SearchJobsResponse>();
    searchJobsMock.mockReturnValue(pending.asObservable());

    next.focus();
    next.click();
    fixture.detectChanges();

    keyword.focus();

    pending.next({
      ...mockResponse,
      page: 1,
      totalItems: 25
    });
    pending.complete();
    fixture.detectChanges();

    expect(document.activeElement).toBe(keyword);
  });
  // TEST 8: Loading state
  it('should show loading while waiting for the API', () => {
    const pending = new Subject<SearchJobsResponse>();

    searchJobsMock.mockReturnValue(
      pending.asObservable()
    );

    component.loadJobs();
    fixture.detectChanges();

    expect(component.loading()).toBe(true);

    expect(
      fixture.nativeElement.textContent
    ).toContain('Đang tìm kiếm công việc');

    pending.next(mockResponse);
    pending.complete();

    fixture.detectChanges();

    expect(component.loading()).toBe(false);
    expect(component.jobs()).toHaveLength(1);
  });

  // TEST 9: Network error
  it('should handle network errors', () => {
    searchJobsMock.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 0 })
      )
    );

    component.loadJobs();
    fixture.detectChanges();

    expect(component.error()).toContain(
      'Không thể kết nối Backend'
    );

    expect(
      fixture.nativeElement.textContent
    ).toContain('Không thể tải dữ liệu');
  });

  // TEST 10: Invalid salary
  it('should reject negative salary filters', () => {
    component.filters.salaryMin = -1000;

    const previousCalls = searchJobsMock.mock.calls.length;

    component.search();

    expect(component.error()).toContain(
      'Mức lương tối thiểu không hợp lệ'
    );

    expect(searchJobsMock).toHaveBeenCalledTimes(
      previousCalls
    );
  });

  it('Guest should see Login link', () => {
    authState.set(false);
    fixture.detectChanges();

    const loginLink = fixture.nativeElement.querySelector(
      '.site-header a[href="/login"]'
    );

    expect(loginLink).not.toBeNull();

    expect(
      fixture.nativeElement.querySelector(
        'app-workspace-layout button[aria-controls="workspace-account"]'
      )
    ).toBeNull();
  });

  it('Authenticated user should see Logout button', () => {
    authState.set(true);
    fixture.detectChanges();

    const logoutButton = fixture.nativeElement.querySelector(
      'app-workspace-layout button[aria-controls="workspace-account"]'
    );

    expect(logoutButton).not.toBeNull();
    (logoutButton as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#workspace-account button')?.textContent).toContain('Đăng xuất');

    expect(
      fixture.nativeElement.querySelector(
        '.site-header a[href="/login"]'
      )
    ).toBeNull();
  });

  it('Logout should return header to Guest state', () => {
    authState.set(true);
    fixture.detectChanges();

    const logoutButton = fixture.nativeElement.querySelector(
      'app-workspace-layout button[aria-controls="workspace-account"]'
    ) as HTMLButtonElement;

    expect(logoutButton).not.toBeNull();

    logoutButton.click();
    fixture.detectChanges();
    const logout: HTMLButtonElement = fixture.nativeElement.querySelector('#workspace-account button');
    expect(logout).not.toBeNull();
    logout.click();
    fixture.detectChanges();

    expect(logoutMock).toHaveBeenCalledTimes(1);
    expect(authState()).toBe(false);

    expect(
      fixture.nativeElement.querySelector(
        '.site-header a[href="/login"]'
      )
    ).not.toBeNull();
  });
});
