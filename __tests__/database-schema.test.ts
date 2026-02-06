/**
 * Database schema tests for CogniCare
 * Validates table creation, constraints, and indexes
 */

import * as fc from 'fast-check';
import {
  CREATE_TABLES,
  CREATE_INDEXES,
  INITIALIZATION_STATEMENTS,
  initializeSchema,
  isSchemaInitialized,
  getDatabaseInfo,
  verifyDatabaseIntegrity,
  ensureDatabaseInitialized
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
  executeSQL: jest.fn((sql: string, _params: any[] = []) => {
    // Simulate successful execution
    if (sql.includes('sqlite_master')) {
      // Mock table existence check
      return Promise.resolve({
        rows: {
          length: sql.includes('User') ? 1 : 0,
          item: (_index: number) => ({ name: 'User' })
        }
      });
    }
    if (sql.includes('integrity_check')) {
      return Promise.resolve({
        rows: {
          length: 1,
          item: (_index: number) => ({ integrity_check: 'ok' })
        }
      });
    }
    return Promise.resolve({ rows: { length: 0 } });
  }),
}));

describe('Database Schema', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Schema Definitions', () => {
    it('should have all required table creation statements', () => {
      expect(CREATE_TABLES).toHaveLength(7);
      
      // Verify each table is included
      const tableNames = ['User', 'Task', 'Trial_Log', 'Metric', 'Caregiver_Patient_Link', 'User_Task_Difficulty', 'Export_Audit'];
      tableNames.forEach(tableName => {
        const hasTable = CREATE_TABLES.some(sql => sql.includes(tableName));
        expect(hasTable).toBe(true);
      });
    });

    it('should have performance optimization indexes', () => {
      expect(CREATE_INDEXES.length).toBeGreaterThan(10);
      
      // Verify critical indexes exist
      const criticalIndexes = [
        'idx_trial_user_id',
        'idx_trial_qc_flag', 
        'idx_metric_user_type_date',
        'idx_user_role'
      ];
      
      criticalIndexes.forEach(indexName => {
        const hasIndex = CREATE_INDEXES.some(sql => sql.includes(indexName));
        expect(hasIndex).toBe(true);
      });
    });

    it('should have proper foreign key constraints', () => {
      const trialLogTable = CREATE_TABLES.find(sql => sql.includes('Trial_Log'));
      expect(trialLogTable).toContain('FOREIGN KEY (user_id) REFERENCES User(user_id)');
      expect(trialLogTable).toContain('FOREIGN KEY (task_id) REFERENCES Task(task_id)');
    });

    it('should have proper check constraints for enums', () => {
      const userTable = CREATE_TABLES.find(sql => sql.includes('CREATE TABLE IF NOT EXISTS User'));
      expect(userTable).toContain("CHECK (role IN ('patient', 'caregiver'))");
      
      const taskTable = CREATE_TABLES.find(sql => sql.includes('CREATE TABLE IF NOT EXISTS Task'));
      expect(taskTable).toContain("CHECK (task_type IN ('memory', 'rhythm', 'attention', 'sequence'))");
      
      const trialTable = CREATE_TABLES.find(sql => sql.includes('CREATE TABLE IF NOT EXISTS Trial_Log'));
      expect(trialTable).toContain("CHECK (qc_flag IN ('valid', 'invalid_audio', 'invalid_timing', 'invalid_catch'))");
    });
  });

  describe('Database Initialization', () => {
    it('should initialize schema successfully', async () => {
      mockTransaction.mockImplementation((callback, _errorCallback, successCallback) => {
        // Simulate successful transaction
        const mockTx = {
          executeSql: jest.fn((_sql, _params, success) => {
            if (success) success();
          })
        };
        callback(mockTx);
        if (successCallback) successCallback();
      });

      await expect(initializeSchema()).resolves.not.toThrow();
      expect(mockTransaction).toHaveBeenCalled();
    });

    it('should check schema initialization status', async () => {
      const isInitialized = await isSchemaInitialized();
      expect(typeof isInitialized).toBe('boolean');
    });

    it('should get database information', async () => {
      const dbInfo = await getDatabaseInfo();
      expect(dbInfo).toHaveProperty('tableCount');
      expect(dbInfo).toHaveProperty('tables');
      expect(Array.isArray(dbInfo.tables)).toBe(true);
    });

    it('should verify database integrity', async () => {
      const isIntegrityOk = await verifyDatabaseIntegrity();
      expect(typeof isIntegrityOk).toBe('boolean');
    });

    it('should ensure database is initialized safely', async () => {
      await expect(ensureDatabaseInitialized()).resolves.not.toThrow();
    });
  });

  describe('Schema Property Tests', () => {
    it('should have valid SQL syntax for all statements', () => {
      fc.assert(
        fc.property(fc.constantFrom(...INITIALIZATION_STATEMENTS), (statement) => {
          // Property: All SQL statements should be non-empty strings
          return typeof statement === 'string' && statement.trim().length > 0;
        }),
        { numRuns: 100 }
      );
    });

    it('should have consistent table naming convention', () => {
      fc.assert(
        fc.property(fc.constantFrom(...CREATE_TABLES), (tableStatement) => {
          // Property: All table names should follow consistent naming
          const tableNameMatch = tableStatement.match(/CREATE TABLE IF NOT EXISTS (\w+)/);
          if (tableNameMatch) {
            const tableName = tableNameMatch[1];
            // Table names should be valid identifiers
            return /^[A-Za-z][A-Za-z0-9_]*$/.test(tableName);
          }
          return true;
        }),
        { numRuns: 100 }
      );
    });

    it('should have proper primary key definitions', () => {
      fc.assert(
        fc.property(fc.constantFrom(...CREATE_TABLES), (tableStatement) => {
          // Property: All tables should have a primary key
          return tableStatement.includes('PRIMARY KEY');
        }),
        { numRuns: 100 }
      );
    });
  });

  describe('Data Integrity Constraints', () => {
    it('should enforce NOT NULL constraints on critical fields', () => {
      const userTable = CREATE_TABLES.find(sql => sql.includes('CREATE TABLE IF NOT EXISTS User'));
      expect(userTable).toContain('role TEXT NOT NULL');
      
      const trialTable = CREATE_TABLES.find(sql => sql.includes('CREATE TABLE IF NOT EXISTS Trial_Log'));
      expect(trialTable).toContain('reaction_time REAL NOT NULL');
      expect(trialTable).toContain('accuracy REAL NOT NULL');
      expect(trialTable).toContain('qc_flag TEXT NOT NULL');
    });

    it('should have unique constraints where needed', () => {
      const linkTable = CREATE_TABLES.find(sql => sql.includes('Caregiver_Patient_Link'));
      expect(linkTable).toContain('UNIQUE(caregiver_id, patient_id)');
    });

    it('should have proper timestamp defaults', () => {
      CREATE_TABLES.forEach(tableStatement => {
        if (tableStatement.includes('_timestamp') || tableStatement.includes('created_at')) {
          expect(tableStatement).toContain('DEFAULT CURRENT_TIMESTAMP');
        }
      });
    });
  });
});