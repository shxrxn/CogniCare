/**
 * Trial Logging Service for CogniCare
 * Handles comprehensive trial data capture, quality control integration,
 * and device metadata collection for all micro-tasks
 */

import { executeTransaction } from '../database/transactions';
import { withErrorHandling } from '../database/errorHandling';
import type { 
  TrialResult, 
  TaskSession, 
  QCFlag, 
  DifficultyLevel,
  TaskType 
} from '../microtasks/types';

/**
 * Trial log entry for database storage
 */
export interface TrialLogEntry {
  trial_id?: number;
  user_id: number;
  task_id: number;
  reaction_time: number; // milliseconds
  accuracy: number; // 0.0 to 1.0
  difficulty_level: DifficultyLevel;
  qc_flag: QCFlag;
  device_metadata: string; // JSON string
  session_timestamp: Date;
  task_specific_data?: string | undefined; // JSON string for additional task data
}

/**
 * Trial logging configuration
 */
export interface TrialLoggingConfig {
  enableBatchLogging: boolean;
  batchSize: number;
  flushIntervalMs: number;
  enableQualityControl: boolean;
  enableDeviceMetadata: boolean;
}

/**
 * Trial logging statistics
 */
export interface TrialLoggingStats {
  totalTrialsLogged: number;
  validTrials: number;
  invalidTrials: number;
  batchesProcessed: number;
  lastLoggedAt?: Date;
  averageLogTime: number;
}

/**
 * Service class for managing trial data logging
 */
export class TrialLoggingService {
  private config: TrialLoggingConfig;
  private pendingTrials: TrialLogEntry[] = [];
  private stats: TrialLoggingStats;
  private flushTimer: NodeJS.Timeout | null = null;

  constructor(config: Partial<TrialLoggingConfig> = {}) {
    this.config = {
      enableBatchLogging: true,
      batchSize: 10,
      flushIntervalMs: 5000, // 5 seconds
      enableQualityControl: true,
      enableDeviceMetadata: true,
      ...config
    };

    this.stats = {
      totalTrialsLogged: 0,
      validTrials: 0,
      invalidTrials: 0,
      batchesProcessed: 0,
      averageLogTime: 0
    };

    this.startFlushTimer();
  }

  /**
   * Log a single trial result
   */
  public async logTrial(
    userId: number,
    taskId: number,
    trialResult: TrialResult,
    taskSpecificData?: Record<string, any>
  ): Promise<boolean> {
    try {
      const startTime = Date.now();

      // Create trial log entry
      const trialEntry: TrialLogEntry = {
        user_id: userId,
        task_id: taskId,
        reaction_time: trialResult.reaction_time_ms,
        accuracy: trialResult.accuracy,
        difficulty_level: trialResult.difficulty_level,
        qc_flag: trialResult.qc_flag,
        device_metadata: JSON.stringify(trialResult.device_metadata),
        session_timestamp: new Date(),
        task_specific_data: taskSpecificData ? JSON.stringify(taskSpecificData) : undefined as string | undefined
      };

      // Apply quality control if enabled
      if (this.config.enableQualityControl) {
        trialEntry.qc_flag = await this.validateTrialQuality(trialResult, taskSpecificData);
      }

      // Handle batch vs immediate logging
      if (this.config.enableBatchLogging) {
        this.pendingTrials.push(trialEntry);
        
        // Flush if batch size reached
        if (this.pendingTrials.length >= this.config.batchSize) {
          await this.flushPendingTrials();
        }
      } else {
        await this.logTrialImmediate(trialEntry);
      }

      // Update statistics
      this.updateStats(trialEntry, Date.now() - startTime);
      
      return true;
    } catch (error) {
      console.error('Failed to log trial:', error);
      return false;
    }
  }

  /**
   * Log multiple trials from a completed session
   */
  public async logSession(
    userId: number,
    taskId: number,
    session: TaskSession
  ): Promise<boolean> {
    try {
      const logPromises = session.trials.map(trial => 
        this.logTrial(userId, taskId, trial, trial.task_specific_data)
      );

      const results = await Promise.all(logPromises);
      return results.every(result => result === true);
    } catch (error) {
      console.error('Failed to log session:', error);
      return false;
    }
  }

  /**
   * Force flush all pending trials
   */
  public async flushPendingTrials(): Promise<boolean> {
    if (this.pendingTrials.length === 0) {
      return true;
    }

    try {
      const trialsToFlush = [...this.pendingTrials];
      this.pendingTrials = [];

      await this.logTrialsBatch(trialsToFlush);
      this.stats.batchesProcessed++;
      
      return true;
    } catch (error) {
      console.error('Failed to flush pending trials:', error);
      // Restore trials to pending queue on failure
      this.pendingTrials.unshift(...this.pendingTrials);
      return false;
    }
  }

  /**
   * Get trial logging statistics
   */
  public getStats(): TrialLoggingStats {
    return { ...this.stats };
  }

  /**
   * Update logging configuration
   */
  public updateConfig(newConfig: Partial<TrialLoggingConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    // Restart flush timer if interval changed
    if (newConfig.flushIntervalMs !== undefined) {
      this.stopFlushTimer();
      this.startFlushTimer();
    }
  }

  /**
   * Cleanup resources
   */
  public async cleanup(): Promise<void> {
    this.stopFlushTimer();
    await this.flushPendingTrials();
  }

  /**
   * Retrieve trial logs for a user within a date range
   */
  public async getTrialLogs(
    userId: number,
    startDate?: Date,
    endDate?: Date,
    taskType?: TaskType,
    includeInvalid: boolean = false
  ): Promise<TrialLogEntry[]> {
    const result = await withErrorHandling(async () => {
      let query = `
        SELECT tl.*, t.task_type 
        FROM Trial_Log tl
        JOIN Task t ON tl.task_id = t.task_id
        WHERE tl.user_id = ?
      `;
      const params: any[] = [userId];

      if (startDate) {
        query += ' AND tl.session_timestamp >= ?';
        params.push(startDate.toISOString());
      }

      if (endDate) {
        query += ' AND tl.session_timestamp <= ?';
        params.push(endDate.toISOString());
      }

      if (taskType) {
        query += ' AND t.task_type = ?';
        params.push(taskType);
      }

      if (!includeInvalid) {
        query += ' AND tl.qc_flag = ?';
        params.push('valid');
      }

      query += ' ORDER BY tl.session_timestamp DESC';

      const result = await executeTransaction(async (tx) => {
        return new Promise<TrialLogEntry[]>((resolve, reject) => {
          tx.executeSql(
            query,
            params,
            (_, resultSet) => {
              const trials: TrialLogEntry[] = [];
              for (let i = 0; i < resultSet.rows.length; i++) {
                const row = resultSet.rows.item(i);
                trials.push({
                  trial_id: row.trial_id,
                  user_id: row.user_id,
                  task_id: row.task_id,
                  reaction_time: row.reaction_time,
                  accuracy: row.accuracy,
                  difficulty_level: row.difficulty_level,
                  qc_flag: row.qc_flag,
                  device_metadata: row.device_metadata,
                  session_timestamp: new Date(row.session_timestamp),
                  task_specific_data: row.task_specific_data
                });
              }
              resolve(trials);
            },
            (_, error) => reject(error)
          );
        });
      });

      return result.success ? result.data : [];
    }, 'getTrialLogs');

    return result.success ? (result.data || []) : [];
  }

  /**
   * Get aggregated trial statistics for a user
   */
  public async getTrialStatistics(
    userId: number,
    taskType?: TaskType,
    days: number = 30
  ): Promise<{
    totalTrials: number;
    validTrials: number;
    averageAccuracy: number;
    averageReactionTime: number;
    difficultyProgression: { level: number; count: number }[];
  }> {
    const result = await withErrorHandling(async () => {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      let query = `
        SELECT 
          COUNT(*) as total_trials,
          COUNT(CASE WHEN qc_flag = 'valid' THEN 1 END) as valid_trials,
          AVG(CASE WHEN qc_flag = 'valid' THEN accuracy END) as avg_accuracy,
          AVG(CASE WHEN qc_flag = 'valid' THEN reaction_time END) as avg_reaction_time,
          difficulty_level,
          COUNT(CASE WHEN qc_flag = 'valid' THEN 1 END) as level_count
        FROM Trial_Log tl
        JOIN Task t ON tl.task_id = t.task_id
        WHERE tl.user_id = ? AND tl.session_timestamp >= ?
      `;
      const params: any[] = [userId, startDate.toISOString()];

      if (taskType) {
        query += ' AND t.task_type = ?';
        params.push(taskType);
      }

      query += ' GROUP BY difficulty_level ORDER BY difficulty_level';

      const result = await executeTransaction(async (tx) => {
        return new Promise<any>((resolve, reject) => {
          tx.executeSql(
            query,
            params,
            (_, resultSet) => {
              let totalTrials = 0;
              let validTrials = 0;
              let totalAccuracy = 0;
              let totalReactionTime = 0;
              const difficultyProgression: { level: number; count: number }[] = [];

              for (let i = 0; i < resultSet.rows.length; i++) {
                const row = resultSet.rows.item(i);
                totalTrials += row.total_trials;
                validTrials += row.valid_trials;
                
                if (row.valid_trials > 0) {
                  totalAccuracy += row.avg_accuracy * row.valid_trials;
                  totalReactionTime += row.avg_reaction_time * row.valid_trials;
                }

                difficultyProgression.push({
                  level: row.difficulty_level,
                  count: row.level_count
                });
              }

              resolve({
                totalTrials,
                validTrials,
                averageAccuracy: validTrials > 0 ? totalAccuracy / validTrials : 0,
                averageReactionTime: validTrials > 0 ? totalReactionTime / validTrials : 0,
                difficultyProgression
              });
            },
            (_, error) => reject(error)
          );
        });
      });

      return result.success ? result.data : {
        totalTrials: 0,
        validTrials: 0,
        averageAccuracy: 0,
        averageReactionTime: 0,
        difficultyProgression: []
      };
    }, 'getTrialStatistics');

    return result.success ? (result.data || {
      totalTrials: 0,
      validTrials: 0,
      averageAccuracy: 0,
      averageReactionTime: 0,
      difficultyProgression: []
    }) : {
      totalTrials: 0,
      validTrials: 0,
      averageAccuracy: 0,
      averageReactionTime: 0,
      difficultyProgression: []
    };
  }

  /**
   * Log a single trial immediately to database
   */
  private async logTrialImmediate(trial: TrialLogEntry): Promise<void> {
    const result = await executeTransaction(async (tx) => {
      return new Promise<void>((resolve, reject) => {
        tx.executeSql(
          `INSERT INTO Trial_Log (
            user_id, task_id, reaction_time, accuracy, difficulty_level,
            qc_flag, device_metadata, session_timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            trial.user_id,
            trial.task_id,
            trial.reaction_time,
            trial.accuracy,
            trial.difficulty_level,
            trial.qc_flag,
            trial.device_metadata,
            trial.session_timestamp.toISOString()
          ],
          () => resolve(),
          (_, error) => reject(error)
        );
      });
    });

    if (!result.success) {
      throw result.error;
    }
  }

  /**
   * Log multiple trials in a single transaction
   */
  private async logTrialsBatch(trials: TrialLogEntry[]): Promise<void> {
    const result = await executeTransaction(async (tx) => {
      return new Promise<void>((resolve, reject) => {
        let completed = 0;
        const total = trials.length;

        if (total === 0) {
          resolve();
          return;
        }

        trials.forEach((trial) => {
          tx.executeSql(
            `INSERT INTO Trial_Log (
              user_id, task_id, reaction_time, accuracy, difficulty_level,
              qc_flag, device_metadata, session_timestamp
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              trial.user_id,
              trial.task_id,
              trial.reaction_time,
              trial.accuracy,
              trial.difficulty_level,
              trial.qc_flag,
              trial.device_metadata,
              trial.session_timestamp.toISOString()
            ],
            () => {
              completed++;
              if (completed === total) {
                resolve();
              }
            },
            (_, error) => reject(error)
          );
        });
      });
    });

    if (!result.success) {
      throw result.error;
    }
  }

  /**
   * Validate trial quality and determine QC flag
   */
  private async validateTrialQuality(
    trialResult: TrialResult,
    taskSpecificData?: Record<string, any>
  ): Promise<QCFlag> {
    // Use the QC flag from the trial result as base
    let qcFlag = trialResult.qc_flag;

    // Additional quality control checks
    if (qcFlag === 'valid') {
      // Check for suspiciously fast responses
      if (trialResult.reaction_time_ms < 100) {
        qcFlag = 'invalid_timing';
      }
      
      // Check for suspiciously slow responses
      if (trialResult.reaction_time_ms > 30000) {
        qcFlag = 'invalid_timing';
      }

      // Check for impossible accuracy values
      if (trialResult.accuracy < 0 || trialResult.accuracy > 1) {
        qcFlag = 'invalid_catch';
      }

      // Task-specific validation
      if (taskSpecificData) {
        qcFlag = await this.validateTaskSpecificQuality(trialResult, taskSpecificData);
      }
    }

    return qcFlag;
  }

  /**
   * Perform task-specific quality validation
   */
  private async validateTaskSpecificQuality(
    trialResult: TrialResult,
    _taskSpecificData: Record<string, any>
  ): Promise<QCFlag> {
    // This can be extended for specific task validation logic
    // For now, return the existing QC flag
    return trialResult.qc_flag;
  }

  /**
   * Update logging statistics
   */
  private updateStats(trial: TrialLogEntry, logTime: number): void {
    this.stats.totalTrialsLogged++;
    
    if (trial.qc_flag === 'valid') {
      this.stats.validTrials++;
    } else {
      this.stats.invalidTrials++;
    }

    this.stats.lastLoggedAt = new Date();
    
    // Update average log time (exponential moving average)
    const alpha = 0.1;
    this.stats.averageLogTime = this.stats.averageLogTime * (1 - alpha) + logTime * alpha;
  }

  /**
   * Start the flush timer for batch logging
   */
  private startFlushTimer(): void {
    if (this.config.enableBatchLogging && this.config.flushIntervalMs > 0) {
      this.flushTimer = setInterval(() => {
        this.flushPendingTrials().catch(error => {
          console.error('Scheduled flush failed:', error);
        });
      }, this.config.flushIntervalMs);
    }
  }

  /**
   * Stop the flush timer
   */
  private stopFlushTimer(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
  }
}

// Singleton instance for global use
export const trialLoggingService = new TrialLoggingService();

// Convenience functions for common operations
export async function logTrial(
  userId: number,
  taskId: number,
  trialResult: TrialResult,
  taskSpecificData?: Record<string, any>
): Promise<boolean> {
  return trialLoggingService.logTrial(userId, taskId, trialResult, taskSpecificData);
}

export async function logSession(
  userId: number,
  taskId: number,
  session: TaskSession
): Promise<boolean> {
  return trialLoggingService.logSession(userId, taskId, session);
}

export async function getTrialStatistics(
  userId: number,
  taskType?: TaskType,
  days: number = 30
) {
  return trialLoggingService.getTrialStatistics(userId, taskType, days);
}