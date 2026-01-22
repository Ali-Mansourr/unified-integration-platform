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

export function ProvidersScreen() {
  const queryClient = useQueryClient();

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['providers'],
    queryFn: api.getProviders,
  });

  const healthCheckMutation = useMutation({
    mutationFn: api.checkProviderHealth,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['providers'] });
    },
  });

  const triggerIngestionMutation = useMutation({
    mutationFn: api.triggerIngestion,
    onSuccess: () => {
      Alert.alert('Success', 'Ingestion triggered successfully');
    },
    onError: (error: any) => {
      Alert.alert('Error', error.message || 'Failed to trigger ingestion');
    },
  });

  const providers = data?.data || [];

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
      {providers.map((provider: any) => (
        <View key={provider.id} style={styles.providerCard}>
          <View style={styles.providerHeader}>
            <View style={styles.providerInfo}>
              <Text style={styles.providerIcon}>
                {provider.type === 'POLLING' ? '🔄' : '📡'}
              </Text>
              <View>
                <Text style={styles.providerName}>{provider.name}</Text>
                <Text style={styles.providerCode}>{provider.code}</Text>
              </View>
            </View>
            <View
              style={[
                styles.statusBadge,
                provider.status === 'ACTIVE' && styles.statusActive,
                provider.status === 'DEGRADED' && styles.statusDegraded,
                (provider.status === 'FAILED' || provider.status === 'INACTIVE') &&
                  styles.statusFailed,
              ]}
            >
              <Text style={styles.statusText}>{provider.status}</Text>
            </View>
          </View>

          <View style={styles.healthBar}>
            <View
              style={[
                styles.healthFill,
                { width: `${provider.healthScore}%` },
                provider.healthScore >= 80 && styles.healthGood,
                provider.healthScore >= 50 &&
                  provider.healthScore < 80 &&
                  styles.healthMedium,
                provider.healthScore < 50 && styles.healthBad,
              ]}
            />
          </View>
          <Text style={styles.healthLabel}>
            Health: {provider.healthScore?.toFixed(0)}%
          </Text>

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => healthCheckMutation.mutate(provider.id)}
              disabled={healthCheckMutation.isPending}
            >
              <Text style={styles.actionButtonText}>Check Health</Text>
            </TouchableOpacity>

            {provider.type === 'POLLING' && (
              <TouchableOpacity
                style={[styles.actionButton, styles.primaryButton]}
                onPress={() => triggerIngestionMutation.mutate(provider.code)}
                disabled={triggerIngestionMutation.isPending}
              >
                <Text style={[styles.actionButtonText, styles.primaryButtonText]}>
                  Trigger
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ))}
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
  providerCard: {
    backgroundColor: colors.bgCard,
    borderRadius: 12,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  providerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },
  providerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  providerIcon: {
    fontSize: 32,
  },
  providerName: {
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  providerCode: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    fontFamily: 'monospace',
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 20,
  },
  statusActive: {
    backgroundColor: `${colors.accentSuccess}20`,
  },
  statusDegraded: {
    backgroundColor: `${colors.accentWarning}20`,
  },
  statusFailed: {
    backgroundColor: `${colors.accentError}20`,
  },
  statusText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  healthBar: {
    height: 6,
    backgroundColor: colors.bgSecondary,
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: spacing.xs,
  },
  healthFill: {
    height: '100%',
    borderRadius: 3,
  },
  healthGood: {
    backgroundColor: colors.accentSuccess,
  },
  healthMedium: {
    backgroundColor: colors.accentWarning,
  },
  healthBad: {
    backgroundColor: colors.accentError,
  },
  healthLabel: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionButton: {
    flex: 1,
    backgroundColor: colors.bgTertiary,
    padding: spacing.sm,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  primaryButton: {
    backgroundColor: colors.accentPrimary,
    borderColor: colors.accentPrimary,
  },
  actionButtonText: {
    fontSize: fontSize.sm,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  primaryButtonText: {
    color: colors.bgPrimary,
  },
});
