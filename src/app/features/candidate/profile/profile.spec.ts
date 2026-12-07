import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Auth } from '../../../core/services/auth';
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
  let fixture: ComponentFixture<Profile>;
  const auth = { updateProfileIdentity: vi.fn(), clearSession: vi.fn(), isAuthenticated: () => true, currentRole: () => 'CANDIDATE', getDisplayName: () => "", logout: vi.fn() };
  const api = { get: vi.fn(), create: vi.fn(), update: vi.fn(), saveEducation: vi.fn(), saveExperience: vi.fn(), replaceSkills: vi.fn(), searchSkills: vi.fn() };
  beforeEach(async () => {
    vi.resetAllMocks();
    await TestBed.configureTestingModule({ imports: [Profile], providers: [provideRouter([]), { provide: CandidateProfileApi, useValue: api }, { provide: Auth, useValue: auth }] }).compileComponents();
    fixture = TestBed.createComponent(Profile);
    component = fixture.componentInstance;
  });
  function existing() { api.get.mockReturnValue(of(p)); component.load(); }
  function missing() { api.get.mockReturnValue(throwError(() => ({ status: 404, error: { code: 'RESOURCE_NOT_FOUND' } }))); component.load(); }
  it('renders one workspace topbar and main', () => {
    api.get.mockReturnValue(of(p));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    for (const selector of ['app-workspace-layout', 'header', 'main']) {
      expect(root.querySelectorAll(selector)).toHaveLength(1);
    }
    expect(root.querySelectorAll("footer")).toHaveLength(0);
    expect(root.querySelector('.workspace-sidebar a.brand')?.getAttribute('href')).toBe('/');
  });

  it('associates personal form labels with unique input IDs', () => {
    api.get.mockReturnValue(of(p));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const fields = Array.from(root.querySelectorAll('app-form-field'));
    const ids = fields.map(field => field.querySelector('input, select, textarea')?.id);
    expect(ids).toHaveLength(20);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    fields.forEach((field, index) => {
      expect(field.querySelector('label')?.htmlFor).toBe(ids[index]);
    });
  });

  it('scrolls and focuses all four sections without submitting forms or clearing drafts', () => {
    api.get.mockReturnValue(of(p));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.intro .profile-refresh')?.textContent).toContain('Tải lại hồ sơ');
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('.profile-section-nav button'));
    expect(buttons).toHaveLength(4);
    expect(buttons[0].getAttribute('aria-current')).toBe('location');
    component.form.controls.headline.setValue('Draft headline');
    component.educationForm.controls.schoolName.setValue('Draft school');
    component.experienceForm.controls.companyName.setValue('Draft company');
    component.skillForm.controls.proficiency.setValue('Draft skill');
    for (const button of buttons) {
      const heading = root.querySelector<HTMLElement>('#' + button.dataset['profileSection'])!;
      expect(heading).not.toBeNull();
      expect(heading.tabIndex).toBe(-1);
      expect(button.type).toBe('button');
      const focus = vi.spyOn(heading, 'focus').mockImplementation(() => {});
      const scroll = vi.fn();
      Object.defineProperty(heading, 'scrollIntoView', { value: scroll });
      button.click();
      fixture.detectChanges();
      expect(button.getAttribute('aria-controls')).toBe(heading.id);
      expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
      expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'start', behavior: 'smooth' });
      expect(Array.from(root.querySelectorAll('.profile-section-nav [aria-current="location"]'))).toEqual([button]);
      focus.mockRestore();
    }
    expect(api.update).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
    expect(api.get).toHaveBeenCalledOnce();
    expect(component.form.controls.headline.value).toBe('Draft headline');
    expect(component.educationForm.controls.schoolName.value).toBe('Draft school');
    expect(component.experienceForm.controls.companyName.value).toBe('Draft company');
    expect(component.skillForm.controls.proficiency.value).toBe('Draft skill');
  });

  it('updates the highlighted section when scrolling down or up', () => {
    api.get.mockReturnValue(of(p));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const headings = Array.from(root.querySelectorAll<HTMLElement>('.sections h2[tabindex]'));
    let scroll = 0;
    headings.forEach((heading, i) => vi.spyOn(heading, 'getBoundingClientRect')
      .mockImplementation(() => ({ top: 100 + 400 * i - scroll }) as DOMRect));

    for (const [position, id] of [[0, 'profile-personal'], [250, 'profile-education'],
      [650, 'profile-experience'], [1050, 'profile-skills'], [0, 'profile-personal']] as const) {
      scroll = position;
      window.dispatchEvent(new Event('scroll'));
      fixture.detectChanges();
      expect(root.querySelector('.profile-section-nav [aria-current="location"]')
        ?.getAttribute('data-profile-section')).toBe(id);
    }
  });

  it('respects reduced motion on section navigation', () => {
    api.get.mockReturnValue(of(p));
    fixture.detectChanges();
    const heading = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('#profile-education')!;
    const scroll = vi.fn();
    Object.defineProperty(heading, 'scrollIntoView', { value: scroll });
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    try {
      component.scrollToSection(heading.id);
      expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'start', behavior: 'instant' });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('offers only existing section targets before the profile has been created', () => {
    api.get.mockReturnValue(throwError(() => ({ status: 404, error: { code: 'RESOURCE_NOT_FOUND' } })));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('.profile-section-nav button'));
    expect(buttons.map(button => button.dataset['profileSection'])).toEqual(['profile-personal']);
    expect(root.querySelector('#profile-personal')).not.toBeNull();
    expect(root.querySelector('#profile-education')).toBeNull();
  });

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

  it('keeps unsaved changes if reload is cancelled', () => {
    existing(); component.form.controls.fullName.setValue('Draft name');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      component.load(); expect(api.get).toHaveBeenCalledTimes(1);
      expect(component.form.controls.fullName.value).toBe('Draft name');
      expect(component.canLeave()).toBe(false);
    } finally { confirm.mockRestore(); }
  });
  it('reloads after confirming discard', () => {
    existing(); component.form.controls.fullName.setValue('Draft name');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    try {
      component.load(); expect(api.get).toHaveBeenCalledTimes(2);
      expect(component.form.controls.fullName.value).toBe(p.fullName);
      expect(component.hasUnsavedChanges()).toBe(false);
    } finally { confirm.mockRestore(); }
  });
  it('detects unsaved skill and education drafts and browser refresh', () => {
    existing(); component.educationForm.controls.schoolName.setValue('Draft school');
    expect(component.hasUnsavedChanges()).toBe(true);
    component.cancelEducation();
    component.draftSkills.set([{ skillId: 's1', skillName: 'Angular', proficiency: null }]);
    const event = new Event('beforeunload', { cancelable: true });
    component.beforeUnload(event as BeforeUnloadEvent);
    expect(event.defaultPrevented).toBe(true);
  });
  it('blocks skill removal and addition during pending save and on unauthorized', () => {
    existing(); const skill = { skillId: 's1', skillName: 'Angular', proficiency: null };
    component.draftSkills.set([skill]);
    const pending = new Subject<typeof p.skills>(); api.replaceSkills.mockReturnValue(pending);
    component.saveSkills(); component.removeSkill('s1');
    component.catalog.set([{ skillId: 's2', skillName: 'Java' }]);
    component.skillForm.controls.skillId.setValue('s2'); component.addSkill();
    expect(component.draftSkills()).toEqual([skill]); expect(component.canLeave()).toBe(false);
    pending.next([skill]); pending.complete(); component.unauthorized.set(true); component.removeSkill('s1');
    expect(component.draftSkills()).toEqual([skill]);
  });
  it('clears expired session on save and keeps draft', () => {
    existing(); api.update.mockReturnValue(throwError(() => ({ status: 401 })));
    component.form.controls.fullName.setValue('Draft name'); component.save();
    expect(auth.clearSession).toHaveBeenCalledOnce(); expect(component.unauthorized()).toBe(true);
    expect(component.form.controls.fullName.value).toBe('Draft name');
    component.save(); expect(api.update).toHaveBeenCalledTimes(1);
  });
  it('syncs account identity and preserves child data and unsaved skill edits', () => {
    const education = { educationId: 1, schoolName: 'School', degree: null, major: null, startDate: '2024-01-01', endDate: null, description: null };
    const experience = { experienceId: 1, companyName: 'Company', jobTitle: 'Intern', startDate: '2025-01-01', endDate: null, description: null };
    const skill = { skillId: 's1', skillName: 'Angular', proficiency: 'Basic' };
    const loaded = { ...p, educations: [education], experiences: [experience], skills: [skill] };
    api.get.mockReturnValue(of(loaded)); component.load();
    const draft = [{ ...skill, proficiency: 'Advanced' }]; component.draftSkills.set(draft);
    const saved = { ...loaded, fullName: 'New name', phone: '0901234567' };
    api.update.mockReturnValue(of(saved)); component.form.patchValue({ fullName: saved.fullName, phone: saved.phone }); component.save();
    expect(auth.updateProfileIdentity).toHaveBeenLastCalledWith('New name', '0901234567');
    expect(component.profile()).toEqual(saved); expect(component.draftSkills()).toEqual(draft);
  });
  it('validates summary length at 2000 and 2001', () => {
    existing(); const control = component.form.controls.summary;
    control.setValue('a'.repeat(2000)); expect(control.valid).toBe(true);
    control.setValue('a'.repeat(2001)); component.save(); expect(api.update).not.toHaveBeenCalled();
  });
  it('validates descriptions and reversed experience dates', () => {
    existing(); const education = component.educationForm.controls.description;
    const experience = component.experienceForm.controls.description;
    education.setValue('a'.repeat(2000)); experience.setValue('a'.repeat(2000));
    expect(education.valid).toBe(true); expect(experience.valid).toBe(true);
    education.setValue('a'.repeat(2001)); experience.setValue('a'.repeat(2001));
    expect(education.invalid).toBe(true); expect(experience.invalid).toBe(true);
    component.experienceForm.patchValue({ companyName: 'C', jobTitle: 'J', startDate: '2025-01-01', endDate: '2024-01-01', description: '' });
    component.saveExperience(); expect(api.saveExperience).not.toHaveBeenCalled();
  });
  it.each([[0, 'Không kết nối'], [500, 'Máy chủ gặp lỗi']] as const)('distinguishes skill search error %s', (status, message) => {
    existing(); api.searchSkills.mockReturnValue(throwError(() => ({ status })));
    component.searchSkills(); expect(component.skillError()).toContain(message); expect(component.skillLoading()).toBe(false);
  });
  it('shows empty search as a result rather than server failure', () => {
    existing(); api.searchSkills.mockReturnValue(of([])); component.searchSkills();
    expect(component.skillError()).toBe(''); expect(component.skillNotice()).toContain('Không tìm thấy');
  });
});
