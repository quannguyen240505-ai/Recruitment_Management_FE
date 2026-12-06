import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize, map, takeWhile, timer } from 'rxjs';

import { AuthLayout } from '../auth-layout/auth-layout';
import { AuthStateHeading } from '../auth-layout/auth-state-heading';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { FormField } from '../../../shared/ui/form-field/form-field';
import { UiCard } from '../../../shared/ui/card/ui-card';
import { PageState } from '../../../shared/ui/page-state/page-state';

import { Auth } from '../../../core/services/auth';

@Component({
  selector: 'app-forgot-password',
  imports: [ReactiveFormsModule, RouterLink, AuthLayout, AuthStateHeading, RecruitlyButton, FormField, UiCard, PageState],
  templateUrl: './forgot-password.html',
  styleUrls: ['../auth-visual.css', '../auth-recovery.css']
})
export class ForgotPassword {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(Auth);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cooldownDuration = 60;

  readonly isLoading = signal(false);
  readonly isSuccess = signal(false);
  readonly errorMessage = signal('');
  readonly submittedEmail = signal('');
  readonly cooldownSeconds = signal(0);

  readonly form = this.fb.nonNullable.group({
    email: ['', [
      Validators.required,
      Validators.email,
      Validators.maxLength(256)
    ]]
  });

  submit(): void {
    if (this.isLoading() || this.isSuccess() || this.cooldownSeconds() > 0) return;

    const email = this.form.controls.email.value.trim();

    this.form.controls.email.setValue(email);
    this.form.markAllAsTouched();
    this.errorMessage.set('');

    if (this.form.invalid) return;

    this.sendRequest(email);
  }

  resend(): void {
    if (!this.isSuccess() || this.isLoading() || this.cooldownSeconds() > 0) return;
    this.sendRequest(this.submittedEmail());
  }

  private startCooldown(): void {
    const deadline = Date.now() + this.cooldownDuration * 1000;
    this.cooldownSeconds.set(this.cooldownDuration);

    timer(1000, 1000).pipe(
      map(() => Math.max(0, Math.ceil((deadline - Date.now()) / 1000))),
      takeWhile(seconds => seconds > 0, true),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(seconds => this.cooldownSeconds.set(seconds));
  }

  private sendRequest(email: string): void {
    this.errorMessage.set('');
    this.isLoading.set(true);

    this.auth.forgotPassword({ email })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoading.set(false))
      )
      .subscribe({
        next: () => {
          this.submittedEmail.set(email);
          this.isSuccess.set(true);
          this.startCooldown();
        },
        error: (err) => {
          switch (err.status) {
            case 400:
              this.errorMessage.set('Email không hợp lệ.');
              break;
            case 429:
              this.startCooldown();
              this.errorMessage.set(
                'Quá nhiều yêu cầu. Vui lòng thử lại sau.'
              );
              break;
            case 503:
              this.errorMessage.set(
                'Chức năng khôi phục tạm thời chưa khả dụng.'
              );
              break;
            default:
              this.errorMessage.set(
                'Không thể gửi yêu cầu. Vui lòng thử lại.'
              );
          }
        }
      });
  }
}
