import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-errors',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="errors-page">
      <div class="page-header">
        <h2>Error Tracking</h2>
        <div class="filter-tabs">
          <button class="tab" [class.active]="filter() === 'all'" (click)="setFilter('all')">
            All
          </button>
          <button class="tab" [class.active]="filter() === 'unresolved'" (click)="setFilter('unresolved')">
            Unresolved
          </button>
        </div>
      </div>

      @if (loading()) {
        <div class="loading-state">
          <span class="spinner"></span>
          Loading errors...
        </div>
      } @else if (errors().length === 0) {
        <div class="empty-state card">
          <span class="empty-icon">✓</span>
          <h3>No Errors Found</h3>
          <p>All systems operating normally</p>
        </div>
      } @else {
        <div class="errors-list">
          @for (error of errors(); track error.id) {
            <div class="error-card" [class.resolved]="error.resolved">
              <div class="error-header">
                <div class="error-type">
                  <span class="badge error">{{ error.type }}</span>
                  <span class="error-time">{{ formatDate(error.createdAt) }}</span>
                </div>
                <span class="provider-badge">{{ error.ingestionRun?.provider?.code }}</span>
              </div>

              <div class="error-content">
                <p class="error-message">{{ error.message }}</p>
                @if (error.recordExternalId) {
                  <div class="error-context">
                    <span class="context-label">Record ID:</span>
                    <code>{{ error.recordExternalId }}</code>
                  </div>
                }
              </div>

              <div class="error-actions">
                @if (!error.resolved) {
                  <button class="btn btn-secondary btn-sm">Mark Resolved</button>
                  <button class="btn btn-primary btn-sm">View Details</button>
                } @else {
                  <span class="resolved-badge">
                    ✓ Resolved {{ formatDate(error.resolvedAt) }}
                  </span>
                }
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .errors-page {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-lg);
    }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .filter-tabs {
      display: flex;
      gap: var(--spacing-xs);
      background: var(--bg-tertiary);
      padding: var(--spacing-xs);
      border-radius: var(--radius-md);
    }

    .tab {
      padding: var(--spacing-sm) var(--spacing-md);
      background: transparent;
      border: none;
      border-radius: var(--radius-sm);
      color: var(--text-secondary);
      font-size: 0.875rem;
      cursor: pointer;
      transition: all var(--transition-fast);

      &.active {
        background: var(--bg-card);
        color: var(--text-primary);
      }
    }

    .empty-state {
      text-align: center;
      padding: var(--spacing-xl) * 2;
    }

    .empty-icon {
      font-size: 3rem;
      color: var(--accent-success);
    }

    .empty-state h3 {
      margin: var(--spacing-md) 0 var(--spacing-sm);
    }

    .errors-list {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-md);
    }

    .error-card {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-left: 3px solid var(--accent-error);
      border-radius: var(--radius-md);
      padding: var(--spacing-lg);

      &.resolved {
        border-left-color: var(--accent-success);
        opacity: 0.7;
      }
    }

    .error-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: var(--spacing-md);
    }

    .error-type {
      display: flex;
      align-items: center;
      gap: var(--spacing-md);
    }

    .error-time {
      font-size: 0.75rem;
      color: var(--text-muted);
    }

    .provider-badge {
      font-family: var(--font-mono);
      font-size: 0.75rem;
      padding: var(--spacing-xs) var(--spacing-sm);
      background: var(--bg-tertiary);
      border-radius: var(--radius-sm);
      color: var(--text-secondary);
    }

    .error-content {
      margin-bottom: var(--spacing-md);
    }

    .error-message {
      font-size: 0.875rem;
      color: var(--text-primary);
      margin-bottom: var(--spacing-sm);
    }

    .error-context {
      display: flex;
      align-items: center;
      gap: var(--spacing-sm);
      font-size: 0.75rem;
    }

    .context-label {
      color: var(--text-muted);
    }

    .error-context code {
      background: var(--bg-tertiary);
      padding: var(--spacing-xs);
      border-radius: var(--radius-sm);
    }

    .error-actions {
      display: flex;
      gap: var(--spacing-sm);
    }

    .btn-sm {
      padding: var(--spacing-xs) var(--spacing-sm);
      font-size: 0.75rem;
    }

    .resolved-badge {
      font-size: 0.75rem;
      color: var(--accent-success);
    }
  `],
})
export class ErrorsComponent implements OnInit {
  private api = inject(ApiService);

  errors = signal<any[]>([]);
  loading = signal(true);
  filter = signal<'all' | 'unresolved'>('unresolved');

  ngOnInit() {
    this.loadErrors();
  }

  private loadErrors() {
    // In a real app, this would call a dedicated errors endpoint
    this.api.getDashboardMetrics().subscribe({
      next: (response) => {
        const recentErrors = response.data?.errors?.recent || [];
        this.errors.set(
          this.filter() === 'unresolved'
            ? recentErrors.filter((e: any) => !e.resolved)
            : recentErrors,
        );
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  setFilter(filter: 'all' | 'unresolved') {
    this.filter.set(filter);
    this.loadErrors();
  }

  formatDate(dateString: string): string {
    if (!dateString) return '';
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return date.toLocaleDateString();
  }
}
