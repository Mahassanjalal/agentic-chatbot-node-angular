import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
})
export class DashboardComponent implements OnInit {
  user: any = null;

  features = [
    {
      icon: '💬',
      title: 'AI Chat Assistant',
      description: 'Get instant answers about organization policies, rules, and regulations.',
      action: 'Start Chat',
      route: '/chat',
    },
    {
      icon: '📅',
      title: 'Book Appointment',
      description: 'Schedule appointments with relevant departments through the chatbot.',
      action: 'Book Now',
      route: '/chat',
    },
    {
      icon: '🎫',
      title: 'Issue Tracking',
      description: 'Create and track support tickets for your issues and problems.',
      action: 'Create Ticket',
      route: '/chat',
    },
    {
      icon: '🧠',
      title: 'Smart Memory',
      description: 'The AI remembers your context and preferences for personalized assistance.',
      action: 'Learn More',
      route: '/chat',
    },
  ];

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.authService.currentUser$.subscribe((user) => {
      this.user = user;
    });
  }

  navigateTo(route: string): void {
    this.router.navigate([route]);
  }

  startChat(): void {
    this.router.navigate(['/chat']);
  }
}
