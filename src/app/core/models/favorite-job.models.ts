/** Response contract from SCRUM-173 FavoriteJobsController. */
export interface FavoriteJob {
  jobId: string;
  title: string;
  companyName: string;
  location: string;
  jobType: string;
  status: 'OPEN' | 'CLOSED' | 'PAUSED' | string;
  deadline: string;
  savedAtUtc: string;
  isExpired: boolean;
  isDeleted: boolean;
  isAcceptingApplications: boolean;
}
