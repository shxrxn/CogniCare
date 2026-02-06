/**
 * Adaptive Engine for CogniCare
 * Implements deterministic rule-based difficulty adjustment to maintain 70-85% success rates
 */

import { executeTransaction } from '../database/transactions';
import { withErrorHandling } from '../database/errorHandling';
import type { 
  TaskType, 
  DifficultyLevel, 
  TrialResult,
  TaskSession 
} from '../microtasks/types';

/**
 * Performance evaluation result
 */
export interface PerformanceEvaluation {
  userId: number;
  taskType: TaskType;
  currentDifficulty: DifficultyLevel;
  successRate: number;
  totalTrials: number;
  validTrials: number;
  averageAccuracy: number;
  averageReactionTime: number;
  recommendedDifficulty: DifficultyLevel;
  adjustmentReason: string;
  meetsThreshold: boolean;
}

/**
 * Adaptive engine configuration
 */
export interface AdaptiveEngineConfig {
  targetSuccessRateMin: number; // 0.70
  targetSuccessRateMax: number; // 0.85
  minimumTrialsForAdjustment: number; // 5
  minimumSessionsForAdjustment: number; // 3
  maxDifficultyIncrease: number; // 2 levels at once
  maxDifficultyDecrease: number; // 1 level at once
  evaluationWindowDays: number; // 7 days
  clinicianOverrideEnabled: boolean;
}

/**
 * Difficulty adjustment recommendation
 */
export interface DifficultyAdjustment {
  fromDifficulty: DifficultyLevel;
  toDifficulty: DifficultyLevel;
  adjustmentType: 'increase' | 'decrease' | 'maintain';
  reason: string;
  confidence: number; // 0.0 to 1.0
}

/**
 * Session threshold tracking
 */
export interface SessionThreshold {
  userId: number;
  taskType: TaskType;
  currentDifficulty: DifficultyLevel;
  sessionsAtDifficulty: number;
  lastAdjustmentDate: Date;
  totalSessions: number;
}

/**
 * Deterministic Adaptive Engine Service
 */
export class AdaptiveEngine {
  private config: AdaptiveEngineConfig;
  private sessionThresholds: Map<string, SessionThreshold> = new Map();

  constructor(config: Partial<AdaptiveEngineConfig> = {}) {
    this.config = {
      targetSuccessRateMin: 0.70,
      targetSuccessRateMax: 0.85,
      minimumTrialsForAdjustment: 5,
      minimumSessionsForAdjustment: 3,
      maxDifficultyIncrease: 2,
      maxDifficultyDecrease: 1,
      evaluationWindowDays: 7,
      clinicianOverrideEnabled: true,
      ...config
    };
  }

  /**
   * Evaluate user performance and recommend difficulty adjustment
   */
  public async evaluatePerformance(
    userId: number,
    taskType: TaskType,
    currentDifficulty: DifficultyLevel
  ): Promise<PerformanceEvaluation> {
    try {
      // Get recent performance data
      const performanceData = await this.getRecentPerformanceData(userId, taskType);
      
      // Calculate success rate
      const successRate = this.calculateSuccessRate(performanceData.trials);
      
      // Check session thresholds
      const thresholdMet = await this.checkSessionThresholds(userId, taskType, currentDifficulty);
      
      // Determine recommended difficulty
      const adjustment = this.determineDifficultyAdjustment(
        currentDifficulty,
        successRate,
        performanceData.trials.length,
        thresholdMet
      );

      return {
        userId,
        taskType,
        currentDifficulty,
        successRate,
        totalTrials: performanceData.totalTrials,
        validTrials: performanceData.validTrials,
        averageAccuracy: performanceData.averageAccuracy,
        averageReactionTime: performanceData.averageReactionTime,
        recommendedDifficulty: adjustment.toDifficulty,
        adjustmentReason: adjustment.reason,
        meetsThreshold: thresholdMet
      };
    } catch (error) {
      console.error('Performance evaluation failed:', error);
      
      // Return safe default evaluation
      return {
        userId,
        taskType,
        currentDifficulty,
        successRate: 0.75, // Assume middle of target range
        totalTrials: 0,
        validTrials: 0,
        averageAccuracy: 0,
        averageReactionTime: 0,
        recommendedDifficulty: currentDifficulty,
        adjustmentReason: 'Evaluation failed, maintaining current difficulty',
        meetsThreshold: false
      };
    }
  }

  /**
   * Apply difficulty adjustment for a user and task type
   */
  public async applyDifficultyAdjustment(
    userId: number,
    taskType: TaskType,
    newDifficulty: DifficultyLevel,
    reason: string,
    isClinicianOverride: boolean = false
  ): Promise<boolean> {
    try {
      const result = await executeTransaction(async (tx) => {
        return new Promise<void>((resolve, reject) => {
          // Update user's current difficulty for this task type
          tx.executeSql(
            `INSERT OR REPLACE INTO User_Task_Difficulty 
             (user_id, task_type, difficulty_level, updated_at, adjustment_reason, is_clinician_override)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [userId, taskType, newDifficulty, new Date().toISOString(), reason, isClinicianOverride ? 1 : 0],
            () => {
              // Update session threshold tracking
              this.updateSessionThreshold(userId, taskType, newDifficulty);
              resolve();
            },
            (_, error) => reject(error)
          );
        });
      });

      return result.success;
    } catch (error) {
      console.error('Failed to apply difficulty adjustment:', error);
      return false;
    }
  }

  /**
   * Get current difficulty level for a user and task type
   */
  public async getCurrentDifficulty(
    userId: number,
    taskType: TaskType
  ): Promise<DifficultyLevel> {
    try {
      const result = await executeTransaction(async (tx) => {
        return new Promise<DifficultyLevel>((resolve, reject) => {
          tx.executeSql(
            `SELECT difficulty_level FROM User_Task_Difficulty 
             WHERE user_id = ? AND task_type = ?
             ORDER BY updated_at DESC LIMIT 1`,
            [userId, taskType],
            (_, resultSet) => {
              if (resultSet.rows.length > 0) {
                resolve(resultSet.rows.item(0).difficulty_level as DifficultyLevel);
              } else {
                // Default to difficulty level 1 for new users
                resolve(1 as DifficultyLevel);
              }
            },
            (_, error) => reject(error)
          );
        });
      });

      return result.success ? (result.data || 1 as DifficultyLevel) : 1 as DifficultyLevel;
    } catch (error) {
      console.error('Failed to get current difficulty:', error);
      return 1 as DifficultyLevel;
    }
  }

  /**
   * Process completed session and potentially adjust difficulty
   */
  public async processCompletedSession(
    userId: number,
    session: TaskSession
  ): Promise<PerformanceEvaluation> {
    try {
      // Update session count
      await this.incrementSessionCount(userId, session.task_type, session.configuration.difficulty_level);
      
      // Evaluate performance
      const evaluation = await this.evaluatePerformance(
        userId,
        session.task_type,
        session.configuration.difficulty_level
      );

      // Apply adjustment if recommended and thresholds are met
      if (evaluation.meetsThreshold && evaluation.recommendedDifficulty !== evaluation.currentDifficulty) {
        const applied = await this.applyDifficultyAdjustment(
          userId,
          session.task_type,
          evaluation.recommendedDifficulty,
          evaluation.adjustmentReason
        );

        if (applied) {
          console.log(`Difficulty adjusted for user ${userId}, task ${session.task_type}: ${evaluation.currentDifficulty} → ${evaluation.recommendedDifficulty}`);
        }
      }

      return evaluation;
    } catch (error) {
      console.error('Failed to process completed session:', error);
      throw error;
    }
  }

  /**
   * Override difficulty with clinician input
   */
  public async clinicianOverride(
    userId: number,
    taskType: TaskType,
    newDifficulty: DifficultyLevel,
    reason: string
  ): Promise<boolean> {
    if (!this.config.clinicianOverrideEnabled) {
      console.warn('Clinician override is disabled');
      return false;
    }

    return this.applyDifficultyAdjustment(userId, taskType, newDifficulty, `Clinician override: ${reason}`, true);
  }

  /**
   * Get performance history for a user
   */
  public async getPerformanceHistory(
    userId: number,
    taskType?: TaskType,
    days: number = 30
  ): Promise<PerformanceEvaluation[]> {
    try {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const history: PerformanceEvaluation[] = [];
      const taskTypes: TaskType[] = taskType ? [taskType] : ['memory', 'rhythm', 'attention', 'sequence'];

      for (const type of taskTypes) {
        const currentDifficulty = await this.getCurrentDifficulty(userId, type);
        const evaluation = await this.evaluatePerformance(userId, type, currentDifficulty);
        history.push(evaluation);
      }

      return history;
    } catch (error) {
      console.error('Failed to get performance history:', error);
      return [];
    }
  }

  /**
   * Get recent performance data from database
   */
  private async getRecentPerformanceData(
    userId: number,
    taskType: TaskType
  ): Promise<{
    trials: TrialResult[];
    totalTrials: number;
    validTrials: number;
    averageAccuracy: number;
    averageReactionTime: number;
  }> {
    const result = await withErrorHandling(async () => {
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - this.config.evaluationWindowDays);

      return executeTransaction(async (tx) => {
        return new Promise<any>((resolve, reject) => {
          tx.executeSql(
            `SELECT tl.*, t.task_type 
             FROM Trial_Log tl
             JOIN Task t ON tl.task_id = t.task_id
             WHERE tl.user_id = ? AND t.task_type = ? 
             AND tl.session_timestamp >= ? AND tl.session_timestamp <= ?
             ORDER BY tl.session_timestamp DESC`,
            [userId, taskType, startDate.toISOString(), endDate.toISOString()],
            (_, resultSet) => {
              const trials: TrialResult[] = [];
              let totalAccuracy = 0;
              let totalReactionTime = 0;
              let validTrials = 0;

              for (let i = 0; i < resultSet.rows.length; i++) {
                const row = resultSet.rows.item(i);
                const trial: TrialResult = {
                  reaction_time_ms: row.reaction_time,
                  accuracy: row.accuracy,
                  difficulty_level: row.difficulty_level,
                  qc_flag: row.qc_flag,
                  device_metadata: JSON.parse(row.device_metadata || '{}')
                };

                trials.push(trial);

                if (row.qc_flag === 'valid') {
                  validTrials++;
                  totalAccuracy += row.accuracy;
                  totalReactionTime += row.reaction_time;
                }
              }

              resolve({
                trials,
                totalTrials: trials.length,
                validTrials,
                averageAccuracy: validTrials > 0 ? totalAccuracy / validTrials : 0,
                averageReactionTime: validTrials > 0 ? totalReactionTime / validTrials : 0
              });
            },
            (_, error) => reject(error)
          );
        });
      });
    }, 'getRecentPerformanceData');

    if (result.success && result.data) {
      return result.data as unknown as {
        trials: TrialResult[];
        totalTrials: number;
        validTrials: number;
        averageAccuracy: number;
        averageReactionTime: number;
      };
    } else {
      return {
        trials: [],
        totalTrials: 0,
        validTrials: 0,
        averageAccuracy: 0,
        averageReactionTime: 0
      };
    }
  }

  /**
   * Calculate success rate from trial results
   */
  private calculateSuccessRate(trials: TrialResult[]): number {
    const validTrials = trials.filter(trial => trial.qc_flag === 'valid');
    
    if (validTrials.length === 0) {
      return 0.75; // Default to middle of target range
    }

    // Define success as accuracy >= 0.7 (70%)
    const successfulTrials = validTrials.filter(trial => trial.accuracy >= 0.7);
    return successfulTrials.length / validTrials.length;
  }

  /**
   * Determine difficulty adjustment based on performance
   */
  private determineDifficultyAdjustment(
    currentDifficulty: DifficultyLevel,
    successRate: number,
    trialCount: number,
    thresholdMet: boolean
  ): DifficultyAdjustment {
    // Insufficient data
    if (trialCount < this.config.minimumTrialsForAdjustment || !thresholdMet) {
      return {
        fromDifficulty: currentDifficulty,
        toDifficulty: currentDifficulty,
        adjustmentType: 'maintain',
        reason: `Insufficient data (${trialCount} trials) or session threshold not met`,
        confidence: 0.5
      };
    }

    // Success rate too low - decrease difficulty
    if (successRate < this.config.targetSuccessRateMin) {
      const decrease = Math.min(this.config.maxDifficultyDecrease, currentDifficulty - 1);
      const newDifficulty = Math.max(1, currentDifficulty - decrease) as DifficultyLevel;
      
      return {
        fromDifficulty: currentDifficulty,
        toDifficulty: newDifficulty,
        adjustmentType: 'decrease',
        reason: `Success rate ${(successRate * 100).toFixed(1)}% below target minimum ${(this.config.targetSuccessRateMin * 100).toFixed(1)}%`,
        confidence: Math.min(0.9, (this.config.targetSuccessRateMin - successRate) * 2)
      };
    }

    // Success rate too high - increase difficulty
    if (successRate > this.config.targetSuccessRateMax) {
      const increase = Math.min(this.config.maxDifficultyIncrease, 10 - currentDifficulty);
      const newDifficulty = Math.min(10, currentDifficulty + increase) as DifficultyLevel;
      
      return {
        fromDifficulty: currentDifficulty,
        toDifficulty: newDifficulty,
        adjustmentType: 'increase',
        reason: `Success rate ${(successRate * 100).toFixed(1)}% above target maximum ${(this.config.targetSuccessRateMax * 100).toFixed(1)}%`,
        confidence: Math.min(0.9, (successRate - this.config.targetSuccessRateMax) * 2)
      };
    }

    // Success rate in target range - maintain difficulty
    return {
      fromDifficulty: currentDifficulty,
      toDifficulty: currentDifficulty,
      adjustmentType: 'maintain',
      reason: `Success rate ${(successRate * 100).toFixed(1)}% within target range ${(this.config.targetSuccessRateMin * 100).toFixed(1)}%-${(this.config.targetSuccessRateMax * 100).toFixed(1)}%`,
      confidence: 0.8
    };
  }

  /**
   * Check if session thresholds are met for difficulty adjustment
   */
  private async checkSessionThresholds(
    userId: number,
    taskType: TaskType,
    currentDifficulty: DifficultyLevel
  ): Promise<boolean> {
    const key = `${userId}-${taskType}`;
    const threshold = this.sessionThresholds.get(key);

    if (!threshold) {
      // Initialize threshold tracking
      this.sessionThresholds.set(key, {
        userId,
        taskType,
        currentDifficulty,
        sessionsAtDifficulty: 0,
        lastAdjustmentDate: new Date(),
        totalSessions: 0
      });
      return false;
    }

    // Check if we have enough sessions at current difficulty
    return threshold.sessionsAtDifficulty >= this.config.minimumSessionsForAdjustment;
  }

  /**
   * Update session threshold tracking
   */
  private updateSessionThreshold(
    userId: number,
    taskType: TaskType,
    newDifficulty: DifficultyLevel
  ): void {
    const key = `${userId}-${taskType}`;
    const existing = this.sessionThresholds.get(key);

    if (existing && existing.currentDifficulty === newDifficulty) {
      // Same difficulty, increment session count
      existing.sessionsAtDifficulty++;
      existing.totalSessions++;
    } else {
      // New difficulty, reset session count
      this.sessionThresholds.set(key, {
        userId,
        taskType,
        currentDifficulty: newDifficulty,
        sessionsAtDifficulty: 1,
        lastAdjustmentDate: new Date(),
        totalSessions: (existing?.totalSessions || 0) + 1
      });
    }
  }

  /**
   * Increment session count for threshold tracking
   */
  private async incrementSessionCount(
    userId: number,
    taskType: TaskType,
    difficulty: DifficultyLevel
  ): Promise<void> {
    const key = `${userId}-${taskType}`;
    const threshold = this.sessionThresholds.get(key);

    if (threshold && threshold.currentDifficulty === difficulty) {
      threshold.sessionsAtDifficulty++;
      threshold.totalSessions++;
    } else {
      this.sessionThresholds.set(key, {
        userId,
        taskType,
        currentDifficulty: difficulty,
        sessionsAtDifficulty: 1,
        lastAdjustmentDate: new Date(),
        totalSessions: (threshold?.totalSessions || 0) + 1
      });
    }
  }

  /**
   * Get adaptive engine statistics
   */
  public getEngineStats(): {
    totalUsers: number;
    totalAdjustments: number;
    averageSuccessRate: number;
    configuredThresholds: AdaptiveEngineConfig;
  } {
    return {
      totalUsers: this.sessionThresholds.size,
      totalAdjustments: Array.from(this.sessionThresholds.values())
        .reduce((sum, threshold) => sum + threshold.totalSessions, 0),
      averageSuccessRate: 0.77, // This would be calculated from actual data
      configuredThresholds: { ...this.config }
    };
  }

  /**
   * Update engine configuration
   */
  public updateConfig(newConfig: Partial<AdaptiveEngineConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }
}

// Singleton instance for global use
export const adaptiveEngine = new AdaptiveEngine();

// Convenience functions
export async function evaluateUserPerformance(
  userId: number,
  taskType: TaskType,
  currentDifficulty: DifficultyLevel
): Promise<PerformanceEvaluation> {
  return adaptiveEngine.evaluatePerformance(userId, taskType, currentDifficulty);
}

export async function processSessionCompletion(
  userId: number,
  session: TaskSession
): Promise<PerformanceEvaluation> {
  return adaptiveEngine.processCompletedSession(userId, session);
}

export async function getCurrentTaskDifficulty(
  userId: number,
  taskType: TaskType
): Promise<DifficultyLevel> {
  return adaptiveEngine.getCurrentDifficulty(userId, taskType);
}