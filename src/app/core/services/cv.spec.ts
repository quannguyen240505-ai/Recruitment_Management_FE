import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { CvService } from './cv';
import { CandidateCv } from '../models/cv.models';

describe('CvService - SCRUM-170', () => {
  let service: CvService;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/cvs`;
  const item: CandidateCv = {
    cvId: 'id-001', originalFileName: 'cv.pdf', contentType: 'application/pdf',
    fileSizeBytes: 101, uploadedAtUtc: '2026-11-25T00:00:00Z'
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(CvService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lists the authenticated Candidate CVs', () => {
    let received: CandidateCv[] = [];
    service.list().subscribe(response => received = response);
    const request = http.expectOne(url);
    expect(request.request.method).toBe('GET');
    request.flush([item]);
    expect(received).toEqual([item]);
  });

  it('posts multipart FormData with the file key', () => {
    const file = new File(['%PDF-test'], 'cv.pdf', { type: 'application/pdf' });
    service.upload(file).subscribe(response => expect(response.cvId).toBe('id-001'));
    const request = http.expectOne(url);
    expect(request.request.method).toBe('POST');
    const form = request.request.body as FormData;
    expect(form.get('file')).toBeInstanceOf(File);
    expect((form.get('file') as File).name).toBe('cv.pdf');
    expect(request.request.headers.has('Content-Type')).toBe(false);
    request.flush(item, { status: 201, statusText: 'Created' });
  });

  it('downloads a CV as Blob', () => {
    let result: Blob | null = null;
    service.download('id-001').subscribe(blob => result = blob);
    const request = http.expectOne(`${url}/id-001/download`);
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['pdf bytes'], { type: 'application/pdf' }));
    expect(result).toBeInstanceOf(Blob);
  });

  it('replaces the old CV using PUT multipart', () => {
    service.replace('id-001', new File(['new'], 'next.pdf')).subscribe();
    const request = http.expectOne(`${url}/id-001`);
    expect(request.request.method).toBe('PUT');
    expect((request.request.body as FormData).get('file')).toBeInstanceOf(File);
    request.flush({ ...item, cvId: 'id-002' });
  });

  it('deletes the CV with DELETE and no response body', () => {
    let called = false;
    service.remove('id-001').subscribe(() => called = true);
    const request = http.expectOne(`${url}/id-001`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });
    expect(called).toBe(true);
  });

  it('propagates HTTP validation errors from the API', () => {
    let status = 0;
    service.upload(new File(['x'], 'bad.txt')).subscribe({ error: err => status = err.status });
    http.expectOne(url).flush({ detail: 'Invalid CV' }, { status: 400, statusText: 'Bad Request' });
    expect(status).toBe(400);
  });
});
