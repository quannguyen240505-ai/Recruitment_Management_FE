import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-shared-footer',
  imports: [RouterLink],
  template: `
    <footer>
      <div class="footer-inner">
        <div><strong>Recruitly</strong><p>Nền tảng kết nối ứng viên và nhà tuyển dụng.</p></div>
        <nav aria-label="Điều hướng cuối trang">
          <a routerLink="/">Trang chủ</a><a routerLink="/jobs/search">Tìm việc</a>
        </nav>
        <small>© Recruitly</small>
      </div>
    </footer>
  `,
  styleUrl: './shared-footer.css',
})
export class SharedFooter {}
