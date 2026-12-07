import { Component, computed, input, output } from '@angular/core';
import { RecruitlyButton } from '../recruitly-button';

@Component({
  selector: 'app-pagination',
  imports: [RecruitlyButton],
  templateUrl: './pagination.html',
  styleUrl: './pagination.css',
})
export class Pagination {
  readonly page = input.required<number>();
  readonly totalPages = input.required<number>();
  readonly indexBase = input<0 | 1>(1);
  readonly pageSize = input<number>();
  readonly pageSizeOptions = input<readonly number[]>([]);
  readonly rangeLabel = input<string>();
  readonly busy = input(false);
  readonly disabled = input(false);
  readonly pageChange = output<number>();
  readonly pageSizeChange = output<number>();

  protected readonly blocked = computed(() => this.busy() || this.disabled());
  protected readonly pageCount = computed(() => Number.isSafeInteger(this.totalPages())
    ? Math.max(0, this.totalPages()) : 0);
  protected readonly visiblePage = computed(() => this.pageCount() === 0 ? 0
    : Math.min(this.pageCount(), Math.max(1, this.page() - this.indexBase() + 1)));
  protected readonly sizeOptions = computed(() => [...new Set(this.pageSizeOptions())]
    .filter(size => Number.isSafeInteger(size) && size > 0));

  protected canGo(to: number): boolean {
    const first = this.indexBase();
    return !this.blocked() && Number.isSafeInteger(to) && to !== this.page()
      && to >= first && to - first < this.pageCount();
  }

  protected goTo(to: number): void {
    if (this.canGo(to)) this.pageChange.emit(to);
  }

  protected changeSize(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const size = Number(select.value);
    if (!this.blocked() && this.sizeOptions().includes(size) && size !== this.pageSize()) {
      this.pageSizeChange.emit(size);
    }
    select.value = String(this.pageSize());
  }
}
