import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FavoriteJob } from '../../../core/models/favorite-job.models';
import { FavoriteJobsStore } from '../../../core/services/favorite-jobs';
import { FavoriteToggle } from '../../jobs/favorite-toggle/favorite-toggle';

@Component({
  selector: 'app-favorite-jobs',
  standalone: true,
  imports: [RouterLink, DatePipe, FavoriteToggle],
  templateUrl: './favorite-jobs.html',
  styleUrl: './favorite-jobs.css'
})
export class FavoriteJobs {
  readonly favorites = inject(FavoriteJobsStore);

  constructor() { this.favorites.load(true); }
  refresh(): void { this.favorites.load(true); }

  statusText(item: FavoriteJob): string {
    if (item.isDeleted) return 'Tin đã gỡ';
    if (item.isExpired) return 'Hết hạn';
    if (item.status === 'CLOSED') return 'Đã đóng';
    if (item.status === 'PAUSED') return 'Tạm dừng';
    return item.isAcceptingApplications ? 'Đang tuyển' : 'Không nhận hồ sơ';
  }
}
