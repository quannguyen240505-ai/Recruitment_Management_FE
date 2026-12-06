import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Auth } from '../../../core/services/auth';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CandidateCv } from '../../../core/models/cv.models';
import { CvService } from '../../../core/services/cv';
import { CvManagement } from './cv-management';

describe('CvManagement - SCRUM-170', () => {
  let fixture: ComponentFixture<CvManagement>;
  let component: CvManagement;
  const auth = { clearSession: vi.fn(), isAuthenticated: () => true, currentRole: () => 'CANDIDATE', getDisplayName: () => "", logout: vi.fn() };
  const api = {
    list: vi.fn(), upload: vi.fn(), download: vi.fn(), replace: vi.fn(), remove: vi.fn()
  };
  const cv: CandidateCv = {
    cvId: 'cv-001', originalFileName: 'old.pdf', contentType: 'application/pdf',
    fileSizeBytes: 500, uploadedAtUtc: '2026-11-25T12:00:00Z'
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    api.list.mockReturnValue(of([]));
    await TestBed.configureTestingModule({
      imports: [CvManagement],
      providers: [provideRouter([]), { provide: CvService, useValue: api }, { provide: Auth, useValue: auth }]
    }).compileComponents();
    fixture = TestBed.createComponent(CvManagement);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function selectFile(file: File): void {
    const input = { files: { item: () => file }, value: file.name } as unknown as HTMLInputElement;
    component.chooseFile({ target: input } as unknown as Event);
  }

  it('renders one workspace topbar and main', () => {
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    for (const selector of ['app-workspace-layout', 'header', 'main']) {
      expect(root.querySelectorAll(selector)).toHaveLength(1);
    }
    expect(root.querySelectorAll("footer")).toHaveLength(0);
    expect(root.querySelector('.workspace-sidebar a.brand')?.getAttribute('href')).toBe('/');
  });

  it('creates and loads CV list on initialization', () => {
    expect(component).toBeTruthy();
    expect(api.list).toHaveBeenCalledOnce();
  });

  it('renders an empty state', () => {
    expect(fixture.nativeElement.textContent).toContain('Chưa có CV nào');
  });

  it('renders the list after refresh', () => {
    api.list.mockReturnValue(of([cv]));
    component.loadCvs();
    fixture.detectChanges();
    expect(component.cvs()).toEqual([cv]);
    expect(fixture.nativeElement.textContent).toContain('old.pdf');
  });

  it('rejects .txt before sending an HTTP request', () => {
    selectFile(new File(['x'], 'bad.txt', { type: 'text/plain' }));
    expect(component.error()).toContain('PDF hoặc DOCX');
    expect(component.selectedFile()).toBeNull();
    expect(api.upload).not.toHaveBeenCalled();
  });

  it('rejects empty and oversized files locally', () => {
    selectFile(new File([], 'empty.pdf'));
    expect(component.error()).toContain('không rỗng');
    const bytes = new Uint8Array(5 * 1024 * 1024 + 1);
    selectFile(new File([bytes], 'huge.pdf'));
    expect(component.error()).toContain('5 MB');
  });

  it('uploads valid PDF and refreshes the list', () => {
    const file = new File(['%PDF-sample'], 'test.pdf', { type: 'application/pdf' });
    api.upload.mockReturnValue(of(cv));
    api.list.mockReturnValue(of([cv]));
    selectFile(file);
    component.upload();
    expect(api.upload).toHaveBeenCalledWith(file);
    expect(component.success()).toContain('thành công');
    expect(component.selectedFile()).toBeNull();
    expect(component.cvs()).toEqual([cv]);
  });

  it('handles API validation error and displays backend detail', () => {
    const file = new File(['%PDF-sample'], 'test.pdf');
    api.upload.mockReturnValue(throwError(() => new HttpErrorResponse({
      status: 400, error: { detail: 'Nội dung tệp không phải PDF hợp lệ.' }
    })));
    selectFile(file);
    component.upload();
    expect(component.error()).toContain('PDF hợp lệ');
  });

  it('shows loading and ignores stale list response', () => {
    const pending = new Subject<CandidateCv[]>();
    api.list.mockReturnValueOnce(pending.asObservable()).mockReturnValueOnce(of([cv]));
    component.loadCvs();
    expect(component.loading()).toBe(true);
    component.loadCvs();
    expect(component.loading()).toBe(false);
    pending.next([]);
    expect(component.cvs()).toEqual([cv]);
  });

  it('handles network error when listing', () => {
    api.list.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    component.loadCvs();
    expect(component.error()).toContain('Không kết nối');
  });

  it('requests confirmation and deletes then refreshes', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    api.remove.mockReturnValue(of(undefined));
    api.list.mockReturnValue(of([]));
    component.remove(cv);
    expect(confirm).toHaveBeenCalled();
    expect(api.remove).toHaveBeenCalledWith('cv-001');
    expect(component.success()).toContain('Đã xóa');
    confirm.mockRestore();
  });

  it('does not delete when user cancels', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    component.remove(cv);
    expect(api.remove).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('clears expired session and redirects on 401 but not on 403', () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    try {
      api.list.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
      component.loadCvs();
      expect(auth.clearSession).not.toHaveBeenCalled();
      expect(nav).not.toHaveBeenCalled();
      api.list.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
      component.loadCvs();
      expect(auth.clearSession).toHaveBeenCalledOnce();
      expect(nav).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
    } finally { nav.mockRestore(); }
  });

  it('blocks download, preview, delete and refresh while upload is pending', () => {
    const pending = new Subject<CandidateCv>();
    api.upload.mockReturnValue(pending);
    selectFile(new File(['pdf'], 'new.pdf'));
    component.upload();
    const open = vi.spyOn(window, 'open');
    try {
      component.download(cv); component.preview(cv); component.remove(cv); component.loadCvs();
      expect(api.download).not.toHaveBeenCalled();
      expect(open).not.toHaveBeenCalled();
      expect(api.remove).not.toHaveBeenCalled();
      expect(api.list).toHaveBeenCalledOnce();
      expect(component.uploading()).toBe(true);
      pending.complete();
      expect(component.uploading()).toBe(false);
    } finally { open.mockRestore(); }
  });

  it('closes the pending PDF tab and unsubscribes on destroy', () => {
    const pending = new Subject<Blob>();
    const tab = { opener: {}, closed: false, close: vi.fn(), location: { replace: vi.fn() } };
    const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    api.download.mockReturnValue(pending);
    try {
      component.preview(cv);
      expect(component.busyId()).toBe(cv.cvId);
      fixture.destroy();
      expect(tab.close).toHaveBeenCalledOnce();
      expect(pending.observed).toBe(false);
      expect(tab.location.replace).not.toHaveBeenCalled();
    } finally { open.mockRestore(); }
  });

  it('closes a failed preview tab and releases busy state', () => {
    const tab = { opener: {}, closed: false, close: vi.fn(), location: { replace: vi.fn() } };
    const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    api.download.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    try {
      component.preview(cv);
      expect(tab.close).toHaveBeenCalledOnce();
      expect(component.busyId()).toBeNull();
      expect(component.error()).toContain('CV không còn tồn tại');
    } finally { open.mockRestore(); }
  });

  it('preserves successful upload notice when list refresh fails', () => {
    selectFile(new File(['pdf'], 'new.pdf'));
    api.upload.mockReturnValue(of(cv));
    api.list.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    component.upload();
    expect(component.success()).toContain('thành công');
    expect(component.error()).toContain('Không kết nối');
    expect(component.uploading()).toBe(false);
    expect(component.loading()).toBe(false);
  });
});
