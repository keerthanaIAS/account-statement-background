import { NativeModule, requireNativeModule } from 'expo';

declare class StatementWorkerModule extends NativeModule<{}> {}

export default requireNativeModule<StatementWorkerModule>('StatementWorker');
