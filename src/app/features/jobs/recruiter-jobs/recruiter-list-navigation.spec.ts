import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { Auth } from '../../../core/services/auth';
import { JobService } from '../../../core/services/job';
import { CreateJob } from '../create-job/create-job';
import { EditJob } from '../edit-job/edit-job';
import { JobDetail } from '../job-detail/job-detail';
import { RecruiterJobs } from './recruiter-jobs';

const list = '/recruiter/jobs';
const create = list + '/create';
const edit = list + '/job-1/edit';
const view = list + '?status=OPEN&page=2';
const detail = {
  jobId: 'job-1', companyId: 'company-1', title: 'QA job', description: 'QA description',
  requirements: 'QA requirements', location: 'Hà Nội', experience: '1', numberOfPositions: 1,
  jobType: 'FULL_TIME', status: 'OPEN', categoryId: 'category-1',
  deadline: '2099-12-10T00:00:00Z', createdAt: '2026-12-01T00:00:00Z',
  salaryMin: null, salaryMax: null, company: { companyId: 'company-1', name: 'QA Company' },
  skills: [{ skillId: 'skill-1', name: 'QA skill' }],
};

describe('Recruiter list return navigation', () => {
  let harness: RouterTestingHarness;
  let router: Router;
  const leave = vi.fn(() => true);
  const getRecruiterJobs = vi.fn((page = 1) => of({
    items: [{ ...detail, companyName: 'QA Company' }], page, pageSize: 10, totalPages: 3, totalCount: 30,
  }));

  beforeEach(async () => {
    vi.clearAllMocks();
    leave.mockReturnValue(true);
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(),
      provideRouter([
        { path: 'recruiter/jobs/create', component: CreateJob, canDeactivate: [leave] },
        { path: 'recruiter/jobs/:jobId/edit', component: EditJob, canDeactivate: [leave] },
        { path: 'recruiter/jobs', component: RecruiterJobs },
        { path: 'jobs/:jobId', component: JobDetail },
      ]),
      { provide: Auth, useValue: {
        isAuthenticated: () => true, currentRole: () => 'RECRUITER', getCurrentRole: () => 'RECRUITER',
        getDisplayName: () => '', getRecruiterUserId: () => 'recruiter-nav',
        getAccessToken: () => 'recruiter-nav-token', logout: vi.fn(),
      }},
      { provide: JobService, useValue: {
        getJobCategories: () => of([{ categoryId: detail.categoryId, name: 'QA category' }]),
        getRecruiterJobs, getRecruiterJobDetail: () => of(detail), getJobDetail: () => of(detail),
        createJob: () => of({ jobId: detail.jobId }), updateJob: () => of({ jobId: detail.jobId }),
      }},
    ] });
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  function link(selector: string): string {
    return harness.routeNativeElement!.querySelector<HTMLAnchorElement>(selector)!.getAttribute('href')!;
  }

  async function stable(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it('opens Create from the list and restores the filter and page with the back link', async () => {
    await harness.navigateByUrl(view, RecruiterJobs);
    expect(getRecruiterJobs).toHaveBeenCalledExactlyOnceWith(2, 10, 'OPEN');
    const target = link('.create-button');
    expect(target).toBe(create + '?status=OPEN&page=2&from=recruiter-jobs');
    await harness.navigateByUrl(target, CreateJob);
    expect(link('.back-link')).toBe(view);
    const restored = await harness.navigateByUrl(link('.back-link'), RecruiterJobs);
    expect(restored.selectedStatus()).toBe('OPEN');
    expect(restored.currentPage()).toBe(2);
    expect(getRecruiterJobs).toHaveBeenLastCalledWith(2, 10, 'OPEN');
  });

  it('opens Edit from the list and restores the original view on Cancel and successful save', async () => {
    await harness.navigateByUrl(view, RecruiterJobs);
    const target = link('a[href*="/edit"]');
    expect(target).toBe(edit + '?status=OPEN&page=2');
    const editor = await harness.navigateByUrl(target, EditJob);
    expect(link('.back-link')).toBe(view);
    editor.cancel();
    await stable();
    expect(router.url).toBe(view);
    (await harness.navigateByUrl(target, EditJob)).submit();
    await stable();
    expect(router.url).toBe(view);
  });

  it('continues to Job Detail after Create and retains a safe link back to the recruiter view', async () => {
    const form = await harness.navigateByUrl(create + '?status=OPEN&page=2&from=recruiter-jobs', CreateJob);
    form.form.patchValue({
      title: detail.title, description: detail.description, requirements: detail.requirements,
      location: detail.location, experience: detail.experience, numberOfPositions: 1, jobType: 'FULL_TIME',
      categoryId: detail.categoryId, deadline: detail.deadline.slice(0, 10), skills: detail.skills.map(skill => ({ skillId: skill.skillId, skillName: skill.name })),
    });
    form.submit();
    await stable();
    expect(router.url).toBe('/jobs/job-1?status=OPEN&page=2&from=recruiter-jobs');
    expect(link('.back-link')).toBe(view);
  });

  it('updates the list and restores state when the URL changes without remounting', async () => {
    const jobs = await harness.navigateByUrl(view, RecruiterJobs);
    jobs.setFilter('PAUSED');
    await stable();
    expect(router.url).toBe(list + '?status=PAUSED');
    jobs.goToPage(2);
    await stable();
    expect(router.url).toBe(list + '?status=PAUSED&page=2');
    expect(await harness.navigateByUrl(view, RecruiterJobs)).toBe(jobs);
    expect(getRecruiterJobs.mock.calls).toEqual([[2, 10, 'OPEN'], [1, 10, 'PAUSED'], [2, 10, 'PAUSED'], [2, 10, 'OPEN']]);
  });

  it('falls back to the fixed jobs list for a direct URL with invalid or unsafe params', async () => {
    await harness.navigateByUrl(create + '?status=INVALID&page=999999999999&returnUrl=https://example.invalid', CreateJob);
    expect(link('.back-link')).toBe(list);
    const editor = await harness.navigateByUrl(edit, EditJob);
    expect(link('.back-link')).toBe(list);
    editor.cancel();
    await stable();
    expect(router.url).toBe(list);
    expect(getRecruiterJobs).toHaveBeenLastCalledWith(1, 10, undefined);
  });

  it('preserves the unsaved form and return query when canDeactivate cancels navigation', async () => {
    const url = edit + '?status=OPEN&page=2';
    const editor = await harness.navigateByUrl(url, EditJob);
    editor.form.controls.title.setValue('Unsaved QA title');
    editor.form.controls.title.markAsDirty();
    leave.mockReturnValue(false);
    editor.cancel();
    await stable();
    expect(leave).toHaveBeenCalledOnce();
    expect(router.url).toBe(url);
    expect(editor.form.controls.title.value).toBe('Unsaved QA title');
    expect(editor.form.dirty).toBe(true);
    expect(link('.back-link')).toBe(view);
    expect(getRecruiterJobs).not.toHaveBeenCalled();
  });
});
