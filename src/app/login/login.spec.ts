import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgForm } from '@angular/forms';
import { provideRouter, Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Observable, of, throwError } from 'rxjs';
import { ApiError } from '../models/api-error';
import { Nurse } from '../models/nurse';
import { LoginCredentials } from '../models/nurse-requests';
import { NurseService } from '../services/nurse-service';
import { Login } from './login';

/** Fake NurseService: each test decides what login() returns. */
class FakeNurseService {
  lastCredentials: LoginCredentials | null = null;
  result: Observable<Nurse> = of({} as Nurse);

  login(credentials: LoginCredentials): Observable<Nurse> {
    this.lastCredentials = credentials;
    return this.result;
  }
}

describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;
  let service: FakeNurseService;

  /** Minimal NgForm with the validity the test needs. */
  const fakeForm = (invalid: boolean) => {
    const markAllAsTouched = vi.fn();
    return { form: { invalid, control: { markAllAsTouched } } as unknown as NgForm, markAllAsTouched };
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    service = new FakeNurseService();

    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideTranslateService(),
        provideRouter([]),
        { provide: NurseService, useValue: service },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => vi.useRealTimers());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('does not call the service when the form is invalid', () => {
    const { form, markAllAsTouched } = fakeForm(true);
    component.submit(form);

    expect(markAllAsTouched).toHaveBeenCalled();
    expect(service.lastCredentials).toBeNull();
    expect(component.status()).toBe('idle');
  });

  it('logs in through NurseService (trimming the user) and goes to Home', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.user = ' lferrer ';
    component.password = 'Password123';

    component.submit(fakeForm(false).form);

    expect(service.lastCredentials).toEqual({ user: 'lferrer', password: 'Password123' });
    expect(component.status()).toBe('success');

    vi.runAllTimers();
    expect(navigate).toHaveBeenCalledWith(['/']);
  });

  it('shows the credentials error on 401', () => {
    service.result = throwError(() => new ApiError(401, 'Usuario o contraseña incorrectos'));
    component.user = 'lferrer';
    component.password = 'wrongpassword';

    component.submit(fakeForm(false).form);

    expect(component.status()).toBe('invalid-credentials');
  });

  it('shows the server error on other failures', () => {
    service.result = throwError(() => new ApiError(0, 'No connection'));
    component.user = 'lferrer';
    component.password = 'Password123';

    component.submit(fakeForm(false).form);

    expect(component.status()).toBe('server-error');
  });

  it('clears the error message when the user types again', () => {
    service.result = throwError(() => new ApiError(401, 'Usuario o contraseña incorrectos'));
    component.user = 'lferrer';
    component.password = 'wrongpassword';
    component.submit(fakeForm(false).form);

    component.resetFeedback();

    expect(component.status()).toBe('idle');
  });

  it('toggles password visibility', () => {
    expect(component.passwordType()).toBe('password');

    component.togglePassword();
    expect(component.passwordType()).toBe('text');

    component.togglePassword();
    expect(component.passwordType()).toBe('password');
  });
});