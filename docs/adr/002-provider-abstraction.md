# ADR-002: Provider Abstraction Pattern

## Status
Accepted

## Context
The system needs to integrate with multiple external e-commerce platforms (Shopify, WooCommerce, etc.). Each provider has:

- Different API schemas
- Different authentication methods
- Different integration patterns (REST, webhooks)
- Different rate limits and error behaviors

We need to add new providers without modifying existing code.

## Decision
We will implement the **Strategy Pattern** with provider interfaces:

```typescript
interface IProvider {
  code: string;
  type: ProviderType;
  initialize(config: ProviderConfig): Promise<void>;
  checkHealth(): Promise<ProviderHealthStatus>;
}

interface IPollingProvider extends IProvider {
  fetchData(since?: Date): Promise<ProviderFetchResult>;
  getPollingInterval(): number;
}

interface IWebhookProvider extends IProvider {
  validateWebhook(payload: any, headers: Record<string, string>): Promise<boolean>;
  parseWebhook(payload: any): Promise<RawProviderData[]>;
}
```

## Rationale

### Why Strategy Pattern?

1. **Open/Closed Principle**
   - Add new providers without changing ingestion logic
   - Each provider is self-contained

2. **Single Responsibility**
   - Provider handles API communication
   - Normalizer handles data transformation
   - Ingestion service orchestrates

3. **Testability**
   - Mock providers for testing
   - Isolated unit tests per provider

4. **Type Safety**
   - TypeScript interfaces ensure contract compliance
   - Compile-time errors for missing implementations

### Interface Design

```
┌─────────────────────┐
│     IProvider       │  (Base interface)
├─────────────────────┤
│ + code: string      │
│ + type: ProviderType│
│ + initialize()      │
│ + checkHealth()     │
└────────┬────────────┘
         │
    ┌────┴────┐
    │         │
┌───▼────┐ ┌──▼───────────┐
│IPolling│ │IWebhook      │
│Provider│ │Provider      │
├────────┤ ├──────────────┤
│fetchData│ │validateWebhook│
│getInterval│parseWebhook  │
└────────┘ └──────────────┘
```

### Type Guards

```typescript
function isPollingProvider(p: IProvider): p is IPollingProvider {
  return p.type === ProviderType.POLLING;
}
```

### Provider Registry

Central registry for provider lookup:
- Register providers at startup
- Retrieve by code
- List by type (polling/webhook)

## Consequences

### Positive
- Easy to add new providers
- Clean separation of concerns
- Type-safe provider usage
- Enables provider health scoring

### Negative
- Additional abstraction layer
- Interface changes affect all providers
- Registry management overhead

## Example: Adding a New Provider

```typescript
// 1. Create provider
@Injectable()
class NewProvider implements IPollingProvider {
  readonly code = 'newprovider';
  readonly type = ProviderType.POLLING;
  // ... implementation
}

// 2. Create normalizer
@Injectable()
class NewProviderNormalizer implements IDataNormalizer {
  readonly providerCode = 'newprovider';
  // ... implementation
}

// 3. Register in module
providers: [NewProvider, NewProviderNormalizer]
```

No changes to ingestion service, API, or dashboard required!
