# ADR-001: NestJS Framework Selection

## Status
Accepted

## Context
We need to build a production-quality backend API that handles data ingestion from multiple external providers. The system requires:

- Strong typing and compile-time safety
- Dependency injection for modular architecture
- Built-in support for scheduling and queues
- Easy API documentation generation
- Good testing support

## Decision
We will use **NestJS** as our backend framework.

## Rationale

### Why NestJS?

1. **TypeScript-First**
   - Full TypeScript support out of the box
   - Decorators for clean, declarative code
   - Strong typing reduces runtime errors

2. **Modular Architecture**
   - Built-in module system matches our domain separation
   - Easy to split providers, ingestion, orders into modules
   - Promotes separation of concerns

3. **Dependency Injection**
   - Framework-level IoC container
   - Easy to swap implementations (e.g., mock providers)
   - Facilitates testing

4. **Built-in Integrations**
   - `@nestjs/schedule` for polling providers
   - `@nestjs/bull` for job queues and retries
   - `@nestjs/swagger` for API documentation

5. **Enterprise Adoption**
   - Used by large companies
   - Active community and ecosystem
   - Good documentation

### Alternatives Considered

| Framework | Pros | Cons |
|-----------|------|------|
| Express | Simple, flexible | No structure, manual DI |
| Fastify | Fast performance | Less ecosystem |
| Hapi | Enterprise focus | Smaller community |
| Koa | Modern, lightweight | Manual everything |

### Trade-offs

- **Learning curve**: NestJS has more concepts to learn
- **Overhead**: More boilerplate than minimal frameworks
- **Opinionated**: Less flexibility in architecture

These trade-offs are acceptable for a production system that values maintainability over simplicity.

## Consequences

### Positive
- Clean, maintainable codebase
- Easy to onboard new developers
- Strong testing capabilities
- Built-in OpenAPI documentation

### Negative
- Slightly larger bundle size
- Decorator-heavy code style
- Framework lock-in

## References
- [NestJS Documentation](https://docs.nestjs.com/)
- [NestJS vs Express comparison](https://docs.nestjs.com/faq/common-errors)
