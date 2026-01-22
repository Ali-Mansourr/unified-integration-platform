# Unified Integration Platform (UIP)

<p align="center">
  <img src="https://img.shields.io/badge/NestJS-E0234E?style=for-the-badge&logo=nestjs&logoColor=white" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
  <img src="https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white" />
  <img src="https://img.shields.io/badge/Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white" />
  <img src="https://img.shields.io/badge/Angular-DD0031?style=for-the-badge&logo=angular&logoColor=white" />
  <img src="https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" />
</p>

A production-quality backend system that ingests data from multiple external providers using different integration patterns (polling APIs and event-driven webhooks), normalizes the data into a unified internal model, and exposes operational APIs for monitoring and control.

## 🎯 Project Overview

This project demonstrates advanced backend engineering skills including:

- **Integration Architecture**: Strategy pattern for provider abstraction
- **Async Processing**: Polling vs webhook patterns
- **Data Normalization**: Multi-schema to canonical model transformation
- **Operational Reliability**: Error handling, retries, health monitoring
- **Full-Stack Delivery**: Backend API, Angular dashboard, React Native mobile

### Use Case: Multi-Channel E-commerce Order Aggregation

The platform aggregates orders from multiple e-commerce providers (Shopify, WooCommerce) into a unified order model, enabling centralized order management and analytics.

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        External Providers                            │
├─────────────────────────────────┬───────────────────────────────────┤
│     Shopify (Polling)           │     WooCommerce (Webhook)         │
│     ┌─────────────┐             │     ┌─────────────┐               │
│     │  REST API   │             │     │  Webhooks   │               │
│     └──────┬──────┘             │     └──────┬──────┘               │
└────────────┼────────────────────┴────────────┼──────────────────────┘
             │                                 │
             ▼                                 ▼
┌────────────────────────────────────────────────────────────────────┐
│                      Provider Registry                              │
│  ┌──────────────────┐    ┌──────────────────┐                      │
│  │ ShopifyProvider  │    │ WooCommerceProvider│                     │
│  │  (IPollingProvider)│   │ (IWebhookProvider)│                     │
│  └────────┬─────────┘    └────────┬─────────┘                      │
└───────────┼──────────────────────┼─────────────────────────────────┘
            │                      │
            ▼                      ▼
┌────────────────────────────────────────────────────────────────────┐
│                     Ingestion Pipeline                              │
│  ┌─────────────┐   ┌─────────────┐   ┌─────────────┐               │
│  │ Raw Storage │ → │ Validation  │ → │Normalization│               │
│  └─────────────┘   └─────────────┘   └──────┬──────┘               │
└─────────────────────────────────────────────┼──────────────────────┘
                                              │
                                              ▼
┌────────────────────────────────────────────────────────────────────┐
│                     Canonical Data Model                            │
│  ┌─────────────┐   ┌─────────────┐   ┌─────────────┐               │
│  │   Orders    │   │ OrderItems  │   │  Providers  │               │
│  └─────────────┘   └─────────────┘   └─────────────┘               │
└────────────────────────────────────────────────────────────────────┘
```

## 🚀 Quick Start

### Prerequisites

- Node.js 20+
- Docker & Docker Compose
- npm or yarn

### 1. Clone and Setup

```bash
git clone https://github.com/yourusername/unified-integration-platform.git
cd unified-integration-platform

# Copy environment file
cp .env.example .env
```

### 2. Start Infrastructure

```bash
# Start PostgreSQL and Redis
docker-compose up -d postgres redis
```

### 3. Install Dependencies & Setup Database

```bash
# Install dependencies
npm install

# Generate Prisma client
npm run db:generate

# Run migrations
npm run db:migrate

# Seed database with sample data
npm run db:seed
```

### 4. Start the Backend

```bash
# Development mode
npm run start:dev

# The API will be available at http://localhost:3000
# Swagger docs at http://localhost:3000/docs
```

### 5. Start the Dashboard (Optional)

```bash
cd dashboard
npm install
npm start

# Dashboard at http://localhost:4200
```

### 6. Start Mobile App (Optional)

```bash
cd mobile
npm install
npx expo start
```

## 📁 Project Structure

```
unified-integration-platform/
├── src/
│   ├── main.ts                    # Application entry point
│   ├── app.module.ts              # Root module
│   ├── config/                    # Configuration
│   ├── common/                    # Shared modules
│   │   ├── prisma/                # Database service
│   │   └── logger/                # Structured logging
│   ├── auth/                      # Authentication
│   ├── providers/                 # Provider integrations
│   │   ├── interfaces/            # Provider & normalizer interfaces
│   │   └── implementations/       # Concrete providers
│   │       ├── shopify/           # Polling provider
│   │       └── woocommerce/       # Webhook provider
│   ├── ingestion/                 # Ingestion pipeline
│   ├── orders/                    # Canonical order module
│   ├── health/                    # Health checks
│   └── metrics/                   # Observability
├── prisma/
│   ├── schema.prisma              # Database schema
│   └── seed.ts                    # Sample data
├── dashboard/                     # Angular dashboard
├── mobile/                        # React Native mobile app
├── docs/                          # Architecture Decision Records
├── docker-compose.yml             # Infrastructure
└── Dockerfile                     # Production build
```

## 🔌 Provider Integration

### Adding a New Provider

1. **Create Provider Implementation**

```typescript
// src/providers/implementations/newprovider/newprovider.provider.ts
@Injectable()
export class NewProvider implements IPollingProvider {
  readonly code = 'newprovider';
  readonly type = ProviderType.POLLING;

  async fetchData(since?: Date): Promise<ProviderFetchResult> {
    // Implementation
  }
}
```

2. **Create Normalizer**

```typescript
// src/providers/implementations/newprovider/newprovider.normalizer.ts
@Injectable()
export class NewProviderNormalizer implements IDataNormalizer {
  readonly providerCode = 'newprovider';

  normalize(raw: NewProviderPayload): NormalizationResult<CanonicalOrder> {
    // Map to canonical model
  }
}
```

3. **Register in Module**

```typescript
// src/providers/providers.module.ts
providers: [
  NewProvider,
  NewProviderNormalizer,
  // ...
]
```

## 📡 API Endpoints

### Authentication
- `POST /auth/login` - Login
- `POST /auth/register` - Register
- `GET /auth/me` - Current user

### Providers
- `GET /providers` - List all providers
- `GET /providers/:id/stats` - Provider statistics
- `POST /providers/:id/health-check` - Check health
- `PATCH /providers/:id/status` - Update status

### Ingestion
- `GET /ingestion/runs` - List ingestion runs
- `POST /ingestion/trigger/:providerCode` - Manual trigger
- `POST /ingestion/retry/:runId` - Retry failed run
- `GET /ingestion/queue/stats` - Queue statistics

### Orders
- `GET /orders` - List orders (paginated)
- `GET /orders/:id` - Order details
- `GET /orders/stats` - Order statistics
- `GET /orders/search` - Search orders

### Webhooks
- `POST /webhooks/:providerCode` - Receive webhook

### Health & Metrics
- `GET /health` - Full health check
- `GET /health/live` - Liveness probe
- `GET /health/ready` - Readiness probe
- `GET /metrics/dashboard` - Dashboard metrics

## 🎨 Dashboard Features

- **Real-time Metrics**: Auto-refreshing dashboard
- **Provider Management**: Health checks, status control
- **Ingestion Monitoring**: Run history, retry failed
- **Order Viewer**: Search, filter, paginate
- **Error Tracking**: View and resolve errors

## 📱 Mobile App Features

- **Dashboard Overview**: Key metrics at a glance
- **Provider Status**: Health and quick actions
- **Ingestion Runs**: Monitor and retry
- **Offline Support**: Data caching

## 🔐 Authentication

JWT-based authentication with role-based access:

- **ADMIN**: Full access
- **OPERATOR**: Operational access
- **VIEWER**: Read-only access

Default credentials:
- Email: `admin@example.com`
- Password: `admin123`

## 📊 Observability

### Structured Logging

```typescript
logger.logIngestion('run_completed', {
  runId: '...',
  recordsProcessed: 50,
});
```

### Health Checks

- Database connectivity
- Redis connectivity
- Provider health aggregation

### Metrics

- Ingestion success/failure rates
- Provider response times
- Error categorization

## 🐳 Docker Deployment

### Full Stack

```bash
docker-compose --profile production up -d
```

### Build Image

```bash
docker build -t unified-platform .
```

## 🧪 Testing

```bash
# Unit tests
npm run test

# E2E tests
npm run test:e2e

# Coverage
npm run test:cov
```

## 📚 Architecture Decision Records

See `/docs/adr/` for detailed architecture decisions:

- [ADR-001: NestJS Framework Selection](docs/adr/001-nestjs-framework.md)
- [ADR-002: Provider Abstraction Pattern](docs/adr/002-provider-abstraction.md)
- [ADR-003: Polling vs Webhook Strategy](docs/adr/003-polling-webhook-strategy.md)
- [ADR-004: Canonical Data Model](docs/adr/004-canonical-data-model.md)
- [ADR-005: Error Handling Strategy](docs/adr/005-error-handling.md)

## 🛠️ Technologies

| Layer | Technology |
|-------|------------|
| Backend Framework | NestJS |
| Language | TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Queue | BullMQ (Redis) |
| API Documentation | Swagger/OpenAPI |
| Dashboard | Angular 17 |
| Mobile | React Native (Expo) |
| Containerization | Docker |

## 📝 License

MIT License - see LICENSE file

## 👤 Author

**Ali Mansour**
- LinkedIn: [linkedin.com/in/alimanso](https://linkedin.com/in/alimanso)
- GitHub: [github.com/manso21](https://github.com/manso21)
- Email: alimanso234@gmail.com

---

Built with ❤️ to demonstrate production-quality backend engineering skills.
