import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';

interface DashboardMetrics {
  overview: {
    totalProviders: number;
    activeProviders: number;
    totalOrders: number;
    totalIngestionRuns: number;
    successRate: number;
  };
  ingestion: {
    last24Hours: {
      runs: number;
      recordsProcessed: number;
      failures: number;
    };
    byProvider: Array<{
      providerCode: string;
      providerName: string;
      runs: number;
      successRate: number;
      avgResponseTime: number | null;
    }>;
  };
  errors: {
    total: number;
    unresolved: number;
    byType: Record<string, number>;
    recent: Array<{
      id: string;
      type: string;
      message: string;
      providerCode: string;
      createdAt: string;
    }>;
  };
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dashboard">
      @if (loading()) {
        <div class="loading-state">
          <span class="spinner"></span>
          Loading metrics...
        </div>
      } @else if (metrics()) {
        <!-- Overview Cards -->
        <div class="metrics-grid">
          <div class="metric-card">
            <div class="metric-icon providers">🔌</div>
            <div class="metric-content">
              <span class="metric-value">{{ metrics()!.overview.activeProviders }}</span>
              <span class="metric-label">Active Providers</span>
            </div>
          </div>

          <div class="metric-card">
            <div class="metric-icon orders">📦</div>
            <div class="metric-content">
              <span class="metric-value">{{ metrics()!.overview.totalOrders | number }}</span>
              <span class="metric-label">Total Orders</span>
            </div>
          </div>

          <div class="metric-card">
            <div class="metric-icon ingestion">📥</div>
            <div class="metric-content">
              <span class="metric-value">{{ metrics()!.ingestion.last24Hours.runs }}</span>
              <span class="metric-label">Runs (24h)</span>
            </div>
          </div>

          <div class="metric-card">
            <div class="metric-icon success">✓</div>
            <div class="metric-content">
              <span class="metric-value">{{ metrics()!.overview.successRate | number:'1.1-1' }}%</span>
              <span class="metric-label">Success Rate</span>
            </div>
          </div>
        </div>

        <!-- Provider Status -->
        <div class="section">
          <h2 class="section-title">Provider Status</h2>
          <div class="providers-grid">
            @for (provider of metrics()!.ingestion.byProvider; track provider.providerCode) {
              <div class="provider-card">
                <div class="provider-header">
                  <span class="provider-name">{{ provider.providerName }}</span>
                  <span class="badge" [class.success]="provider.successRate >= 90"
                        [class.warning]="provider.successRate >= 50 && provider.successRate < 90"
                        [class.error]="provider.successRate < 50">
                    {{ provider.successRate }}%
                  </span>
                </div>
                <div class="provider-stats">
                  <div class="stat">
                    <span class="stat-value">{{ provider.runs }}</span>
                    <span class="stat-label">Runs</span>
                  </div>
                  <div class="stat">
                    <span class="stat-value">{{ provider.avgResponseTime || '-' }}</span>
                    <span class="stat-label">Avg ms</span>
                  </div>
                </div>
              </div>
            }
          </div>
        </div>

        <!-- Recent Errors -->
        <div class="section">
          <div class="section-header">
            <h2 class="section-title">Recent Errors</h2>
            <span class="badge error">{{ metrics()!.errors.unresolved }} unresolved</span>
          </div>

          @if (metrics()!.errors.recent.length > 0) {
            <div class="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Provider</th>
                    <th>Message</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  @for (error of metrics()!.errors.recent; track error.id) {
                    <tr>
                      <td><span class="badge error">{{ error.type }}</span></td>
                      <td>{{ error.providerCode }}</td>
                      <td class="error-message-cell">{{ error.message }}</td>
                      <td>{{ formatDate(error.createdAt) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="empty-state">
              <span class="empty-icon">✓</span>
              <p>No recent errors</p>
            </div>
          }
        </div>

        <!-- Activity Summary -->
        <div class="section">
          <h2 class="section-title">24h Activity Summary</h2>
          <div class="activity-stats">
            <div class="activity-stat">
              <span class="activity-value">{{ metrics()!.ingestion.last24Hours.recordsProcessed | number }}</span>
              <span class="activity-label">Records Processed</span>
            </div>
            <div class="activity-stat">
              <span class="activity-value success">{{ metrics()!.ingestion.last24Hours.runs - metrics()!.ingestion.last24Hours.failures }}</span>
              <span class="activity-label">Successful Runs</span>
            </div>
            <div class="activity-stat">
              <span class="activity-value error">{{ metrics()!.ingestion.last24Hours.failures }}</span>
              <span class="activity-label">Failed Runs</span>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .dashboard {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-xl);
    }

    .loading-state {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--spacing-md);
      padding: var(--spacing-xl);
      color: var(--text-secondary);
    }

    .metrics-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: var(--spacing-lg);
    }

    .metric-card {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg);
      padding: var(--spacing-lg);
      display: flex;
      align-items: center;
      gap: var(--spacing-md);
      transition: all var(--transition-normal);

      &:hover {
        border-color: var(--border-glow);
        box-shadow: var(--shadow-glow);
      }
    }

    .metric-icon {
      width: 50px;
      height: 50px;
      border-radius: var(--radius-md);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.5rem;

      &.providers { background: rgba(99, 102, 241, 0.15); }
      &.orders { background: rgba(0, 217, 255, 0.15); }
      &.ingestion { background: rgba(16, 185, 129, 0.15); }
      &.success { background: rgba(16, 185, 129, 0.15); }
    }

    .metric-content {
      display: flex;
      flex-direction: column;
    }

    .metric-value {
      font-size: 1.75rem;
      font-weight: 700;
      color: var(--text-primary);
      font-family: var(--font-mono);
    }

    .metric-label {
      font-size: 0.875rem;
      color: var(--text-muted);
    }

    .section {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg);
      padding: var(--spacing-lg);
    }

    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: var(--spacing-lg);
    }

    .section-title {
      font-size: 1rem;
      font-weight: 600;
      color: var(--text-primary);
      margin-bottom: var(--spacing-lg);
    }

    .section-header .section-title {
      margin-bottom: 0;
    }

    .providers-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: var(--spacing-md);
    }

    .provider-card {
      background: var(--bg-tertiary);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md);
      padding: var(--spacing-md);
    }

    .provider-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: var(--spacing-md);
    }

    .provider-name {
      font-weight: 500;
      color: var(--text-primary);
    }

    .provider-stats {
      display: flex;
      gap: var(--spacing-lg);
    }

    .stat {
      display: flex;
      flex-direction: column;
    }

    .stat-value {
      font-size: 1.25rem;
      font-weight: 600;
      color: var(--text-primary);
      font-family: var(--font-mono);
    }

    .stat-label {
      font-size: 0.75rem;
      color: var(--text-muted);
    }

    .error-message-cell {
      max-width: 300px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: var(--spacing-xl);
      color: var(--text-muted);
    }

    .empty-icon {
      font-size: 2rem;
      margin-bottom: var(--spacing-sm);
      color: var(--accent-success);
    }

    .activity-stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: var(--spacing-lg);
      text-align: center;
    }

    .activity-stat {
      padding: var(--spacing-md);
      background: var(--bg-tertiary);
      border-radius: var(--radius-md);
    }

    .activity-value {
      display: block;
      font-size: 2rem;
      font-weight: 700;
      font-family: var(--font-mono);
      color: var(--text-primary);

      &.success { color: var(--accent-success); }
      &.error { color: var(--accent-error); }
    }

    .activity-label {
      font-size: 0.875rem;
      color: var(--text-muted);
    }
  `],
})
export class DashboardComponent implements OnInit {
  private api = inject(ApiService);

  metrics = signal<DashboardMetrics | null>(null);
  loading = signal(true);

  ngOnInit() {
    this.loadMetrics();
    // Refresh every 30 seconds
    setInterval(() => this.loadMetrics(), 30000);
  }

  private loadMetrics() {
    this.api.getDashboardMetrics().subscribe({
      next: (response) => {
        this.metrics.set(response.data);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      },
    });
  }

  formatDate(dateString: string): string {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 60) {
      return `${diffMins}m ago`;
    }

    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) {
      return `${diffHours}h ago`;
    }

    return date.toLocaleDateString();
  }
}
