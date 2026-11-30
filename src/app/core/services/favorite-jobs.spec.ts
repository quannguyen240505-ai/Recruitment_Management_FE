import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { FavoriteJobsStore } from './favorite-jobs';
import { FavoriteJob } from '../models/favorite-job.models';
import { environment } from '../../../environments/environment';

describe('SCRUM-174 FavoriteJobsStore', () => {
  let store: FavoriteJobsStore;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/favorite-jobs`;
  const favorite: FavoriteJob = {
    jobId: 'job-1', title: 'Angular Developer', companyName: 'ACME',
    location: 'Quy Nhon', jobType: 'FULL_TIME', status: 'OPEN',
    deadline: '2026-12-30T00:00:00Z', savedAtUtc: '2026-11-30T00:00:00Z',
    isExpired: false, isDeleted: false, isAcceptingApplications: true
  };

  beforeEach(() => {
    localStorage.setItem('auth_user', JSON.stringify({userId:'candidate-a',role:'CANDIDATE'}));
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    store = TestBed.inject(FavoriteJobsStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('auth_user');
  });

  it('loads own favorites from the real endpoint contract', () => {
    store.load();
    const request = http.expectOne(url);
    expect(request.request.method).toBe('GET');
    request.flush([favorite]);
    expect(store.loaded()).toBe(true);
    expect(store.isSaved('job-1')).toBe(true);
  });

  it('saves a job and does not duplicate it on an idempotent 200 response', () => {
    store.load();
    http.expectOne(url).flush([]);
    store.save('job-1').subscribe();
    http.expectOne(`${url}/job-1`).flush(favorite, {status: 201, statusText:'Created'});
    store.save('job-1').subscribe();
    http.expectOne(`${url}/job-1`).flush(favorite);
    expect(store.items()).toHaveLength(1);
  });

  it('removes a saved favorite on HTTP 204', () => {
    store.load();
    http.expectOne(url).flush([favorite]);
    store.remove('job-1').subscribe();
    const request = http.expectOne(`${url}/job-1`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null, {status: 204, statusText:'No Content'});
    expect(store.items()).toHaveLength(0);
  });

  it('does not leak Candidate A favorites to Candidate B', () => {
    store.load();
    http.expectOne(url).flush([favorite]);
    localStorage.setItem('auth_user', JSON.stringify({userId:'candidate-b',role:'CANDIDATE'}));
    expect(store.isSaved('job-1')).toBe(false);
    expect(store.items()).toHaveLength(0);
    expect(store.loaded()).toBe(false);
  });

  it('retains HTTP list error and allows retry', () => {
    store.load();
    http.expectOne(url).flush('error', {status:500,statusText:'Server Error'});
    expect(store.loadError()).toContain('Không thể tải');
    store.load(true);
    http.expectOne(url).flush([favorite]);
    expect(store.loadError()).toBe('');
    expect(store.items()).toHaveLength(1);
  });
});
