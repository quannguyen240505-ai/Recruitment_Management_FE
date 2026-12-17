import { ParamMap } from '@angular/router';
import { JobStatus } from '../../../core/services/job';

export type RecruiterStatusFilter = JobStatus | 'ALL';

export interface RecruiterListState {
  status: RecruiterStatusFilter;
  page: number;
}

export const RECRUITER_JOB_LIST = '/recruiter/jobs';
export const RECRUITER_JOB_PAGE_SIZE = 10;

export function readRecruiterListState(params: ParamMap): RecruiterListState {
  const status = params.get('status');
  const rawPage = params.get('page');
  const page = rawPage && /^[1-9]\d*$/.test(rawPage) ? Number(rawPage) : 1;
  const maxPage = Math.floor(2147483647 / RECRUITER_JOB_PAGE_SIZE) + 1;
  return {
    status: status === 'OPEN' || status === 'PAUSED' || status === 'CLOSED' ? status : 'ALL',
    page: Number.isSafeInteger(page) && page <= maxPage ? page : 1,
  };
}

export function recruiterListQuery({ status, page }: RecruiterListState): { status?: JobStatus; page?: number } {
  return { ...(status === 'ALL' ? {} : { status }), ...(page === 1 ? {} : { page }) };
}
