/**
 * Database initialization module for CogniCare
 * Handles schema creation and database setup with ACID compliance
 */

import { getDatabase, executeSQL } from './config';
import { INITIALIZATION_STATEMENTS } from './schema';

/**
 * Initialize the database schema
 * Creates all tables, indexes, and triggers required for the application
 * @returns Promise<void>
 */
export const initializeSchema = async (): Promise<void> => {
  try {
    console.log('Initializing CogniCare database schema...');
    
    // Get database connection
    const db = await getDatabase();
    
    // Execute all initialization statements in a transaction
    await new Promise<void>((resolve, reject) => {
      db.transaction(
        (tx) => {
          // Execute each initialization statement
          INITIALIZATION_STATEMENTS.forEach((statement, index) => {
            tx.executeSql(
              statement,
              [],
              () => {
                console.log(`Schema statement ${index + 1}/${INITIALIZATION_STATEMENTS.length} executed successfully`);
              },
              (_, error) => {
                console.error(`Failed to execute schema statement ${index + 1}:`, error);
                return false; // This will cause transaction rollback
              }
            );
          });
        },
        (error) => {
          console.error('Database schema initialization failed:', error);
          reject(error);
        },
        () => {
          console.log('Database schema initialized successfully');
          resolve();
        }
      );
    });
    
  } catch (error) {
    console.error('Database initialization error:', error);
    throw new Error(`Failed to initialize database schema: ${error}`);
  }
};

/**
 * Check if database schema is already initialized
 * @returns Promise<boolean>
 */
export const isSchemaInitialized = async (): Promise<boolean> => {
  try {
    // Check if User table exists (primary table)
    const result = await executeSQL(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='User';"
    );
    
    return result.rows.length > 0;
  } catch (error) {
    console.error('Error checking schema initialization:', error);
    return false;
  }
};

/**
 * Get database schema version and table count
 * Useful for debugging and verification
 * @returns Promise<{tableCount: number, tables: string[]}>
 */
export const getDatabaseInfo = async (): Promise<{tableCount: number, tables: string[]}> => {
  try {
    const result = await executeSQL(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';"
    );
    
    const tables: string[] = [];
    for (let i = 0; i < result.rows.length; i++) {
      tables.push(result.rows.item(i).name);
    }
    
    return {
      tableCount: result.rows.length,
      tables
    };
  } catch (error) {
    console.error('Error getting database info:', error);
    return { tableCount: 0, tables: [] };
  }
};

/**
 * Verify database integrity
 * Runs SQLite PRAGMA integrity_check
 * @returns Promise<boolean>
 */
export const verifyDatabaseIntegrity = async (): Promise<boolean> => {
  try {
    const result = await executeSQL('PRAGMA integrity_check;');
    
    if (result.rows.length > 0) {
      const checkResult = result.rows.item(0);
      return checkResult.integrity_check === 'ok';
    }
    
    return false;
  } catch (error) {
    console.error('Database integrity check failed:', error);
    return false;
  }
};

/**
 * Initialize database with schema if not already done
 * Safe to call multiple times
 * @returns Promise<void>
 */
export const ensureDatabaseInitialized = async (): Promise<void> => {
  const isInitialized = await isSchemaInitialized();
  
  if (!isInitialized) {
    console.log('Database not initialized, creating schema...');
    await initializeSchema();
  } else {
    console.log('Database schema already initialized');
  }
  
  // Verify integrity after initialization
  const isIntegrityOk = await verifyDatabaseIntegrity();
  if (!isIntegrityOk) {
    throw new Error('Database integrity check failed after initialization');
  }
  
  // Log database info
  const dbInfo = await getDatabaseInfo();
  console.log(`Database ready with ${dbInfo.tableCount} tables:`, dbInfo.tables);
};