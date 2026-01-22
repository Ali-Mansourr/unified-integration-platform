import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-providers',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="providers-page">
      <div class="page-header">
        <h2>Provider Management</h2>
        <button class="btn btn-primary" (click)="checkAllHealth()" [disabled]="checkingHealth()">
          @if (checkingHealth()) {
            <span class="spinner"></span>
          }
          Check All Health
        </button>
      </div>

      @if (loading()) {
        <div class="loading-state">
          <span class="spinner"></span>
          Loading providers...
        </div>
      } @else {
        <div class="providers-list">
          @for (provider of providers(); track provider.id) {
            <div class="provider-card">
              <div class="provider-header">
                <div class="provider-info">
                  <span class="provider-icon">{{ provider.type === 'POLLING' ? '🔄' : '📡' }}</span>
                  <div class="provider-details">
                    <h3>{{ provider.name }}</h3>
                    <span class="provider-code">{{ provider.code }}</span>
                  </div>
                </div>
                <div class="provider-badges">
                  <span class="badge info">{{ provider.type }}</span>
                  <span class="badge"
                        [class.success]="provider.status === 'ACTIVE'"
                        [class.warning]="provider.status === 'DEGRADED'"
                        [class.error]="provider.status === 'FAILED' || provider.status === 'INACTIVE'">
                    {{ provider.status }}
                  </span>
                </div>
              </div>

              <div class="provider-metrics">
                <div class="metric">
                  <span class="metric-label">Health Score</span>
                  <div class="health-bar">
                    <div class="health-fill"
                         [style.width.%]="provider.healthScore"
                         [class.healthy]="provider.healthScore >= 80"
                         [class.degraded]="provider.healthScore >= 50 && provider.healthScore < 80"
                         [class.unhealthy]="provider.healthScore < 50">
                    </div>
                  </div>
                  <span class="metric-value">{{ provider.healthScore | number:'1.0-0' }}%</span>
                </div>

                <div class="metric">
                  <span class="metric-label">Consecutive Failures</span>
                  <span class="metric-value" [class.error]="provider.consecutiveFailures > 0">
                    {{ provider.consecutiveFailures }}
                  </span>
                </div>

                <div class="metric">
                  <span class="metric-label">Last Success</span>
                  <span class="metric-value">{{ formatDate(provider.lastSuccessAt) }}</span>
                </div>
              </div>

              <div class="provider-actions">
                <button class="btn btn-secondary" (click)="checkHealth(provider.id)">
                  Check Health
                </button>
                <button class="btn btn-secondary" (click)="toggleStatus(provider)">
                  {{ provider.status === 'ACTIVE' ? 'Disable' : 'Enable' }}
                </button>
                <button class="btn btn-primary" (click)="triggerIngestion(provider.code)"
                        [disabled]="provider.type !== 'POLLING'">
                  Trigger Ingestion
                </button>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .providers-page {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-lg);
    }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .providers-list {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-lg);
    }

    .provider-card {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg);
      padding: var(--spacing-lg);
      transition: all var(--transition-normal);

      &:hover {
        border-color: var(--border-glow);
      }
    }

    .provider-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: var(--spacing-lg);
    }

    .provider-info {
      display: flex;
      gap: var(--spacing-md);
    }

    .provider-icon {
      font-size: 2rem;
    }

    .provider-details h3 {
      font-size: 1.125rem;
      margin-bottom: var(--spacing-xs);
    }

    .provider-code {
      font-family: var(--font-mono);
      font-size: 0.75rem;
      color: var(--text-muted);
    }

    .provider-badges {
      display: flex;
      gap: var(--spacing-sm);
    }

    .provider-metrics {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: var(--spacing-lg);
      padding: var(--spacing-md);
      background: var(--bg-tertiary);
      border-radius: var(--radius-md);
      margin-bottom: var(--spacing-lg);
    }

    .metric {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-xs);
    }

    .metric-label {
      font-size: 0.75rem;
      color: var(--text-muted);
      text-transform: uppercase;
    }

    .metric-value {
      font-family: var(--font-mono);
      font-size: 1rem;
      color: var(--text-primary);

      &.error {
        color: var(--accent-error);
      }
    }

    .health-bar {
      width: 100%;
      height: 6px;
      background: var(--bg-secondary);
      border-radius: var(--radius-full);
      overflow: hidden;
    }

    .health-fill {
      height: 100%;
      border-radius: var(--radius-full);
      transition: width var(--transition-normal);

      &.healthy { background: var(--accent-success); }
      &.degraded { background: var(--accent-warning); }
      &.unhealthy { background: var(--accent-error); }
    }

    .provider-actions {
      display: flex;
      gap: var(--spacing-sm);
    }
  `],
})
export class ProvidersComponent implements OnInit {
  private api = inject(ApiService);

  providers = signal<any[]>([]);
  loading = signal(true);
  checkingHealth = signal(false);

  ngOnInit() {
    this.loadProviders();
  }

  private loadProviders() {
    this.api.getProviders().subscribe({
      next: (response) => {
        this.providers.set(response.data || []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  checkHealth(id: string) {
    this.api.checkProviderHealth(id).subscribe({
      next: () => this.loadProviders(),
    });
  }

  checkAllHealth() {
    this.checkingHealth.set(true);
    this.api.checkAllProvidersHealth().subscribe({
      next: () => {
        this.loadProviders();
        this.checkingHealth.set(false);
      },
      error: () => this.checkingHealth.set(false),
    });
  }

  toggleStatus(provider: any) {
    const newStatus = provider.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    this.api.updateProviderStatus(provider.id, newStatus).subscribe({
      next: () => this.loadProviders(),
    });
  }

  triggerIngestion(providerCode: string) {
    this.api.triggerIngestion(providerCode).subscribe({
      next: () => alert('Ingestion triggered successfully'),
      error: (err) => alert('Failed to trigger ingestion: ' + err.message),
    });
  }

  formatDate(dateString: string | null): string {
    if (!dateString) return 'Never';
    const date = new Date(dateString);
    return date.toLocaleString();
  }
}
