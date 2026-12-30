import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth-guard';
import { adminGuard } from './core/guards/admin-guard';
import { roleGuard } from './core/guards/role-guard';
import { candidateGuard } from './core/guards/candidate-guard';

export const routes: Routes = [
  // SCRUM-20: Admin Job Management
  { path: 'admin/jobs', canActivate: [adminGuard],
    loadComponent: () => import('./features/admin/admin-jobs/admin-jobs').then(m => m.AdminJobs) },
  { path: 'admin/jobs/:jobId', canActivate: [adminGuard],
    loadComponent: () => import('./features/admin/admin-job-detail/admin-job-detail').then(m => m.AdminJobDetailPage) },
  // SCRUM-229: admin company management
  { path: 'admin/companies', canActivate: [adminGuard],
    loadComponent: () => import('./features/admin/manage-companies/manage-companies').then(m => m.ManageCompanies) },
  // SCRUM-244: admin user management
  { path: 'admin/users', canActivate: [adminGuard],
    loadComponent: () => import('./features/admin/users/admin-users').then(m => m.AdminUsers) },
  // SCRUM-232/235/238/241: notifications belong to the authenticated recipient.
  {
    path: 'notifications', canActivate: [authGuard],
    loadComponent: () => import('./features/notifications/notification-center').then(m => m.NotificationCenter)
  },
  {
    path: 'notifications/:notificationId', canActivate: [authGuard],
    loadComponent: () => import('./features/notifications/notification-center').then(m => m.NotificationCenter)
  },
  // SCRUM-226: Recruiter interview list and detail
  {
    path: 'recruiter/interviews',
    canActivate: [roleGuard],
    loadComponent: () => import('./features/jobs/recruiter-interviews/recruiter-interviews').then(m => m.RecruiterInterviews)
  },
  {
    path: 'recruiter/interviews/:interviewId',
    canActivate: [roleGuard],
    loadComponent: () => import('./features/jobs/recruiter-interviews/recruiter-interviews').then(m => m.RecruiterInterviews)
  },
  // SCRUM-223: Candidate interview list and detail
  {
    path: 'candidate/interviews',
    canActivate: [candidateGuard],
    loadComponent: () => import('./features/candidate/candidate-interviews/candidate-interviews').then(m => m.CandidateInterviews)
  },
  {
    path: 'candidate/interviews/:interviewId',
    canActivate: [candidateGuard],
    loadComponent: () => import('./features/candidate/candidate-interviews/candidate-interviews').then(m => m.CandidateInterviews)
  },
  // SCRUM-174: Candidate favorites
  {
    path: 'candidate/favorites',
    canActivate: [candidateGuard],
    loadComponent: () => import('./features/candidate/favorite-jobs/favorite-jobs').then(m => m.FavoriteJobs)
  },
  // SCRUM-170: Candidate CV Management
  {
    path: 'candidate/cvs',
    canActivate: [candidateGuard],
    loadComponent: () => import('./features/candidate/cv-management/cv-management').then(m => m.CvManagement)
  },
  // SCRUM-162: Candidate profile
  {
    path: 'candidate/profile',
    canActivate: [candidateGuard],
    canDeactivate: [(component: { canLeave(): boolean }) => component.canLeave()],
    loadComponent: () => import('./features/candidate/profile/profile').then(m => m.Profile)
  },

  // Authentication
  {
    path: 'login',
    loadComponent: () =>
      import('./features/auth/login/login')
        .then(m => m.Login)
  },

  {
    path: 'register',
    loadComponent: () =>
      import('./features/auth/register/register')
        .then(m => m.Register)
  },
  // SCRUM-158: Forgot Password
  {
    path: 'forgot-password',
    loadComponent: () =>
      import('./features/auth/forgot-password/forgot-password')
        .then(m => m.ForgotPassword)
  },
  // SCRUM-158: Reset Password
  {
    path: 'reset-password',
    loadComponent: () =>
      import('./features/auth/reset-password/reset-password')
        .then(m => m.ResetPassword)
  },
  {
    path: 'change-password',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/auth/change-password/change-password')
        .then(m => m.ChangePassword)
  },

  // Dashboard
  {
    path: 'dashboard',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/dashboard/dashboard/dashboard')
        .then(m => m.Dashboard)
  },

  // SCRUM-154: Recruiter - Create Job
  {
    path: 'recruiter/jobs/create',
    canActivate: [roleGuard],
    loadComponent: () =>
      import('./features/jobs/create-job/create-job')
        .then(m => m.CreateJob)
  },

  // SCRUM-190: Recruiter Edit Job
  {
    path: 'recruiter/jobs/:jobId/edit',
    canActivate: [roleGuard],
    loadComponent: () =>
      import('./features/jobs/edit-job/edit-job')
        .then(m => m.EditJob)
  },

  // SCRUM-154: Recruiter - Manage Jobs
  {
    path: 'recruiter/jobs',
    canActivate: [roleGuard],
    loadComponent: () =>
      import('./features/jobs/recruiter-jobs/recruiter-jobs')
        .then(m => m.RecruiterJobs)
  },

  // SCRUM-186: Recruiter Application Detail
  {
    path: 'recruiter/jobs/:jobId/applications/:applicationId',
    canActivate: [roleGuard],
    loadComponent: () =>
      import(
        './features/jobs/recruiter-application-detail/recruiter-application-detail'
      ).then(m => m.RecruiterApplicationDetail)
  },

  // SCRUM-186: Recruiter Applications List
  {
    path: 'recruiter/jobs/:jobId/applications',
    canActivate: [roleGuard],
    loadComponent: () =>
      import(
        './features/jobs/recruiter-applications/recruiter-applications'
      ).then(m => m.RecruiterApplications)
  },

  // Public Search Jobs
  {
    path: 'jobs/search',
    loadComponent: () =>
      import('./features/jobs/search-jobs/search-jobs')
        .then(m => m.SearchJobs)
  },


  // SCRUM-182: Candidate - My Applications
  {
    path: 'candidate/applications',
    canActivate: [candidateGuard],
    loadComponent: () =>
      import('./features/applications/my-applications/my-applications')
        .then(m => m.MyApplications)
  },


  // SCRUM-182: Candidate - Application Detail
  {
    path: 'candidate/applications/:applicationId',
    canActivate: [candidateGuard],
    loadComponent: () =>
      import('./features/applications/application-detail/application-detail')
        .then(m => m.ApplicationDetail)
  },


  // Public Job Details
  {
    path: 'jobs/:jobId',
    loadComponent: () =>
      import('./features/jobs/job-detail/job-detail')
        .then(m => m.JobDetail)
  },

  // Default
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./features/home/home/home').then(m => m.Home)
  },

  // SCRUM-154: Unknown URL redirects to Dashboard.
  // The existing authGuard on Dashboard redirects
  // unauthenticated users to Login.
  {
    path: '**',
    redirectTo: '/dashboard'
  }
];
