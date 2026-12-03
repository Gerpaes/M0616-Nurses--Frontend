import { Routes } from '@angular/router';
import { Home } from './home/home';
import { Login } from './login/login';
import { Register } from './register/register';
import { Search } from './search/search';
// TEMPORARY – DEV ONLY (#17): remove this import and its route before the final delivery.
import { NurseServiceDemo } from './dev/nurse-service-demo/nurse-service-demo';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'login', component: Login },
  { path: 'register', component: Register },
  { path: 'search', component: Search },
  // TEMPORARY – DEV ONLY (#17): manual test page for NurseService.
  { path: 'dev/nurse-service', component: NurseServiceDemo },
  { path: '**', redirectTo: '' },
];
