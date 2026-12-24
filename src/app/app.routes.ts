import { Routes } from '@angular/router';
import { StorefrontComponent } from './components/storefront';

export const routes: Routes = [
  {
    path: '',
    component: StorefrontComponent,
    pathMatch: 'full',
  },
  {
    path: 'admin',
    loadComponent: () =>
      import('./components/admin-panel').then((m) => m.AdminPanelComponent),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
