export interface CheckResult {
  name: string;
  status: 'pass' | 'fail' | 'info' | 'warn';
  message: string;
  fix?: string;
}
