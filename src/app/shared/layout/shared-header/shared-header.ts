import { Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { NavigationModel } from '../../navigation/navigation';
import { RecruitlyButton } from '../../ui/recruitly-button';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-shared-header',
  imports: [RouterLink, RecruitlyButton],
  templateUrl: './shared-header.html',
  styleUrl: './shared-header.css',
  host: {
    '(keydown.escape)': 'closeOnEscape($event)',
    '(focusout)': 'onFocusOut($event)',
  },
})
export class SharedHeader {
  readonly model = input.required<NavigationModel>();
  readonly logoutPending = input(false);
  readonly logoutRequested = output<void>();
  protected readonly menuOpen = signal(false);
  protected readonly accountOpen = signal(false);
  private readonly menuButton = viewChild.required<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly brand = viewChild.required<ElementRef<HTMLAnchorElement>>('brand');
  private readonly accountButton = viewChild<ElementRef<HTMLButtonElement>>('accountButton');
  private readonly header = inject<ElementRef<HTMLElement>>(ElementRef);

  protected toggleMenu(): void {
    this.menuOpen.update(open => !open);
    if (!this.menuOpen()) this.accountOpen.set(false);
  }

  protected onFocusOut(event: FocusEvent): void {
    if (event.relatedTarget && !this.header.nativeElement.contains(event.relatedTarget as Node)) {
      this.closeMenus();
    }
  }

  closeMenus(): void {
    this.accountOpen.set(false);
    this.menuOpen.set(false);
  }

  focusBrand(): void {
    this.brand().nativeElement.focus();
  }

  protected closeOnEscape(event: Event): void {
    if (this.accountOpen()) {
      this.accountOpen.set(false);
      this.accountButton()?.nativeElement.focus();
    } else if (this.menuOpen()) {
      this.menuOpen.set(false);
      this.menuButton().nativeElement.focus();
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }
}
