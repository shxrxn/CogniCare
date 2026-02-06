/**
 * Script to create a test SQLite database with sample data
 * Run this to generate a real database file you can view
 */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// Create database file
const dbPath = path.join(__dirname, '..', 'test-cognicare.db');
const db = new sqlite3.Database(dbPath);

console.log('Creating CogniCare test database...');

// SQL statements from our schema
const createStatements = [
  // User table
  `CREATE TABLE IF NOT EXISTS User (
    user_id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL CHECK (role IN ('patient', 'caregiver')),
    demographics TEXT,
    baseline_scores TEXT,
    consent_flags TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,

  // Task table
  `CREATE TABLE IF NOT EXISTS Task (
    task_id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_type TEXT NOT NULL CHECK (task_type IN ('memory', 'rhythm', 'attention', 'sequence')),
    difficulty_level INTEGER NOT NULL,
    configuration TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,

  // Trial_Log table
  `CREATE TABLE IF NOT EXISTS Trial_Log (
    trial_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    task_id INTEGER NOT NULL,
    reaction_time REAL NOT NULL,
    accuracy REAL NOT NULL,
    difficulty_level INTEGER NOT NULL,
    qc_flag TEXT NOT NULL CHECK (qc_flag IN ('valid', 'invalid_audio', 'invalid_timing', 'invalid_catch')),
    device_metadata TEXT,
    session_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES User(user_id),
    FOREIGN KEY (task_id) REFERENCES Task(task_id)
  )`,

  // Metric table
  `CREATE TABLE IF NOT EXISTS Metric (
    metric_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    metric_type TEXT NOT NULL CHECK (metric_type IN ('processing_speed', 'memory_retention', 'accuracy_trend', 'adherence')),
    metric_value REAL NOT NULL,
    calculation_date DATE NOT NULL,
    time_period TEXT NOT NULL CHECK (time_period IN ('daily', 'weekly', 'monthly')),
    FOREIGN KEY (user_id) REFERENCES User(user_id)
  )`,

  // Caregiver_Patient_Link table
  `CREATE TABLE IF NOT EXISTS Caregiver_Patient_Link (
    link_id INTEGER PRIMARY KEY AUTOINCREMENT,
    caregiver_id INTEGER NOT NULL,
    patient_id INTEGER NOT NULL,
    consent_verified BOOLEAN NOT NULL DEFAULT FALSE,
    linked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (caregiver_id) REFERENCES User(user_id),
    FOREIGN KEY (patient_id) REFERENCES User(user_id),
    UNIQUE(caregiver_id, patient_id)
  )`,

  // Export_Audit table
  `CREATE TABLE IF NOT EXISTS Export_Audit (
    export_id INTEGER PRIMARY KEY AUTOINCREMENT,
    caregiver_id INTEGER NOT NULL,
    patient_id INTEGER NOT NULL,
    export_type TEXT NOT NULL CHECK (export_type IN ('csv', 'pdf')),
    data_scope TEXT NOT NULL,
    recipient_info TEXT,
    export_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (caregiver_id) REFERENCES User(user_id),
    FOREIGN KEY (patient_id) REFERENCES User(user_id)
  )`
];

// Sample data
const sampleData = [
  // Insert sample users
  `INSERT INTO User (role, demographics, baseline_scores, consent_flags) VALUES 
    ('patient', '{"age": 72, "gender": "female", "education": "high_school"}', '{"memory": 85, "attention": 78}', '{"data_collection": true, "passive_sensing": false}'),
    ('patient', '{"age": 8, "gender": "male", "education": "elementary"}', '{"reading": 65, "attention": 82}', '{"data_collection": true, "passive_sensing": true}'),
    ('caregiver', '{"age": 45, "gender": "female", "relationship": "daughter"}', null, '{"data_collection": true, "passive_sensing": true}')`,

  // Insert sample tasks
  `INSERT INTO Task (task_type, difficulty_level, configuration) VALUES 
    ('memory', 1, '{"grid_size": 3, "display_time": 2000}'),
    ('memory', 2, '{"grid_size": 4, "display_time": 1500}'),
    ('rhythm', 1, '{"tempo": 60, "pattern_complexity": 1}'),
    ('attention', 1, '{"stimulus_count": 5, "distractor_count": 2}')`,

  // Insert sample trial logs
  `INSERT INTO Trial_Log (user_id, task_id, reaction_time, accuracy, difficulty_level, qc_flag, device_metadata) VALUES 
    (1, 1, 1250.5, 0.85, 1, 'valid', '{"device": "iPhone 12", "os": "iOS 15.2"}'),
    (1, 1, 1180.2, 0.90, 1, 'valid', '{"device": "iPhone 12", "os": "iOS 15.2"}'),
    (2, 3, 890.1, 0.75, 1, 'valid', '{"device": "iPad Air", "os": "iOS 15.1"}'),
    (1, 2, 1450.8, 0.70, 2, 'invalid_timing', '{"device": "iPhone 12", "os": "iOS 15.2"}')`,

  // Insert sample metrics
  `INSERT INTO Metric (user_id, metric_type, metric_value, calculation_date, time_period) VALUES 
    (1, 'processing_speed', 1215.35, '2025-12-15', 'daily'),
    (1, 'memory_retention', 0.875, '2025-12-15', 'daily'),
    (2, 'processing_speed', 890.1, '2025-12-15', 'daily'),
    (2, 'accuracy_trend', 0.75, '2025-12-15', 'daily')`,

  // Insert caregiver-patient link
  `INSERT INTO Caregiver_Patient_Link (caregiver_id, patient_id, consent_verified) VALUES 
    (3, 1, 1),
    (3, 2, 1)`
];

// Create indexes
const indexes = [
  `CREATE INDEX IF NOT EXISTS idx_user_role ON User(role)`,
  `CREATE INDEX IF NOT EXISTS idx_trial_user_id ON Trial_Log(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_trial_qc_flag ON Trial_Log(qc_flag)`,
  `CREATE INDEX IF NOT EXISTS idx_metric_user_type_date ON Metric(user_id, metric_type, calculation_date)`
];

// Execute all statements
db.serialize(() => {
  // Create tables
  createStatements.forEach((sql, index) => {
    db.run(sql, (err) => {
      if (err) {
        console.error(`Error creating table ${index + 1}:`, err);
      } else {
        console.log(`✓ Table ${index + 1} created successfully`);
      }
    });
  });

  // Insert sample data
  sampleData.forEach((sql, index) => {
    db.run(sql, (err) => {
      if (err) {
        console.error(`Error inserting data ${index + 1}:`, err);
      } else {
        console.log(`✓ Sample data ${index + 1} inserted successfully`);
      }
    });
  });

  // Create indexes
  indexes.forEach((sql, index) => {
    db.run(sql, (err) => {
      if (err) {
        console.error(`Error creating index ${index + 1}:`, err);
      } else {
        console.log(`✓ Index ${index + 1} created successfully`);
      }
    });
  });

  // Query to show what we created
  db.all("SELECT name FROM sqlite_master WHERE type='table'", (err, tables) => {
    if (err) {
      console.error('Error querying tables:', err);
    } else {
      console.log('\n📊 Database created successfully!');
      console.log('📁 Location:', dbPath);
      console.log('📋 Tables created:', tables.map(t => t.name).join(', '));
      
      // Show sample data
      db.all("SELECT COUNT(*) as count FROM User", (err, result) => {
        if (!err) console.log(`👥 Users: ${result[0].count}`);
      });
      
      db.all("SELECT COUNT(*) as count FROM Trial_Log", (err, result) => {
        if (!err) console.log(`📝 Trial logs: ${result[0].count}`);
      });
      
      console.log('\n🎉 You can now open this database file in any SQLite viewer!');
      console.log('💡 Recommended: Download DB Browser for SQLite from https://sqlitebrowser.org/');
    }
  });
});

db.close();