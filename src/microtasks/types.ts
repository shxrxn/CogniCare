/**
 * Core types and interfaces for the CogniCare micro-task system
 * Defines the contract for all cognitive assessment tasks
 */

/**
 * Supported micro-task types in the CogniCare system
 */
export type TaskType = 'memory' | 'rhythm' | 'attention' | 'sequence';

/**
 * Quality control flag types for session validation
 */
export type QCFlag = 'valid' | 'invalid_audio' | 'invalid_timing' | 'invalid_catch';

/**
 * Difficulty levels for adaptive task progression
 */
export type DifficultyLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

/**
 * Task configuration interface for difficulty-specific parameters
 */
export interface TaskConfiguration {
  difficulty_level: DifficultyLevel;
  duration_ms: number;
  parameters: Record<string, any>;
}

/**
 * Device metadata for trial logging
 */
export interface DeviceMetadata {
  platform: string;
  device_model: string;
  screen_dimensions: {
    width: number;
    height: number;
  };
  timestamp: string;
}

/**
 * Trial result data structure
 */
export interface TrialResult {
  reaction_time_ms: number;
  accuracy: number; // 0.0 to 1.0
  difficulty_level: DifficultyLevel;
  qc_flag: QCFlag;
  device_metadata: DeviceMetadata;
  task_specific_data?: Record<string, any>;
}

/**
 * Task session state management
 */
export interface TaskSession {
  session_id: string;
  user_id: number;
  task_type: TaskType;
  start_time: Date;
  end_time?: Date;
  configuration: TaskConfiguration;
  trials: TrialResult[];
  is_complete: boolean;
}

/**
 * Task initialization parameters
 */
export interface TaskInitParams {
  user_id: number;
  task_type: TaskType;
  difficulty_level: DifficultyLevel;
  configuration?: Partial<TaskConfiguration>;
}

/**
 * Task performance metrics
 */
export interface TaskMetrics {
  average_reaction_time: number;
  accuracy_rate: number;
  completion_rate: number;
  valid_trials_count: number;
  total_trials_count: number;
}

/**
 * Abstract base interface for all micro-tasks
 */
export interface IMicroTask {
  /**
   * Task metadata
   */
  readonly taskType: TaskType;
  readonly taskId: string;
  readonly configuration: TaskConfiguration;
  
  /**
   * Task lifecycle methods
   */
  initialize(params: TaskInitParams): Promise<void>;
  start(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  reset(): Promise<void>;
  
  /**
   * Task execution
   */
  processInput(input: any): Promise<TrialResult>;
  getCurrentState(): TaskSession;
  
  /**
   * Quality control
   */
  validateEnvironment(): Promise<QCFlag>;
  performCatchTrial(): Promise<boolean>;
  
  /**
   * Event handlers
   */
  onTrialComplete?: (result: TrialResult) => void;
  onSessionComplete?: (session: TaskSession) => void;
  onError?: (error: Error) => void;
}

/**
 * Task factory interface for creating task instances
 */
export interface ITaskFactory {
  createTask(taskType: TaskType, params: TaskInitParams): Promise<IMicroTask>;
  getSupportedTaskTypes(): TaskType[];
  getDefaultConfiguration(taskType: TaskType, difficulty: DifficultyLevel): TaskConfiguration;
}

/**
 * Task manager interface for orchestrating multiple tasks
 */
export interface ITaskManager {
  loadTask(taskType: TaskType, params: TaskInitParams): Promise<IMicroTask>;
  unloadTask(taskId: string): Promise<void>;
  getActiveTask(): IMicroTask | null;
  getAllTasks(): IMicroTask[];
}