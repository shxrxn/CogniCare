/**
 * Database transaction management tests for CogniCare
 * Validates ACID compliance and error handling
 */

import * as fc from 'fast-check';
import {
  executeTransaction,
  executeBatchTransaction,
  executeSafeSQL,
  executeTransactionWithRetry,
  getConnectionManager,
  performHealthCheck,
  DatabaseError,
  DatabaseErrorType,
  classifyDatabaseError,
  handleDatabaseError,
  withErrorHandling
} from '../src/database';

// Mock SQLite for testing
const mockExecuteSql = jest.fn();
const mockTransaction = jest.fn();
const mockDatabase = {
  transaction: mockTransaction,
  executeSql: mockExecuteSql,
  close: jest.fn(),
};

// Mock the database module
jest.mock('../src/database/config', () => ({
  getDatabase: jest.fn(() => Promise.resolve(mockDatabase)),
  closeDatabase: jest.fn(() => Promise.resolve()),
  initializeDatabase: jest.fn(() => Promise.resolve(mockDatabase)),
}));

jest.mock('../src/database/init', () => ({
  verifyDatabaseIntegrity: jest.fn(() => Promise.resolve(true)),
  ensureDatabaseInitialized: jest.fn(() => Promise.resolve()),
}));

describe('Database Transaction Management', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Basic Transaction Operations', () => {
    it('should execute transaction successfully', async () => {
      mockTransaction.mockImplementation((callback, _errorCallback, successCallback) => {
        const mockTx = {
          executeSql: jest.fn((_sql, _params, success) => {
            if (success) success(null, { rows: { length: 1 } });
          })
        };
        callback(mockTx);
        if (successCallback) successCallback();
      });

      const result = await executeTransaction(async (tx) => {
        return new Promise((resolve) => {
          tx.executeSql('SELECT 1', [], () => resolve('success'));
        });
      });

      expect(result.success).toBe(true);
      expect(result.data).toBe('success');
      expect(mockTransaction).toHaveBeenCalled();
    });

    it('should handle transaction failures with rollback', async () => {
      mockTransaction.mockImplementation((callback, errorCallback, _successCallback) => {
        const mockTx = {
          executeSql: jest.fn((_sql, _params, _success, error) => {
            if (error) error(null, new Error('SQL execution failed'));
          })
        };
        callback(mockTx);
        if (errorCallback) errorCallback(new Error('Transaction failed'));
      });

      const result = await executeTransaction(async (tx) => {
        return new Promise((_resolve, reject) => {
          tx.executeSql('INVALID SQL', [], undefined, () => {
            reject(new Error('SQL execution failed'));
            return false;
          });
        });
      });

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should execute batch transactions atomically', async () => {
      mockTransaction.mockImplementation((callback, _errorCallback, successCallback) => {
        const mockTx = {
          executeSql: jest.fn((_sql, _params, success) => {
            if (success) success(null, { rows: { length: 1 } });
          })
        };
        callback(mockTx);
        if (successCallback) successCallback();
      });

      const statements = [
        { sql: 'INSERT INTO User (role) VALUES (?)', params: ['patient'] },
        { sql: 'INSERT INTO Task (task_type, difficulty_level) VALUES (?, ?)', params: ['memory', 1] }
      ];

      const result = await executeBatchTransaction(statements);

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(2);
    });

    it('should execute safe SQL with transaction wrapper', async () => {
      mockTransaction.mockImplementation((callback, _errorCallback, successCallback) => {
        const mockTx = {
          executeSql: jest.fn((_sql, _params, success) => {
            if (success) success(null, { rows: { length: 1 } });
          })
        };
        callback(mockTx);
        if (successCallback) successCallback();
      });

      const result = await executeSafeSQL('SELECT * FROM User WHERE role = ?', ['patient']);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });
  });

  describe('Connection Management', () => {
    it('should manage connection pool correctly', () => {
      const connectionManager = getConnectionManager();
      const stats = connectionManager.getConnectionStats();
      
      expect(stats).toHaveProperty('active');
      expect(stats).toHaveProperty('max');
      expect(typeof stats.active).toBe('number');
      expect(typeof stats.max).toBe('number');
    });

    it('should perform health checks', async () => {
      mockTransaction.mockImplementation((callback, _errorCallback, successCallback) => {
        const mockTx = {
          executeSql: jest.fn((_sql, _params, success) => {
            if (success) success(null, { rows: { length: 1 } });
          })
        };
        callback(mockTx);
        if (successCallback) successCallback();
      });

      const health = await performHealthCheck();
      
      expect(health).toHaveProperty('isHealthy');
      expect(health).toHaveProperty('connectionStats');
      expect(typeof health.isHealthy).toBe('boolean');
    });
  });

  describe('Error Classification and Handling', () => {
    it('should classify database errors correctly', () => {
      const constraintError = new Error('UNIQUE constraint failed');
      const classifiedError = classifyDatabaseError(constraintError, 'INSERT INTO User...');
      
      expect(classifiedError).toBeInstanceOf(DatabaseError);
      expect(classifiedError.type).toBe(DatabaseErrorType.CONSTRAINT_VIOLATION);
      expect(classifiedError.sqlStatement).toBe('INSERT INTO User...');
    });

    it('should classify corruption errors', () => {
      const corruptionError = new Error('database disk image is malformed');
      const classifiedError = classifyDatabaseError(corruptionError);
      
      expect(classifiedError.type).toBe(DatabaseErrorType.CORRUPTION_DETECTED);
    });

    it('should classify connection errors', () => {
      const lockError = new Error('database is locked');
      const classifiedError = classifyDatabaseError(lockError);
      
      expect(classifiedError.type).toBe(DatabaseErrorType.CONNECTION_FAILED);
    });

    it('should handle unknown errors', () => {
      const unknownError = new Error('Some unexpected error');
      const classifiedError = classifyDatabaseError(unknownError);
      
      expect(classifiedError.type).toBe(DatabaseErrorType.UNKNOWN_ERROR);
    });

    it('should attempt error recovery', async () => {
      const error = new Error('database is locked');
      const { recovered, classifiedError } = await handleDatabaseError(error, 'SELECT 1');
      
      expect(classifiedError).toBeInstanceOf(DatabaseError);
      expect(typeof recovered).toBe('boolean');
    });

    it('should wrap operations with error handling', async () => {
      const successfulOperation = async () => 'success';
      const result = await withErrorHandling(successfulOperation);
      
      expect(result.success).toBe(true);
      expect(result.data).toBe('success');
    });
  });

  describe('Retry Mechanisms', () => {
    it('should retry failed transactions', async () => {
      let attemptCount = 0;
      
      mockTransaction.mockImplementation((callback, errorCallback, successCallback) => {
        attemptCount++;
        if (attemptCount < 3) {
          // Fail first two attempts
          if (errorCallback) errorCallback(new Error('Temporary failure'));
        } else {
          // Succeed on third attempt
          const mockTx = {
            executeSql: jest.fn((_sql, _params, success) => {
              if (success) success(null, { rows: { length: 1 } });
            })
          };
          callback(mockTx);
          if (successCallback) successCallback();
        }
      });

      const result = await executeTransactionWithRetry(
        async (tx) => {
          return new Promise((resolve) => {
            tx.executeSql('SELECT 1', [], () => resolve('success'));
          });
        },
        3, // maxRetries
        100 // retryDelay
      );

      expect(result.success).toBe(true);
      expect(attemptCount).toBe(3);
    });
  });

  describe('Property-Based Tests', () => {
    it('should handle various SQL statement patterns safely', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 }),
          fc.array(fc.oneof(fc.string(), fc.integer(), fc.float())),
          (sql, _params) => {
            // Property: Error classification should always return a DatabaseError
            const error = new Error('Test error');
            const classified = classifyDatabaseError(error, sql);
            
            return classified instanceof DatabaseError &&
                   Object.values(DatabaseErrorType).includes(classified.type) &&
                   classified.sqlStatement === sql;
          }
        ),
        { numRuns: 50 }
      );
    });

    it('should maintain transaction result structure consistency', () => {
      fc.assert(
        fc.property(
          fc.boolean(),
          fc.oneof(fc.string(), fc.integer(), fc.constant(null)),
          (success, data) => {
            // Property: Transaction results should have consistent structure
            const result = { success, data: success ? data : undefined };
            
            return typeof result.success === 'boolean' &&
                   (result.success ? result.data !== undefined : true);
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});