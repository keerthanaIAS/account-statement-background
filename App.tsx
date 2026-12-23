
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
  const [completedAt, setCompletedAt] = useState('');

  async function requestNotificationPermission() {
    const current =
      await Notifications.getPermissionsAsync();

    if (current.status !== 'granted') {
      const requested =
        await Notifications.requestPermissionsAsync();

      if (requested.status !== 'granted') {
        Alert.alert(
          'Notification Permission',
          'Notifications are disabled. You can still generate the statement.'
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

      if (result.status === 'FAILED' && result.error) {
        console.log('Statement generation failed:', result.error);
      }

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
      setPdfPath('');
      setCompletedAt('');

      Alert.alert(
        'Statement Scheduled',
        `Account statement will be generated after a minimum delay of 5 minutes.\n\nWork ID: ${workId}`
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
      setPdfPath('');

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
      await StatementWorker.openStatement();

    } catch (error) {
      Alert.alert(
        'Unable to Open PDF',
        `${String(error)}\n\nCheck that an Android PDF viewer is installed.`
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
          <Text style={styles.dateText}>
            Scheduled At: {
              new Date(
                Number(scheduledAt)
              ).toLocaleString()
            }
          </Text>
        )}

        {!!completedAt && (
          <Text style={styles.dateText}>
            Completed At: {
              new Date(
                Number(completedAt)
              ).toLocaleString()
            }
          </Text>
        )}

        {status === 'COMPLETED' && (
          <Text style={styles.successText}>
            PDF generated successfully.
          </Text>
        )}

        {status === 'FAILED' && (
          <Text style={styles.errorText}>
            PDF generation failed. Check native worker logs.
          </Text>
        )}
      </View>

      {loading && (
        <ActivityIndicator size="large" />
      )}

      <Button
        title="Generate Statement (5 Minutes)"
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
        title="Open Downloaded Statement PDF"
        onPress={openStatement}
        disabled={status !== 'COMPLETED' || !pdfPath}
      />

      <Text style={styles.footer}>
        The statement is generated by native Android WorkManager
        and saved in Downloads/AccountStatements.
        Closing the app does not cancel normal scheduled work.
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

  dateText: {
    marginTop: 8,
    color: '#555',
  },

  successText: {
    color: '#176B45',
    marginTop: 12,
    fontWeight: '600',
  },

  errorText: {
    color: 'red',
    marginTop: 12,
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
