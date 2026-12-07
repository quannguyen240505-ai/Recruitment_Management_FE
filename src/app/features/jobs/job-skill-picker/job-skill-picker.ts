import { Component, DestroyRef, Injector, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';

import { Skill } from '../../../core/models/candidate-profile.models';
import { CandidateProfileApi } from '../../../core/services/candidate-profile';
import { FormField } from '../../../shared/ui/form-field/form-field';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';

@Component({
  selector: 'app-job-skill-picker',
  imports: [FormField, RecruitlyButton],
  templateUrl: './job-skill-picker.html',
  styleUrl: './job-skill-picker.css'
})
export class JobSkillPicker {
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  readonly controlId = input.required<string>();
  readonly selection = input.required<readonly Skill[]>();
  readonly error = input(false);
  readonly selectionChange = output<Skill[]>();

  protected readonly state = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  private readonly results = signal<Skill[]>([]);
  protected readonly available = computed(() => {
    const selected = new Set(this.selection().map(skill => skill.skillId));
    return this.results().filter(skill => !selected.has(skill.skillId));
  });

  protected resetSearch(): void {
    this.request?.unsubscribe();
    this.results.set([]);
    this.state.set('idle');
  }

  protected search(query: string): void {
    this.resetSearch();
    this.state.set('loading');
    this.request = this.injector.get(CandidateProfileApi).searchSkills(query.trim()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: results => {
        this.results.set(results);
        this.state.set('ready');
      },
      error: () => this.state.set('error')
    });
  }

  protected add(skill: Skill, searchInput: HTMLInputElement): void {
    if (this.selection().some(item => item.skillId === skill.skillId)) return;
    this.selectionChange.emit([...this.selection(), skill]);
    searchInput.focus();
  }

  protected remove(skill: Skill, searchInput: HTMLInputElement): void {
    this.selectionChange.emit(this.selection().filter(item => item.skillId !== skill.skillId));
    searchInput.focus();
  }
}
