import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError, Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Profile } from './profile';
import { CandidateProfileApi } from '../../../core/services/candidate-profile';
import { CandidateProfile } from '../../../core/models/candidate-profile.models';

const p: CandidateProfile = { candidateProfileId: 1, fullName: 'Candidate A', email: 'a@example.com', phone: null,
  dateOfBirth: null, location: null, headline: null, summary: null, avatarUrl: null, createdAtUtc: '2026-01-01T00:00:00Z',
  updatedAtUtc: null, educations: [], experiences: [], skills: [] };

describe('Profile', () => {
  let component: Profile;
  const api = { get: vi.fn(), create: vi.fn(), update: vi.fn(), saveEducation: vi.fn(), saveExperience: vi.fn(), replaceSkills: vi.fn() };
  beforeEach(async () => {
    vi.resetAllMocks();
    await TestBed.configureTestingModule({ imports: [Profile], providers: [provideRouter([]), { provide: CandidateProfileApi, useValue: api }] }).compileComponents();
    component = TestBed.createComponent(Profile).componentInstance;
  });
  function existing() { api.get.mockReturnValue(of(p)); component.load(); }
  function missing() { api.get.mockReturnValue(throwError(() => ({ status: 404, error: { code: 'RESOURCE_NOT_FOUND' } }))); component.load(); }
  it('loads existing profile', () => { existing(); expect(component.form.controls.fullName.value).toBe('Candidate A'); expect(component.ready()).toBe(true); });
  it('shows empty form only for explicit missing profile', () => { missing(); expect(component.ready()).toBe(true); expect(component.profile()).toBeNull(); });
  it('does not mistake missing API route for empty profile', () => { api.get.mockReturnValue(throwError(() => ({ status: 404 }))); component.load(); expect(component.ready()).toBe(false); });
  it('creates profile with null optional fields', () => { missing(); api.create.mockReturnValue(of(p)); component.form.controls.fullName.setValue(' Candidate A '); component.save(); expect(api.create).toHaveBeenCalledWith({ fullName: 'Candidate A', phone: null, dateOfBirth: null, location: null, headline: null, summary: null }); expect(component.profile()).toEqual(p); });
  it('updates existing profile', () => { existing(); api.update.mockReturnValue(of({ ...p, fullName: 'New name' })); component.form.controls.fullName.setValue('New name'); component.save(); expect(api.update).toHaveBeenCalled(); expect(component.profile()?.fullName).toBe('New name'); });
  it.each([['fullName','   '], ['phone','abc'], ['dateOfBirth','2099-01-01']] as const)('rejects invalid %s', (field,value) => { existing(); component.form.controls[field].setValue(value); component.save(); expect(api.update).not.toHaveBeenCalled(); });
  it('preserves profile on failed update', () => { existing(); api.update.mockReturnValue(throwError(() => ({ status: 400 }))); component.form.controls.fullName.setValue('New name'); component.save(); expect(component.profile()).toEqual(p); expect(component.notice()).toBe(''); expect(component.error()).toBeTruthy(); });
  it.each([0,401,403,500])('handles load error %s', status => { api.get.mockReturnValue(throwError(() => ({ status }))); component.load(); expect(component.ready()).toBe(false); expect(component.loading()).toBe(false); expect(component.error()).toBeTruthy(); });
  it('prevents duplicate save while pending', () => { existing(); const response = new Subject<CandidateProfile>(); api.update.mockReturnValue(response); component.save(); component.save(); expect(api.update).toHaveBeenCalledTimes(1); response.next(p); response.complete(); expect(component.busy()).toBe(false); });
  it('rejects reversed education dates', () => { existing(); component.educationForm.patchValue({schoolName:'School',startDate:'2025-01-01',endDate:'2024-01-01'}); component.saveEducation(); expect(api.saveEducation).not.toHaveBeenCalled(); });
  it('saves selected skills with only API fields', () => { existing(); api.replaceSkills.mockReturnValue(of([{skillId:'s1',skillName:'Angular',proficiency:'Basic'}])); component.draftSkills.set([{skillId:'s1',skillName:'Angular',proficiency:'Basic'}]); component.saveSkills(); expect(api.replaceSkills).toHaveBeenCalledWith([{skillId:'s1',proficiency:'Basic'}]); expect(component.profile()?.skills.length).toBe(1); });
});
