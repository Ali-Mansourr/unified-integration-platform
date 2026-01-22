# ADR-003: Polling vs Webhook Integration Strategy

## Status
Accepted

## Context
External providers offer different integration patterns:

- **Polling**: Client periodically fetches data from provider API
- **Webhooks**: Provider pushes data to our endpoint on events

We need to support both patterns within the same system.

## Decision
Implement both patterns with unified ingestion pipeline:

### Polling Providers
- Use `@nestjs/schedule` for cron-based polling
- Configurable intervals per provider
- Incremental fetching using timestamps/cursors

### Webhook Providers
- Dedicated webhook endpoints per provider
- Signature validation for security
- Immediate processing on receipt

## Rationale

### When to Use Polling

| Aspect | Polling |
|--------|---------|
| Provider support | Universal (any REST API) |
| Data freshness | Delayed by interval |
| Resource usage | Constant (even with no changes) |
| Complexity | Simple to implement |
| Reliability | Our responsibility |

**Best for**: Providers without webhook support, bulk historical data

### When to Use Webhooks

| Aspect | Webhooks |
|--------|----------|
| Provider support | Requires provider support |
| Data freshness | Real-time |
| Resource usage | Only on events |
| Complexity | Signature validation, retries |
| Reliability | Provider handles delivery |

**Best for**: Real-time updates, event-driven workflows

### Unified Processing

Both patterns feed into the same ingestion pipeline:

```
Polling ─────┐
             ├──> RawProviderData ──> Ingestion Pipeline
Webhook ─────┘
```

### Implementation Details

#### Polling Scheduler

```typescript
@Cron(CronExpression.EVERY_30_SECONDS)
async handlePolling() {
  for (const provider of getPollingProviders()) {
    if (shouldPoll(provider)) {
      await ingestionService.runIngestion(provider.code);
    }
  }
}
```

#### Webhook Controller

```typescript
@Post(':providerCode')
async handleWebhook(
  @Param('providerCode') code: string,
  @Body() payload: any,
  @Headers() headers: Record<string, string>,
) {
  const provider = registry.getWebhookProvider(code);
  if (!await provider.validateWebhook(payload, headers)) {
    throw new UnauthorizedException();
  }
  const data = await provider.parseWebhook(payload);
  await ingestionService.processWebhook(code, data);
}
```

### Rate Limiting Considerations

#### Polling
- Respect provider rate limits
- Use cursor/pagination for large datasets
- Implement exponential backoff

#### Webhooks
- Acknowledge quickly (< 5s)
- Queue for async processing if needed
- Handle retries from provider

## Consequences

### Positive
- Support any provider integration type
- Real-time updates when available
- Graceful degradation (webhook → polling fallback)
- Unified data processing

### Negative
- Two code paths to maintain
- Polling wastes resources when no changes
- Webhook security overhead

## Provider Configuration

```yaml
# Example provider config
shopify:
  type: POLLING
  pollingIntervalMs: 30000
  incrementalField: updated_at

woocommerce:
  type: WEBHOOK
  webhookSecret: ${WOOCOMMERCE_WEBHOOK_SECRET}
  events:
    - order.created
    - order.updated
```
