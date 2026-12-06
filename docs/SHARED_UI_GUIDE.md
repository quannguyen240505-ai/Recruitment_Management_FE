# Recruitly Shared UI

Các component là Angular standalone. Import trực tiếp trong `imports` của màn hình. Dùng token từ `src/styles/tokens.css` qua stylesheet toàn cục và font Inter nội bộ. Shared UI nhận dữ liệu, trình bày trạng thái và phát sự kiện. Màn nghiệp vụ tiếp tục quản lý API, guard, JWT, form, bộ lọc và quy tắc cập nhật dữ liệu.

## Tra cứu component

Các đường dẫn import dưới đây tính từ `src/app/shared/`.

| Selector | Class và đường dẫn | Inputs | Outputs và vùng chiếu nội dung |
|---|---|---|---|
| `app-shell` | `AppShell` · `layout/app-shell/app-shell` | `logoutTarget: string \| null`, mặc định `null` | Chiếu nội dung route. |
| `app-shared-header` | `SharedHeader` · `layout/shared-header/shared-header` | `model: NavigationModel`, `logoutPending?: boolean` | `logoutRequested: void`. Đã được AppShell gắn. |
| `app-shared-footer` | `SharedFooter` · `layout/shared-footer/shared-footer` | Không có | Đã được AppShell gắn. |
| `[recruitlyButton]` | `RecruitlyButton` · `ui/recruitly-button` | `recruitlyButton: 'primary' \| 'secondary' \| 'text' \| 'danger'`, `buttonSize: 'md' \| 'auth'`, `busy?: boolean` | Dùng event và thuộc tính native. Với thao tác ghi, consumer gắn `disabled` và chặn submit lặp. |
| `app-form-field` | `FormField` · `ui/form-field/form-field` | `controlId`, `label`, `required?`, `hint?`, `error?` | Template ref `#field="recruitlyField"` cung cấp `hintId()`, `errorId()`, `describedBy()`, `invalid()`. Chiếu trực tiếp control gốc. |
| `app-ui-card` | `UiCard` · `ui/card/ui-card` | `heading?`, `variant: 'default' \| 'outlined'` | Nội dung mặc định và vùng `[cardActions]`. |
| `app-ui-dialog` | `UiDialog` · `ui/dialog/ui-dialog` | `dialogId`, `title`, `description?`, `open`, `busy?`, `closeOnEscape?`, `allowDismissWhileBusy?`, `initialFocus?: HTMLElement`, `restoreFocusTo?: HTMLElement` | `dismissRequested: 'escape' \| 'cancel' \| 'close'`. Nội dung mặc định và vùng `[dialogFooter]`. `requestDismiss(reason)` dùng cho nút Hủy do consumer chiếu vào. |
| `app-table-frame` | `TableFrame` · `ui/table-frame/table-frame` | `label`, `busy?`, `overflow: 'scroll' \| 'none'` | Chiếu trực tiếp `<table>` có ngữ nghĩa. Mặc định vùng cuộn có tên và nhận focus bàn phím. |
| `app-pagination` | `Pagination` · `ui/pagination/pagination` | `page`, `totalPages`, `indexBase: 0 \| 1` (mặc định 1), `pageSize?`, `pageSizeOptions?`, `rangeLabel?`, `busy?`, `disabled?` | `pageChange: number`, `pageSizeChange: number`. |
| `app-page-state` | `PageState` · `ui/page-state/page-state` | `kind: 'loading' \| 'empty' \| 'error'`, `title`, `description?`, `actionLabel?` | `actionRequested: void` cho nút hành động. Chiếu CTA vào `[pageStateAction]`. |

## Chuyển từng route sang AppShell

Home là ví dụ đang chạy. Khi chuyển một route khác, import `AppShell` vào component route và bọc nội dung hiện có. Xóa template và CSS của Header/Footer toàn cục cũ trong cùng thay đổi để mỗi route có đúng một cặp Header/Footer. Giữ `<main>`, tiêu đề, breadcrumb và nút quay lại theo nghiệp vụ. `App` tiếp tục sở hữu `RouterOutlet` và xử lý focus khi path thay đổi.

```ts
import { Component } from '@angular/core';
import { AppShell } from '../../../shared/layout/app-shell/app-shell';

@Component({
  imports: [AppShell],
  template: `
    <app-shell logoutTarget="/login">
      <main><h1>Quản lý tin tuyển dụng</h1></main>
    </app-shell>
  `,
})
export class RecruiterPage {}
```

Route bảo vệ dùng `logoutTarget="/login"` để guard rời trang được chạy trước khi xóa phiên. Home dùng `logoutTarget="/"`. Route công khai có thể để `null` để giữ trang đang mở sau khi đăng xuất. Giữ các kiểm tra Auth, role và `canDeactivate` hiện có. Đăng ký route mới trong cấu hình được phép của nhóm trước khi thêm liên kết menu.

## Form Field, Card và Page State

```ts
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormField } from '../../../shared/ui/form-field/form-field';

// Trong class của màn hình. Thêm ReactiveFormsModule và FormField vào imports.
readonly title = new FormControl('', { nonNullable: true, validators: [Validators.required] });
```

```html
<app-form-field #field="recruitlyField"
  controlId="job-title" label="Tên công việc" hint="Tên hiển thị công khai"
  [required]="true" [error]="title.touched && title.invalid ? 'Hãy nhập tên công việc' : null">
  <input id="job-title" [formControl]="title" required
    [attr.aria-describedby]="field.describedBy()" [attr.aria-invalid]="field.invalid()" />
</app-form-field>

<app-ui-card heading="Tin đang tuyển">
  <p>{{ job.title }}</p>
  <div cardActions><a [routerLink]="['/jobs', job.jobId]" recruitlyButton="secondary">Xem chi tiết</a></div>
</app-ui-card>

<app-page-state kind="error" title="Không thể tải việc làm"
  description="Kiểm tra kết nối và thử lại." actionLabel="Thử lại" (actionRequested)="loadJobs()" />

<app-page-state kind="empty" title="Chưa có việc làm đã lưu">
  <a pageStateAction routerLink="/jobs/search" recruitlyButton="primary">Tìm việc</a>
</app-page-state>
```

Dùng ID duy nhất và trùng với ID native của control. Áp dụng binding tương tự cho `select` và `textarea`. `required` trên Field hiển thị dấu chỉ báo. Consumer gắn `required` hoặc `aria-required` vào control theo form. Consumer vẫn quyết định thông điệp lỗi và thời điểm hiện lỗi. Có thể ghép `describedBy()` với ID trợ giúp riêng. Nội dung trong `[cardActions]` nên tự cho phép wrap nếu chứa nhiều nút. Bỏ `heading` nếu consumer cần tự chọn cấp heading.

Giữ Page State được mount khi chuyển giữa loading và error nếu muốn cập nhật cùng live region. Dùng `actionLabel` cho xử lý bằng nút, hoặc chiếu liên kết nếu CTA đi sang trang khác.

## Table Frame và Pagination

```html
<app-table-frame label="Danh sách ứng viên" [busy]="loading()">
  <table>
    <caption>Ứng viên theo tin tuyển dụng</caption>
    <thead><tr><th scope="col">Ứng viên</th><th scope="col">Thao tác</th></tr></thead>
    <tbody>
      @for (item of items(); track item.id) {
        <tr><td>{{ item.name }}</td><td><button type="button" (click)="open(item)">Xem</button></td></tr>
      }
    </tbody>
  </table>
</app-table-frame>

<!-- Search Jobs dùng index 0. Ví dụ trang đầu page() === 0. -->
<app-pagination [indexBase]="0" [page]="page()" [totalPages]="totalPages()"
  [busy]="loading()" (pageChange)="goToPage($event)" />

<!-- Recruiter Jobs/Applications dùng index 1. Ví dụ trang đầu currentPage() === 1. -->
<app-pagination [indexBase]="1" [page]="currentPage()" [totalPages]="totalPages()"
  [pageSize]="pageSize()" [pageSizeOptions]="[5, 10, 20, 50]"
  [busy]="loading()" (pageChange)="goToPage($event)" (pageSizeChange)="changePageSize($event)" />
```

```ts
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { TableFrame } from '../../../shared/ui/table-frame/table-frame';
// Thêm hai class vào imports. Giữ goToPage và changePageSize của màn hình.
```

Cột, scope, caption, filter, dữ liệu, link và thao tác dòng vẫn do màn hình cung cấp. Dùng `overflow="none"` khi bảng chắc chắn vừa khung. Với bảng dài, để khung cuộn mặc định và đặt `min-inline-size: 0` cho grid/flex item chứa khung nếu layout cha cần. Đặt `scope` cho header và dùng caption phù hợp.

Pagination emits chỉ số theo hệ của consumer. Chuỗi hiển thị luôn bắt đầu từ 1. Giữ component được mount khi tải và đổi `busy`, kể cả khi danh sách đang hiển thị loading. Các nút giữ focus với `aria-disabled` và chặn hành động khi không hợp lệ. Giữ page size hiện tại trong danh sách option và giữ logic URL, bắt đầu lại từ trang đầu, hủy request cũ và chỉnh trang sau thao tác xóa/đóng tin ở màn nghiệp vụ.

## Dialog cho Apply và Close Job

Mỗi dialog có `dialogId` duy nhất. Component dùng `<dialog>` native và giữ focus bên trong khi modal mở. Mặc định Escape gửi yêu cầu hủy và busy chặn dismiss. Consumer quyết định đóng sau khi nhận event. Nếu nút mở mất khỏi DOM, focus chuyển tới `restoreFocusTo` nếu phần tử còn dùng được, rồi mới về tiêu đề hoặc `main`. Đặt một nút hoặc heading ổn định làm fallback khi xóa dòng. Dùng button `type="button"` cho Hủy và tránh `form method="dialog"`, vì trạng thái mở/đóng do Angular quản lý.

```ts
import { UiDialog } from '../../../shared/ui/dialog/ui-dialog';
import { RecruitlyButton } from '../../../shared/ui/recruitly-button';
// Thêm vào imports. Giữ submitApplication(), confirmClose() và trạng thái pending hiện có.
```

```html
<app-ui-dialog #apply dialogId="apply-job" title="Xác nhận ứng tuyển"
  [open]="applyOpen()" [busy]="applying()" [initialFocus]="cancelApply"
  (dismissRequested)="applyOpen.set(false)">
  <!-- Danh sách CV, lỗi và form hiện có -->
  <div dialogFooter>
    <button #cancelApply type="button" recruitlyButton="secondary" [disabled]="applying()"
      (click)="apply.requestDismiss('cancel')">Hủy</button>
    <button type="button" recruitlyButton="primary" [disabled]="applying() || !selectedCvId()"
      (click)="submitApplication()">Ứng tuyển</button>
  </div>
</app-ui-dialog>

<h1 #listHeading tabindex="-1">Quản lý tin tuyển dụng</h1>
<app-ui-dialog #close dialogId="close-job" title="Đóng tin tuyển dụng"
  [open]="closeOpen()" [busy]="closing()" [initialFocus]="cancelClose"
  [restoreFocusTo]="listHeading" (dismissRequested)="closeOpen.set(false)">
  <p>{{ selectedJob()?.title }}</p>
  <div dialogFooter>
    <button #cancelClose type="button" recruitlyButton="secondary" [disabled]="closing()"
      (click)="close.requestDismiss('cancel')">Hủy</button>
    <button type="button" recruitlyButton="danger" [disabled]="closing()"
      (click)="confirmClose()">Xác nhận đóng</button>
  </div>
</app-ui-dialog>
```

Apply giữ kiểm tra CV, trường hợp đã ứng tuyển và kết quả gửi. Close Job giữ điều kiện đóng, xử lý lỗi và cập nhật danh sách. Chỉ bật `allowDismissWhileBusy` nếu nghiệp vụ cho phép rời dialog khi tác vụ đang chạy. Khi tích hợp Apply, gỡ listener Escape cũ của dialog trong cùng thay đổi để mỗi lần nhấn chỉ phát một yêu cầu.

## Phân quyền chỉnh file

| Người | Phạm vi |
|---|---|
| **Quốc** | `src/app/shared/`, `src/styles/`, `src/app/app.*` khi cần cho shell, `docs/SHARED_UI_GUIDE.md`. Phụ trách contract, token, tiêu chí accessibility và test dùng chung. |
| **Thiện** | Search Jobs, Job Detail, Apply Job, các màn Candidate và Candidate Applications trong `src/app/features/`. Nối component vào handler nghiệp vụ hiện có. |
| **Sáng** | Recruiter Jobs, Create/Edit Job, Close Job Dialog, Recruiter Applications và chi tiết trong `src/app/features/jobs/`. Nối component vào form, bảng và handler nghiệp vụ hiện có. |

Mỗi nhóm kiểm tra lại đường dẫn quay về, loading/empty/error, phím Tab và Escape ở 320, 390, 768, 1024 và 1440 px khi chuyển route. Các ví dụ minh họa cách nối component, còn tên handler và dữ liệu phải theo màn hình thực tế.
