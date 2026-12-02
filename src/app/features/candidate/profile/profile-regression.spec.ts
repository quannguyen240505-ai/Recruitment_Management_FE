import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Profile } from './profile';
import { CandidateProfileApi } from '../../../core/services/candidate-profile';
import { CandidateProfile } from '../../../core/models/candidate-profile.models';

const p: CandidateProfile = { candidateProfileId: 1, fullName: 'Candidate A', email: 'a@example.com', phone: '0901234567', dateOfBirth: '2004-05-20', location: 'Quy Nhon', headline: 'Developer', summary: 'About me', avatarUrl: null, createdAtUtc: '2026-01-01T00:00:00Z', updatedAtUtc: null, educations: [], experiences: [], skills: [] };

describe('Profile regression - SCRUM-163', () => {
  let component: Profile;
  const api = { get: vi.fn(), create: vi.fn(), update: vi.fn() };
  beforeEach(async () => {
    vi.resetAllMocks();
    api.get.mockReturnValue(of(p));
    api.update.mockReturnValue(of(p));
    await TestBed.configureTestingModule({ imports: [Profile], providers: [provideRouter([]), { provide: CandidateProfileApi, useValue: api }] }).compileComponents();
    component = TestBed.createComponent(Profile).componentInstance;
    component.load();
  });
  it('maps all editable fields from the response and into the update payload', () => {
    expect(component.form.getRawValue()).toEqual({ fullName: p.fullName, phone: p.phone, dateOfBirth: p.dateOfBirth, location: p.location, headline: p.headline, summary: p.summary });
    component.form.patchValue({ fullName: ' New Name ', phone: '', location: ' Da Nang ', headline: '', summary: ' Updated ' });
    component.save();
    expect(api.update).toHaveBeenCalledWith({ fullName: 'New Name', phone: null, dateOfBirth: '2004-05-20', location: 'Da Nang', headline: null, summary: 'Updated' });
  });
  it('clears stale success and blocks future birth date after a successful save', () => {
    component.save();
    expect(component.notice()).toBeTruthy();
    expect(api.update).toHaveBeenCalledTimes(1);
    component.form.controls.dateOfBirth.setValue('2099-01-01');
    component.save();
    expect(component.form.controls.dateOfBirth.hasError('futureDate')).toBe(true);
    expect(component.notice()).toBe('');
    expect(api.update).toHaveBeenCalledTimes(1);
    expect(component.profile()?.dateOfBirth).toBe(p.dateOfBirth);
  });
});
