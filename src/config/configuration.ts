export default () => ({
  // Application
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  apiPrefix: process.env.API_PREFIX || 'api/v1',

  // Database
  database: {
    url: process.env.DATABASE_URL,
  },

  // Redis
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
  },

  // JWT
  jwt: {
    secret: process.env.JWT_SECRET || 'development-secret',
    expiration: process.env.JWT_EXPIRATION || '7d',
  },

  // Polling
  polling: {
    intervalMs: parseInt(process.env.POLLING_INTERVAL_MS || '30000', 10),
  },

  // Logging
  logging: {
    level: process.env.LOG_LEVEL || 'debug',
  },

  // Provider specific configs
  providers: {
    shopify: {
      baseUrl: process.env.SHOPIFY_BASE_URL || 'http://localhost:3001/mock/shopify',
      apiKey: process.env.SHOPIFY_API_KEY || 'mock-api-key',
    },
    woocommerce: {
      baseUrl: process.env.WOOCOMMERCE_BASE_URL || 'http://localhost:3001/mock/woocommerce',
      webhookSecret: process.env.WOOCOMMERCE_WEBHOOK_SECRET || 'mock-webhook-secret',
    },
  },
});
