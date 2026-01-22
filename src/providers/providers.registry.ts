import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { LoggerService } from '../common/logger/logger.service';
import {
  IProvider,
  IPollingProvider,
  IWebhookProvider,
  isPollingProvider,
  isWebhookProvider,
  ProviderConfig,
} from './interfaces/provider.interface';
import { IDataNormalizer, CanonicalOrder } from './interfaces/normalizer.interface';
import { ShopifyProvider, ShopifyNormalizer } from './implementations/shopify';
import { WooCommerceProvider, WooCommerceNormalizer } from './implementations/woocommerce';
import { ProviderType } from '@prisma/client';

/**
 * Provider Registry
 * 
 * Central registry for all providers and normalizers.
 * Implements the Registry pattern for easy lookup and management.
 * 
 * Key features:
 * - Dynamic provider registration
 * - Type-safe provider lookup
 * - Automatic initialization from database
 */
@Injectable()
export class ProviderRegistry implements OnModuleInit {
  private providers = new Map<string, IProvider>();
  private normalizers = new Map<string, IDataNormalizer<any, CanonicalOrder>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
    private readonly shopifyProvider: ShopifyProvider,
    private readonly shopifyNormalizer: ShopifyNormalizer,
    private readonly woocommerceProvider: WooCommerceProvider,
    private readonly woocommerceNormalizer: WooCommerceNormalizer,
  ) {}

  async onModuleInit() {
    // Register built-in providers
    this.registerProvider(this.shopifyProvider);
    this.registerProvider(this.woocommerceProvider);

    // Register normalizers
    this.registerNormalizer(this.shopifyNormalizer);
    this.registerNormalizer(this.woocommerceNormalizer);

    // Initialize providers from database
    await this.initializeFromDatabase();

    this.logger.log(
      `Provider registry initialized with ${this.providers.size} providers`,
      'ProviderRegistry',
    );
  }

  /**
   * Register a provider
   */
  registerProvider(provider: IProvider): void {
    this.providers.set(provider.code, provider);
    this.logger.debug(`Registered provider: ${provider.code}`, 'ProviderRegistry');
  }

  /**
   * Register a normalizer
   */
  registerNormalizer(normalizer: IDataNormalizer<any, CanonicalOrder>): void {
    this.normalizers.set(normalizer.providerCode, normalizer);
    this.logger.debug(`Registered normalizer: ${normalizer.providerCode}`, 'ProviderRegistry');
  }

  /**
   * Get a provider by code
   */
  getProvider(code: string): IProvider | undefined {
    return this.providers.get(code);
  }

  /**
   * Get a polling provider
   */
  getPollingProvider(code: string): IPollingProvider | undefined {
    const provider = this.providers.get(code);
    if (provider && isPollingProvider(provider)) {
      return provider;
    }
    return undefined;
  }

  /**
   * Get a webhook provider
   */
  getWebhookProvider(code: string): IWebhookProvider | undefined {
    const provider = this.providers.get(code);
    if (provider && isWebhookProvider(provider)) {
      return provider;
    }
    return undefined;
  }

  /**
   * Get a normalizer by provider code
   */
  getNormalizer(providerCode: string): IDataNormalizer<any, CanonicalOrder> | undefined {
    return this.normalizers.get(providerCode);
  }

  /**
   * Get all providers
   */
  getAllProviders(): IProvider[] {
    return Array.from(this.providers.values());
  }

  /**
   * Get all polling providers
   */
  getPollingProviders(): IPollingProvider[] {
    return Array.from(this.providers.values()).filter(isPollingProvider);
  }

  /**
   * Get all webhook providers
   */
  getWebhookProviders(): IWebhookProvider[] {
    return Array.from(this.providers.values()).filter(isWebhookProvider);
  }

  /**
   * Check if a provider is registered
   */
  hasProvider(code: string): boolean {
    return this.providers.has(code);
  }

  /**
   * Initialize providers from database
   */
  private async initializeFromDatabase(): Promise<void> {
    try {
      // Get or create default providers in database
      const defaultProviders: Array<{
        code: string;
        name: string;
        type: ProviderType;
      }> = [
        { code: 'shopify', name: 'Shopify', type: ProviderType.POLLING },
        { code: 'woocommerce', name: 'WooCommerce', type: ProviderType.WEBHOOK },
      ];

      for (const defaultProvider of defaultProviders) {
        const dbProvider = await this.prisma.provider.upsert({
          where: { code: defaultProvider.code },
          update: {},
          create: {
            code: defaultProvider.code,
            name: defaultProvider.name,
            type: defaultProvider.type,
            status: 'ACTIVE',
            config: {},
          },
        });

        // Initialize the provider instance
        const provider = this.providers.get(defaultProvider.code);
        if (provider) {
          const config: ProviderConfig = {
            id: dbProvider.id,
            code: dbProvider.code,
            name: dbProvider.name,
            type: dbProvider.type,
            settings: dbProvider.config as Record<string, any>,
          };

          await provider.initialize(config);
        }
      }
    } catch (error) {
      this.logger.logError(error, {
        operation: 'provider_registry_init',
      });
    }
  }
}
