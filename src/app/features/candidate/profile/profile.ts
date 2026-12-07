import { WorkspaceLayout } from '../../../shared/layout/workspace-layout/workspace-layout';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { UiCard } from '../../../shared/ui/card/ui-card';
import { FormField } from '../../../shared/ui/form-field/form-field';
import { PageState } from '../../../shared/ui/page-state/page-state';
import { Component, DestroyRef, ElementRef, HostListener, OnInit, inject, signal, viewChildren } from '@angular/core';
import { Auth } from '../../../core/services/auth';
import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CandidateProfileApi } from '../../../core/services/candidate-profile';
import { CandidateProfile, Education, Experience, Skill, CandidateSkill } from '../../../core/models/candidate-profile.models';

const clean = (value: string): string | null => value.trim() || null;
const nonBlank = (control: AbstractControl): ValidationErrors | null =>
  typeof control.value === 'string' && control.value.trim() ? null : { required: true };
const birthDate = (control: AbstractControl): ValidationErrors | null =>
  control.value && control.value > new Date().toISOString().slice(0, 10) ? { futureDate: true } : null;
const dateRange = (control: AbstractControl): ValidationErrors | null => {
  const start = control.get('startDate')?.value;
  const end = control.get('endDate')?.value;
  return start && end && end < start ? { dateRange: true } : null;
};

@Component({
  selector: 'app-candidate-profile', standalone: true,
  imports: [ReactiveFormsModule, RouterLink, WorkspaceLayout, RecruitlyButton, UiCard, FormField, PageState],
  templateUrl: './profile.html', styleUrl: './profile.css'
})
export class Profile implements OnInit {
  readonly sections = [
    { id: 'profile-personal', label: 'Thông tin cá nhân' },
    { id: 'profile-education', label: 'Học vấn' },
    { id: 'profile-experience', label: 'Kinh nghiệm' },
    { id: 'profile-skills', label: 'Kỹ năng' }
  ];
  readonly activeSection = signal(this.sections[0].id);
  private readonly sectionHeadings = viewChildren<ElementRef<HTMLHeadingElement>>('profileSection');
  private scrollTarget: number | null = null;
  private scrollSettleTimer?: number;

  scrollToSection(id: string): void {
    const heading = this.sectionHeadings().find(section => section.nativeElement.id === id)?.nativeElement;
    if (!heading) return;

    this.clearScrollTarget();
    this.activeSection.set(id);
    const margin = this.sectionScrollMargin(heading);
    const destination = Math.min(this.maxScroll(), Math.max(0, window.scrollY + heading.getBoundingClientRect().top - margin));
    if (Math.abs(destination - window.scrollY) > 2) {
      this.scrollTarget = destination;
      this.watchScrollSettle();
    }

    heading.focus({ preventScroll: true });
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    heading.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'instant' : 'smooth' });
  }

  @HostListener('window:scroll')
  syncActiveSection(): void {
    if (this.scrollTarget === null) {
      this.selectVisibleSection();
      return;
    }

    // Keep the clicked section active while the animation passes earlier headings.
    this.watchScrollSettle();
  }

  @HostListener('window:resize')
  syncAfterResize(): void {
    this.clearScrollTarget();
    this.selectVisibleSection();
  }

  private watchScrollSettle(): void {
    window.clearTimeout(this.scrollSettleTimer);
    this.scrollSettleTimer = window.setTimeout(() => {
      // A gesture or layout change can interrupt the requested scroll.
      const reachedTarget = this.scrollTarget !== null && Math.abs(window.scrollY - this.scrollTarget) <= 2;
      this.clearScrollTarget();
      if (!reachedTarget) this.selectVisibleSection();
    }, 160);
  }

  private clearScrollTarget(): void {
    window.clearTimeout(this.scrollSettleTimer);
    this.scrollTarget = null;
  }

  private sectionScrollMargin(heading: HTMLElement): number {
    return Number.parseFloat(window.getComputedStyle(heading).scrollMarginTop) || 0;
  }

  private maxScroll(): number {
    return Math.max(0, (document.scrollingElement ?? document.documentElement).scrollHeight - window.innerHeight);
  }

  private selectVisibleSection(): void {
    const headings = this.sectionHeadings().map(section => section.nativeElement);
    if (!headings.length) return;

    // Use a reading point inside the viewport so short sections near the bottom can become active.
    const readingLine = window.innerHeight * 0.6;
    let active = headings[0];
    for (const heading of headings) {
      if (heading.getBoundingClientRect().top <= readingLine) active = heading;
    }
    // The last heading may never reach the top when its card is shorter than the viewport.
    const last = headings[headings.length - 1];
    const max = this.maxScroll();
    if (max > 2 && window.scrollY >= max - 2 && last.getBoundingClientRect().top < window.innerHeight) active = last;

    this.activeSection.set(active.id);
  }

  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly api = inject(CandidateProfileApi);
  private readonly auth = inject(Auth);
  private readonly destroyRef = inject(DestroyRef);
  readonly profile = signal<CandidateProfile | null>(null);
  readonly loading = signal(false);
  readonly ready = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly unauthorized = signal(false);
  readonly educationId = signal<number | null>(null);
  readonly experienceId = signal<number | null>(null);
  readonly catalog = signal<Skill[]>([]);
  readonly draftSkills = signal<CandidateSkill[]>([]);
  readonly skillLoading = signal(false);
  readonly skillError = signal('');
  readonly skillNotice = signal('');
  readonly today = new Date().toISOString().slice(0, 10);

  readonly form = this.fb.group({
    fullName: ['', [nonBlank, Validators.maxLength(150)]],
    phone: ['', [Validators.maxLength(20), Validators.pattern(/^\+?[0-9]{9,15}$/)]],
    dateOfBirth: ['', birthDate], location: ['', Validators.maxLength(255)],
    headline: ['', Validators.maxLength(255)], summary: ['', Validators.maxLength(2000)]
  });
  readonly educationForm = this.fb.group({
    schoolName: ['', [nonBlank, Validators.maxLength(255)]], degree: ['', Validators.maxLength(100)],
    major: ['', Validators.maxLength(150)], startDate: ['', Validators.required], endDate: [''], description: ['', Validators.maxLength(2000)]
  }, { validators: dateRange });
  readonly experienceForm = this.fb.group({
    companyName: ['', [nonBlank, Validators.maxLength(255)]], jobTitle: ['', [nonBlank, Validators.maxLength(150)]],
    startDate: ['', Validators.required], endDate: [''], description: ['', Validators.maxLength(2000)]
  }, { validators: dateRange });
  readonly skillForm = this.fb.group({ q: [''], skillId: ['', Validators.required], proficiency: ['', Validators.maxLength(50)] });

  private personalBaseline = JSON.stringify(this.form.getRawValue());
  private educationBaseline = JSON.stringify(this.educationForm.getRawValue());
  private experienceBaseline = JSON.stringify(this.experienceForm.getRawValue());

  private skillSnapshot(skills: CandidateSkill[]): string {
    return JSON.stringify(skills.map(s => ({ skillId: s.skillId, proficiency: s.proficiency }))
      .sort((a, b) => a.skillId.localeCompare(b.skillId)));
  }

  hasUnsavedChanges(): boolean {
    return JSON.stringify(this.form.getRawValue()) !== this.personalBaseline ||
      JSON.stringify(this.educationForm.getRawValue()) !== this.educationBaseline ||
      JSON.stringify(this.experienceForm.getRawValue()) !== this.experienceBaseline ||
      this.skillSnapshot(this.draftSkills()) !== this.skillSnapshot(this.profile()?.skills ?? []) ||
      !!this.skillForm.controls.skillId.value || !!this.skillForm.controls.proficiency.value.trim();
  }

  canLeave(): boolean {
    if (this.busy()) return false;
    return !this.hasUnsavedChanges() || window.confirm('Bạn có thay đổi chưa lưu. Bạn có muốn rời bỏ các thay đổi này không?');
  }

  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent): void {
    if (this.busy() || this.hasUnsavedChanges()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => this.clearScrollTarget());
    this.load();
  }

  load(): void {
    if (this.loading() || this.busy() || this.skillLoading() || !this.canLeave()) return;
    this.clearScrollTarget();
    this.activeSection.set(this.sections[0].id);
    this.loading.set(true); this.ready.set(false); this.error.set(''); this.notice.set(''); this.unauthorized.set(false);
    this.profile.set(null); this.form.reset(); this.personalBaseline = JSON.stringify(this.form.getRawValue());
    this.cancelEducation(); this.cancelExperience();
    this.draftSkills.set([]); this.catalog.set([]); this.skillForm.reset(); this.skillError.set(''); this.skillNotice.set('');
    this.api.get().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))).subscribe({
      next: p => { this.applyProfile(p); this.ready.set(true); },
      error: (e: HttpErrorResponse) => {
        if (e.status === 404 && e.error?.code === 'RESOURCE_NOT_FOUND') this.ready.set(true);
        else this.showError(e);
      }
    });
  }
  private applyProfile(p: CandidateProfile): void {
    this.profile.set(p);
    this.form.reset({ fullName: p.fullName, phone: p.phone ?? '', dateOfBirth: p.dateOfBirth ?? '',
      location: p.location ?? '', headline: p.headline ?? '', summary: p.summary ?? '' });
    this.personalBaseline = JSON.stringify(this.form.getRawValue());
    this.draftSkills.set([...p.skills]);
    this.auth.updateProfileIdentity(p.fullName, p.phone);
  }
  private showError(e: HttpErrorResponse): void {
    if (e.status === 401) { this.auth.clearSession(); this.unauthorized.set(true); this.error.set('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'); }
    else if (e.status === 403) { this.unauthorized.set(true); this.error.set('Tài khoản không có quyền truy cập hồ sơ.'); }
    else if (e.status === 409) this.error.set('Hồ sơ đã tồn tại. Hãy tải lại trang trước khi lưu.');
    else if (e.status === 404) this.error.set('Không tìm thấy tài nguyên. Kiểm tra API hoặc tải lại hồ sơ.');
    else if (e.status === 400) this.error.set('Dữ liệu không hợp lệ. Vui lòng kiểm tra các trường đã nhập.');
    else if (e.status === 0) this.error.set('Không kết nối được máy chủ. Kiểm tra Backend, HTTPS và thử lại.');
    else this.error.set('Máy chủ gặp lỗi. Vui lòng thử lại.');
  }
  private run<T>(request: Observable<T>, success: (result: T) => void, message: string): void {
    if (this.busy()) return;
    this.busy.set(true); this.error.set(''); this.notice.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: result => { success(result); this.notice.set(message); },
      error: (e: HttpErrorResponse) => this.showError(e)
    });
  }
  save(): void {
      if(!this.ready() || this.busy() || this.unauthorized()) return;

      this.notice.set('');
      this.error.set('');

      this.form.controls.dateOfBirth.updateValueAndValidity();
      this.form.markAllAsTouched();

      if(this.form.invalid) return;
    const v = this.form.getRawValue();
    const request = { fullName: v.fullName.trim(), phone: clean(v.phone), dateOfBirth: clean(v.dateOfBirth),
      location: clean(v.location), headline: clean(v.headline), summary: clean(v.summary) };
    const existing = this.profile();
    this.run(existing ? this.api.update(request) : this.api.create(request), p => {
      // Preserve unsaved skill edits on a personal-information update.
      const draft = this.draftSkills();
      const hasDraft = this.skillSnapshot(draft) !== this.skillSnapshot(existing?.skills ?? []);
      this.applyProfile(p);
      if (existing && hasDraft) this.draftSkills.set(draft);
    }, 'Đã lưu hồ sơ thành công.');
  }
  editEducation(e: Education): void {
    this.educationId.set(e.educationId);
    this.educationForm.reset({ schoolName: e.schoolName, degree: e.degree ?? '', major: e.major ?? '',
      startDate: e.startDate, endDate: e.endDate ?? '', description: e.description ?? '' });
    this.educationBaseline = JSON.stringify(this.educationForm.getRawValue());
  }
  cancelEducation(): void { this.educationId.set(null); this.educationForm.reset(); this.educationBaseline = JSON.stringify(this.educationForm.getRawValue()); }
  saveEducation(): void {
    if (!this.profile() || this.busy() || this.unauthorized()) return;
    this.educationForm.markAllAsTouched(); if (this.educationForm.invalid) return;
    const v = this.educationForm.getRawValue();
    this.run(this.api.saveEducation(this.educationId(), { schoolName: v.schoolName.trim(), degree: clean(v.degree),
      major: clean(v.major), startDate: v.startDate, endDate: clean(v.endDate), description: clean(v.description) }), e => {
      this.profile.update(p => p && ({ ...p, educations: [...p.educations.filter(x => x.educationId !== e.educationId), e] }));
      this.cancelEducation();
    }, 'Đã lưu học vấn.');
  }
  removeEducation(id: number): void {
    if (!this.profile() || this.busy() || this.unauthorized() || !window.confirm('Xóa học vấn này?')) return;
    this.run(this.api.deleteEducation(id), () => {
      this.profile.update(p => p && ({ ...p, educations: p.educations.filter(x => x.educationId !== id) }));
      if (this.educationId() === id) this.cancelEducation();
    }, 'Đã xóa học vấn.');
  }
  editExperience(e: Experience): void {
    this.experienceId.set(e.experienceId);
    this.experienceForm.reset({ companyName: e.companyName, jobTitle: e.jobTitle, startDate: e.startDate,
      endDate: e.endDate ?? '', description: e.description ?? '' });
    this.experienceBaseline = JSON.stringify(this.experienceForm.getRawValue());
  }
  cancelExperience(): void { this.experienceId.set(null); this.experienceForm.reset(); this.experienceBaseline = JSON.stringify(this.experienceForm.getRawValue()); }
  saveExperience(): void {
    if (!this.profile() || this.busy() || this.unauthorized()) return;
    this.experienceForm.markAllAsTouched(); if (this.experienceForm.invalid) return;
    const v = this.experienceForm.getRawValue();
    this.run(this.api.saveExperience(this.experienceId(), { companyName: v.companyName.trim(), jobTitle: v.jobTitle.trim(),
      startDate: v.startDate, endDate: clean(v.endDate), description: clean(v.description) }), e => {
      this.profile.update(p => p && ({ ...p, experiences: [...p.experiences.filter(x => x.experienceId !== e.experienceId), e] }));
      this.cancelExperience();
    }, 'Đã lưu kinh nghiệm.');
  }
  removeExperience(id: number): void {
    if (!this.profile() || this.busy() || this.unauthorized() || !window.confirm('Xóa kinh nghiệm này?')) return;
    this.run(this.api.deleteExperience(id), () => {
      this.profile.update(p => p && ({ ...p, experiences: p.experiences.filter(x => x.experienceId !== id) }));
      if (this.experienceId() === id) this.cancelExperience();
    }, 'Đã xóa kinh nghiệm.');
  }
  searchSkills(): void {
    if (!this.profile() || this.skillLoading() || this.busy() || this.unauthorized()) return;
    this.skillLoading.set(true); this.skillError.set(''); this.skillNotice.set(''); this.catalog.set([]); this.skillForm.controls.skillId.reset();
    this.api.searchSkills(this.skillForm.controls.q.value.trim()).pipe(takeUntilDestroyed(this.destroyRef),
      finalize(() => this.skillLoading.set(false))).subscribe({
      next: list => {
        this.catalog.set(list);
        if (!list.length) this.skillNotice.set('Không tìm thấy kỹ năng phù hợp.');
        else if (list.length === 50) this.skillNotice.set('Hiển thị tối đa 50 kết quả. Hãy nhập từ khóa cụ thể hơn.');
      },
      error: (e: HttpErrorResponse) => {
        if (e.status === 401 || e.status === 403) this.showError(e);
        if (e.status === 0) this.skillError.set('Không kết nối được máy chủ. Vui lòng thử lại.');
        else if (e.status >= 500) this.skillError.set('Máy chủ gặp lỗi khi tải kỹ năng. Vui lòng thử lại.');
        else this.skillError.set('Không tải được danh mục kỹ năng.');
      }
    });
  }
  addSkill(): void {
    if (this.busy() || this.unauthorized()) return;
    this.skillForm.markAllAsTouched(); if (this.skillForm.invalid) return;
    const v = this.skillForm.getRawValue();
    const skill = this.catalog().find(x => x.skillId === v.skillId); if (!skill) return;
    this.draftSkills.update(list => [...list.filter(x => x.skillId !== skill.skillId), { ...skill, proficiency: clean(v.proficiency) }]);
    this.skillForm.controls.skillId.reset(); this.skillForm.controls.proficiency.reset();
  }
  removeSkill(id: string): void {
    if (!this.profile() || this.busy() || this.unauthorized()) return;
    this.draftSkills.update(list => list.filter(x => x.skillId !== id));
  }
  saveSkills(): void {
    if (!this.profile() || this.busy() || this.unauthorized()) return;
    const request = this.draftSkills().map(({ skillId, proficiency }) => ({ skillId, proficiency }));
    this.run(this.api.replaceSkills(request), skills => {
      this.profile.update(p => p && ({ ...p, skills })); this.draftSkills.set([...skills]);
    }, 'Đã lưu kỹ năng.');
  }
}
