import { registerWebModule, NativeModule } from 'expo';

class StatementWorkerModule extends NativeModule<{}> {}

export default registerWebModule(StatementWorkerModule, 'StatementWorkerModule');
