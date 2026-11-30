import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../services/auth';

/** Route-level UX guard. Backend also enforces RequireCandidateRole. */
export const candidateGuard: CanActivateFn = () => {
  const auth = inject(Auth);
  const router = inject(Router);

  if (!auth.hasAccessToken()) {
    return router.createUrlTree(['/login']);
  }
  if (auth.getCurrentRole() !== 'CANDIDATE') {
    return router.createUrlTree(['/dashboard']);
  }
  return true;
};
