import { Module } from '@nestjs/common';
import { ProvidersController } from './providers.controller';
import { ProvidersService } from './providers.service';
import { ProviderRegistry } from './providers.registry';

// Provider implementations
import { ShopifyProvider, ShopifyNormalizer } from './implementations/shopify';
import { WooCommerceProvider, WooCommerceNormalizer } from './implementations/woocommerce';

@Module({
  controllers: [ProvidersController],
  providers: [
    ProvidersService,
    ProviderRegistry,
    // Shopify
    ShopifyProvider,
    ShopifyNormalizer,
    // WooCommerce
    WooCommerceProvider,
    WooCommerceNormalizer,
  ],
  exports: [ProvidersService, ProviderRegistry],
})
export class ProvidersModule {}
