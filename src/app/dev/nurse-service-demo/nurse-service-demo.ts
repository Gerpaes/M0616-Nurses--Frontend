// =============================================================================
// TEMPORARY – DEV ONLY (#17). Manual test page for NurseService at /dev/nurse-service.
// Delete this folder and its route in app.routes.ts before the final delivery.
// Texts are intentionally not translated.
// =============================================================================
import { JsonPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { ApiError } from '../../models/api-error';
import { Shift } from '../../models/nurse';
import { NurseService } from '../../services/nurse-service';

type FieldErrorRow = { field: string; messages: string[] };

@Component({
  selector: 'app-nurse-service-demo',
  imports: [FormsModule, JsonPipe],
  templateUrl: './nurse-service-demo.html',
  styleUrl: './nurse-service-demo.css',
})
export class NurseServiceDemo {
  readonly nurseService = inject(NurseService);

  readonly shifts: ('' | Shift)[] = ['', 'morning', 'afternoon', 'night'];

  searchName = 'mar';
  searchShift: '' | Shift = '';

  lastCall = signal('');
  loading = signal(false);
  result = signal<unknown>(null);
  error = signal<ApiError | null>(null);
  fieldErrorRows = signal<FieldErrorRow[]>([]);

  loginOk(): void {
    this.run(
      'login (lferrer / Password123)',
      this.nurseService.login({ user: 'lferrer', password: 'Password123' }),
    );
  }

  loginWrong(): void {
    this.run(
      'login (lferrer / wrong)',
      this.nurseService.login({ user: 'lferrer', password: 'wrong-pass' }),
    );
  }

  loginEmpty(): void {
    this.run('login (empty)', this.nurseService.login({ user: '', password: '' }));
  }

  logout(): void {
    // Synchronous: no subscribe, no loading state.
    this.nurseService.logout();
    this.showLocalMessage('logout()', 'Session closed (synchronous, no Observable)');
  }

  devLogin(): void {
    this.nurseService.devLoginAs('aperez');
    this.lastCall.set('devLoginAs("aperez")');
    this.result.set('Logged in instantly as aperez');
    this.error.set(null);
    this.fieldErrorRows.set([]);
  }

  registerValid(): void {
    const n = Date.now() % 100000;
    this.run(
      'register (valid)',
      this.nurseService.register({
        internalId: `NUR-T${n}`,
        firstName: 'Laura',
        lastName: 'Demo Prueba',
        licenseNumber: `08-99-${n}`,
        username: `ldemo${n}`,
        email: `laura.demo${n}@nurses.example`,
        shift: 'night',
        password: 'Password123',
      }),
    );
  }

  registerDuplicate(): void {
    this.run(
      'register (duplicate of lferrer)',
      this.nurseService.register({
        internalId: 'NUR-0001',
        firstName: 'Lucía',
        lastName: 'Copia',
        licenseNumber: '08-28-41237',
        username: 'lferrer',
        email: 'lucia.ferrer@nurses.example',
        shift: 'morning',
        password: 'Password123',
      }),
    );
  }

  registerInvalid(): void {
    this.run(
      'register (invalid fields)',
      this.nurseService.register({
        internalId: '',
        firstName: 'R2D2',
        lastName: 'Robot',
        licenseNumber: '08-00-00000',
        username: 'robot',
        email: 'not-an-email',
        shift: 'evening' as Shift,
        password: 'short',
      }),
    );
  }

  getAll(): void {
    this.run('getAll', this.nurseService.getAll());
  }

  search(): void {
    this.run(
      `search (name: "${this.searchName}", shift: "${this.searchShift}")`,
      this.nurseService.search({ name: this.searchName, shift: this.searchShift || undefined }),
    );
  }

  getById(id: number): void {
    this.run(`getById(${id})`, this.nurseService.getById(id));
  }

  updateCurrent(): void {
    const current = this.nurseService.currentNurse();
    if (!current) {
      this.showLocalMessage('updateCurrent', 'Log in first');
      return;
    }
    const shift: Shift = current.shift === 'night' ? 'morning' : 'night';
    this.run(
      `update(${current.id}, { shift: "${shift}" })`,
      this.nurseService.update(current.id, { shift }),
    );
  }

  updateInvalid(): void {
    this.run(
      'update(2, { email: "bad", firstName: "" })',
      this.nurseService.update(2, { email: 'bad', firstName: '' }),
    );
  }

  deleteCurrent(): void {
    const current = this.nurseService.currentNurse();
    if (!current) {
      this.showLocalMessage('deleteCurrent', 'Log in first');
      return;
    }
    this.run(`delete(${current.id})`, this.nurseService.delete(current.id));
  }

  deleteMissing(): void {
    this.run('delete(999)', this.nurseService.delete(999));
  }

  private run(label: string, request: Observable<unknown>): void {
    this.lastCall.set(label);
    this.loading.set(true);
    this.result.set(null);
    this.error.set(null);
    this.fieldErrorRows.set([]);

    request.subscribe({
      next: (value) => {
        this.result.set(value === undefined ? 'OK (no body)' : value);
        this.loading.set(false);
      },
      error: (err: ApiError) => {
        this.error.set(err);
        this.fieldErrorRows.set(
          Object.entries(err.fieldErrors).map(([field, messages]) => ({ field, messages })),
        );
        this.loading.set(false);
      },
    });
  }

  private showLocalMessage(label: string, message: string): void {
    this.lastCall.set(label);
    this.result.set(message);
    this.error.set(null);
    this.fieldErrorRows.set([]);
  }
}
