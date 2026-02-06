/**
 * Main database module for CogniCare
 * Exports all database functionality with proper initialization
 */

// Configuration and connection
export {
  DATABASE_CONFIG,
  initializeDatabase,
  getDatabase,
  closeDatabase,
  executeSQL
} from './config';

// Schema definitions
export {
  CREATE_TABLES,
  CREATE_INDEXES,
  INITIALIZATION_STATEMENTS,
  CREATE_USER_TABLE,
  CREATE_TASK_TABLE,
  CREATE_TRIAL_LOG_TABLE,
  CREATE_METRIC_TABLE,
  CREATE_CAREGIVER_PATIENT_LINK_TABLE,
  CREATE_USER_TASK_DIFFICULTY_TABLE,
  CREATE_EXPORT_AUDIT_TABLE
} from './schema';

// Database initialization
export {
  initializeSchema,
  isSchemaInitialized,
  getDatabaseInfo,
  verifyDatabaseIntegrity,
  ensureDatabaseInitialized
} from './init';

// Transaction management
export {
  executeTransaction,
  executeBatchTransaction,
  executeSafeSQL,
  executeTransactionWithConnectionManagement,
  executeTransactionWithRetry,
  getConnectionManager,
  performHealthCheck
} from './transactions';
export type { TransactionResult, TransactionCallback } from './transactions';

// Error handling and recovery
export {
  DatabaseError,
  DatabaseErrorType,
  DatabaseRecoveryManager,
  classifyDatabaseError,
  handleDatabaseError,
  withErrorHandling
} from './errorHandling';

// Type definitions
export type {
  User,
  Task,
  TrialLog,
  Metric,
  CaregiverPatientLink,
  ExportAudit,
  UserRole,
  TaskType,
  QCFlag,
  MetricType,
  ExportType,
  TimePeriod,
  Demographics,
  BaselineScores,
  ConsentFlags,
  DeviceMetadata,
  TaskConfiguration
} from '../types';