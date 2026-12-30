import { Component, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../core/services/auth';
import { adminGuard } from '../../../core/guards/admin-guard';
import { AdminUser, AdminUsersService } from '../../../core/services/admin-users';
import { createWorkspaceNavigationModel } from '../../../shared/navigation/navigation';
import { AdminUsers } from './admin-users';

@Component({ template:'<h1>Other</h1>' }) class OtherPage {}
const user: AdminUser = { userId:'u1',username:'an',email:'an@example.test',fullName:'Nguyễn An',role:'CANDIDATE',accountStatus:'ACTIVE',companyId:null,companyName:null,authVersion:3,createdAtUtc:'2026-12-10T00:00:00Z',updatedAtUtc:null };
const page = { items:[user],page:1,pageSize:10,totalCount:11 };
const company = { companyId:'co1',name:'QA Company' };
describe('SCRUM-244 Admin Users', () => {
  const session=signal<string|null>('admin-a'); const role=signal('ADMIN');
  const list=vi.fn(); const detail=vi.fn(); const roles=vi.fn(); const companies=vi.fn(); const changeStatus=vi.fn(); const changeRole=vi.fn(); const clearSession=vi.fn();
  beforeEach(() => {
    session.set('admin-a'); role.set('ADMIN');
    for (const mock of [list,detail,roles,companies,changeStatus,changeRole,clearSession]) mock.mockReset();
    list.mockReturnValue(of(page)); detail.mockReturnValue(of(user)); roles.mockReturnValue(of(['CANDIDATE','RECRUITER'])); companies.mockReturnValue(of({items:[company],page:1,pageSize:20,totalCount:1}));
    changeStatus.mockReturnValue(of({...user,accountStatus:'LOCKED',authVersion:4})); changeRole.mockReturnValue(of({...user,role:'RECRUITER',companyId:'co1',authVersion:4})); clearSession.mockImplementation(() => session.set(null));
    TestBed.configureTestingModule({ providers:[provideRouter([{path:'admin/users',component:AdminUsers,canActivate:[adminGuard]},{path:'login',component:OtherPage},{path:'dashboard',component:OtherPage}]),
      {provide:Auth,useValue:{getAuthenticatedSessionKey:session,currentRole:role,getCurrentRole:()=>role(),isAuthenticated:()=>!!session(),hasAccessToken:()=>!!session(),getDisplayName:()=> 'Admin',clearSession,logout:clearSession}},
      {provide:AdminUsersService,useValue:{list,detail,roles,companies,changeStatus,changeRole}}] });
  });
  async function open() { const h=await RouterTestingHarness.create(); const c=await h.navigateByUrl('/admin/users',AdminUsers); h.detectChanges(); await h.fixture.whenStable(); h.detectChanges(); return {h,c,root:h.routeNativeElement!}; }
  it('renders a single workspace and loads list', async()=>{ const {root,c}=await open(); expect(c.items()).toEqual([user]); expect(root.textContent).toContain(user.email); expect(root.querySelectorAll('header')).toHaveLength(1); });
  it('applies filters and resets page',async()=>{const {c}=await open(); c.goToPage(2); c.setFilter('search','  An '); c.setFilter('role','CANDIDATE'); c.setFilter('accountStatus','LOCKED'); c.applyFilters(); expect(list).toHaveBeenLastCalledWith({search:'An',role:'CANDIDATE',accountStatus:'LOCKED'},1,10);});
  it('blocks duplicate pagination while pending',async()=>{const {c}=await open(); const pending=new Subject<typeof page>(); list.mockReturnValue(pending); c.goToPage(2); c.goToPage(2); expect(list).toHaveBeenCalledTimes(2); pending.next({...page,page:2}); pending.complete(); expect(c.busy()).toBe(false);});
  it('requires confirmation before lock, uses exact version',async()=>{const {c}=await open(); c.openDetail('u1'); c.beginStatus(); expect(changeStatus).not.toHaveBeenCalled(); c.confirmStatus(); expect(changeStatus).toHaveBeenCalledWith('u1','LOCKED',3); expect(c.detail()?.authVersion).toBe(4);});
  it('cancel does not mutate',async()=>{const {c}=await open(); c.openDetail('u1'); c.beginStatus(); c.cancel(); c.confirmStatus(); expect(changeStatus).not.toHaveBeenCalled();});
  it('blocks all mutation for protected accounts',async()=>{detail.mockReturnValue(of({...user,role:'ADMIN'})); const {c}=await open(); c.openDetail('u1'); c.beginRole(); c.beginStatus(); c.confirmStatus(); expect(c.canManage()).toBe(false); expect(changeStatus).not.toHaveBeenCalled(); expect(roles).not.toHaveBeenCalled();});
  it('locked user can unlock but cannot change role',async()=>{detail.mockReturnValue(of({...user,accountStatus:'LOCKED'})); const {c}=await open(); c.openDetail('u1'); c.beginRole(); expect(roles).not.toHaveBeenCalled(); c.beginStatus(); c.confirmStatus(); expect(changeStatus).toHaveBeenCalledWith('u1','ACTIVE',3);});
  it('requires company from API before recruiter assignment',async()=>{const {c}=await open(); c.openDetail('u1'); c.beginRole(); c.selectRole('RECRUITER'); c.confirmRole(); expect(changeRole).not.toHaveBeenCalled(); c.companyId.set('fake'); c.confirmRole(); expect(changeRole).not.toHaveBeenCalled(); c.companyId.set('co1'); c.confirmRole(); expect(changeRole).toHaveBeenCalledWith('u1','RECRUITER','co1',3);});
  it('clears company for candidate assignment',async()=>{detail.mockReturnValue(of({...user,role:'RECRUITER',companyId:'co1'})); const {c}=await open(); c.openDetail('u1'); c.beginRole(); c.selectRole('CANDIDATE'); c.confirmRole(); expect(changeRole).toHaveBeenCalledWith('u1','CANDIDATE',null,3);});
  it('fails closed if company catalog is unavailable',async()=>{companies.mockReturnValue(throwError(()=>new HttpErrorResponse({status:404})));const {c}=await open(); c.openDetail('u1'); c.beginRole(); c.selectRole('RECRUITER'); expect(c.canConfirmRole()).toBe(false); expect(c.error()).toContain('danh mục công ty'); c.confirmRole(); expect(changeRole).not.toHaveBeenCalled();});
  it('requires refresh after conflict without retry',async()=>{changeStatus.mockReturnValue(throwError(()=>new HttpErrorResponse({status:409}))); const {c}=await open(); c.openDetail('u1'); c.beginStatus(); c.confirmStatus(); expect(c.needsRefresh()).toBe(true); c.beginStatus(); c.confirmStatus(); expect(changeStatus).toHaveBeenCalledTimes(1); c.refresh(); expect(c.needsRefresh()).toBe(false);});
  it('prevents double mutation',async()=>{const pending=new Subject<AdminUser>();changeStatus.mockReturnValue(pending);const {c}=await open();c.openDetail('u1');c.beginStatus();c.confirmStatus();c.confirmStatus();expect(changeStatus).toHaveBeenCalledTimes(1);pending.next({...user,accountStatus:'LOCKED',authVersion:4});pending.complete();});
  it('rejects unsafe numeric versions',async()=>{detail.mockReturnValue(of({...user,authVersion:Number.MAX_SAFE_INTEGER+1}));const {c}=await open();c.openDetail('u1');expect(c.canManage()).toBe(false);});
  it('preserves session on 403',async()=>{list.mockReturnValue(throwError(()=>new HttpErrorResponse({status:403})));const {c}=await open();expect(c.error()).toContain('không có quyền');expect(clearSession).not.toHaveBeenCalled();});
  it('clears current session on 401',async()=>{const {c,h}=await open();list.mockReturnValue(throwError(()=>new HttpErrorResponse({status:401})));c.refresh();await h.fixture.whenStable();expect(clearSession).toHaveBeenCalledTimes(1);expect(TestBed.inject(Router).url).toBe('/login');});
  it('hides stale details immediately on account switch',async()=>{const {c,h}=await open();c.openDetail('u1');const pending=new Subject<AdminUser>();detail.mockReturnValue(pending);c.refresh();session.set('admin-b');expect(c.detail()).toBeNull();h.detectChanges();await h.fixture.whenStable();pending.next(user);pending.complete();expect(c.detail()).toBeNull();});
  it('redirects guest without API calls',async()=>{session.set(null);const h=await RouterTestingHarness.create();await h.navigateByUrl('/admin/users');expect(TestBed.inject(Router).url).toBe('/login');expect(list).not.toHaveBeenCalled();});
  it.each(['CANDIDATE','RECRUITER'])('denies non-admin %s',async r=>{role.set(r);const h=await RouterTestingHarness.create();await h.navigateByUrl('/admin/users');expect(TestBed.inject(Router).url).toBe('/dashboard');expect(list).not.toHaveBeenCalled();});
  it('shows navigation only for ADMIN',()=>{const router=TestBed.inject(Router);for(const r of ['CANDIDATE','RECRUITER','ADMIN']){const links=createWorkspaceNavigationModel(router,'/admin/users',true,r).primaryLinks;expect(links.some(l=>l.path==='/admin/users')).toBe(r==='ADMIN');}});
});
