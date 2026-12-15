import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiError } from '../models/api-error';
import { NurseService } from '../services/nurse-service';

/** idle: nothing sent · loading: waiting for the service · the rest: result of the login. */
type LoginStatus = 'idle' | 'loading' | 'success' | 'invalid-credentials' | 'server-error';

/** A sample nurse of NurseService, so the screen can be tested. */
const DEMO_CREDENTIALS = { user: 'lferrer', password: 'Password123' } as const;
const MIN_USER_LENGTH = 3;
/** Same minimum as the backend (8 to 72 characters). */
const MIN_PASSWORD_LENGTH = 8;
/** Time the success message stays visible before going to Home. */
const REDIRECT_DELAY_MS = 1000;

@Component({
  selector: 'app-login',
  imports: [RouterLink, TranslatePipe, FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private readonly nurseService = inject(NurseService);
  private readonly router = inject(Router);

  readonly demoCredentials = DEMO_CREDENTIALS;
  readonly minUserLength = MIN_USER_LENGTH;
  readonly minPasswordLength = MIN_PASSWORD_LENGTH;

  /** Form fields. [(ngModel)] keeps them in sync with the inputs. */
  user = '';
  password = '';

  showPassword = signal(false);
  status = signal<LoginStatus>('idle');

  passwordType = computed(() => (this.showPassword() ? 'text' : 'password'));
  toggleLabel = computed(() =>
    this.showPassword() ? 'LOGIN.HIDE_PASSWORD' : 'LOGIN.SHOW_PASSWORD',
  );

  togglePassword(): void {
    this.showPassword.update((visible) => !visible);
  }

  /** When the user types again, the previous error message disappears. */
  resetFeedback(): void {
    if (this.status() === 'invalid-credentials' || this.status() === 'server-error') {
      this.status.set('idle');
    }
  }

  submit(form: NgForm): void {
    // Angular has already checked required and minlength. If something fails, show every error and stop.
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }

    this.status.set('loading');
    this.nurseService.login({ user: this.user.trim(), password: this.password }).subscribe({
      next: () => {
        // The service has saved the logged nurse in currentNurse.
        this.status.set('success');
        setTimeout(() => this.router.navigate(['/']), REDIRECT_DELAY_MS);
      },
      error: (error: ApiError) => {
        // 400 (empty fields) or 401 (wrong user or password) → credentials message.
        const wrongData = error.status === 400 || error.status === 401;
        this.status.set(wrongData ? 'invalid-credentials' : 'server-error');
      },
    });
  }
}