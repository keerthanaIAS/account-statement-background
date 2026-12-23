
import { requireNativeModule } from 'expo-modules-core';

type StatementStatus = {
  status: string | null;
  pdfPath: string | null;
  scheduledAt: string | null;
  completedAt: string | null;
  error: string | null;
};

type StatementWorkerType = {
  scheduleStatement(
    accountName: string,
    accountNumber: string
  ): Promise<string>;

  getStatementStatus(): Promise<StatementStatus>;

  cancelStatement(): Promise<boolean>;
};

export default requireNativeModule<StatementWorkerType>(
  'StatementWorker'
);
