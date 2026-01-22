import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api';
import { colors, spacing, fontSize } from '../theme';

interface MetricCardProps {
  icon: string;
  value: string | number;
  label: string;
  color?: string;
}

function MetricCard({ icon, value, label, color }: MetricCardProps) {
  return (
    <View style={styles.metricCard}>
      <Text style={styles.metricIcon}>{icon}</Text>
      <Text style={[styles.metricValue, color && { color }]}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

export function DashboardScreen() {
  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['dashboard'],
    queryFn: api.getDashboardMetrics,
    refetchInterval: 30000,
  });

  const metrics = data?.data;

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.accentPrimary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={refetch} />
      }
    >
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Overview</Text>
        <View style={styles.metricsGrid}>
          <MetricCard
            icon="🔌"
            value={metrics?.overview?.activeProviders || 0}
            label="Active Providers"
          />
          <MetricCard
            icon="📦"
            value={metrics?.overview?.totalOrders || 0}
            label="Total Orders"
          />
          <MetricCard
            icon="📥"
            value={metrics?.ingestion?.last24Hours?.runs || 0}
            label="Runs (24h)"
          />
          <MetricCard
            icon="✓"
            value={`${metrics?.overview?.successRate?.toFixed(1) || 0}%`}
            label="Success Rate"
            color={colors.accentSuccess}
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>24h Activity</Text>
        <View style={styles.activityCard}>
          <View style={styles.activityItem}>
            <Text style={styles.activityValue}>
              {metrics?.ingestion?.last24Hours?.recordsProcessed || 0}
            </Text>
            <Text style={styles.activityLabel}>Records Processed</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.activityItem}>
            <Text style={[styles.activityValue, { color: colors.accentSuccess }]}>
              {(metrics?.ingestion?.last24Hours?.runs || 0) -
                (metrics?.ingestion?.last24Hours?.failures || 0)}
            </Text>
            <Text style={styles.activityLabel}>Successful</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.activityItem}>
            <Text style={[styles.activityValue, { color: colors.accentError }]}>
              {metrics?.ingestion?.last24Hours?.failures || 0}
            </Text>
            <Text style={styles.activityLabel}>Failed</Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Errors</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {metrics?.errors?.unresolved || 0} unresolved
            </Text>
          </View>
        </View>
        {metrics?.errors?.recent?.length > 0 ? (
          metrics.errors.recent.slice(0, 5).map((error: any) => (
            <View key={error.id} style={styles.errorItem}>
              <View style={styles.errorBadge}>
                <Text style={styles.errorBadgeText}>{error.type}</Text>
              </View>
              <Text style={styles.errorMessage} numberOfLines={1}>
                {error.message}
              </Text>
            </View>
          ))
        ) : (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>✓</Text>
            <Text style={styles.emptyText}>No recent errors</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgPrimary,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.bgPrimary,
  },
  section: {
    padding: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  metricCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: colors.bgCard,
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metricIcon: {
    fontSize: 24,
    marginBottom: spacing.sm,
  },
  metricValue: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  activityCard: {
    backgroundColor: colors.bgCard,
    borderRadius: 12,
    padding: spacing.lg,
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: colors.border,
  },
  activityItem: {
    flex: 1,
    alignItems: 'center',
  },
  activityValue: {
    fontSize: fontSize.xxl,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  activityLabel: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  divider: {
    width: 1,
    backgroundColor: colors.border,
    marginHorizontal: spacing.md,
  },
  badge: {
    backgroundColor: `${colors.accentError}20`,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: `${colors.accentError}40`,
  },
  badgeText: {
    fontSize: fontSize.xs,
    color: colors.accentError,
    fontWeight: '500',
  },
  errorItem: {
    backgroundColor: colors.bgCard,
    borderRadius: 8,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderLeftWidth: 3,
    borderLeftColor: colors.accentError,
  },
  errorBadge: {
    backgroundColor: `${colors.accentError}20`,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: 'flex-start',
    marginBottom: spacing.xs,
  },
  errorBadgeText: {
    fontSize: fontSize.xs,
    color: colors.accentError,
    fontWeight: '500',
  },
  errorMessage: {
    fontSize: fontSize.sm,
    color: colors.textPrimary,
  },
  emptyState: {
    backgroundColor: colors.bgCard,
    borderRadius: 12,
    padding: spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyIcon: {
    fontSize: 32,
    color: colors.accentSuccess,
    marginBottom: spacing.sm,
  },
  emptyText: {
    fontSize: fontSize.md,
    color: colors.textMuted,
  },
});
