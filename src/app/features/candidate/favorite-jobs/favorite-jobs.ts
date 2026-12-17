import { WorkspaceLayout } from '../../../shared/layout/workspace-layout/workspace-layout';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
import { UiCard } from '../../../shared/ui/card/ui-card';
import { PageState } from '../../../shared/ui/page-state/page-state';
import { ApiDate } from '../../../shared/ui/api-date';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FavoriteJob } from '../../../core/models/favorite-job.models';
import { FavoriteJobsStore } from '../../../core/services/favorite-jobs';
import { FavoriteToggle } from '../../jobs/favorite-toggle/favorite-toggle';

@Component({
  selector: 'app-favorite-jobs',
  standalone: true,
  imports: [RouterLink, ApiDate, FavoriteToggle, WorkspaceLayout, RecruitlyButton, UiCard, PageState],
  templateUrl: './favorite-jobs.html',
  styleUrl: './favorite-jobs.css'
})
export class FavoriteJobs {
  readonly favorites = inject(FavoriteJobsStore);

  constructor() { this.favorites.load(true); }
  refresh(): void { this.favorites.load(true); }

  jobTypeLabel(type: string): string {
    switch (type) {
      case 'FULL_TIME': return 'Toàn thời gian';
      case 'PART_TIME': return 'Bán thời gian';
      case 'CONTRACT': return 'Hợp đồng';
      case 'INTERNSHIP': return 'Thực tập';
      case 'FREELANCE': return 'Freelance';
      default: return type;
    }
  }

  statusText(item: FavoriteJob): string {
    if (item.isDeleted) return 'Tin đã gỡ';
    if (item.isExpired) return 'Hết hạn';
    if (item.status === 'CLOSED') return 'Đã đóng';
    if (item.status === 'PAUSED') return 'Tạm dừng';
    return item.isAcceptingApplications ? 'Đang tuyển' : 'Không nhận hồ sơ';
  }
}
