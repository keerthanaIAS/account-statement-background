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

import StatementWorker, {
  StatementStatus,
} from './modules/statement-worker/src';

export default function App() {
  const [status, setStatus] = useState('NOT_REQUESTED');
  const [pdfPath, setPdfPath] = useState('');
  const [loading, setLoading] = useState(false);
  const [scheduledAt, setScheduledAt] = useState('');
  const [completedAt, setCompletedAt] = useState('');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [workState, setWorkState] = useState('');

  async function requestNotificationPermission() {
    const current =
      await Notifications.getPermissionsAsync();

    if (current.status !== 'granted') {
      const requested =
        await Notifications.requestPermissionsAsync();

      if (requested.status !== 'granted') {
        Alert.alert(
          'Notification Permission',
          'Notifications are disabled. Enable them in Android settings to receive statement alerts.'
        );
      }
    }
  }

  async function refreshStatus() {
    try {
      const result: StatementStatus =
        await StatementWorker.getStatementStatus();

      setStatus(result.status || 'NOT_REQUESTED');
      setPdfPath(result.pdfPath || '');
      setScheduledAt(result.scheduledAt || '');
      setCompletedAt(result.completedAt || '');
      setError(result.error || '');
      setAttempt(result.runAttemptCount || 0);
      setWorkState(result.workState || '');

    } catch (e) {
      console.log('Status error:', e);
    }
  }

  async function scheduleStatement(
    simulateRetry: boolean,
    simulatePermanentFailure: boolean
  ) {
    try {
      setLoading(true);

      await requestNotificationPermission();

      const workId =
        await StatementWorker.scheduleStatement(
          'Shiv',
          '1234567890',
          simulateRetry,
          simulatePermanentFailure,
          5
        );

      setStatus('SCHEDULED');
      setPdfPath('');
      setError('');
      setAttempt(0);

      let testDescription = 'Normal statement generation';

      if (simulateRetry) {
        testDescription =
          'Temporary failure test: the worker will retry twice and then generate the PDF.';
      }

      if (simulatePermanentFailure) {
        testDescription =
          'Permanent failure test: the worker will fail without retrying.';
      }

      Alert.alert(
        'Statement Scheduled',
        `${testDescription}\n\nInitial delay: 5 minutes\nWork ID: ${workId}`
      );

      await refreshStatus();

    } catch (e) {
      Alert.alert(
        'Scheduling Error',
        String(e)
      );

    } finally {
      setLoading(false);
    }
  }

  async function rescheduleStatement() {
    try {
      setLoading(true);

      const workId =
        await StatementWorker.rescheduleStatement();

      setStatus('SCHEDULED');
      setPdfPath('');
      setError('');
      setAttempt(0);

      Alert.alert(
        'Statement Rescheduled',
        `A new statement job has been scheduled.\n\nDelay: 1 minute\nWork ID: ${workId}`
      );

      await refreshStatus();

    } catch (e) {
      Alert.alert(
        'Reschedule Error',
        String(e)
      );

    } finally {
      setLoading(false);
    }
  }

  async function cancelStatement() {
    try {
      setLoading(true);

      await StatementWorker.cancelStatement();

      setStatus('CANCELLED');

      Alert.alert(
        'Cancelled',
        'Background statement job cancelled.'
      );

      await refreshStatus();

    } catch (e) {
      Alert.alert(
        'Cancellation Error',
        String(e)
      );

    } finally {
      setLoading(false);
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
      await StatementWorker.openStatement();

    } catch (e) {
      Alert.alert(
        'Unable to Open PDF',
        String(e)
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
        Android WorkManager Retry and Failure Handling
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

        <Text style={styles.label}>
          WorkManager State
        </Text>

        <Text style={styles.value}>
          {workState || 'No job state'}
        </Text>

        <Text style={styles.label}>
          Execution Attempt
        </Text>

        <Text style={styles.value}>
          {attempt}
        </Text>

        {!!scheduledAt && (
          <>
            <Text style={styles.label}>
              Scheduled At
            </Text>

            <Text>
              {new Date(
                Number(scheduledAt)
              ).toLocaleString()}
            </Text>
          </>
        )}

        {!!completedAt && (
          <>
            <Text style={styles.label}>
              Last Completion / Failure Time
            </Text>

            <Text>
              {new Date(
                Number(completedAt)
              ).toLocaleString()}
            </Text>
          </>
        )}

        {!!error && (
          <>
            <Text style={styles.errorLabel}>
              Error / Retry Reason
            </Text>

            <Text style={styles.errorText}>
              {error}
            </Text>
          </>
        )}

      </View>

      {loading && (
        <ActivityIndicator
          size="large"
          color="#176B45"
        />
      )}

      <Button
        title="Schedule Normal Statement (5 Minutes)"
        onPress={() =>
          scheduleStatement(false, false)
        }
        disabled={loading}
      />

      <View style={styles.space} />

      <Button
        title="Test Automatic Retry (5 Minutes)"
        onPress={() =>
          scheduleStatement(true, false)
        }
        disabled={loading}
        color="#176B45"
      />

      <View style={styles.space} />

      <Button
        title="Test Permanent Failure (5 Minutes)"
        onPress={() =>
          scheduleStatement(false, true)
        }
        disabled={loading}
        color="#B00020"
      />

      <View style={styles.space} />

      <Button
        title="Refresh Status"
        onPress={refreshStatus}
        disabled={loading}
      />

      <View style={styles.space} />

      <Button
        title="Manually Reschedule Failed Statement (1 Minute)"
        onPress={rescheduleStatement}
        disabled={loading || status !== 'FAILED'}
        color="#176B45"
      />

      <View style={styles.space} />

      <Button
        title="Cancel Background Task"
        onPress={cancelStatement}
        disabled={loading}
        color="red"
      />

      <View style={styles.space} />

      <Button
        title="Open / Download Statement PDF"
        onPress={openStatement}
        disabled={loading || status !== 'COMPLETED' || !pdfPath}
      />

      <Text style={styles.footer}>
        The statement generation runs natively using Android WorkManager.
        Closing the app does not cancel scheduled work.
        Temporary failures can be retried automatically.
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

  errorLabel: {
    color: '#B00020',
    fontWeight: 'bold',
    marginTop: 12,
  },

  errorText: {
    color: '#B00020',
    marginTop: 5,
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