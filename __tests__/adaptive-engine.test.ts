/**
 * Adaptive Engine Tests for CogniCare
 * Tests deterministic rule-based difficulty adjustment maintaining 70-85% success rates
 */

import { 
  AdaptiveEngine,
  adaptiveEngine,
  evaluateUserPerformance,
  processSessionCompletion,
  getCurrentTaskDifficulty,
  type PerformanceEvaluation,
  type AdaptiveEngineConfig,
  type DifficultyAdjustment
} from '../src/services/adaptiveEngine';
import type { 
  TaskSession, 
  TrialResult, 
  DifficultyLevel,
  TaskType,
  QCFlag 
} from '../src/microtasks/types';
import { executeTransaction } from '../src/database/transactions';
import { ensureDatabaseInitialized } from '../src/database/init';
import * as fc from 'fast-check';

// Mock database for testing
jest.mock('../src/database/transactions');
jest.mock('../src/database/init');

const mockExecuteTransaction = executeTransaction as jest.MockedFunction<typeof executeTransaction>;
const mockEnsureDatabaseInitialized = ensureDatabaseInitialized as jest.MockedFunction<typeof ensureDatabaseInitialized>;

describe('Feature: cognicare-mobile-app, Adaptive Engine', () => {
  let engine: AdaptiveEngine;

  beforeEach(async () => {
    jest.clearAllMocks();
    
    // Mock successful database initialization
    mockEnsureDatabaseInitialized.mockResolvedValue(undefined);
    
    // Create fresh adaptive engine instance
    engine = new AdaptiveEngine({
      targetSuccessRateMin: 0.70,
      targetSuccessRateMax: 0.85,
      minimumTrialsForAdjustment: 5,
      minimumSessionsForAdjustment: 3,
      evaluationWindowDays: 7
    });
  });

  describe('Performance Evaluation', () => {
    test('should evaluate user performance with sufficient data', async () => {
      // Mock performance data retrieval
      const mockTrials: TrialResult[] = [
        { reaction_time_ms: 1200, accuracy: 0.8, difficulty_level: 3 as DifficultyLevel, qc_flag: 'valid' as QCFlag, device_metadata: {} as any },
        { reaction_time_ms: 1100, accuracy: 0.9, difficulty_level: 3 as DifficultyLevel, qc_flag: 'valid' as QCFlag, device_metadata: {} as any },
        { reaction_time_ms: 1300, accuracy: 0.7, difficulty_level: 3 as DifficultyLevel, qc_flag: 'valid' as QCFlag, device_metadata: {} as any },
        { reaction_time_ms: 1000, accuracy: 0.85, difficulty_level: 3 as DifficultyLevel, qc_flag: 'valid' as QCFlag, device_metadata: {} as any },
        { reaction_time_ms: 1150, accuracy: 0.75, difficulty_level: 3 as DifficultyLevel, qc_flag: 'valid' as QCFlag, device_metadata: {} as any }
      ];

      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: {
          trials: mockTrials,
          totalTrials: 5,
          validTrials: 5,
          averageAccuracy: 0.8,
          averageReactionTime: 1150
        }
      });

      const evaluation = await engine.evaluatePerformance(123, 'memory', 3 as DifficultyLevel);

      expect(evaluation.userId).toBe(123);
      expect(evaluation.taskType).toBe('memory');
      expect(evaluation.currentDifficulty).toBe(3);
      expect(evaluation.successRate).toBe(1.0); // All trials have accuracy >= 0.7
      expect(evaluation.validTrials).toBe(5);
      expect(evaluation.averageAccuracy).toBe(0.8);
    });

    test('should handle insufficient data gracefully', async () => {
      // Mock insufficient data
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: {
          trials: [],
          totalTrials: 0,
          validTrials: 0,
          averageAccuracy: 0,
          averageReactionTime: 0
        }
      });

      const evaluation = await engine.evaluatePerformance(123, 'memory', 2 as DifficultyLevel);

      expect(evaluation.successRate).toBe(0.75); // Default middle of target range
      expect(evaluation.recommendedDifficulty).toBe(2); // Should maintain current
      expect(evaluation.adjustmentReason).toContain('Insufficient data');
    });

    test('should handle database errors gracefully', async () => {
      // Mock database error
      mockExecuteTransaction.mockRejectedValue(new Error('Database connection failed'));

      const evaluation = await engine.evaluatePerformance(123, 'memory', 2 as DifficultyLevel);

      expect(evaluation.successRate).toBe(0.75); // Safe default
      expect(evaluation.recommendedDifficulty).toBe(2); // Maintain current
      expect(evaluation.adjustmentReason).toContain('Evaluation failed');
    });
  });

  describe('Difficulty Adjustment Logic', () => {
    test('should recommend difficulty decrease for low success rate', async () => {
      // Mock low performance data (success rate < 70%)
      const mockTrials: TrialResult[] = Array.from({ length: 10 }, (_, i) => ({
        reaction_time_ms: 1200 + i * 50,
        accuracy: i < 6 ? 0.6 : 0.8, // 60% success rate
        difficulty_level: 5 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag,
        device_metadata: {} as any
      }));

      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: {
          trials: mockTrials,
          totalTrials: 10,
          validTrials: 10,
          averageAccuracy: 0.68,
          averageReactionTime: 1200
        }
      });

      // Mock session threshold as met
      jest.spyOn(engine as any, 'checkSessionThresholds').mockResolvedValue(true);

      const evaluation = await engine.evaluatePerformance(123, 'memory', 5 as DifficultyLevel);

      expect(evaluation.successRate).toBe(0.6);
      expect(evaluation.recommendedDifficulty).toBeLessThan(5);
      expect(evaluation.adjustmentReason).toContain('below target minimum');
    });

    test('should recommend difficulty increase for high success rate', async () => {
      // Mock high performance data (success rate > 85%)
      const mockTrials: TrialResult[] = Array.from({ length: 10 }, (_, i) => ({
        reaction_time_ms: 800 + i * 20,
        accuracy: 0.9 + (i % 2) * 0.05, // 90-95% accuracy
        difficulty_level: 2 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag,
        device_metadata: {} as any
      }));

      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: {
          trials: mockTrials,
          totalTrials: 10,
          validTrials: 10,
          averageAccuracy: 0.925,
          averageReactionTime: 890
        }
      });

      // Mock session threshold as met
      jest.spyOn(engine as any, 'checkSessionThresholds').mockResolvedValue(true);

      const evaluation = await engine.evaluatePerformance(123, 'memory', 2 as DifficultyLevel);

      expect(evaluation.successRate).toBe(1.0); // All trials successful
      expect(evaluation.recommendedDifficulty).toBeGreaterThan(2);
      expect(evaluation.adjustmentReason).toContain('above target maximum');
    });

    test('should maintain difficulty for optimal success rate', async () => {
      // Mock optimal performance data (success rate 70-85%)
      const mockTrials: TrialResult[] = Array.from({ length: 10 }, (_, i) => ({
        reaction_time_ms: 1000 + i * 30,
        accuracy: i < 8 ? 0.75 : 0.65, // 80% success rate
        difficulty_level: 3 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag,
        device_metadata: {} as any
      }));

      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: {
          trials: mockTrials,
          totalTrials: 10,
          validTrials: 10,
          averageAccuracy: 0.73,
          averageReactionTime: 1135
        }
      });

      // Mock session threshold as met
      jest.spyOn(engine as any, 'checkSessionThresholds').mockResolvedValue(true);

      const evaluation = await engine.evaluatePerformance(123, 'memory', 3 as DifficultyLevel);

      expect(evaluation.successRate).toBe(0.8);
      expect(evaluation.recommendedDifficulty).toBe(3);
      expect(evaluation.adjustmentReason).toContain('within target range');
    });
  });

  describe('Session Threshold Management', () => {
    test('should enforce minimum session requirements', async () => {
      // Mock good performance but insufficient sessions
      const mockTrials: TrialResult[] = Array.from({ length: 10 }, () => ({
        reaction_time_ms: 1000,
        accuracy: 0.9,
        difficulty_level: 2 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag,
        device_metadata: {} as any
      }));

      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: {
          trials: mockTrials,
          totalTrials: 10,
          validTrials: 10,
          averageAccuracy: 0.9,
          averageReactionTime: 1000
        }
      });

      // Mock session threshold as NOT met
      jest.spyOn(engine as any, 'checkSessionThresholds').mockResolvedValue(false);

      const evaluation = await engine.evaluatePerformance(123, 'memory', 2 as DifficultyLevel);

      expect(evaluation.recommendedDifficulty).toBe(2); // Should maintain
      expect(evaluation.meetsThreshold).toBe(false);
      expect(evaluation.adjustmentReason).toContain('session threshold not met');
    });

    test('should track session counts correctly', async () => {
      const userId = 123;
      const taskType: TaskType = 'memory';
      const difficulty: DifficultyLevel = 3;

      // Simulate multiple session completions
      for (let i = 0; i < 5; i++) {
        await (engine as any).incrementSessionCount(userId, taskType, difficulty);
      }

      const thresholdMet = await (engine as any).checkSessionThresholds(userId, taskType, difficulty);
      expect(thresholdMet).toBe(true); // Should meet threshold after 5 sessions
    });
  });

  describe('Difficulty Application', () => {
    test('should apply difficulty adjustment successfully', async () => {
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: undefined
      });

      const result = await engine.applyDifficultyAdjustment(
        123,
        'memory',
        4 as DifficultyLevel,
        'Performance above target',
        false
      );

      expect(result).toBe(true);
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(1);
    });

    test('should handle difficulty application failures', async () => {
      mockExecuteTransaction.mockResolvedValue({
        success: false,
        error: new Error('Database write failed')
      });

      const result = await engine.applyDifficultyAdjustment(
        123,
        'memory',
        4 as DifficultyLevel,
        'Performance above target',
        false
      );

      expect(result).toBe(false);
    });

    test('should get current difficulty level', async () => {
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: 5 as DifficultyLevel
      });

      const difficulty = await engine.getCurrentDifficulty(123, 'memory');

      expect(difficulty).toBe(5);
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(1);
    });

    test('should default to difficulty 1 for new users', async () => {
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: undefined // No existing difficulty record
      });

      const difficulty = await engine.getCurrentDifficulty(456, 'rhythm');

      expect(difficulty).toBe(1);
    });
  });

  describe('Session Processing', () => {
    test('should process completed session and apply adjustments', async () => {
      const mockSession: TaskSession = {
        session_id: 'session-123',
        user_id: 123,
        task_type: 'memory',
        start_time: new Date(),
        end_time: new Date(),
        configuration: {
          difficulty_level: 3 as DifficultyLevel,
          duration_ms: 60000,
          parameters: { gridSize: 3, cardCount: 6 }
        },
        trials: Array.from({ length: 8 }, (_, i) => ({
          reaction_time_ms: 1000 + i * 50,
          accuracy: i < 7 ? 0.8 : 0.6, // 87.5% success rate
          difficulty_level: 3 as DifficultyLevel,
          qc_flag: 'valid' as QCFlag,
          device_metadata: {} as any
        })),
        is_complete: true
      };

      // Mock performance data retrieval
      mockExecuteTransaction.mockResolvedValueOnce({
        success: true,
        data: {
          trials: mockSession.trials,
          totalTrials: 8,
          validTrials: 8,
          averageAccuracy: 0.775,
          averageReactionTime: 1175
        }
      });

      // Mock difficulty adjustment application
      mockExecuteTransaction.mockResolvedValueOnce({
        success: true,
        data: undefined
      });

      // Mock session threshold as met
      jest.spyOn(engine as any, 'checkSessionThresholds').mockResolvedValue(true);

      const evaluation = await engine.processCompletedSession(123, mockSession);

      expect(evaluation.successRate).toBe(0.875); // 7/8 successful trials
      expect(evaluation.recommendedDifficulty).toBeGreaterThan(3); // Should increase
    });
  });

  describe('Clinician Override', () => {
    test('should allow clinician override when enabled', async () => {
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: undefined
      });

      const result = await engine.clinicianOverride(
        123,
        'memory',
        7 as DifficultyLevel,
        'Patient showing exceptional progress'
      );

      expect(result).toBe(true);
      expect(mockExecuteTransaction).toHaveBeenCalledWith(expect.any(Function));
    });

    test('should reject clinician override when disabled', async () => {
      const restrictedEngine = new AdaptiveEngine({
        clinicianOverrideEnabled: false
      });

      const result = await restrictedEngine.clinicianOverride(
        123,
        'memory',
        7 as DifficultyLevel,
        'Override attempt'
      );

      expect(result).toBe(false);
    });
  });

  describe('Performance History', () => {
    test('should retrieve performance history for user', async () => {
      // Mock current difficulty retrieval
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: 3 as DifficultyLevel
      });

      // Mock performance data for evaluation
      const mockTrials: TrialResult[] = Array.from({ length: 5 }, () => ({
        reaction_time_ms: 1200,
        accuracy: 0.8,
        difficulty_level: 3 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag,
        device_metadata: {} as any
      }));

      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: {
          trials: mockTrials,
          totalTrials: 5,
          validTrials: 5,
          averageAccuracy: 0.8,
          averageReactionTime: 1200
        }
      });

      const history = await engine.getPerformanceHistory(123, 'memory', 30);

      expect(history).toHaveLength(1);
      expect(history[0].taskType).toBe('memory');
      expect(history[0].userId).toBe(123);
    });
  });

  describe('Property 16: Success rate evaluation', () => {
    test('should evaluate success rate against 70-85% target window', () => {
      fc.assert(fc.property(
        fc.array(fc.float({ min: 0, max: 1 }), { minLength: 5, maxLength: 20 }), // accuracies
        fc.integer({ min: 1, max: 10 }), // difficulty level
        (accuracies, difficulty) => {
          const trials: TrialResult[] = accuracies.map(accuracy => ({
            reaction_time_ms: 1000,
            accuracy,
            difficulty_level: difficulty as DifficultyLevel,
            qc_flag: 'valid' as QCFlag,
            device_metadata: {} as any
          }));

          const successRate = (engine as any).calculateSuccessRate(trials);
          
          // Success rate should be between 0 and 1
          expect(successRate).toBeGreaterThanOrEqual(0);
          expect(successRate).toBeLessThanOrEqual(1);

          // Success rate should match expected calculation
          const expectedSuccessRate = accuracies.filter(acc => acc >= 0.7).length / accuracies.length;
          expect(successRate).toBeCloseTo(expectedSuccessRate, 2);
        }
      ), { numRuns: 50 });
    });
  });

  describe('Property 17: Low performance difficulty reduction', () => {
    test('should decrease difficulty when success rate falls below 70%', () => {
      fc.assert(fc.property(
        fc.integer({ min: 2, max: 10 }), // current difficulty (not 1)
        fc.float({ min: 0, max: 0.69 }), // low success rate
        fc.integer({ min: 5, max: 20 }), // trial count
        (currentDifficulty, successRate, trialCount) => {
          const adjustment = (engine as any).determineDifficultyAdjustment(
            currentDifficulty as DifficultyLevel,
            successRate,
            trialCount,
            true // threshold met
          );

          expect(adjustment.adjustmentType).toBe('decrease');
          expect(adjustment.toDifficulty).toBeLessThan(currentDifficulty);
          expect(adjustment.toDifficulty).toBeGreaterThanOrEqual(1);
        }
      ), { numRuns: 30 });
    });
  });

  describe('Property 18: High performance difficulty increase', () => {
    test('should increase difficulty when success rate exceeds 85%', () => {
      fc.assert(fc.property(
        fc.integer({ min: 1, max: 9 }), // current difficulty (not 10)
        fc.float({ min: 0.86, max: 1.0 }), // high success rate
        fc.integer({ min: 5, max: 20 }), // trial count
        (currentDifficulty, successRate, trialCount) => {
          const adjustment = (engine as any).determineDifficultyAdjustment(
            currentDifficulty as DifficultyLevel,
            successRate,
            trialCount,
            true // threshold met
          );

          expect(adjustment.adjustmentType).toBe('increase');
          expect(adjustment.toDifficulty).toBeGreaterThan(currentDifficulty);
          expect(adjustment.toDifficulty).toBeLessThanOrEqual(10);
        }
      ), { numRuns: 30 });
    });
  });

  describe('Integration with Convenience Functions', () => {
    test('should work with convenience functions', async () => {
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: 2 as DifficultyLevel
      });

      const difficulty = await getCurrentTaskDifficulty(123, 'memory');
      expect(difficulty).toBe(2);

      // Mock performance data for evaluation
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: {
          trials: [],
          totalTrials: 0,
          validTrials: 0,
          averageAccuracy: 0,
          averageReactionTime: 0
        }
      });

      const evaluation = await evaluateUserPerformance(123, 'memory', 2 as DifficultyLevel);
      expect(evaluation.userId).toBe(123);
      expect(evaluation.taskType).toBe('memory');
    });
  });

  describe('Engine Configuration and Statistics', () => {
    test('should update engine configuration', () => {
      const newConfig = {
        targetSuccessRateMin: 0.65,
        targetSuccessRateMax: 0.90,
        minimumTrialsForAdjustment: 8
      };

      engine.updateConfig(newConfig);

      const stats = engine.getEngineStats();
      expect(stats.configuredThresholds.targetSuccessRateMin).toBe(0.65);
      expect(stats.configuredThresholds.targetSuccessRateMax).toBe(0.90);
      expect(stats.configuredThresholds.minimumTrialsForAdjustment).toBe(8);
    });

    test('should provide engine statistics', () => {
      const stats = engine.getEngineStats();

      expect(stats).toHaveProperty('totalUsers');
      expect(stats).toHaveProperty('totalAdjustments');
      expect(stats).toHaveProperty('averageSuccessRate');
      expect(stats).toHaveProperty('configuredThresholds');
      expect(typeof stats.totalUsers).toBe('number');
      expect(typeof stats.totalAdjustments).toBe('number');
    });
  });

  describe('Error Handling and Edge Cases', () => {
    test('should handle empty trial data', async () => {
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: {
          trials: [],
          totalTrials: 0,
          validTrials: 0,
          averageAccuracy: 0,
          averageReactionTime: 0
        }
      });

      const evaluation = await engine.evaluatePerformance(123, 'memory', 3 as DifficultyLevel);

      expect(evaluation.successRate).toBe(0.75); // Default value
      expect(evaluation.recommendedDifficulty).toBe(3); // Maintain current
    });

    test('should handle boundary difficulty levels', () => {
      // Test minimum difficulty boundary
      const decreaseAdjustment = (engine as any).determineDifficultyAdjustment(
        1 as DifficultyLevel,
        0.5, // Low success rate
        10,
        true
      );
      expect(decreaseAdjustment.toDifficulty).toBe(1); // Can't go below 1

      // Test maximum difficulty boundary
      const increaseAdjustment = (engine as any).determineDifficultyAdjustment(
        10 as DifficultyLevel,
        0.95, // High success rate
        10,
        true
      );
      expect(increaseAdjustment.toDifficulty).toBe(10); // Can't go above 10
    });

    test('should filter out invalid QC flagged trials', () => {
      const mixedTrials: TrialResult[] = [
        { reaction_time_ms: 1000, accuracy: 0.8, difficulty_level: 3 as DifficultyLevel, qc_flag: 'valid' as QCFlag, device_metadata: {} as any },
        { reaction_time_ms: 50, accuracy: 0.9, difficulty_level: 3 as DifficultyLevel, qc_flag: 'invalid_timing' as QCFlag, device_metadata: {} as any },
        { reaction_time_ms: 1200, accuracy: 0.7, difficulty_level: 3 as DifficultyLevel, qc_flag: 'valid' as QCFlag, device_metadata: {} as any },
        { reaction_time_ms: 1100, accuracy: 0.85, difficulty_level: 3 as DifficultyLevel, qc_flag: 'invalid_audio' as QCFlag, device_metadata: {} as any }
      ];

      const successRate = (engine as any).calculateSuccessRate(mixedTrials);
      
      // Should only consider valid trials (2 out of 4 total, both successful)
      expect(successRate).toBe(1.0);
    });
  });
});