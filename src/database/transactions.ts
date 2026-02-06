/**
 * Transaction management module for CogniCare database
 * Provides ACID-compliant transaction utilities for clinical data integrity
 */

import SQLite from 'react-native-sqlite-storage';
import { getDatabase } from './config';

/**
 * Transaction result interface
 */
export interface TransactionResult<T = any> {
  success: boolean;
  data?: T;
  error?: Error;
}

/**
 * Transaction callback function type
 */
export type TransactionCallback<T = any> = (tx: SQLite.Transaction) => Promise<T> | T;

/**
 * Execute a database transaction with ACID compliance
 * Automatically handles rollback on errors and commit on success
 * 
 * @param callback Function to execute within the transaction
 * @returns Promise<TransactionResult<T>>
 */
export const executeTransaction = async <T = any>(
  callback: TransactionCallback<T>
): Promise<TransactionResult<T>> => {
  try {
    const db = await getDatabase();
    
    return new Promise<TransactionResult<T>>((resolve) => {
      db.transaction(
        async (tx) => {
          try {
            const result = await callback(tx);
            resolve({ success: true, data: result });
          } catch (error) {
            console.error('Transaction callback error:', error);
            resolve({ 
              success: false, 
              error: error instanceof Error ? error : new Error(String(error))
            });
          }
        },
        (error) => {
          console.error('Transaction failed:', error);
          resolve({ 
            success: false, 
            error: error instanceof Error ? error : new Error(String(error))
          });
        },
        () => {
          // Transaction committed successfully
          console.log('Transaction committed successfully');
        }
      );
    });
  } catch (error) {
    console.error('Database transaction setup failed:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error : new Error(String(error))
    };
  }
};

/**
 * Execute multiple SQL statements in a single transaction
 * Ensures all statements succeed or all are rolled back
 * 
 * @param statements Array of SQL statements with parameters
 * @returns Promise<TransactionResult<SQLite.ResultSet[]>>
 */
export const executeBatchTransaction = async (
  statements: Array<{ sql: string; params?: any[] }>
): Promise<TransactionResult<SQLite.ResultSet[]>> => {
  return executeTransaction(async (tx) => {
    const results: SQLite.ResultSet[] = [];
    
    for (const statement of statements) {
      const result = await new Promise<SQLite.ResultSet>((resolve, reject) => {
        tx.executeSql(
          statement.sql,
          statement.params || [],
          (_, result) => resolve(result),
          (_, error) => {
            reject(error);
            return false; // Trigger rollback
          }
        );
      });
      results.push(result);
    }
    
    return results;
  });
};

/**
 * Execute a single SQL statement with transaction safety
 * Wraps single statements in transactions for ACID compliance
 * 
 * @param sql SQL statement
 * @param params Statement parameters
 * @returns Promise<TransactionResult<SQLite.ResultSet>>
 */
export const executeSafeSQL = async (
  sql: string,
  params: any[] = []
): Promise<TransactionResult<SQLite.ResultSet>> => {
  return executeTransaction(async (tx) => {
    return new Promise<SQLite.ResultSet>((resolve, reject) => {
      tx.executeSql(
        sql,
        params,
        (_, result) => resolve(result),
        (_, error) => {
          reject(error);
          return false; // Trigger rollback
        }
      );
    });
  });
};

/**
 * Connection pool management for concurrent operations
 */
class ConnectionManager {
  private static instance: ConnectionManager;
  private connectionCount = 0;
  private maxConnections = 5;
  private activeConnections = new Set<SQLite.SQLiteDatabase>();

  static getInstance(): ConnectionManager {
    if (!ConnectionManager.instance) {
      ConnectionManager.instance = new ConnectionManager();
    }
    return ConnectionManager.instance;
  }

  async acquireConnection(): Promise<SQLite.SQLiteDatabase> {
    if (this.connectionCount >= this.maxConnections) {
      throw new Error('Maximum database connections exceeded');
    }

    const db = await getDatabase();
    this.activeConnections.add(db);
    this.connectionCount++;
    
    console.log(`Database connection acquired. Active: ${this.connectionCount}/${this.maxConnections}`);
    return db;
  }

  releaseConnection(db: SQLite.SQLiteDatabase): void {
    if (this.activeConnections.has(db)) {
      this.activeConnections.delete(db);
      this.connectionCount--;
      console.log(`Database connection released. Active: ${this.connectionCount}/${this.maxConnections}`);
    }
  }

  getConnectionStats(): { active: number; max: number } {
    return {
      active: this.connectionCount,
      max: this.maxConnections
    };
  }
}

/**
 * Get connection manager instance
 */
export const getConnectionManager = (): ConnectionManager => {
  return ConnectionManager.getInstance();
};

/**
 * Execute transaction with connection management
 * Ensures proper connection lifecycle management
 * 
 * @param callback Transaction callback
 * @returns Promise<TransactionResult<T>>
 */
export const executeTransactionWithConnectionManagement = async <T = any>(
  callback: TransactionCallback<T>
): Promise<TransactionResult<T>> => {
  const connectionManager = getConnectionManager();
  let db: SQLite.SQLiteDatabase | null = null;

  try {
    db = await connectionManager.acquireConnection();
    
    return new Promise<TransactionResult<T>>((resolve) => {
      db!.transaction(
        async (tx) => {
          try {
            const result = await callback(tx);
            resolve({ success: true, data: result });
          } catch (error) {
            console.error('Managed transaction callback error:', error);
            resolve({ 
              success: false, 
              error: error instanceof Error ? error : new Error(String(error))
            });
          }
        },
        (error) => {
          console.error('Managed transaction failed:', error);
          resolve({ 
            success: false, 
            error: error instanceof Error ? error : new Error(String(error))
          });
        },
        () => {
          console.log('Managed transaction committed successfully');
        }
      );
    });
  } catch (error) {
    console.error('Managed transaction setup failed:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error : new Error(String(error))
    };
  } finally {
    if (db) {
      connectionManager.releaseConnection(db);
    }
  }
};

/**
 * Database health check utilities
 */
export const performHealthCheck = async (): Promise<{
  isHealthy: boolean;
  connectionStats: { active: number; max: number };
  lastError?: Error;
}> => {
  try {
    // Test basic connectivity
    const result = await executeSafeSQL('SELECT 1 as test');
    
    if (!result.success) {
      return {
        isHealthy: false,
        connectionStats: getConnectionManager().getConnectionStats(),
        lastError: result.error!
      };
    }

    return {
      isHealthy: true,
      connectionStats: getConnectionManager().getConnectionStats()
    };
  } catch (error) {
    const lastError = error instanceof Error ? error : new Error(String(error));
    return {
      isHealthy: false,
      connectionStats: getConnectionManager().getConnectionStats(),
      lastError
    };
  }
};

/**
 * Retry mechanism for failed transactions
 */
export const executeTransactionWithRetry = async <T = any>(
  callback: TransactionCallback<T>,
  maxRetries: number = 3,
  retryDelay: number = 1000
): Promise<TransactionResult<T>> => {
  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const result = await executeTransaction(callback);
      
      if (result.success) {
        return result;
      }
      
      lastError = result.error;
      
      if (attempt < maxRetries) {
        console.log(`Transaction attempt ${attempt} failed, retrying in ${retryDelay}ms...`);
        await new Promise(resolve => setTimeout(resolve, retryDelay));
      }
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      if (attempt < maxRetries) {
        console.log(`Transaction attempt ${attempt} failed with error, retrying in ${retryDelay}ms...`);
        await new Promise(resolve => setTimeout(resolve, retryDelay));
      }
    }
  }

  return {
    success: false,
    error: lastError || new Error('Transaction failed after maximum retries')
  };
};