import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../core/services/auth';
import { JobService } from '../../../core/services/job';
import { SearchJobs } from './search-jobs';

describe('SearchJobs filter UX - Candidate experience and salary', () => {
  let fixture: ComponentFixture<SearchJobs>;
  let component: SearchJobs;
  const searchJobs = vi.fn();

  beforeEach(async () => {
    sessionStorage.removeItem('recruitly.jobs.search.v2');
    searchJobs.mockReset();
    searchJobs.mockReturnValue(of({ items: [], page: 0, size: 10, totalItems: 0 }));
    await TestBed.configureTestingModule({
      imports: [SearchJobs],
      providers: [
        provideRouter([]),
        { provide: JobService, useValue: { searchJobs } },
        { provide: Auth, useValue: { isAuthenticated: signal(false), logout: vi.fn() } }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(SearchJobs);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows candidate-years wording', () => {
    const element: HTMLInputElement = fixture.nativeElement.querySelector('#experience');
    expect(element.placeholder).toContain('10 năm');
    expect(fixture.nativeElement.textContent).toContain('Kinh nghiệm của bạn');
  });

  it('sends 10 as candidate available experience', () => {
    component.filters.experience = '10';
    component.search();
    expect(searchJobs).toHaveBeenLastCalledWith(expect.objectContaining({ experience: '10' }));
  });

  it('formats salary while preserving the numeric value sent to API', () => {
    const el: HTMLInputElement = fixture.nativeElement.querySelector('#salaryMin');
    el.value = '1000000';
    el.setSelectionRange(7, 7);
    component.onSalaryInput({ target: el } as unknown as Event);
    expect(el.value).toBe('1.000.000');
    expect(component.filters.salaryMin).toBe(1000000);
    component.search();
    expect(searchJobs).toHaveBeenLastCalledWith(expect.objectContaining({ salaryMin: 1000000 }));
  });

  it('shows company address if provided, otherwise real workplace city', () => {
    expect(component.displayCompanyName('Recruitly Test Company (LOCAL)')).toBe('Recruitly Test Company');
    expect(component.companySubtitle({ companyAddress: '12 đường Demo, Quy Nhơn', location: 'Hà Nội' } as any))
      .toContain('12 đường Demo, Quy Nhơn');
    expect(component.companySubtitle({ location: 'Hà Nội' } as any)).toContain('Hà Nội');
  });

  it('does not submit invalid candidate experience', () => {
    component.filters.experience = '100';
    const before = searchJobs.mock.calls.length;
    component.search();
    expect(searchJobs).toHaveBeenCalledTimes(before);
    expect(component.error()).toContain('từ 0 đến 60');
  });
});
