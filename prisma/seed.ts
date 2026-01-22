import { PrismaClient, ProviderType, ProviderStatus, UserRole } from '@prisma/client';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

/**
 * Hash password for seeding
 */
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto
    .pbkdf2Sync(password, salt, 100000, 64, 'sha512')
    .toString('hex');
  return `${salt}:${hash}`;
}

async function main() {
  console.log('🌱 Starting database seed...');

  // Create users
  console.log('Creating users...');
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: {
      email: 'admin@example.com',
      password: hashPassword('admin123'),
      name: 'System Admin',
      role: UserRole.ADMIN,
    },
  });

  const operatorUser = await prisma.user.upsert({
    where: { email: 'operator@example.com' },
    update: {},
    create: {
      email: 'operator@example.com',
      password: hashPassword('operator123'),
      name: 'Operations User',
      role: UserRole.OPERATOR,
    },
  });

  console.log(`  ✓ Created users: ${adminUser.email}, ${operatorUser.email}`);

  // Create providers
  console.log('Creating providers...');
  const shopifyProvider = await prisma.provider.upsert({
    where: { code: 'shopify' },
    update: {},
    create: {
      code: 'shopify',
      name: 'Shopify',
      type: ProviderType.POLLING,
      status: ProviderStatus.ACTIVE,
      config: {
        pollingIntervalMs: 30000,
        apiVersion: '2024-01',
      },
      healthScore: 100,
    },
  });

  const woocommerceProvider = await prisma.provider.upsert({
    where: { code: 'woocommerce' },
    update: {},
    create: {
      code: 'woocommerce',
      name: 'WooCommerce',
      type: ProviderType.WEBHOOK,
      status: ProviderStatus.ACTIVE,
      config: {
        webhookSecret: 'mock-webhook-secret',
        apiVersion: 'wc/v3',
      },
      healthScore: 100,
    },
  });

  console.log(`  ✓ Created providers: ${shopifyProvider.code}, ${woocommerceProvider.code}`);

  // Create sample orders
  console.log('Creating sample orders...');
  const sampleOrders = [
    {
      providerId: shopifyProvider.id,
      externalId: 'shopify-order-1001',
      externalNumber: '#1001',
      status: 'PROCESSING' as const,
      currency: 'USD',
      subtotal: 149.99,
      taxAmount: 12.49,
      shippingAmount: 0,
      discountAmount: 0,
      totalAmount: 162.48,
      customerEmail: 'john.doe@example.com',
      customerName: 'John Doe',
      customerPhone: '+1-555-123-4567',
      shippingAddress: {
        line1: '123 Main St',
        line2: 'Apt 4B',
        city: 'New York',
        state: 'NY',
        postalCode: '10001',
        country: 'US',
      },
      orderedAt: new Date('2024-01-15T10:30:00Z'),
      paidAt: new Date('2024-01-15T10:31:00Z'),
    },
    {
      providerId: shopifyProvider.id,
      externalId: 'shopify-order-1002',
      externalNumber: '#1002',
      status: 'DELIVERED' as const,
      currency: 'USD',
      subtotal: 299.99,
      taxAmount: 25.00,
      shippingAmount: 0,
      discountAmount: 30.00,
      totalAmount: 294.99,
      customerEmail: 'jane.smith@example.com',
      customerName: 'Jane Smith',
      shippingAddress: {
        line1: '456 Oak Avenue',
        city: 'Los Angeles',
        state: 'CA',
        postalCode: '90001',
        country: 'US',
      },
      orderedAt: new Date('2024-01-14T14:20:00Z'),
      paidAt: new Date('2024-01-14T14:21:00Z'),
      deliveredAt: new Date('2024-01-16T09:00:00Z'),
    },
    {
      providerId: woocommerceProvider.id,
      externalId: 'wc-order-5001',
      externalNumber: 'WC-5001',
      status: 'PENDING' as const,
      currency: 'USD',
      subtotal: 89.99,
      taxAmount: 7.20,
      shippingAmount: 5.99,
      discountAmount: 0,
      totalAmount: 103.18,
      customerEmail: 'bob.wilson@example.com',
      customerName: 'Bob Wilson',
      customerPhone: '+1-555-987-6543',
      shippingAddress: {
        line1: '789 Pine Road',
        line2: 'Suite 100',
        city: 'Chicago',
        state: 'IL',
        postalCode: '60601',
        country: 'US',
      },
      orderedAt: new Date('2024-01-16T08:45:00Z'),
    },
  ];

  for (const orderData of sampleOrders) {
    const order = await prisma.order.upsert({
      where: {
        providerId_externalId: {
          providerId: orderData.providerId,
          externalId: orderData.externalId,
        },
      },
      update: {},
      create: orderData,
    });

    // Create sample order items
    await prisma.orderItem.create({
      data: {
        orderId: order.id,
        externalId: `${order.externalId}-item-1`,
        sku: `SKU-${Math.floor(Math.random() * 10000)}`,
        name: 'Sample Product',
        quantity: 1,
        unitPrice: orderData.subtotal,
        totalPrice: orderData.subtotal,
        attributes: {},
      },
    });
  }

  console.log(`  ✓ Created ${sampleOrders.length} sample orders`);

  // Create sample ingestion runs
  console.log('Creating sample ingestion runs...');
  const ingestionRun = await prisma.ingestionRun.create({
    data: {
      providerId: shopifyProvider.id,
      type: 'INCREMENTAL',
      status: 'COMPLETED',
      triggerSource: 'SCHEDULED',
      recordsReceived: 3,
      recordsProcessed: 3,
      recordsFailed: 0,
      completedAt: new Date(),
    },
  });

  console.log(`  ✓ Created sample ingestion run: ${ingestionRun.id}`);

  // Create provider health snapshots
  console.log('Creating health snapshots...');
  const now = new Date();
  for (let i = 0; i < 24; i++) {
    const periodStart = new Date(now.getTime() - (i + 1) * 60 * 60 * 1000);
    const periodEnd = new Date(now.getTime() - i * 60 * 60 * 1000);

    await prisma.providerHealthSnapshot.create({
      data: {
        providerId: shopifyProvider.id,
        healthScore: 95 + Math.random() * 5,
        successRate: 95 + Math.random() * 5,
        avgResponseTime: Math.floor(100 + Math.random() * 200),
        totalRequests: Math.floor(5 + Math.random() * 10),
        successCount: Math.floor(5 + Math.random() * 9),
        failureCount: Math.floor(Math.random() * 2),
        periodStart,
        periodEnd,
      },
    });
  }

  console.log('  ✓ Created 24 health snapshots');

  console.log('');
  console.log('🎉 Database seed completed!');
  console.log('');
  console.log('Default credentials:');
  console.log('  Admin: admin@example.com / admin123');
  console.log('  Operator: operator@example.com / operator123');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
