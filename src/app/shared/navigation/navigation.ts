import { PRIMARY_OUTLET, Router } from '@angular/router';

export interface NavigationLink {
  readonly label: string;
  readonly path: string;
  readonly active: boolean;
  readonly current: boolean;
}

export interface NavigationModel {
  readonly primaryLinks: readonly NavigationLink[];
  readonly accountLinks: readonly NavigationLink[];
  readonly signedIn: boolean;
}

interface LinkConfig {
  readonly label: string;
  readonly path: string;
  readonly groups?: readonly string[];
}

const home: LinkConfig = { label: 'Trang chủ', path: '/' };
const jobs: LinkConfig = { label: 'Tìm việc', path: '/jobs/search', groups: ['/jobs'] };
const dashboard: LinkConfig = { label: 'Tổng quan', path: '/dashboard' };
const changePassword: LinkConfig = { label: 'Đổi mật khẩu', path: '/change-password' };
const candidatePrimary: readonly LinkConfig[] = [
  { label: 'Việc làm đã lưu', path: '/candidate/favorites' },
  { label: 'Đơn ứng tuyển', path: '/candidate/applications', groups: ['/candidate/applications'] },
];
const candidateAccount: readonly LinkConfig[] = [
  { label: 'Hồ sơ cá nhân', path: '/candidate/profile' },
  { label: 'Quản lý CV', path: '/candidate/cvs' },
];
const recruiterJobs: LinkConfig = {
  label: 'Quản lý tin', path: '/recruiter/jobs', groups: ['/recruiter/jobs'],
};

export function createNavigationModel(
  router: Router, url: string, signedIn: boolean, role: string | null,
): NavigationModel {
  const segments = router.parseUrl(url).root.children[PRIMARY_OUTLET]?.segments ?? [];
  const currentPath = '/' + segments.map(segment => segment.path).join('/');
  const primary = [home, jobs];
  const account: LinkConfig[] = [];

  if (signedIn) {
    primary.push(dashboard);
    if (role === 'CANDIDATE') {
      primary.push(...candidatePrimary);
      account.push(...candidateAccount);
    }
    if (role === 'RECRUITER') primary.push(recruiterJobs);
    account.push(changePassword);
  }

  const toLinks = (links: readonly LinkConfig[]): NavigationLink[] => links
    .filter(({ path }) => path === '/' || router.config.some(
      route => route.path === path.slice(1) && (route.component || route.loadComponent || route.children || route.loadChildren),
    ))
    .map(({ label, path, groups }) => {
      const current = currentPath === path;
      const active = current || !!groups?.some(group => currentPath.startsWith(group + '/'));
      return { label, path, active, current };
    });

  return { primaryLinks: toLinks(primary), accountLinks: toLinks(account), signedIn };
}
