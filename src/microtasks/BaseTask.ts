/**
 * Abstract base class for all CogniCare micro-tasks
 * Provides common functionality and enforces the task interface contract
 */

import { 
  IMicroTask, 
  TaskType, 
  TaskConfiguration, 
  TaskInitParams, 
  TaskSession, 
  TrialResult, 
  QCFlag,
  DeviceMetadata 
} from './types';
import { generateUUID } from '../utils/uuid';
import { trialLoggingService } from '../services/trialLoggingService';
import { collectBasicDeviceMetadata } from '../utils/deviceMetadata';
import { adaptiveEngine } from '../services/adaptiveEngine';

/**
 * Task state enumeration
 */
export enum TaskState {
  UNINITIALIZED = 'uninitialized',
  INITIALIZED = 'initialized',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  ERROR = 'error'
}

/**
 * Abstract base class implementing common micro-task functionality
 */
export abstract class BaseTask implements IMicroTask {
  protected _taskId: string;
  protected _taskType: TaskType;
  protected _configuration: TaskConfiguration;
  protected _session: TaskSession;
  protected _state: TaskState;
  protected _startTime: Date | null = null;

  // Event handlers
  public onTrialComplete?: (result: TrialResult) => void;
  public onSessionComplete?: (session: TaskSession) => void;
  public onError?: (error: Error) => void;

  constructor(taskType: TaskType) {
    this._taskId = generateUUID();
    this._taskType = taskType;
    this._state = TaskState.UNINITIALIZED;
    this._configuration = this.getDefaultConfiguration();
    this._session = this.createEmptySession();
  }

  // Getters
  public get taskType(): TaskType {
    return this._taskType;
  }

  public get taskId(): string {
    return this._taskId;
  }

  public get configuration(): TaskConfiguration {
    return { ...this._configuration };
  }

  public get state(): TaskState {
    return this._state;
  }

  // Abstract methods that must be implemented by concrete tasks
  protected abstract getDefaultConfiguration(): TaskConfiguration;
  protected abstract validateTaskInput(input: any): boolean;
  protected abstract calculateTrialResult(input: any, startTime: Date): TrialResult;
  protected abstract performTaskSpecificValidation(): Promise<QCFlag>;

  /**
   * Initialize the task with user parameters
   */
  public async initialize(params: TaskInitParams): Promise<void> {
    try {
      if (this._state !== TaskState.UNINITIALIZED) {
        throw new Error(`Cannot initialize task in state: ${this._state}`);
      }

      // Merge provided configuration with defaults
      this._configuration = {
        ...this.getDefaultConfiguration(),
        difficulty_level: params.difficulty_level,
        ...params.configuration
      };

      // Create new session
      this._session = {
        session_id: generateUUID(),
        user_id: params.user_id,
        task_type: this._taskType,
        start_time: new Date(),
        configuration: this._configuration,
        trials: [],
        is_complete: false
      };

      this._state = TaskState.INITIALIZED;
    } catch (error) {
      this._state = TaskState.ERROR;
      this.handleError(error as Error);
      throw error;
    }
  }

  /**
   * Start the task session
   */
  public async start(): Promise<void> {
    try {
      if (this._state !== TaskState.INITIALIZED && this._state !== TaskState.PAUSED) {
        throw new Error(`Cannot start task in state: ${this._state}`);
      }

      // Perform environment validation
      const qcFlag = await this.validateEnvironment();
      if (qcFlag !== 'valid') {
        throw new Error(`Environment validation failed: ${qcFlag}`);
      }

      this._startTime = new Date();
      this._state = TaskState.RUNNING;
      
      // Update session start time if not already set
      if (!this._session.start_time) {
        this._session.start_time = this._startTime;
      }
    } catch (error) {
      this._state = TaskState.ERROR;
      this.handleError(error as Error);
      throw error;
    }
  }

  /**
   * Pause the task session
   */
  public async pause(): Promise<void> {
    if (this._state !== TaskState.RUNNING) {
      throw new Error(`Cannot pause task in state: ${this._state}`);
    }
    this._state = TaskState.PAUSED;
  }

  /**
   * Resume the task session
   */
  public async resume(): Promise<void> {
    if (this._state !== TaskState.PAUSED) {
      throw new Error(`Cannot resume task in state: ${this._state}`);
    }
    this._state = TaskState.RUNNING;
  }

  /**
   * Stop the task session
   */
  public async stop(): Promise<void> {
    if (this._state === TaskState.COMPLETED || this._state === TaskState.UNINITIALIZED) {
      return;
    }

    this._session.end_time = new Date();
    this._session.is_complete = true;
    this._state = TaskState.COMPLETED;

    // Process session completion with adaptive engine
    if (this._session.user_id && this._session.trials.length > 0) {
      try {
        await adaptiveEngine.processCompletedSession(this._session.user_id, this._session);
      } catch (error) {
        console.warn('Failed to process session with adaptive engine:', error);
      }
    }

    // Notify session completion
    if (this.onSessionComplete) {
      this.onSessionComplete(this._session);
    }
  }

  /**
   * Reset the task to initial state
   */
  public async reset(): Promise<void> {
    this._state = TaskState.UNINITIALIZED;
    this._startTime = null;
    this._session = this.createEmptySession();
  }

  /**
   * Process user input and generate trial result
   */
  public async processInput(input: any): Promise<TrialResult> {
    try {
      if (this._state !== TaskState.RUNNING) {
        throw new Error(`Cannot process input in state: ${this._state}`);
      }

      if (!this.validateTaskInput(input)) {
        throw new Error('Invalid task input provided');
      }

      const trialStartTime = new Date();
      const result = this.calculateTrialResult(input, trialStartTime);
      
      // Add device metadata
      result.device_metadata = await this.collectDeviceMetadata();
      
      // Store trial result in session
      this._session.trials.push(result);

      // Log trial to database if we have user and task IDs
      if (this._session.user_id && this.getTaskId()) {
        try {
          await trialLoggingService.logTrial(
            this._session.user_id,
            this.getTaskId(),
            result,
            result.task_specific_data
          );
        } catch (loggingError) {
          console.warn('Failed to log trial to database:', loggingError);
          // Continue execution even if logging fails
        }
      }

      // Notify trial completion
      if (this.onTrialComplete) {
        this.onTrialComplete(result);
      }

      return result;
    } catch (error) {
      this.handleError(error as Error);
      throw error;
    }
  }

  /**
   * Get current task session state
   */
  public getCurrentState(): TaskSession {
    return {
      ...this._session,
      trials: [...this._session.trials] // Deep copy trials array
    };
  }

  /**
   * Validate environment for task execution
   */
  public async validateEnvironment(): Promise<QCFlag> {
    try {
      // Perform basic validation
      const basicValidation = await this.performBasicEnvironmentChecks();
      if (basicValidation !== 'valid') {
        return basicValidation;
      }

      // Perform task-specific validation
      return await this.performTaskSpecificValidation();
    } catch (error) {
      console.error('Environment validation error:', error);
      return 'invalid_audio';
    }
  }

  /**
   * Perform catch trial for quality control
   */
  public async performCatchTrial(): Promise<boolean> {
    try {
      // Basic catch trial implementation
      // Concrete tasks can override for specific catch trial logic
      return true;
    } catch (error) {
      console.error('Catch trial error:', error);
      return false;
    }
  }

  /**
   * Collect device metadata for trial logging
   */
  protected async collectDeviceMetadata(): Promise<DeviceMetadata> {
    try {
      return await collectBasicDeviceMetadata();
    } catch (error) {
      console.warn('Failed to collect device metadata:', error);
      // Return fallback metadata
      return {
        platform: 'react-native',
        device_model: 'simulator',
        screen_dimensions: {
          width: 375,
          height: 812
        },
        timestamp: new Date().toISOString()
      };
    }
  }

  /**
   * Perform basic environment checks
   */
  protected async performBasicEnvironmentChecks(): Promise<QCFlag> {
    // Check if device has required capabilities
    // This would integrate with React Native APIs
    return 'valid';
  }

  /**
   * Get task ID from database (to be implemented by concrete tasks)
   * This should return the database task_id for trial logging
   */
  protected getTaskId(): number {
    // For now, return a mock ID based on task type
    // In a real implementation, this would query the database
    const taskTypeMap: Record<TaskType, number> = {
      'memory': 1,
      'rhythm': 2,
      'attention': 3,
      'sequence': 4
    };
    return taskTypeMap[this._taskType] || 1;
  }

  /**
   * Create empty session object
   */
  protected createEmptySession(): TaskSession {
    return {
      session_id: '',
      user_id: 0,
      task_type: this._taskType,
      start_time: new Date(),
      configuration: this.getDefaultConfiguration(),
      trials: [],
      is_complete: false
    };
  }

  /**
   * Handle errors consistently
   */
  protected handleError(error: Error): void {
    console.error(`Task ${this._taskId} error:`, error);
    this._state = TaskState.ERROR;
    
    if (this.onError) {
      this.onError(error);
    }
  }

  /**
   * Get difficulty-adjusted configuration parameter
   */
  protected getDifficultyParameter(baseValue: number, scaleFactor: number = 0.1): number {
    const difficultyMultiplier = 1 + (this._configuration.difficulty_level - 1) * scaleFactor;
    return Math.round(baseValue * difficultyMultiplier);
  }

  /**
   * Calculate success rate from recent trials
   */
  protected calculateRecentSuccessRate(trialCount: number = 10): number {
    const recentTrials = this._session.trials.slice(-trialCount);
    if (recentTrials.length === 0) return 0;
    
    const successfulTrials = recentTrials.filter(trial => trial.accuracy >= 0.7).length;
    return successfulTrials / recentTrials.length;
  }
}