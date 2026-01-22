import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { Order, OrderStatus, Prisma } from '@prisma/client';

interface OrderFilters {
  providerId?: string;
  status?: OrderStatus;
  customerEmail?: string;
  startDate?: Date;
  endDate?: Date;
}

interface PaginationOptions {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Get paginated orders with filters
   */
  async findAll(
    filters: OrderFilters = {},
    pagination: PaginationOptions = {},
  ): Promise<{
    data: Order[];
    meta: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  }> {
    const { page = 1, limit = 20, sortBy = 'orderedAt', sortOrder = 'desc' } = pagination;
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = {};

    if (filters.providerId) {
      where.providerId = filters.providerId;
    }

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.customerEmail) {
      where.customerEmail = {
        contains: filters.customerEmail,
        mode: 'insensitive',
      };
    }

    if (filters.startDate || filters.endDate) {
      where.orderedAt = {};
      if (filters.startDate) {
        where.orderedAt.gte = filters.startDate;
      }
      if (filters.endDate) {
        where.orderedAt.lte = filters.endDate;
      }
    }

    const [data, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          provider: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },
          items: true,
        },
        orderBy: { [sortBy]: sortOrder },
        skip,
        take: limit,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get order by ID
   */
  async findById(id: string): Promise<Order> {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        provider: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },
        items: true,
      },
    });

    if (!order) {
      throw new NotFoundException(`Order ${id} not found`);
    }

    return order;
  }

  /**
   * Get order by external ID and provider
   */
  async findByExternalId(
    providerId: string,
    externalId: string,
  ): Promise<Order> {
    const order = await this.prisma.order.findUnique({
      where: {
        providerId_externalId: { providerId, externalId },
      },
      include: {
        provider: true,
        items: true,
      },
    });

    if (!order) {
      throw new NotFoundException(
        `Order with external ID ${externalId} not found`,
      );
    }

    return order;
  }

  /**
   * Get order statistics
   */
  async getStats(providerId?: string): Promise<{
    totalOrders: number;
    ordersByStatus: Record<string, number>;
    totalRevenue: number;
    averageOrderValue: number;
    ordersToday: number;
    ordersThisWeek: number;
    ordersThisMonth: number;
  }> {
    const where: Prisma.OrderWhereInput = providerId ? { providerId } : {};
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);

    const monthAgo = new Date(today);
    monthAgo.setMonth(monthAgo.getMonth() - 1);

    const [
      totalOrders,
      ordersByStatus,
      revenueStats,
      ordersToday,
      ordersThisWeek,
      ordersThisMonth,
    ] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
      }),
      this.prisma.order.aggregate({
        where,
        _sum: { totalAmount: true },
        _avg: { totalAmount: true },
      }),
      this.prisma.order.count({
        where: { ...where, orderedAt: { gte: today } },
      }),
      this.prisma.order.count({
        where: { ...where, orderedAt: { gte: weekAgo } },
      }),
      this.prisma.order.count({
        where: { ...where, orderedAt: { gte: monthAgo } },
      }),
    ]);

    const statusCounts: Record<string, number> = {};
    ordersByStatus.forEach((item) => {
      statusCounts[item.status] = item._count._all;
    });

    return {
      totalOrders,
      ordersByStatus: statusCounts,
      totalRevenue: revenueStats._sum.totalAmount?.toNumber() || 0,
      averageOrderValue: revenueStats._avg.totalAmount?.toNumber() || 0,
      ordersToday,
      ordersThisWeek,
      ordersThisMonth,
    };
  }

  /**
   * Search orders
   */
  async search(query: string, limit: number = 20): Promise<Order[]> {
    return this.prisma.order.findMany({
      where: {
        OR: [
          { externalNumber: { contains: query, mode: 'insensitive' } },
          { customerEmail: { contains: query, mode: 'insensitive' } },
          { customerName: { contains: query, mode: 'insensitive' } },
          { externalId: { contains: query } },
        ],
      },
      include: {
        provider: {
          select: { code: true, name: true },
        },
      },
      orderBy: { orderedAt: 'desc' },
      take: limit,
    });
  }
}
