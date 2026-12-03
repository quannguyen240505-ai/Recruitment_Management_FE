import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-close-job-dialog',
  standalone: true,
  templateUrl: './close-job-dialog.html',
  styleUrl: './close-job-dialog.css'
})
export class CloseJobDialog {
  readonly jobTitle = input.required<string>();
  readonly closing = input(false);
  readonly closeError = input('');
  readonly cancelRequested = output<void>();
  readonly confirmRequested = output<void>();
}
