import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = 'http://localhost:3000/api/v1';

async function getAuthHeader(): Promise<Record<string, string>> {
  const token = await AsyncStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const authHeader = await getAuthHeader();

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
      ...options.headers,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || 'Request failed');
  }

  return data;
}

export const api = {
  // Auth
  login: (email: string, password: string) =>
    request<any>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  getProfile: () => request<any>('/auth/me'),

  // Dashboard
  getDashboardMetrics: () => request<any>('/metrics/dashboard'),

  // Providers
  getProviders: () => request<any>('/providers'),

  getProviderStats: (id: string) => request<any>(`/providers/${id}/stats`),

  checkProviderHealth: (id: string) =>
    request<any>(`/providers/${id}/health-check`, { method: 'POST' }),

  // Ingestion
  getIngestionRuns: (params?: { limit?: number }) => {
    const query = params ? `?limit=${params.limit || 50}` : '';
    return request<any>(`/ingestion/runs${query}`);
  },

  triggerIngestion: (providerCode: string) =>
    request<any>(`/ingestion/trigger/${providerCode}`, { method: 'POST' }),

  retryIngestion: (runId: string) =>
    request<any>(`/ingestion/retry/${runId}`, { method: 'POST' }),

  // Health
  getHealth: () => request<any>('/health'),
};
