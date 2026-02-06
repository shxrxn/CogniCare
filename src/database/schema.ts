/**
 * Database schema definitions for CogniCare SQLite database
 * Implements ACID-compliant clinical data storage with proper constraints
 */

/**
 * SQL statements for creating all required tables
 * Based on the design document specifications
 */

export const CREATE_USER_TABLE = `
  CREATE TABLE IF NOT EXISTS User (
    user_id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL CHECK (role IN ('patient', 'caregiver')),
    demographics TEXT, -- JSON blob for flexible demographic data
    baseline_scores TEXT, -- JSON blob for initial assessment scores
    consent_flags TEXT, -- JSON blob for granular consent management
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );
`;

export const CREATE_TASK_TABLE = `
  CREATE TABLE IF NOT EXISTS Task (
    task_id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_type TEXT NOT NULL CHECK (task_type IN ('memory', 'rhythm', 'attention', 'sequence')),
    difficulty_level INTEGER NOT NULL,
    configuration TEXT, -- JSON blob for task-specific parameters
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );
`;

export const CREATE_TRIAL_LOG_TABLE = `
  CREATE TABLE IF NOT EXISTS Trial_Log (
    trial_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    task_id INTEGER NOT NULL,
    reaction_time REAL NOT NULL, -- Milliseconds
    accuracy REAL NOT NULL, -- Percentage (0.0-1.0)
    difficulty_level INTEGER NOT NULL,
    qc_flag TEXT NOT NULL CHECK (qc_flag IN ('valid', 'invalid_audio', 'invalid_timing', 'invalid_catch')),
    device_metadata TEXT, -- JSON blob for device information
    session_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES User(user_id),
    FOREIGN KEY (task_id) REFERENCES Task(task_id)
  );
`;

export const CREATE_METRIC_TABLE = `
  CREATE TABLE IF NOT EXISTS Metric (
    metric_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    metric_type TEXT NOT NULL CHECK (metric_type IN ('processing_speed', 'memory_retention', 'accuracy_trend', 'adherence')),
    metric_value REAL NOT NULL,
    calculation_date DATE NOT NULL,
    time_period TEXT NOT NULL CHECK (time_period IN ('daily', 'weekly', 'monthly')),
    FOREIGN KEY (user_id) REFERENCES User(user_id)
  );
`;

export const CREATE_CAREGIVER_PATIENT_LINK_TABLE = `
  CREATE TABLE IF NOT EXISTS Caregiver_Patient_Link (
    link_id INTEGER PRIMARY KEY AUTOINCREMENT,
    caregiver_id INTEGER NOT NULL,
    patient_id INTEGER NOT NULL,
    consent_verified BOOLEAN NOT NULL DEFAULT FALSE,
    linked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (caregiver_id) REFERENCES User(user_id),
    FOREIGN KEY (patient_id) REFERENCES User(user_id),
    UNIQUE(caregiver_id, patient_id)
  );
`;

export const CREATE_USER_TASK_DIFFICULTY_TABLE = `
  CREATE TABLE IF NOT EXISTS User_Task_Difficulty (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    task_type TEXT NOT NULL CHECK (task_type IN ('memory', 'rhythm', 'attention', 'sequence')),
    difficulty_level INTEGER NOT NULL CHECK (difficulty_level >= 1 AND difficulty_level <= 10),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    adjustment_reason TEXT,
    is_clinician_override BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (user_id) REFERENCES User(user_id),
    UNIQUE(user_id, task_type)
  );
`;

export const CREATE_EXPORT_AUDIT_TABLE = `
  CREATE TABLE IF NOT EXISTS Export_Audit (
    export_id INTEGER PRIMARY KEY AUTOINCREMENT,
    caregiver_id INTEGER NOT NULL,
    patient_id INTEGER NOT NULL,
    export_type TEXT NOT NULL CHECK (export_type IN ('csv', 'pdf')),
    data_scope TEXT NOT NULL, -- JSON describing what data was exported
    recipient_info TEXT, -- Encrypted recipient information
    export_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (caregiver_id) REFERENCES User(user_id),
    FOREIGN KEY (patient_id) REFERENCES User(user_id)
  );
`;

/**
 * Index creation statements for performance optimization
 * Indexes on frequently queried fields as specified in requirements
 */

export const CREATE_INDEXES = [
  // User table indexes
  `CREATE INDEX IF NOT EXISTS idx_user_role ON User(role);`,
  `CREATE INDEX IF NOT EXISTS idx_user_created_at ON User(created_at);`,
  
  // Task table indexes
  `CREATE INDEX IF NOT EXISTS idx_task_type ON Task(task_type);`,
  `CREATE INDEX IF NOT EXISTS idx_task_difficulty ON Task(difficulty_level);`,
  
  // Trial_Log table indexes (most frequently queried)
  `CREATE INDEX IF NOT EXISTS idx_trial_user_id ON Trial_Log(user_id);`,
  `CREATE INDEX IF NOT EXISTS idx_trial_task_id ON Trial_Log(task_id);`,
  `CREATE INDEX IF NOT EXISTS idx_trial_qc_flag ON Trial_Log(qc_flag);`,
  `CREATE INDEX IF NOT EXISTS idx_trial_session_timestamp ON Trial_Log(session_timestamp);`,
  `CREATE INDEX IF NOT EXISTS idx_trial_user_timestamp ON Trial_Log(user_id, session_timestamp);`,
  
  // Metric table indexes
  `CREATE INDEX IF NOT EXISTS idx_metric_user_id ON Metric(user_id);`,
  `CREATE INDEX IF NOT EXISTS idx_metric_type ON Metric(metric_type);`,
  `CREATE INDEX IF NOT EXISTS idx_metric_date ON Metric(calculation_date);`,
  `CREATE INDEX IF NOT EXISTS idx_metric_user_type_date ON Metric(user_id, metric_type, calculation_date);`,
  
  // Caregiver_Patient_Link table indexes
  `CREATE INDEX IF NOT EXISTS idx_caregiver_link ON Caregiver_Patient_Link(caregiver_id);`,
  `CREATE INDEX IF NOT EXISTS idx_patient_link ON Caregiver_Patient_Link(patient_id);`,
  
  // Export_Audit table indexes
  `CREATE INDEX IF NOT EXISTS idx_export_caregiver ON Export_Audit(caregiver_id);`,
  `CREATE INDEX IF NOT EXISTS idx_export_patient ON Export_Audit(patient_id);`,
  `CREATE INDEX IF NOT EXISTS idx_export_timestamp ON Export_Audit(export_timestamp);`,
  
  // User_Task_Difficulty table indexes
  `CREATE INDEX IF NOT EXISTS idx_user_task_difficulty ON User_Task_Difficulty(user_id, task_type);`,
  `CREATE INDEX IF NOT EXISTS idx_difficulty_updated ON User_Task_Difficulty(updated_at);`
];

/**
 * All table creation statements in dependency order
 */
export const CREATE_TABLES = [
  CREATE_USER_TABLE,
  CREATE_TASK_TABLE,
  CREATE_TRIAL_LOG_TABLE,
  CREATE_METRIC_TABLE,
  CREATE_CAREGIVER_PATIENT_LINK_TABLE,
  CREATE_USER_TASK_DIFFICULTY_TABLE,
  CREATE_EXPORT_AUDIT_TABLE
];

/**
 * Trigger to automatically update the updated_at timestamp for User table
 */
export const CREATE_USER_UPDATE_TRIGGER = `
  CREATE TRIGGER IF NOT EXISTS update_user_timestamp 
  AFTER UPDATE ON User
  FOR EACH ROW
  BEGIN
    UPDATE User SET updated_at = CURRENT_TIMESTAMP WHERE user_id = NEW.user_id;
  END;
`;

/**
 * All database initialization statements
 */
export const INITIALIZATION_STATEMENTS = [
  ...CREATE_TABLES,
  ...CREATE_INDEXES,
  CREATE_USER_UPDATE_TRIGGER
];