import { PRIMARY_OUTLET, Route, Router } from '@angular/router';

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
const notifications: LinkConfig = { label: 'Thông báo', path: '/notifications', groups: ['/notifications'] };
const adminUsers: LinkConfig = { label: 'Quản lý tài khoản', path: '/admin/users' };
const adminJobs: LinkConfig = { label: 'Quản lý tin tuyển dụng', path: '/admin/jobs', groups: ['/admin/jobs'] };
const adminCompanies: LinkConfig = { label: 'Quản lý doanh nghiệp', path: '/admin/companies' };
const changePassword: LinkConfig = { label: 'Đổi mật khẩu', path: '/change-password' };
const candidatePrimary: readonly LinkConfig[] = [
  { label: 'Lịch phỏng vấn', path: '/candidate/interviews', groups: ['/candidate/interviews'] },
  { label: 'Việc làm đã lưu', path: '/candidate/favorites' },
  { label: 'Đơn ứng tuyển', path: '/candidate/applications', groups: ['/candidate/applications'] },
];
const candidateAccount: readonly LinkConfig[] = [
  { label: 'Hồ sơ cá nhân', path: '/candidate/profile' },
  { label: 'Quản lý CV', path: '/candidate/cvs' },
];
const recruiterInterviews: LinkConfig = { label: 'Lịch phỏng vấn', path: '/recruiter/interviews', groups: ['/recruiter/interviews'] };
const recruiterJobs: LinkConfig = {
  label: 'Quản lý tin', path: '/recruiter/jobs', groups: ['/recruiter/jobs'],
};

export function hasRegisteredPrimaryRoute(routes: readonly Route[], path: string, prefix = ''): boolean {
  return routes.some(route => {
    if (route.outlet && route.outlet !== PRIMARY_OUTLET) return false;
    const fullPath = [prefix, route.path].filter(Boolean).join('/');
    return (fullPath === path && !!(route.component || route.loadComponent || route.children || route.loadChildren))
      || (!!route.children && hasRegisteredPrimaryRoute(route.children, path, fullPath));
  });
}

export function createNavigationModel(
  router: Router, url: string, signedIn: boolean, role: string | null,
): NavigationModel {
  const segments = router.parseUrl(url).root.children[PRIMARY_OUTLET]?.segments ?? [];
  const currentPath = '/' + segments.map(segment => segment.path).join('/');
  const primary = [home, jobs];
  const account: LinkConfig[] = [];

  if (signedIn) {
    primary.push(dashboard, notifications);
    if (role === 'ADMIN') primary.push(adminUsers, adminJobs, adminCompanies);
    if (role === 'CANDIDATE') {
      primary.push(...candidatePrimary);
      account.push(...candidateAccount);
    }
    if (role === 'RECRUITER') primary.push(recruiterJobs, recruiterInterviews);
    account.push(changePassword);
  }

  const toLinks = (links: readonly LinkConfig[]): NavigationLink[] => links
    .filter(({ path }) => path === '/' || hasRegisteredPrimaryRoute(router.config, path.slice(1)))
    .map(({ label, path, groups }) => {
      const current = currentPath === path;
      const active = current || !!groups?.some(group => currentPath.startsWith(group + '/'));
      return { label, path, active, current };
    });

  return { primaryLinks: toLinks(primary), accountLinks: toLinks(account), signedIn };
}

const createRecruiterJob: LinkConfig = { label: 'Tạo tin tuyển dụng', path: '/recruiter/jobs/create' };

function availableWorkspaceLink(router: Router, config: LinkConfig, routePath: string, currentPath: string): NavigationLink[] {
  const registered = hasRegisteredPrimaryRoute(router.config, routePath);
  if (!registered) return [];
  const current = config.path === currentPath;
  return [{ label: config.label, path: config.path, current,
    active: current || !!config.groups?.some(group => currentPath.startsWith(group + '/')) }];
}

export function createWorkspaceNavigationModel(
  router: Router, url: string, signedIn: boolean, role: string | null,
): NavigationModel {
  const navigation = createNavigationModel(router, url, signedIn, role);
  const byPath = new Map([...navigation.primaryLinks, ...navigation.accountLinks].map(link => [link.path, link]));
  const select = (links: readonly LinkConfig[]) => links.flatMap(link => byPath.get(link.path) ?? []);
  if (!signedIn || role !== 'RECRUITER') {
    const links = signedIn && role === 'CANDIDATE'
      ? [dashboard, ...candidateAccount, jobs, ...candidatePrimary, notifications, home] : role === 'ADMIN' ? [dashboard, adminUsers, adminJobs, adminCompanies, notifications, jobs, home] : [dashboard, notifications, jobs, home];
    return { ...navigation, primaryLinks: select(links), accountLinks: select([changePassword]) };
  }

  const segments = router.parseUrl(url).root.children[PRIMARY_OUTLET]?.segments ?? [];
  const currentPath = '/' + segments.map(segment => segment.path).join('/');
  const createLink = availableWorkspaceLink(router, createRecruiterJob, 'recruiter/jobs/create', currentPath);
  const jobId = segments[0]?.path === 'recruiter' && segments[1]?.path === 'jobs' &&
    ['applications', 'edit'].includes(segments[3]?.path ?? '') ? segments[2]?.path : undefined;
  const applicationsPath = jobId ? '/recruiter/jobs/' + jobId + '/applications' : '';
  const scopedLinks = jobId ? availableWorkspaceLink(router, {
    label: 'Ứng viên theo tin',
    path: applicationsPath,
    groups: [applicationsPath],
  }, 'recruiter/jobs/:jobId/applications', currentPath) : [];
  const primaryLinks = [...select([dashboard, recruiterJobs, recruiterInterviews]), ...createLink, ...scopedLinks, ...select([notifications, jobs, home])];
  const contextualActive = [...createLink, ...scopedLinks].some(link => link.active);
  return { ...navigation, primaryLinks: primaryLinks.map(link =>
    contextualActive && link.path === recruiterJobs.path ? { ...link, active: false } : link),
    accountLinks: select([changePassword]) };
}
