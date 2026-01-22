import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="orders-page">
      <div class="page-header">
        <h2>Orders</h2>
        <div class="search-box">
          <input type="text" class="form-input" placeholder="Search orders..."
                 [(ngModel)]="searchQuery" (keyup.enter)="search()" />
        </div>
      </div>

      <!-- Stats -->
      <div class="stats-grid">
        <div class="stat-card">
          <span class="stat-value">{{ stats()?.totalOrders | number }}</span>
          <span class="stat-label">Total Orders</span>
        </div>
        <div class="stat-card">
          <span class="stat-value">\${{ stats()?.totalRevenue | number:'1.2-2' }}</span>
          <span class="stat-label">Total Revenue</span>
        </div>
        <div class="stat-card">
          <span class="stat-value">\${{ stats()?.averageOrderValue | number:'1.2-2' }}</span>
          <span class="stat-label">Avg Order Value</span>
        </div>
        <div class="stat-card">
          <span class="stat-value">{{ stats()?.ordersToday }}</span>
          <span class="stat-label">Today</span>
        </div>
      </div>

      <!-- Orders Table -->
      @if (loading()) {
        <div class="loading-state">
          <span class="spinner"></span>
          Loading orders...
        </div>
      } @else {
        <div class="table-container">
          <table>
            <thead>
              <tr>
                <th>Order #</th>
                <th>Provider</th>
                <th>Customer</th>
                <th>Status</th>
                <th>Total</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              @for (order of orders(); track order.id) {
                <tr>
                  <td>
                    <span class="order-number">{{ order.externalNumber || order.externalId }}</span>
                  </td>
                  <td>{{ order.provider?.name }}</td>
                  <td>
                    <div class="customer-info">
                      <span class="customer-name">{{ order.customerName || 'N/A' }}</span>
                      <span class="customer-email">{{ order.customerEmail }}</span>
                    </div>
                  </td>
                  <td>
                    <span class="badge"
                          [class.success]="order.status === 'DELIVERED'"
                          [class.info]="order.status === 'PROCESSING' || order.status === 'SHIPPED'"
                          [class.warning]="order.status === 'PENDING'"
                          [class.error]="order.status === 'CANCELLED' || order.status === 'REFUNDED'">
                      {{ order.status }}
                    </span>
                  </td>
                  <td>
                    <span class="order-total">{{ order.currency }} {{ order.totalAmount | number:'1.2-2' }}</span>
                  </td>
                  <td>{{ formatDate(order.orderedAt) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <!-- Pagination -->
        <div class="pagination">
          <button class="btn btn-secondary" [disabled]="currentPage() <= 1" (click)="prevPage()">
            Previous
          </button>
          <span class="page-info">Page {{ currentPage() }} of {{ totalPages() }}</span>
          <button class="btn btn-secondary" [disabled]="currentPage() >= totalPages()" (click)="nextPage()">
            Next
          </button>
        </div>
      }
    </div>
  `,
  styles: [`
    .orders-page {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-lg);
    }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .search-box input {
      width: 300px;
    }

    .stats-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: var(--spacing-md);
    }

    .stat-card {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md);
      padding: var(--spacing-lg);
      text-align: center;
    }

    .stat-value {
      display: block;
      font-size: 1.5rem;
      font-weight: 700;
      font-family: var(--font-mono);
      color: var(--text-primary);
      margin-bottom: var(--spacing-xs);
    }

    .stat-label {
      font-size: 0.75rem;
      color: var(--text-muted);
    }

    .order-number {
      font-family: var(--font-mono);
      font-weight: 500;
      color: var(--accent-primary);
    }

    .customer-info {
      display: flex;
      flex-direction: column;
    }

    .customer-name {
      font-weight: 500;
    }

    .customer-email {
      font-size: 0.75rem;
      color: var(--text-muted);
    }

    .order-total {
      font-family: var(--font-mono);
      font-weight: 600;
    }

    .pagination {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: var(--spacing-lg);
      padding: var(--spacing-md);
    }

    .page-info {
      color: var(--text-secondary);
      font-size: 0.875rem;
    }
  `],
})
export class OrdersComponent implements OnInit {
  private api = inject(ApiService);

  orders = signal<any[]>([]);
  stats = signal<any>(null);
  loading = signal(true);
  searchQuery = '';
  currentPage = signal(1);
  totalPages = signal(1);

  ngOnInit() {
    this.loadOrders();
    this.loadStats();
  }

  private loadOrders() {
    this.loading.set(true);
    this.api.getOrders({ page: this.currentPage(), limit: 20 }).subscribe({
      next: (response) => {
        this.orders.set(response.data || []);
        this.totalPages.set(response.meta?.totalPages || 1);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  private loadStats() {
    this.api.getOrderStats().subscribe({
      next: (response) => this.stats.set(response.data),
    });
  }

  search() {
    if (!this.searchQuery.trim()) {
      this.loadOrders();
      return;
    }

    this.loading.set(true);
    this.api.searchOrders(this.searchQuery).subscribe({
      next: (response) => {
        this.orders.set(response.data || []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  prevPage() {
    if (this.currentPage() > 1) {
      this.currentPage.update((p) => p - 1);
      this.loadOrders();
    }
  }

  nextPage() {
    if (this.currentPage() < this.totalPages()) {
      this.currentPage.update((p) => p + 1);
      this.loadOrders();
    }
  }

  formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString();
  }
}
