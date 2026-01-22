# ADR-005: Error Handling and Retry Strategy

## Status
Accepted

## Context
Data ingestion can fail at multiple points:

1. **Provider errors**: API timeouts, rate limits, auth failures
2. **Validation errors**: Malformed data, missing fields
3. **Processing errors**: Normalization failures, database errors
4. **Infrastructure errors**: Network issues, service unavailability

We need a robust error handling strategy that:
- Categorizes errors for appropriate handling
- Retries transient failures
- Tracks and exposes errors for resolution
- Doesn't lose data

## Decision
Implement a multi-layer error handling strategy with:

1. **Error categorization**
2. **Automatic retries with BullMQ**
3. **Error persistence and tracking**
4. **Health score degradation**

## Error Categories

```typescript
enum ErrorType {
  PROVIDER_ERROR,     // External API error
  VALIDATION_ERROR,   // Schema/data validation
  PROCESSING_ERROR,   // Internal processing
  NETWORK_ERROR,      // Connection issues
  RATE_LIMIT_ERROR,   // Provider throttling
  AUTH_ERROR,         // Authentication failed
}
```

### Handling by Category

| Error Type | Retryable | Action |
|------------|-----------|--------|
| PROVIDER_ERROR | Sometimes | Retry with backoff |
| VALIDATION_ERROR | No | Log and skip record |
| PROCESSING_ERROR | Sometimes | Retry once, then fail |
| NETWORK_ERROR | Yes | Retry with backoff |
| RATE_LIMIT_ERROR | Yes | Retry after delay |
| AUTH_ERROR | No | Disable provider, alert |

## Retry Strategy

### Using BullMQ

```typescript
// Queue configuration
{
  attempts: 3,
  backoff: {
    type: 'exponential',
    delay: 10000,  // 10s, 20s, 40s
  },
  removeOnComplete: true,
  removeOnFail: false,
}
```

### Retry Flow

```
Ingestion Run Failed
        │
        ▼
┌───────────────────┐
│ Is Error Retryable?│
└────────┬──────────┘
         │
    ┌────┴────┐
    │ Yes     │ No
    ▼         ▼
Queue Retry   Mark Failed
    │         Record Error
    ▼
Wait (exponential backoff)
    │
    ▼
Retry Ingestion
    │
    ├── Success → Complete
    │
    └── Failed → 
        │
        ├── Attempts < Max → Queue Retry
        │
        └── Attempts >= Max → Mark Permanently Failed
```

### Retry Processor

```typescript
@Processor('ingestion-retry')
export class RetryProcessor {
  @Process('retry-ingestion')
  async handleRetry(job: Job<RetryJobPayload>) {
    const { providerCode, ingestionRunId } = job.data;
    
    try {
      await this.ingestionService.runIngestion(providerCode);
    } catch (error) {
      if (!this.isRetryable(error)) {
        throw new UnrecoverableError(error.message);
      }
      throw error; // BullMQ will retry
    }
  }
}
```

## Error Tracking

### Database Schema

```prisma
model IngestionError {
  id               String    @id
  ingestionRunId   String
  type             ErrorType
  message          String
  details          Json?
  recordExternalId String?   // Which record failed
  rawPayload       Json?     // Snapshot for debugging
  stackTrace       String?
  resolved         Boolean   @default(false)
  resolvedAt       DateTime?
  resolution       String?
}
```

### Error Aggregation

Track errors for:
- Provider health scoring
- Alerting thresholds
- Dashboard visualization

```typescript
// Health score calculation
const recentRuns = await getRunsLastWeek(providerId);
const successRate = recentRuns.filter(r => r.status === 'COMPLETED').length / recentRuns.length;
const healthScore = successRate * 100;
```

## Provider Health Scoring

```
Health Score = (Successful Runs / Total Runs) * 100
```

### Status Transitions

```
ACTIVE ←→ DEGRADED ←→ FAILED
   ↓         ↓         ↓
 100-80%   79-50%    <50%
```

### Auto-Degradation

```typescript
if (consecutiveFailures > 3) {
  await updateProviderStatus(providerId, 'DEGRADED');
}

if (consecutiveFailures > 10) {
  await updateProviderStatus(providerId, 'FAILED');
  await disablePolling(providerId);
  await sendAlert('provider_failed', providerId);
}
```

## Structured Logging

```typescript
logger.logError(error, {
  operation: 'ingestion_run',
  providerId,
  ingestionRunId,
  metadata: {
    recordsProcessed: 45,
    recordsFailed: 5,
  }
});
```

Output:
```json
{
  "level": "error",
  "type": "error",
  "operation": "ingestion_run",
  "providerId": "shopify-123",
  "ingestionRunId": "run-456",
  "error": {
    "name": "ProviderError",
    "message": "API timeout",
    "stack": "..."
  },
  "timestamp": "2024-01-15T10:30:00Z"
}
```

## Consequences

### Positive
- No silent failures
- Automatic recovery from transient issues
- Full audit trail
- Provider health visibility

### Negative
- Queue management overhead
- Storage cost for error data
- Potential retry storms

### Mitigation

- Circuit breaker for repeated failures
- Error data retention policy
- Rate limiting on retries
