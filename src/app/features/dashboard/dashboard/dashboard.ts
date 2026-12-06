import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AppShell } from '../../../shared/layout/app-shell/app-shell';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { UiCard } from '../../../shared/ui/card/ui-card';
import { Auth } from '../../../core/services/auth';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, AppShell, RecruitlyButton, UiCard],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css'
})
export class Dashboard {
  private readonly auth = inject(Auth);

  // SCRUM-154: Chỉ hiển thị menu Recruiter
  // cho tài khoản có Role RECRUITER
  get isRecruiter(): boolean {
    return this.auth.hasAccessToken() &&
      this.auth.getCurrentRole() === 'RECRUITER';
  }

  get isCandidate(): boolean {
    return this.auth.hasAccessToken() && this.auth.getCurrentRole() === 'CANDIDATE';
  }

  get displayName(): string { return this.auth.getDisplayName(); }
}
