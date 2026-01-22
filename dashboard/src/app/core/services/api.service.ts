import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class ApiService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl;

  // Auth
  login(email: string, password: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/auth/login`, { email, password });
  }

  getProfile(): Observable<any> {
    return this.http.get(`${this.baseUrl}/auth/me`);
  }

  // Dashboard metrics
  getDashboardMetrics(): Observable<any> {
    return this.http.get(`${this.baseUrl}/metrics/dashboard`);
  }

  // Providers
  getProviders(): Observable<any> {
    return this.http.get(`${this.baseUrl}/providers`);
  }

  getProviderStats(id: string): Observable<any> {
    return this.http.get(`${this.baseUrl}/providers/${id}/stats`);
  }

  checkProviderHealth(id: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/providers/${id}/health-check`, {});
  }

  checkAllProvidersHealth(): Observable<any> {
    return this.http.post(`${this.baseUrl}/providers/health-check-all`, {});
  }

  updateProviderStatus(id: string, status: string): Observable<any> {
    return this.http.patch(`${this.baseUrl}/providers/${id}/status`, { status });
  }

  // Ingestion
  getIngestionRuns(params?: any): Observable<any> {
    return this.http.get(`${this.baseUrl}/ingestion/runs`, { params });
  }

  getIngestionRun(id: string): Observable<any> {
    return this.http.get(`${this.baseUrl}/ingestion/runs/${id}`);
  }

  triggerIngestion(providerCode: string, options?: any): Observable<any> {
    return this.http.post(`${this.baseUrl}/ingestion/trigger/${providerCode}`, options || {});
  }

  retryIngestion(runId: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/ingestion/retry/${runId}`, {});
  }

  getQueueStats(): Observable<any> {
    return this.http.get(`${this.baseUrl}/ingestion/queue/stats`);
  }

  getPollingStatus(): Observable<any> {
    return this.http.get(`${this.baseUrl}/ingestion/polling/status`);
  }

  enablePolling(): Observable<any> {
    return this.http.post(`${this.baseUrl}/ingestion/polling/enable`, {});
  }

  disablePolling(): Observable<any> {
    return this.http.post(`${this.baseUrl}/ingestion/polling/disable`, {});
  }

  // Orders
  getOrders(params?: any): Observable<any> {
    return this.http.get(`${this.baseUrl}/orders`, { params });
  }

  getOrder(id: string): Observable<any> {
    return this.http.get(`${this.baseUrl}/orders/${id}`);
  }

  getOrderStats(providerId?: string): Observable<any> {
    const params = providerId ? { providerId } : {};
    return this.http.get(`${this.baseUrl}/orders/stats`, { params });
  }

  searchOrders(query: string): Observable<any> {
    return this.http.get(`${this.baseUrl}/orders/search`, { params: { q: query } });
  }

  // Health
  getHealth(): Observable<any> {
    return this.http.get(`${this.baseUrl}/health`);
  }
}
