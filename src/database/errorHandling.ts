/**
 * Database error handling and recovery mechanisms for CogniCare
 * Provides robust error handling for clinical data integrity
 */

import { getDatabase, closeDatabase, initializeDatabase } from './config';
import { ensureDatabaseInitialized, verifyDatabaseIntegrity } from './init';

/**
 * Database error types
 */
export enum DatabaseErrorType {
  CONNECTION_FAILED = 'CONNECTION_FAILED',
  TRANSACTION_FAILED = 'TRANSACTION_FAILED',
  CONSTRAINT_VIOLATION = 'CONSTRAINT_VIOLATION',
  CORRUPTION_DETECTED = 'CORRUPTION_DETECTED',
  DISK_FULL = 'DISK_FULL',
  PERMISSION_DENIED = 'PERMISSION_DENIED',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR'
}

/**
 * Enhanced database error class
 */
export class DatabaseError extends Error {
  public readonly type: DatabaseErrorType;
  public readonly originalError: Error | undefined;
  public readonly sqlStatement: string | undefined;
  public readonly parameters: any[] | undefined;
  public readonly timestamp: Date;

  constructor(
    type: DatabaseErrorType,
    message: string,
    originalError?: Error,
    sqlStatement?: string,
    parameters?: any[]
  ) {
    super(message);
    this.name = 'DatabaseError';
    this.type = type;
    this.originalError = originalError;
    this.sqlStatement = sqlStatement;
    this.parameters = parameters;
    this.timestamp = new Date();
  }
}

/**
 * Classify SQLite errors into specific types
 */
export const classifyDatabaseError = (error: any, sqlStatement?: string): DatabaseError => {
  const errorMessage = error?.message || String(error);
  const errorCode = error?.code;

  // Check for specific SQLite error patterns
  if (errorMessage.includes('database is locked') || errorCode === 'SQLITE_BUSY') {
    return new DatabaseError(
      DatabaseErrorType.CONNECTION_FAILED,
      'Database is locked or busy',
      error,
      sqlStatement
    );
  }

  if (errorMessage.includes('constraint') || errorCode === 'SQLITE_CONSTRAINT') {
    return new DatabaseError(
      DatabaseErrorType.CONSTRAINT_VIOLATION,
      'Database constraint violation',
      error,
      sqlStatement
    );
  }

  if (errorMessage.includes('corrupt') || errorMessage.includes('malformed') || errorCode === 'SQLITE_CORRUPT') {
    return new DatabaseError(
      DatabaseErrorType.CORRUPTION_DETECTED,
      'Database corruption detected',
      error,
      sqlStatement
    );
  }

  if ((errorMessage.includes('disk') && errorMessage.includes('space')) || errorCode === 'SQLITE_FULL') {
    return new DatabaseError(
      DatabaseErrorType.DISK_FULL,
      'Insufficient disk space',
      error,
      sqlStatement
    );
  }

  if (errorMessage.includes('permission') || errorCode === 'SQLITE_PERM') {
    return new DatabaseError(
      DatabaseErrorType.PERMISSION_DENIED,
      'Database permission denied',
      error,
      sqlStatement
    );
  }

  return new DatabaseError(
    DatabaseErrorType.UNKNOWN_ERROR,
    `Unknown database error: ${errorMessage}`,
    error,
    sqlStatement
  );
};

/**
 * Recovery strategies for different error types
 */
export class DatabaseRecoveryManager {
  private static instance: DatabaseRecoveryManager;
  private recoveryAttempts = new Map<DatabaseErrorType, number>();
  private maxRecoveryAttempts = 3;

  static getInstance(): DatabaseRecoveryManager {
    if (!DatabaseRecoveryManager.instance) {
      DatabaseRecoveryManager.instance = new DatabaseRecoveryManager();
    }
    return DatabaseRecoveryManager.instance;
  }

  /**
   * Attempt to recover from database error
   */
  async attemptRecovery(error: DatabaseError): Promise<boolean> {
    const attempts = this.recoveryAttempts.get(error.type) || 0;
    
    if (attempts >= this.maxRecoveryAttempts) {
      console.error(`Maximum recovery attempts exceeded for error type: ${error.type}`);
      return false;
    }

    this.recoveryAttempts.set(error.type, attempts + 1);

    try {
      switch (error.type) {
        case DatabaseErrorType.CONNECTION_FAILED:
          return await this.recoverConnectionFailure();
        
        case DatabaseErrorType.CORRUPTION_DETECTED:
          return await this.recoverFromCorruption();
        
        case DatabaseErrorType.CONSTRAINT_VIOLATION:
          return await this.recoverFromConstraintViolation(error);
        
        case DatabaseErrorType.DISK_FULL:
          return await this.recoverFromDiskFull();
        
        default:
          console.log(`No specific recovery strategy for error type: ${error.type}`);
          return false;
      }
    } catch (recoveryError) {
      console.error('Recovery attempt failed:', recoveryError);
      return false;
    }
  }

  /**
   * Recover from connection failures
   */
  private async recoverConnectionFailure(): Promise<boolean> {
    try {
      console.log('Attempting to recover from connection failure...');
      
      // Close existing connections
      await closeDatabase();
      
      // Wait before reconnecting
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Reinitialize database
      await initializeDatabase();
      
      // Verify connection works
      const db = await getDatabase();
      await new Promise<void>((resolve, reject) => {
        db.transaction(
          (tx) => {
            tx.executeSql('SELECT 1', [], () => resolve(), (_, error) => {
              reject(error);
              return false;
            });
          },
          (error) => reject(error),
          () => resolve()
        );
      });

      console.log('Connection recovery successful');
      return true;
    } catch (error) {
      console.error('Connection recovery failed:', error);
      return false;
    }
  }

  /**
   * Recover from database corruption
   */
  private async recoverFromCorruption(): Promise<boolean> {
    try {
      console.log('Attempting to recover from database corruption...');
      
      // First, try integrity check
      const isIntegrityOk = await verifyDatabaseIntegrity();
      if (isIntegrityOk) {
        console.log('Database integrity check passed, corruption may be resolved');
        return true;
      }

      // If corruption is confirmed, we need to reinitialize
      console.warn('Database corruption confirmed, reinitializing schema...');
      
      await closeDatabase();
      await ensureDatabaseInitialized();
      
      console.log('Database reinitialization completed');
      return true;
    } catch (error) {
      console.error('Corruption recovery failed:', error);
      return false;
    }
  }

  /**
   * Recover from constraint violations
   */
  private async recoverFromConstraintViolation(error: DatabaseError): Promise<boolean> {
    console.log('Constraint violation detected:', error.message);
    
    // Log the violation for debugging
    console.warn('SQL Statement:', error.sqlStatement);
    console.warn('Parameters:', error.parameters);
    
    // Constraint violations usually indicate application logic errors
    // We don't automatically "fix" these as they protect data integrity
    return false;
  }

  /**
   * Recover from disk full errors
   */
  private async recoverFromDiskFull(): Promise<boolean> {
    try {
      console.log('Attempting to recover from disk full error...');
      
      // In a real app, you might implement cleanup strategies here
      // For now, we just log the issue
      console.warn('Disk space is full. Manual intervention required.');
      
      return false;
    } catch (error) {
      console.error('Disk full recovery failed:', error);
      return false;
    }
  }

  /**
   * Reset recovery attempt counters
   */
  resetRecoveryCounters(): void {
    this.recoveryAttempts.clear();
  }

  /**
   * Get recovery statistics
   */
  getRecoveryStats(): Map<DatabaseErrorType, number> {
    return new Map(this.recoveryAttempts);
  }
}

/**
 * Enhanced error handler with recovery
 */
export const handleDatabaseError = async (
  error: any,
  sqlStatement?: string,
  parameters?: any[]
): Promise<{ recovered: boolean; classifiedError: DatabaseError }> => {
  const classifiedError = classifyDatabaseError(error, sqlStatement);
  
  console.error('Database error occurred:', {
    type: classifiedError.type,
    message: classifiedError.message,
    sql: sqlStatement,
    params: parameters,
    timestamp: classifiedError.timestamp
  });

  const recoveryManager = DatabaseRecoveryManager.getInstance();
  const recovered = await recoveryManager.attemptRecovery(classifiedError);

  return { recovered, classifiedError };
};

/**
 * Wrapper for safe database operations with error handling
 */
export const withErrorHandling = async <T>(
  operation: () => Promise<T>,
  sqlStatement?: string,
  parameters?: any[]
): Promise<{ success: boolean; data?: T; error?: DatabaseError }> => {
  try {
    const data = await operation();
    return { success: true, data };
  } catch (error) {
    const { recovered, classifiedError } = await handleDatabaseError(error, sqlStatement, parameters);
    
    if (recovered) {
      // Retry the operation after recovery
      try {
        const data = await operation();
        return { success: true, data };
      } catch (retryError) {
        const retryClassifiedError = classifyDatabaseError(retryError, sqlStatement);
        return { success: false, error: retryClassifiedError };
      }
    }
    
    return { success: false, error: classifiedError };
  }
};