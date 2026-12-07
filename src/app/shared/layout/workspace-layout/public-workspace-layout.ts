import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, afterRenderEffect, computed, inject, input } from '@angular/core';
import { Auth } from '../../../core/services/auth';
import { AppShell } from '../app-shell/app-shell';
import { WorkspaceLayout } from './workspace-layout';

@Component({
  selector: 'app-public-workspace-layout',
  imports: [AppShell, WorkspaceLayout, NgTemplateOutlet],
  template: `
    <ng-template #body><ng-content /></ng-template>
    @if (!publicView()) {
      <app-workspace-layout [pageTitle]="pageTitle()" [logoutTarget]="null" [contentOwnsSpacing]="true">
        <ng-container [ngTemplateOutlet]="body" />
      </app-workspace-layout>
    } @else {
      <app-shell><main><ng-container [ngTemplateOutlet]="body" /></main></app-shell>
    }
  `,
  styles: ':host { display: block; }',
})
export class PublicWorkspaceLayout {
  readonly pageTitle = input.required<string>();
  protected readonly auth = inject(Auth);
  readonly publicView = computed(() => !this.auth.isAuthenticated());
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private wasSignedIn = false;

  constructor() {
    afterRenderEffect({ write: () => {
      const signedIn = this.auth.isAuthenticated();
      if (!signedIn && this.wasSignedIn) {
        this.host.nativeElement.querySelector<HTMLElement>('app-shared-header .brand')?.focus();
      }
      this.wasSignedIn = signedIn;
    }});
  }
}
