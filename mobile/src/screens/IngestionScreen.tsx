import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { colors, spacing, fontSize } from '../theme';

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleString();
}

function formatDuration(startedAt: string, completedAt: string | null): string {
  if (!completedAt) return 'Running...';
  const start = new Date(startedAt).getTime();
  const end = new Date(completedAt).getTime();
  const duration = end - start;
  if (duration < 1000) return `${duration}ms`;
  return `${(duration / 1000).toFixed(1)}s`;
}

export function IngestionScreen() {
  const queryClient = useQueryClient();

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['ingestionRuns'],
    queryFn: () => api.getIngestionRuns({ limit: 30 }),
    refetchInterval: 10000,
  });

  const retryMutation = useMutation({
    mutationFn: api.retryIngestion,
    onSuccess: () => {
      Alert.alert('Success', 'Retry queued');
      queryClient.invalidateQueries({ queryKey: ['ingestionRuns'] });
    },
    onError: (error: any) => {
      Alert.alert('Error', error.message || 'Failed to retry');
    },
  });

  const runs = data?.data || [];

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
      {runs.map((run: any) => (
        <View key={run.id} style={styles.runCard}>
          <View style={styles.runHeader}>
            <Text style={styles.providerName}>{run.provider?.name || 'Unknown'}</Text>
            <View
              style={[
                styles.statusBadge,
                run.status === 'COMPLETED' && styles.statusSuccess,
                run.status === 'PARTIALLY_COMPLETED' && styles.statusWarning,
                run.status === 'FAILED' && styles.statusError,
                (run.status === 'IN_PROGRESS' || run.status === 'PENDING') &&
                  styles.statusInfo,
              ]}
            >
              <Text style={styles.statusText}>{run.status}</Text>
            </View>
          </View>

          <View style={styles.runStats}>
            <View style={styles.stat}>
              <Text style={styles.statValue}>
                {run.recordsProcessed}/{run.recordsReceived}
              </Text>
              <Text style={styles.statLabel}>Records</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statValue}>
                {formatDuration(run.startedAt, run.completedAt)}
              </Text>
              <Text style={styles.statLabel}>Duration</Text>
            </View>
            <View style={styles.stat}>
              <Text style={[styles.statValue, run.recordsFailed > 0 && styles.errorText]}>
                {run.recordsFailed}
              </Text>
              <Text style={styles.statLabel}>Failed</Text>
            </View>
          </View>

          <Text style={styles.timestamp}>{formatDate(run.startedAt)}</Text>

          {run.status === 'FAILED' && (
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => retryMutation.mutate(run.id)}
              disabled={retryMutation.isPending}
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}

      {runs.length === 0 && (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>📥</Text>
          <Text style={styles.emptyText}>No ingestion runs yet</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgPrimary,
    padding: spacing.md,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.bgPrimary,
  },
  runCard: {
    backgroundColor: colors.bgCard,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  runHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  providerName: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 20,
  },
  statusSuccess: {
    backgroundColor: `${colors.accentSuccess}20`,
  },
  statusWarning: {
    backgroundColor: `${colors.accentWarning}20`,
  },
  statusError: {
    backgroundColor: `${colors.accentError}20`,
  },
  statusInfo: {
    backgroundColor: `${colors.accentPrimary}20`,
  },
  statusText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  runStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
  },
  stat: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  errorText: {
    color: colors.accentError,
  },
  timestamp: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  retryButton: {
    marginTop: spacing.md,
    backgroundColor: colors.bgTertiary,
    padding: spacing.sm,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  retryButtonText: {
    fontSize: fontSize.sm,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  emptyState: {
    alignItems: 'center',
    padding: spacing.xl * 2,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: spacing.md,
  },
  emptyText: {
    fontSize: fontSize.md,
    color: colors.textMuted,
  },
});
