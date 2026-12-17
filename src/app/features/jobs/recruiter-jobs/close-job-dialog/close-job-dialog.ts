
import { Component, input, output } from '@angular/core';
import { UiDialog } from '../../../../shared/ui/dialog/ui-dialog';
import { RecruitlyButton } from '../../../../shared/ui/recruitly-button';

@Component({
  selector: 'app-close-job-dialog',
  standalone: true,
  imports: [UiDialog, RecruitlyButton],
  templateUrl: './close-job-dialog.html',
  styleUrl: './close-job-dialog.css'
})
export class CloseJobDialog {
  readonly jobTitle = input.required<string>();
  readonly closing = input(false);
  readonly closeError = input('');
  readonly restoreFocusTo = input<HTMLElement>();

  readonly cancelRequested = output<void>();
  readonly confirmRequested = output<void>();
}
