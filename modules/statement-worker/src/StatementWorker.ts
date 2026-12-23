import { requireNativeModule } from 'expo-modules-core';

export type StatementStatus = {
  status: string | null;
  workState: string | null;
  workId: string | null;
  runAttemptCount: number | null;
  pdfPath: string | null;
  scheduledAt: string | null;
  completedAt: string | null;
  error: string | null;
};

type StatementWorkerType = {
  scheduleStatement(
    accountName: string,
    accountNumber: string,
    simulateRetry: boolean,
    simulatePermanentFailure: boolean,
    delayMinutes: number
  ): Promise<string>;

  getStatementStatus(): Promise<StatementStatus>;

  rescheduleStatement(): Promise<string>;

  openStatement(): Promise<boolean>;

  cancelStatement(): Promise<boolean>;
};

export default requireNativeModule<StatementWorkerType>(
  'StatementWorker'
);