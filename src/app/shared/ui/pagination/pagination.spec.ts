import { TestBed } from '@angular/core/testing';
import { Pagination } from './pagination';

describe('Pagination', () => {
  function setup(page: number, indexBase: 0 | 1) {
    const fixture = TestBed.createComponent(Pagination);
    fixture.componentRef.setInput('page', page);
    fixture.componentRef.setInput('indexBase', indexBase);
    fixture.componentRef.setInput('totalPages', 3);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const [previous, next] = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
    const changes: number[] = [];
    fixture.componentInstance.pageChange.subscribe(value => changes.push(value));
    return { fixture, root, previous, next, changes };
  }

  it.each([0, 1] as const)('renders first page and emits %i-based indexes', indexBase => {
    const { root, previous, next, changes, fixture } = setup(indexBase, indexBase);
    expect(root.querySelector('[role=status]')?.textContent).toContain('Trang 1 / 3');
    previous.click();
    next.click();
    expect(changes).toEqual([indexBase + 1]);

    fixture.componentRef.setInput('page', indexBase + 2);
    fixture.detectChanges();
    next.click();
    expect(changes).toEqual([indexBase + 1]);
  });

  it('blocks loading, disabled and empty requests while keeping the focused control mounted', () => {
    const { root, next, changes, fixture } = setup(0, 0);
    next.focus();
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();
    expect(next.getAttribute('aria-disabled')).toBe('true');
    next.click();
    fixture.componentRef.setInput('busy', false);
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    next.click();
    fixture.componentRef.setInput('disabled', false);
    fixture.componentRef.setInput('totalPages', 0);
    fixture.detectChanges();
    next.click();
    expect(changes).toEqual([]);
    expect(root.querySelector('[role=status]')?.textContent).toContain('Không có trang kết quả');
    expect(document.activeElement).toBe(next);
  });

  it('emits a new valid page size and leaves the selected value controlled by the caller', () => {
    const { fixture, root } = setup(1, 1);
    fixture.componentRef.setInput('pageSize', 20);
    fixture.componentRef.setInput('pageSizeOptions', [10, 20, 50, 50, -1]);
    const sizes: number[] = [];
    fixture.componentInstance.pageSizeChange.subscribe(size => sizes.push(size));
    fixture.detectChanges();

    const select = root.querySelector('select')!;
    expect(select.value).toBe('20');
    expect(select.options).toHaveLength(3);
    select.dispatchEvent(new Event('change'));
    select.value = '50';
    select.dispatchEvent(new Event('change'));
    expect(sizes).toEqual([50]);
    expect(select.value).toBe('20');
    fixture.componentRef.setInput('pageSize', 50);
    fixture.detectChanges();
    expect(select.value).toBe('50');
  });
});
