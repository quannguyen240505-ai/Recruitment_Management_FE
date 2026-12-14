import { Component, computed, input } from '@angular/core';

const paths = {
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  profile: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  document: 'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6',
  search: 'M16 10.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z M15 15l5 5',
  bookmark: 'M6 4h12v17l-6-4-6 4z',
  applications: 'M8 5H5v16h14V5h-3 M8 3h8v4H8z M9 12h6 M9 16h6',
  jobs: 'M3 7h18v13H3z M8 7V4h8v3 M3 12h18 M10 12v2h4v-2',
  add: 'M12 5v14 M5 12h14',
  home: 'm3 11 9-8 9 8 M5 10v10h5v-6h4v6h5V10',
  lock: 'M6 10h12v11H6z M9 10V7a3 3 0 0 1 6 0v3',
  notification: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 20a2 2 0 0 0 4 0',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M22 21v-2a4 4 0 0 0-3-4 M16 3a4 4 0 0 1 0 8',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  arrow: 'M4 12h15 m-6-6 6 6-6 6',
} as const;

export type WorkspaceIconName = keyof typeof paths;

@Component({
  selector: 'app-workspace-icon',
  template: '<svg viewBox="0 0 24 24" focusable="false"><path [attr.d]="path()" /></svg>',
  host: { 'aria-hidden': 'true' },
  styles: `
    :host { display: inline-flex; flex: none; }
    svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.7;
      stroke-linecap: round; stroke-linejoin: round; }
  `,
})
export class WorkspaceIcon {
  readonly name = input.required<WorkspaceIconName>();
  protected readonly path = computed(() => paths[this.name()]);
}
