
import React, { useEffect, useState } from 'react';

import {
  View,
  Text,
  Button,
  StyleSheet,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';

import * as Notifications from 'expo-notifications';
import * as Sharing from 'expo-sharing';

import StatementWorker from './modules/statement-worker/src';

type StatementStatus = {
  status: string | null;
  pdfPath: string | null;
  scheduledAt: string | null;
  completedAt: string | null;
  error: string | null;
};

export default function App() {
  const [status, setStatus] = useState('NOT_REQUESTED');
  const [pdfPath, setPdfPath] = useState('');
  const [loading, setLoading] = useState(false);
  const [scheduledAt, setScheduledAt] = useState('');

  async function requestNotificationPermission() {
    const current =
      await Notifications.getPermissionsAsync();

    if (current.status !== 'granted') {
      await Notifications.requestPermissionsAsync();
    }
  }

  async function refreshStatus() {
    try {
      const result: StatementStatus =
        await StatementWorker.getStatementStatus();

      setStatus(result.status || 'NOT_REQUESTED');
      setPdfPath(result.pdfPath || '');
      setScheduledAt(result.scheduledAt || '');

    } catch (error) {
      console.log('Status error:', error);
    }
  }

  async function generateStatement() {
    try {
      setLoading(true);

      await requestNotificationPermission();

      const workId =
        await StatementWorker.scheduleStatement(
          'Shiv',
          '1234567890'
        );

      setStatus('SCHEDULED');

      Alert.alert(
        'Statement Scheduled',
        `Account statement will be generated after 30 minutes.\n\nWork ID: ${workId}`
      );

      await refreshStatus();

    } catch (error) {
      Alert.alert(
        'Error',
        String(error)
      );

    } finally {
      setLoading(false);
    }
  }

  async function cancelStatement() {
    try {
      await StatementWorker.cancelStatement();

      setStatus('CANCELLED');

      Alert.alert(
        'Cancelled',
        'Background statement job cancelled.'
      );

    } catch (error) {
      Alert.alert('Error', String(error));
    }
  }

  async function openStatement() {
    if (!pdfPath) {
      Alert.alert(
        'No PDF',
        'Statement has not been generated yet.'
      );
      return;
    }

    try {
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(
          `file://${pdfPath}`,
          {
            mimeType: 'application/pdf',
            dialogTitle: 'Account Statement',
          }
        );
      } else {
        Alert.alert(
          'PDF Generated',
          `Saved at:\n${pdfPath}`
        );
      }

    } catch (error) {
      Alert.alert(
        'PDF Error',
        String(error)
      );
    }
  }

  useEffect(() => {
    refreshStatus();

    const interval = setInterval(
      refreshStatus,
      5000
    );

    return () => clearInterval(interval);
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>
        Account Statement POC
      </Text>

      <Text style={styles.subtitle}>
        Android WorkManager Background Execution
      </Text>

      <View style={styles.card}>
        <Text style={styles.label}>
          Account Holder
        </Text>

        <Text style={styles.value}>
          Shiv
        </Text>

        <Text style={styles.label}>
          Account Number
        </Text>

        <Text style={styles.value}>
          1234567890
        </Text>

        <Text style={styles.label}>
          Statement Period
        </Text>

        <Text style={styles.value}>
          December 2026
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>
          Background Task Status
        </Text>

        <Text style={styles.status}>
          {status}
        </Text>

        {!!scheduledAt && (
          <Text>
            Scheduled At: {new Date(
              Number(scheduledAt)
            ).toLocaleString()}
          </Text>
        )}
      </View>

      {loading && (
        <ActivityIndicator size="large" />
      )}

      <Button
        title="Generate Statement (30 Minutes)"
        onPress={generateStatement}
        disabled={loading}
      />

      <View style={styles.space} />

      <Button
        title="Refresh Status"
        onPress={refreshStatus}
      />

      <View style={styles.space} />

      <Button
        title="Cancel Background Task"
        onPress={cancelStatement}
        color="red"
      />

      <View style={styles.space} />

      <Button
        title="View / Share Statement PDF"
        onPress={openStatement}
        disabled={status !== 'COMPLETED'}
      />

      <Text style={styles.footer}>
        The statement generation runs natively in Android.
        Closing the app does not cancel WorkManager.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 24,
    backgroundColor: '#F3F6FA',
    justifyContent: 'center',
  },

  title: {
    fontSize: 26,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 10,
  },

  subtitle: {
    textAlign: 'center',
    color: '#666',
    marginBottom: 25,
  },

  card: {
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 12,
    marginBottom: 20,
  },

  label: {
    color: '#666',
    marginTop: 8,
  },

  value: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },

  status: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#176B45',
    marginVertical: 10,
  },

  space: {
    height: 15,
  },

  footer: {
    textAlign: 'center',
    marginTop: 30,
    color: '#666',
  },
});
