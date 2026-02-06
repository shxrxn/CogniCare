/**
 * Core type definitions for CogniCare application
 * Provides type safety for clinical data and user interactions
 */

// User role enumeration
export type UserRole = 'patient' | 'caregiver';

// Task type enumeration
export type TaskType = 'memory' | 'rhythm' | 'attention' | 'sequence';

// Quality control flag enumeration
export type QCFlag = 'valid' | 'invalid_audio' | 'invalid_timing' | 'invalid_catch';

// Metric type enumeration
export type MetricType = 'processing_speed' | 'memory_retention' | 'accuracy_trend' | 'adherence';

// Export type enumeration
export type ExportType = 'csv' | 'pdf';

// Time period enumeration
export type TimePeriod = 'daily' | 'weekly' | 'monthly';

/**
 * User entity interface
 */
export interface User {
  user_id: number;
  role: UserRole;
  demographics?: string; // JSON blob for flexible demographic data
  baseline_scores?: string; // JSON blob for initial assessment scores
  consent_flags?: string; // JSON blob for granular consent management
  created_at: string;
  updated_at: string;
}

/**
 * Task entity interface
 */
export interface Task {
  task_id: number;
  task_type: TaskType;
  difficulty_level: number;
  configuration?: string; // JSON blob for task-specific parameters
  created_at: string;
}

/**
 * Trial log entity interface
 */
export interface TrialLog {
  trial_id: number;
  user_id: number;
  task_id: number;
  reaction_time: number; // Milliseconds
  accuracy: number; // Percentage (0.0-1.0)
  difficulty_level: number;
  qc_flag: QCFlag;
  device_metadata?: string; // JSON blob for device information
  session_timestamp: string;
}

/**
 * Metric entity interface
 */
export interface Metric {
  metric_id: number;
  user_id: number;
  metric_type: MetricType;
  metric_value: number;
  calculation_date: string;
  time_period: TimePeriod;
}

/**
 * Caregiver-Patient link entity interface
 */
export interface CaregiverPatientLink {
  link_id: number;
  caregiver_id: number;
  patient_id: number;
  consent_verified: boolean;
  linked_at: string;
}

/**
 * Export audit entity interface
 */
export interface ExportAudit {
  export_id: number;
  caregiver_id: number;
  patient_id: number;
  export_type: ExportType;
  data_scope: string; // JSON describing what data was exported
  recipient_info?: string; // Encrypted recipient information
  export_timestamp: string;
}

/**
 * Demographics data structure
 */
export interface Demographics {
  age?: number;
  gender?: string;
  education_level?: string;
  primary_language?: string;
  medical_conditions?: string[];
}

/**
 * Baseline scores data structure
 */
export interface BaselineScores {
  cognitive_assessment?: number;
  memory_baseline?: number;
  attention_baseline?: number;
  processing_speed_baseline?: number;
}

/**
 * Consent flags data structure
 */
export interface ConsentFlags {
  data_collection: boolean;
  passive_sensing: boolean;
  data_sharing: boolean;
  research_participation: boolean;
}

/**
 * Device metadata structure
 */
export interface DeviceMetadata {
  device_model?: string;
  os_version?: string;
  app_version?: string;
  screen_resolution?: string;
  timestamp: string;
}

/**
 * Task configuration structure
 */
export interface TaskConfiguration {
  grid_size?: number; // For memory tasks
  display_time?: number; // For memory tasks
  tempo?: number; // For rhythm tasks
  pattern_complexity?: number; // For rhythm tasks
  stimulus_count?: number; // For attention tasks
  distractor_count?: number; // For attention tasks
}