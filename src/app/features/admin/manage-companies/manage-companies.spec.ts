import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { routes } from '../../../app.routes';
import { Auth } from '../../../core/services/auth';
import { authInterceptor } from '../../../core/interceptors/auth-interceptor';
import { AdminCompany } from '../../../core/services/admin-companies';
import { ManageCompanies } from './manage-companies';

@Component({ template: '<h1>Destination</h1>' })
class Destination {}

describe('Manage Companies route and page', () => {
  const path = '/admin/companies';
  const endpoint = environment.apiUrl + path;
  const company: AdminCompany = {
    companyId: 'comp-01', name: 'Alpha Company', website: 'https://example.test',
    address: 'Quy Nhon', description: 'Original description',
  };
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let auth: Auth;
  const dialogMethods = ['showModal', 'close'] as const;
  const originalDialogMethods = dialogMethods.map(key => Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, key));

  beforeEach(async () => {
    localStorage.clear();
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true, value(this: HTMLDialogElement) { this.setAttribute('open', ''); },
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true, value(this: HTMLDialogElement) { this.removeAttribute('open'); },
    });

    const companyRoute = routes.find(route => route.path === 'admin/companies')!;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([companyRoute, { path: 'login', component: Destination }, { path: 'dashboard', component: Destination }]),
        provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(Auth);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    try {
      http.verify();
    } finally {
      harness.fixture.destroy();
      dialogMethods.forEach((key, index) => {
        const descriptor = originalDialogMethods[index];
        if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, key, descriptor);
        else Reflect.deleteProperty(HTMLDialogElement.prototype, key);
      });
      localStorage.clear();
    }
  });

  function signIn(role: string): void {
    localStorage.setItem('auth_user', JSON.stringify({ userId: 'U1', fullName: 'QA User', role }));
    auth.setAccessToken('session-token');
  }

  async function page(): Promise<void> {
    signIn('ADMIN');
    await harness.navigateByUrl(path, ManageCompanies);
  }

  function list(search = '', currentPage = 1, pageSize = 10) {
    return http.expectOne(req => req.method === 'GET' && req.url === endpoint &&
      req.params.get('search') === search && req.params.get('page') === String(currentPage) &&
      req.params.get('pageSize') === String(pageSize));
  }

  function flushList(items = [company], totalCount = items.length, page = 1, pageSize = 10, search = ''): void {
    list(search, page, pageSize).flush({ items, totalCount, page, pageSize });
    harness.detectChanges();
  }

  function detail() {
    return http.expectOne({ method: 'GET', url: endpoint + '/comp-01' });
  }

  function host(): HTMLElement {
    return harness.routeNativeElement!;
  }

  function click(label: string, scope = ''): void {
    const selector = scope ? scope + ' button' : 'button';
    const buttons = Array.from(host().querySelectorAll<HTMLButtonElement>(selector));
    const button = buttons.find(element => element.textContent.trim() === label);
    expect(button, label).toBeDefined();
    button!.click();
    harness.detectChanges();
  }

  function input(id: string, value: string): void {
    const control = host().querySelector<HTMLInputElement>('#' + id)!;
    control.value = value;
    control.dispatchEvent(new Event('input', { bubbles: true }));
    harness.detectChanges();
  }

  function submit(selector: string): void {
    host().querySelector(selector)!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    harness.detectChanges();
  }

  function openEditor(): void {
    flushList();
    click(company.name, 'tbody');
    detail().flush(company);
    harness.detectChanges();
    click('Chỉnh sửa', 'app-ui-dialog');
  }

  it.each([
    [null, '/login'], ['CANDIDATE', '/dashboard'], ['RECRUITER', '/dashboard'],
  ])('redirects role %s before any Company API request', async (role, target) => {
    if (role) signIn(role);
    await harness.navigateByUrl(path, Destination);
    expect(TestBed.inject(Router).url).toBe(target);
    http.expectNone(req => req.url.startsWith(endpoint));
  });

  it('loads data with the shared interceptor and shows all company fields', async () => {
    await page();
    expect(host().textContent).toContain('Đang tải doanh nghiệp');
    const request = list();
    expect(request.request.headers.get('Authorization')).toBe('Bearer session-token');
    request.flush({ items: [company], totalCount: 1, page: 1, pageSize: 10 });
    harness.detectChanges();
    const text = host().querySelector('tbody')!.textContent;
    for (const value of [company.name, company.website, company.address, company.description]) {
      expect(text).toContain(value);
    }
  });

  it('retries list errors and resets server pagination on search', async () => {
    await page();
    list().flush(null, { status: 503, statusText: 'Unavailable' });
    harness.detectChanges();
    expect(host().querySelector('[role=alert]')?.textContent).toContain('Không tải được danh sách');
    click('Thử lại', 'app-page-state');
    flushList([company], 11);
    click('Tiếp', 'app-pagination');
    flushList([company], 11, 2);
    input('company-search', '  no-result  ');
    submit('form.search');
    flushList([], 0, 1, 10, 'no-result');
    expect(host().textContent).toContain('Không tìm thấy doanh nghiệp');
  });

  it('cancels pending page and search requests and renders only the latest search', async () => {
    await page();
    flushList([company], 11);
    click('Tiếp', 'app-pagination');
    const oldPage = list('', 2);
    input('company-search', 'Alpha');
    submit('form.search');
    expect(oldPage.cancelled).toBe(true);
    const oldSearch = list('Alpha');
    const latestSearch = 'B'.repeat(200);
    input('company-search', ' ' + latestSearch + ' ');
    submit('form.search');
    expect(oldSearch.cancelled).toBe(true);
    expect(host().querySelector('tbody')).toBeNull();
    flushList([{ ...company, name: 'Latest result' }], 1, 1, 10, latestSearch);
    expect(host().querySelector('tbody')!.textContent).toContain('Latest result');
    expect(host().querySelector('tbody')!.textContent).not.toContain(company.name);
  });

  it('cancels a pending detail request when the dialog is closed by Escape', async () => {
    await page();
    flushList();
    click(company.name, 'tbody');
    const pendingDetail = detail();
    host().querySelector('app-ui-dialog dialog')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    harness.detectChanges();
    expect(pendingDetail.cancelled).toBe(true);
    expect(host().querySelector<HTMLDialogElement>('app-ui-dialog dialog')!.open).toBe(false);
    http.expectNone(req => req.method === 'PUT');
  });

  it('handles missing detail and retries without entering edit mode', async () => {
    await page();
    flushList();
    click(company.name, 'tbody');
    expect(host().textContent).toContain('Đang tải thông tin');
    detail().flush(null, { status: 404, statusText: 'Not Found' });
    harness.detectChanges();
    expect(host().textContent).toContain('Không tìm thấy doanh nghiệp.');
    expect(host().querySelector('form#company-edit')).toBeNull();
    click('Thử lại', 'app-ui-dialog');
    detail().flush(company);
    harness.detectChanges();
    expect(host().querySelector('dl')?.textContent).toContain(company.description);
  });

  it.each([
    ['name', '   ', 'Vui lòng nhập tên doanh nghiệp.'],
    ['name', 'n'.repeat(201), 'Tối đa 200 ký tự.'],
    ['website', 'ftp://example.test', 'Nhập URL đầy đủ'],
    ['website', 'https://example.test/'.padEnd(2049, 'a'), 'Tối đa 2048 ký tự.'],
    ['address', 'a'.repeat(501), 'Tối đa 500 ký tự.'],
    ['description', 'd'.repeat(2001), 'Tối đa 2000 ký tự.'],
  ])('rejects invalid %s without calling PUT', async (field, value, message) => {
    await page();
    openEditor();
    input('company-' + field, value);
    submit('#company-edit');
    expect(host().querySelector('#company-' + field + '-error')?.textContent).toContain(message);
    http.expectNone(req => req.method === 'PUT');
  });

  it('discards changes on cancel and restores the original values on edit', async () => {
    await page();
    openEditor();
    input('company-name', 'Discard this change');
    submit('#company-edit');
    click('Quay lại', 'app-ui-dialog');
    expect(host().querySelector<HTMLInputElement>('#company-name')!.value).toBe('Discard this change');
    click('Hủy', 'app-ui-dialog');
    expect(host().querySelector('dl')?.textContent).toContain(company.name);
    click('Chỉnh sửa', 'app-ui-dialog');
    expect(host().querySelector<HTMLInputElement>('#company-name')!.value).toBe(company.name);
    http.expectNone(req => req.method === 'PUT');
  });

  it('shows server validation without success and lets the admin correct the field', async () => {
    await page();
    openEditor();
    input('company-website', 'https://other.example.test');
    submit('#company-edit');
    click('Xác nhận lưu', 'app-ui-dialog');
    http.expectOne({ method: 'PUT', url: endpoint + '/comp-01' }).flush(
      { errors: { Website: ['Website is not allowed.'] } }, { status: 400, statusText: 'Bad Request' },
    );
    harness.detectChanges();
    expect(host().querySelector('#company-website-error')?.textContent).toContain('Website is not allowed.');
    expect(host().querySelector('.feedback')?.textContent?.trim()).toBe('');
    submit('#company-edit');
    http.expectNone(req => req.method === 'PUT');
    input('company-website', '');
    expect(host().querySelector('#company-website-error')).toBeNull();
    submit('#company-edit');
    expect(host().textContent).toContain('Xác nhận lưu thay đổi');
  });

  it('shows a failed save, blocks duplicate submits and only refreshes after a successful retry', async () => {
    await page();
    openEditor();
    input('company-name', '  Updated Company  ');
    submit('#company-edit');

    const confirm = Array.from(host().querySelectorAll<HTMLButtonElement>('app-ui-dialog button'))
      .find(button => button.textContent.trim() === 'Xác nhận lưu')!;
    confirm.click();
    confirm.click();
    harness.detectChanges();
    expect(confirm.disabled).toBe(true);
    const update = http.expectOne({ method: 'PUT', url: endpoint + '/comp-01' });
    expect(update.request.body).toEqual({
      name: 'Updated Company', website: company.website, address: company.address, description: company.description,
    });
    update.flush(null, { status: 500, statusText: 'Failed' });
    harness.detectChanges();
    expect(host().querySelector('app-ui-dialog [role=alert]')?.textContent).toContain('Không thể lưu');
    expect(host().querySelector('.feedback')?.textContent?.trim()).toBe('');
    expect(host().querySelector('tbody')!.textContent).toContain(company.name);
    http.expectNone(req => req.method === 'GET');

    submit('#company-edit');
    click('Xác nhận lưu', 'app-ui-dialog');
    const updated = { ...company, name: 'Updated Company' };
    http.expectOne({ method: 'PUT', url: endpoint + '/comp-01' }).flush(updated);
    flushList([updated]);
    expect(host().querySelector('.feedback')?.textContent).toContain('Đã cập nhật');
    expect(host().querySelector('tbody')!.textContent).toContain(updated.name);
    await harness.navigateByUrl('/dashboard', Destination);
    await harness.navigateByUrl(path, ManageCompanies);
    flushList([updated]);
    expect(host().querySelector('tbody')!.textContent).toContain(updated.name);
  });

  it('clears an expired Admin session on a 401', async () => {
    await page();
    list().flush(null, { status: 401, statusText: 'Unauthorized' });
    await harness.fixture.whenStable();
    expect(auth.hasAccessToken()).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('cancels a pending PUT and leaves the company route when another Admin signs in', async () => {
    await page();
    openEditor();
    input('company-name', 'Pending update');
    submit('#company-edit');
    click('Xác nhận lưu', 'app-ui-dialog');
    const pending = http.expectOne({ method: 'PUT', url: endpoint + '/comp-01' });

    localStorage.setItem('auth_user', JSON.stringify({ userId: 'U2', role: 'ADMIN' }));
    auth.setAccessToken('replacement-token');
    await harness.fixture.whenStable();
    expect(pending.cancelled).toBe(true);
    expect(TestBed.inject(Router).url).toBe('/dashboard');
    expect(auth.getAccessToken()).toBe('replacement-token');
    http.expectNone(req => req.url.startsWith(endpoint));
  });

  it('does not clear a replacement session when an old request returns 401 first', async () => {
    await page();
    const oldList = list();
    localStorage.setItem('auth_user', JSON.stringify({ userId: 'U2', role: 'ADMIN' }));
    localStorage.setItem('access_token', 'replacement-token');
    oldList.flush(null, { status: 401, statusText: 'Unauthorized' });

    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/dashboard');
    expect(auth.getAccessToken()).toBe('replacement-token');
    http.expectNone(req => req.url.startsWith(endpoint));
  });

  it('discards an edit when another tab signs out, without sending PUT', async () => {
    await page();
    openEditor();
    input('company-name', 'Unsaved update');
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { storageArea: localStorage }));

    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/login');
    http.expectNone(req => req.method === 'PUT');
  });
});
