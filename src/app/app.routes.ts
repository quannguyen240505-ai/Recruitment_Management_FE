import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth-guard';
import { roleGuard } from './core/guards/role-guard';
import { candidateGuard } from './core/guards/candidate-guard';

export const routes: Routes = [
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

  // SCRUM-154: Recruiter - Manage Jobs
  {
    path: 'recruiter/jobs',
    canActivate: [roleGuard],
    loadComponent: () =>
      import('./features/jobs/recruiter-jobs/recruiter-jobs')
        .then(m => m.RecruiterJobs)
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
    redirectTo: 'login'
  },

  // SCRUM-154: Unknown URL redirects to Dashboard.
  // The existing authGuard on Dashboard redirects
  // unauthenticated users to Login.
  {
    path: '**',
    redirectTo: '/dashboard'
  }
];
