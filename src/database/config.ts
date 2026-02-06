/**
 * Database configuration for CogniCare SQLite integration
 * Provides ACID-compliant local storage for clinical data
 */

import SQLite from 'react-native-sqlite-storage';

// Enable promise-based API for better async/await support
SQLite.enablePromise(true);

// Database configuration constants
export const DATABASE_CONFIG = {
  name: 'CogniCare.db',
  version: '1.0',
  description: 'CogniCare Local Database',
  size: 200000, // 200KB initial size
  location: 'default',
} as const;

// Database connection instance
let databaseInstance: SQLite.SQLiteDatabase | null = null;

/**
 * Initialize and open database connection
 * @returns Promise<SQLite.SQLiteDatabase>
 */
export const initializeDatabase = async (): Promise<SQLite.SQLiteDatabase> => {
  if (databaseInstance) {
    return databaseInstance;
  }

  try {
    databaseInstance = await SQLite.openDatabase(DATABASE_CONFIG);
    console.log('Database connection initialized successfully');
    return databaseInstance;
  } catch (error) {
    console.error('Database initialization failed:', error);
    throw new Error(`Failed to initialize database: ${error}`);
  }
};

/**
 * Get existing database connection or initialize new one
 * @returns Promise<SQLite.SQLiteDatabase>
 */
export const getDatabase = async (): Promise<SQLite.SQLiteDatabase> => {
  if (!databaseInstance) {
    return await initializeDatabase();
  }
  return databaseInstance;
};

/**
 * Close database connection
 * @returns Promise<void>
 */
export const closeDatabase = async (): Promise<void> => {
  if (databaseInstance) {
    await databaseInstance.close();
    databaseInstance = null;
    console.log('Database connection closed');
  }
};

/**
 * Execute SQL with transaction support for ACID compliance
 * @param sql SQL query string
 * @param params Query parameters
 * @returns Promise<SQLite.ResultSet>
 */
export const executeSQL = async (
  sql: string,
  params: any[] = []
): Promise<SQLite.ResultSet> => {
  const db = await getDatabase();
  
  return new Promise((resolve, reject) => {
    db.transaction((tx) => {
      tx.executeSql(
        sql,
        params,
        (_, result) => resolve(result),
        (_, error) => {
          reject(error);
          return false; // Rollback transaction
        }
      );
    });
  });
};