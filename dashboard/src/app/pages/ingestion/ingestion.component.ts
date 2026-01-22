import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-ingestion',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="ingestion-page">
      <div class="page-header">
        <h2>Ingestion Runs</h2>
        <div class="header-actions">
          <div class="polling-toggle">
            <span>Auto Polling:</span>
            <button class="toggle-btn" [class.active]="pollingEnabled()"
                    (click)="togglePolling()">
              {{ pollingEnabled() ? 'ON' : 'OFF' }}
            </button>
          </div>
        </div>
      </div>

      <!-- Queue Stats -->
      <div class="queue-stats">
        <div class="stat-card">
          <span class="stat-label">Waiting</span>
          <span class="stat-value">{{ queueStats()?.waiting || 0 }}</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">Active</span>
          <span class="stat-value active">{{ queueStats()?.active || 0 }}</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">Delayed</span>
          <span class="stat-value">{{ queueStats()?.delayed || 0 }}</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">Failed</span>
          <span class="stat-value error">{{ queueStats()?.failed || 0 }}</span>
        </div>
      </div>

      <!-- Runs Table -->
      @if (loading()) {
        <div class="loading-state">
          <span class="spinner"></span>
          Loading ingestion runs...
        </div>
      } @else {
        <div class="table-container">
          <table>
            <thead>
              <tr>
                <th>Provider</th>
                <th>Type</th>
                <th>Status</th>
                <th>Records</th>
                <th>Started</th>
                <th>Duration</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (run of runs(); track run.id) {
                <tr>
                  <td>{{ run.provider?.name || 'Unknown' }}</td>
                  <td><span class="type-badge">{{ run.type }}</span></td>
                  <td>
                    <span class="badge"
                          [class.success]="run.status === 'COMPLETED'"
                          [class.warning]="run.status === 'PARTIALLY_COMPLETED' || run.status === 'RETRYING'"
                          [class.error]="run.status === 'FAILED'"
                          [class.info]="run.status === 'IN_PROGRESS' || run.status === 'PENDING'">
                      {{ run.status }}
                    </span>
                  </td>
                  <td>
                    <span class="records">
                      {{ run.recordsProcessed }}/{{ run.recordsReceived }}
                      @if (run.recordsFailed > 0) {
                        <span class="failed">({{ run.recordsFailed }} failed)</span>
                      }
                    </span>
                  </td>
                  <td>{{ formatDate(run.startedAt) }}</td>
                  <td>{{ calculateDuration(run) }}</td>
                  <td>
                    @if (run.status === 'FAILED') {
                      <button class="btn btn-secondary btn-sm" (click)="retryRun(run.id)">
                        Retry
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
  styles: [`
    .ingestion-page {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-lg);
    }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .polling-toggle {
      display: flex;
      align-items: center;
      gap: var(--spacing-md);
      color: var(--text-secondary);
    }

    .toggle-btn {
      padding: var(--spacing-xs) var(--spacing-md);
      background: var(--bg-tertiary);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-full);
      color: var(--text-secondary);
      font-size: 0.75rem;
      font-weight: 600;
      cursor: pointer;
      transition: all var(--transition-fast);

      &.active {
        background: rgba(16, 185, 129, 0.15);
        border-color: var(--accent-success);
        color: var(--accent-success);
      }
    }

    .queue-stats {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: var(--spacing-md);
    }

    .stat-card {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md);
      padding: var(--spacing-md);
      text-align: center;
    }

    .stat-label {
      display: block;
      font-size: 0.75rem;
      color: var(--text-muted);
      margin-bottom: var(--spacing-xs);
    }

    .stat-value {
      font-size: 1.5rem;
      font-weight: 700;
      font-family: var(--font-mono);
      color: var(--text-primary);

      &.active { color: var(--accent-primary); }
      &.error { color: var(--accent-error); }
    }

    .type-badge {
      font-family: var(--font-mono);
      font-size: 0.7rem;
      color: var(--text-muted);
    }

    .records {
      font-family: var(--font-mono);
      font-size: 0.875rem;
    }

    .failed {
      color: var(--accent-error);
      font-size: 0.75rem;
    }

    .btn-sm {
      padding: var(--spacing-xs) var(--spacing-sm);
      font-size: 0.75rem;
    }
  `],
})
export class IngestionComponent implements OnInit {
  private api = inject(ApiService);

  runs = signal<any[]>([]);
  queueStats = signal<any>(null);
  pollingEnabled = signal(false);
  loading = signal(true);

  ngOnInit() {
    this.loadRuns();
    this.loadQueueStats();
    this.loadPollingStatus();

    // Refresh every 10 seconds
    setInterval(() => {
      this.loadRuns();
      this.loadQueueStats();
    }, 10000);
  }

  private loadRuns() {
    this.api.getIngestionRuns({ limit: 50 }).subscribe({
      next: (response) => {
        this.runs.set(response.data || []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  private loadQueueStats() {
    this.api.getQueueStats().subscribe({
      next: (response) => this.queueStats.set(response.data),
    });
  }

  private loadPollingStatus() {
    this.api.getPollingStatus().subscribe({
      next: (response) => this.pollingEnabled.set(response.data?.enabled || false),
    });
  }

  togglePolling() {
    const action = this.pollingEnabled() ? this.api.disablePolling() : this.api.enablePolling();
    action.subscribe({
      next: () => this.pollingEnabled.update((v) => !v),
    });
  }

  retryRun(runId: string) {
    this.api.retryIngestion(runId).subscribe({
      next: () => this.loadRuns(),
    });
  }

  formatDate(dateString: string): string {
    return new Date(dateString).toLocaleString();
  }

  calculateDuration(run: any): string {
    if (!run.completedAt) return 'Running...';
    const start = new Date(run.startedAt).getTime();
    const end = new Date(run.completedAt).getTime();
    const duration = end - start;
    if (duration < 1000) return `${duration}ms`;
    return `${(duration / 1000).toFixed(1)}s`;
  }
}
