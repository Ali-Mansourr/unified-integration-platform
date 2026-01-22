# ADR-004: Canonical Data Model Design

## Status
Accepted

## Context
Different e-commerce providers use different data schemas for orders:

**Shopify**:
```json
{
  "id": 12345,
  "order_number": 1001,
  "financial_status": "paid",
  "total_price": "149.99",
  "customer": { "email": "..." }
}
```

**WooCommerce**:
```json
{
  "id": 67890,
  "number": "WC-1001",
  "status": "processing",
  "total": "149.99",
  "billing": { "email": "..." }
}
```

We need a unified model for storage, querying, and analytics.

## Decision
Define a **Canonical Order Model** that all provider data normalizes to:

```typescript
interface CanonicalOrder {
  externalId: string;        // Provider's order ID
  externalNumber?: string;   // Human-readable order number
  status: OrderStatus;       // Normalized status enum
  currency: string;
  subtotal: number;
  taxAmount: number;
  shippingAmount: number;
  discountAmount: number;
  totalAmount: number;
  customerEmail?: string;
  customerName?: string;
  shippingAddress?: Address;
  orderedAt: Date;
  items: CanonicalOrderItem[];
}
```

## Rationale

### Design Principles

1. **Provider-Agnostic**
   - No provider-specific fields
   - Common denominator of all providers

2. **Queryable**
   - Indexed fields for common queries
   - Consistent data types

3. **Extensible**
   - JSON fields for provider-specific metadata
   - Attributes on line items

4. **Traceable**
   - External ID links back to source
   - Provider relationship maintained

### Field Mapping Strategy

| Canonical Field | Shopify | WooCommerce |
|-----------------|---------|-------------|
| `externalId` | `id` | `id` |
| `externalNumber` | `name` (#1001) | `number` |
| `status` | `financial_status` + `fulfillment_status` | `status` |
| `totalAmount` | `total_price` | `total` |
| `customerEmail` | `email` or `customer.email` | `billing.email` |

### Status Normalization

```typescript
// Shopify mapping
function mapShopifyStatus(financial, fulfillment): OrderStatus {
  if (financial === 'refunded') return 'REFUNDED';
  if (fulfillment === 'fulfilled') return 'DELIVERED';
  if (financial === 'paid') return 'PROCESSING';
  return 'PENDING';
}

// WooCommerce mapping
function mapWooCommerceStatus(status): OrderStatus {
  const map = {
    'pending': 'PENDING',
    'processing': 'PROCESSING',
    'completed': 'DELIVERED',
    'cancelled': 'CANCELLED',
    'refunded': 'REFUNDED',
  };
  return map[status] || 'PENDING';
}
```

### Normalizer Pattern

Each provider has a dedicated normalizer:

```typescript
interface IDataNormalizer<TInput, TOutput> {
  readonly providerCode: string;
  normalize(raw: TInput): NormalizationResult<TOutput>;
  validate(raw: TInput): ValidationResult;
}
```

### Handling Missing Data

- Required fields: Fail normalization
- Optional fields: Use undefined
- Defaults: Currency defaults to USD

### Schema Drift Detection

Monitor for provider API changes:

```typescript
extractSchemaInfo(raw: T): SchemaInfo {
  return {
    version: 'detected-version',
    fields: Object.keys(raw).sort(),
    hash: md5(fields),
  };
}
```

Alert when schema hash changes unexpectedly.

## Database Schema

```prisma
model Order {
  id              String    @id @default(uuid())
  providerId      String
  externalId      String
  externalNumber  String?
  status          OrderStatus
  currency        String    @default("USD")
  subtotal        Decimal
  totalAmount     Decimal
  customerEmail   String?
  orderedAt       DateTime
  items           OrderItem[]

  @@unique([providerId, externalId])
}
```

## Consequences

### Positive
- Unified queries across all providers
- Consistent analytics and reporting
- Simpler business logic
- Easy to add computed fields

### Negative
- Information loss (provider-specific details)
- Mapping maintenance per provider
- Potential normalization errors

### Mitigation: Raw Payload Storage

Store original payloads for:
- Debugging normalization issues
- Replay with updated normalizers
- Audit trail

```prisma
model RawPayload {
  id          String   @id
  providerId  String
  externalId  String
  payload     Json     // Original provider response
  processed   Boolean
}
```
