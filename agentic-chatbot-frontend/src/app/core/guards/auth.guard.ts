import { Injectable } from '@angular/core';
import { CanActivate, Router, ActivatedRouteSnapshot } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Injectable({
  providedIn: 'root',
})
export class AuthGuard implements CanActivate {
  constructor(private authService: AuthService, private router: Router) {}

  canActivate(route: ActivatedRouteSnapshot): boolean {
    if (this.authService.isAuthenticated) {
      const requiredRoles = route.data['roles'] as string[];
      if (requiredRoles && requiredRoles.length > 0) {
        const userRole = this.authService.currentUser?.role;
        if (!userRole || !requiredRoles.includes(userRole)) {
          this.router.navigate(['/chat']);
          return false;
        }
      }
      return true;
    }

    this.router.navigate(['/auth/login']);
    return false;
  }
}
