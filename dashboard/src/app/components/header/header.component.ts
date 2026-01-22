import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule],
  template: `
    <header class="header">
      <div class="header-left">
        <h1 class="page-title">{{ getPageTitle() }}</h1>
      </div>

      <div class="header-right">
        <div class="status-indicator" [class.healthy]="systemHealth() === 'healthy'"
             [class.degraded]="systemHealth() === 'degraded'"
             [class.unhealthy]="systemHealth() === 'unhealthy'">
          <span class="status-dot"></span>
          <span class="status-text">System {{ systemHealth() }}</span>
        </div>

        <div class="datetime">
          <span class="time">{{ currentTime() }}</span>
          <span class="date">{{ currentDate() }}</span>
        </div>
      </div>
    </header>
  `,
  styles: [`
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: var(--spacing-md) var(--spacing-xl);
      background: var(--bg-secondary);
      border-bottom: 1px solid var(--border-color);
    }

    .page-title {
      font-size: 1.5rem;
      font-weight: 600;
      color: var(--text-primary);
    }

    .header-right {
      display: flex;
      align-items: center;
      gap: var(--spacing-xl);
    }

    .status-indicator {
      display: flex;
      align-items: center;
      gap: var(--spacing-sm);
      padding: var(--spacing-sm) var(--spacing-md);
      background: var(--bg-tertiary);
      border-radius: var(--radius-full);
      border: 1px solid var(--border-color);
    }

    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--text-muted);
    }

    .status-indicator.healthy .status-dot {
      background: var(--accent-success);
      box-shadow: 0 0 10px var(--accent-success);
    }

    .status-indicator.degraded .status-dot {
      background: var(--accent-warning);
      box-shadow: 0 0 10px var(--accent-warning);
    }

    .status-indicator.unhealthy .status-dot {
      background: var(--accent-error);
      box-shadow: 0 0 10px var(--accent-error);
    }

    .status-text {
      font-size: 0.75rem;
      font-weight: 500;
      color: var(--text-secondary);
      text-transform: capitalize;
    }

    .datetime {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
    }

    .time {
      font-family: var(--font-mono);
      font-size: 1rem;
      font-weight: 600;
      color: var(--accent-primary);
    }

    .date {
      font-size: 0.75rem;
      color: var(--text-muted);
    }
  `],
})
export class HeaderComponent implements OnInit {
  private api = inject(ApiService);

  systemHealth = signal<string>('healthy');
  currentTime = signal<string>('');
  currentDate = signal<string>('');

  ngOnInit() {
    this.updateDateTime();
    setInterval(() => this.updateDateTime(), 1000);
    this.checkHealth();
    setInterval(() => this.checkHealth(), 30000);
  }

  private updateDateTime() {
    const now = new Date();
    this.currentTime.set(
      now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }),
    );
    this.currentDate.set(
      now.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
    );
  }

  private checkHealth() {
    this.api.getHealth().subscribe({
      next: (response) => {
        this.systemHealth.set(response.status || 'healthy');
      },
      error: () => {
        this.systemHealth.set('unhealthy');
      },
    });
  }

  getPageTitle(): string {
    const path = window.location.pathname.split('/').pop() || 'dashboard';
    return path.charAt(0).toUpperCase() + path.slice(1);
  }
}
