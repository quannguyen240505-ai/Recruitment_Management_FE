import { Component, DestroyRef, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ValidatorFn } from '@angular/forms';

import { JobCategory, JobService } from '../../../core/services/job';
import { FormField } from '../../../shared/ui/form-field/form-field';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';

@Component({
  selector: 'app-job-category-field',
  imports: [FormField, RecruitlyButton],
  templateUrl: './job-category-field.html'
})
export class JobCategoryField implements OnInit, OnDestroy {
  private readonly jobs = inject(JobService);
  private readonly destroyRef = inject(DestroyRef);

  private boundControl?: FormControl<string>;

  readonly control = input.required<FormControl<string>>();
  readonly controlId = input.required<string>();

  protected readonly categories = signal<readonly JobCategory[]>([]);
  protected readonly state = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  protected readonly canSelect = computed(() => this.state() === 'ready' && this.categories().length > 0);
  private readonly validateCategory: ValidatorFn = control => {
    if (this.state() !== 'ready' || !this.categories().length) return { catalogUnavailable: true };
    if (!control.value) return null;
    return this.hasCategory(control.value) ? null : { categoryNotFound: true };
  };

  ngOnInit(): void {
    this.boundControl = this.control();
    this.boundControl.addValidators(this.validateCategory);
    this.load();
  }

  ngOnDestroy(): void {
    this.boundControl?.removeValidators(this.validateCategory);
    this.boundControl?.updateValueAndValidity({ emitEvent: false });
  }

  protected load(): void {
    if (this.state() === 'loading') return;

    this.state.set('loading');
    this.control().updateValueAndValidity();
    this.jobs.getJobCategories().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: categories => {
        this.categories.set(categories);
        this.state.set('ready');
        this.control().updateValueAndValidity();
      },
      error: () => {
        this.state.set('error');
        this.control().updateValueAndValidity();
      }
    });
  }

  protected selectCategory(id: string): void {
    if (!this.canSelect()) return;
    const control = this.control();
    control.setValue(id);
    control.markAsDirty();
    control.markAsTouched();
  }

  protected hasCategory(id: string): boolean {
    return this.categories().some(category => category.categoryId === id);
  }

  protected error(): string | null {
    const control = this.control();
    if (!this.canSelect()) return null;
    if (control.hasError('categoryNotFound')) return 'Danh mục đã lưu không còn khả dụng. Hãy chọn danh mục khác.';
    return control.touched && control.hasError('required') ? 'Vui lòng chọn danh mục công việc.' : null;
  }
}
