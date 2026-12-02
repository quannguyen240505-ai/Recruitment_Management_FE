import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { CandidateProfileApi } from './candidate-profile';
import { CandidateProfile, ProfileRequest, EducationRequest, ExperienceRequest } from '../models/candidate-profile.models';

const body: ProfileRequest = { fullName: 'Candidate A', phone: null, dateOfBirth: '2004-01-01', location: 'Quy Nhon', headline: null, summary: null };
const profile: CandidateProfile = { ...body, candidateProfileId: 1, email: 'a@example.com', avatarUrl: null, createdAtUtc: '2026-01-01T00:00:00Z', updatedAtUtc: null, educations: [], experiences: [], skills: [] };
const education: EducationRequest = { schoolName: 'University', degree: null, major: null, startDate: '2023-09-01', endDate: null, description: null };
const experience: ExperienceRequest = { companyName: 'Company', jobTitle: 'Intern', startDate: '2025-01-01', endDate: null, description: null };

describe('CandidateProfileApi - SCRUM-163', () => {
  let api: CandidateProfileApi;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/candidate/profile`;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(CandidateProfileApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('GET returns the profile response', () => {
    let result: CandidateProfile | undefined;
    api.get().subscribe(v => result = v);
    http.expectOne({ method: 'GET', url }).flush(profile);
    expect(result).toEqual(profile);
  });
  it('POST sends profile fields only', () => {
    api.create(body).subscribe();
    const r = http.expectOne({ method: 'POST', url });
    expect(r.request.body).toEqual(body);
    r.flush(profile, { status: 201, statusText: 'Created' });
  });
  it('PUT preserves nullable values and omits ownership fields', () => {
    api.update(body).subscribe();
    const r = http.expectOne({ method: 'PUT', url });
    expect(r.request.body).toEqual(body);
    expect(r.request.body.userId).toBeUndefined();
    expect(r.request.body.email).toBeUndefined();
    r.flush(profile);
  });
  it('POST creates education', () => {
    api.saveEducation(null, education).subscribe();
    const r = http.expectOne({ method: 'POST', url: `${url}/educations` });
    expect(r.request.body).toEqual(education);
    r.flush({ ...education, educationId: 3 }, { status: 201, statusText: 'Created' });
  });
  it('PUT updates education by ID', () => {
    api.saveEducation(3, education).subscribe();
    const r = http.expectOne({ method: 'PUT', url: `${url}/educations/3` });
    expect(r.request.body).toEqual(education);
    r.flush({ ...education, educationId: 3 });
  });
  it('DELETE removes education by ID', () => {
    api.deleteEducation(3).subscribe();
    http.expectOne({ method: 'DELETE', url: `${url}/educations/3` }).flush(null, { status: 204, statusText: 'No Content' });
  });
  it('POST creates experience', () => {
    api.saveExperience(null, experience).subscribe();
    const r = http.expectOne({ method: 'POST', url: `${url}/experiences` });
    expect(r.request.body).toEqual(experience);
    r.flush({ ...experience, experienceId: 4 }, { status: 201, statusText: 'Created' });
  });
  it('PUT updates experience by ID', () => {
    api.saveExperience(4, experience).subscribe();
    const r = http.expectOne({ method: 'PUT', url: `${url}/experiences/4` });
    expect(r.request.body).toEqual(experience);
    r.flush({ ...experience, experienceId: 4 });
  });
  it('DELETE removes experience by ID', () => {
    api.deleteExperience(4).subscribe();
    http.expectOne({ method: 'DELETE', url: `${url}/experiences/4` }).flush(null, { status: 204, statusText: 'No Content' });
  });
  it('GET searches skills using q parameter', () => {
    api.searchSkills('Angular & .NET').subscribe();
    const r = http.expectOne(x => x.method === 'GET' && x.url === `${environment.apiUrl}/skills`);
    expect(r.request.params.get('q')).toBe('Angular & .NET');
    r.flush([{ skillId: 'angular', skillName: 'Angular' }]);
  });
  it('PUT replaces or clears skills with the expected wrapper', () => {
    const skills = [{ skillId: 'angular', proficiency: 'Basic' }];
    api.replaceSkills(skills).subscribe();
    const r = http.expectOne({ method: 'PUT', url: `${url}/skills` });
    expect(r.request.body).toEqual({ skills });
    r.flush([{ ...skills[0], skillName: 'Angular' }]);
    api.replaceSkills([]).subscribe();
    const clear = http.expectOne({ method: 'PUT', url: `${url}/skills` });
    expect(clear.request.body).toEqual({ skills: [] });
    clear.flush([]);
  });
  it.each([400, 401, 403, 404, 409])('propagates HTTP error %s', status => {
    let actual: number | undefined;
    api.update(body).subscribe({ error: (e: HttpErrorResponse) => actual = e.status });
    http.expectOne({ method: 'PUT', url }).flush({ message: 'Test error' }, { status, statusText: 'Test error' });
    expect(actual).toBe(status);
  });
});
