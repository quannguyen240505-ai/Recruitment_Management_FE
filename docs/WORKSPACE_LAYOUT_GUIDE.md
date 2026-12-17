# WorkspaceLayout · Hướng dẫn tích hợp

## API Angular

Import `WorkspaceLayout` từ `src/app/shared/layout/workspace-layout/workspace-layout`. Dùng selector `app-workspace-layout` và truyền `pageTitle` dạng string cho breadcrumb. Nội dung mặc định được chiếu trong `main`. Slot tùy chọn `[workspaceTopbarActions]` dành cho thao tác ngắn ở topbar. Giữ các thao tác rộng trong nội dung trang để phù hợp màn hình nhỏ.

```ts
import { WorkspaceLayout } from '../../shared/layout/workspace-layout/workspace-layout';

// Thêm WorkspaceLayout vào imports của standalone component.
```

```html
<app-workspace-layout pageTitle="Tổng quan">
  <a workspaceTopbarActions routerLink="/">Trang chủ</a>
  <section aria-labelledby="overview-title">
    <h1 id="overview-title">Tổng quan</h1>
  </section>
</app-workspace-layout>
```

## Điều hướng và phiên

- Sidebar dùng `createWorkspaceNavigationModel` xây trên model của Shared Header. Model kiểm tra route đã đăng ký, đọc role từ Auth và phân biệt link đúng URL với nhóm đang active. Query hoặc fragment được bỏ qua khi xác định route. Cấu hình route con khai báo bằng children được nhận diện theo đường dẫn đầy đủ. Với route lazy chưa nạp, giữ các đích sidebar công khai trong cấu hình mà layout có thể đọc và xác minh chúng khi migrate.
- Candidate có Tổng quan, Hồ sơ, CV, Tìm việc, Việc đã lưu và Đơn ứng tuyển. Recruiter có Tổng quan, Quản lý tin, Tạo tin và Tìm việc. Tuyến ứng viên cần ID tin nên Dashboard mở theo từng hàng dữ liệu. Sidebar có thể hiện tuyến này khi route hiện tại đã có ID tin phù hợp.
- Brand và mục Trang chủ dẫn về `/`. Tài khoản có Đổi mật khẩu và Đăng xuất khi đăng nhập. Logout chặn thao tác lặp, chờ điều hướng tới Login thành công rồi gọi Auth.logout. Khi guard từ chối rời trang, phiên tiếp tục hoạt động.
- App Router vẫn là lớp kiểm soát quyền. Sidebar chỉ quyết định link hiển thị.

## Drawer mobile

Dưới 1024px, Menu mở dialog native. Nút Đóng là focus ban đầu. Tab và Shift+Tab quay vòng bên trong, nền phía sau ở trạng thái inert. Escape và nút Đóng đưa focus về nút Menu. Khi chuyển route, focus trang mới do App root xử lý. Chuyển viewport sang desktop khi drawer đang mở sẽ đóng drawer và đưa focus tới nội dung. Layout không thêm animation. Icon sidebar là SVG trang trí và dùng tên hiển thị của link làm accessible name.

## Migrate từ AppShell

1. Đổi import và selector AppShell trên trang định migrate. Truyền pageTitle cho breadcrumb.
2. Gỡ Header/Footer cũ do trang tự dựng. Giữ một landmark main do WorkspaceLayout tạo, thay main cũ bằng section hoặc div.
3. Giữ Auth Guard, Role Guard, API, dữ liệu form và logic nghiệp vụ của trang. Test canDeactivate với logout nếu có thay đổi chưa lưu.
4. Xác minh role, active state, mobile drawer, điều hướng bằng bàn phím, kích thước màn hình và nút trở về Home.
5. Phase 04 chỉ kích hoạt tại Dashboard. Home/Auth tiếp tục dùng bố cục đã chốt. App root chuyển focus tới heading khi path đổi và giữ focus khi chỉ đổi query hoặc fragment.

Phần dùng chung gồm WorkspaceLayout mới và hàm tạo navigation model Workspace. Bản Home checkpoint cũng có hai test cho footer mặc định và projection của AppShell.
