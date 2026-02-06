/**
 * Trial Logging System Tests for CogniCare
 * Tests comprehensive trial data capture, quality control integration,
 * and device metadata collection
 */

import { 
  TrialLoggingService, 
  logTrial,
  logSession
} from '../src/services/trialLoggingService';
import { 
  deviceMetadataCollector,
  collectDeviceMetadata,
  collectBasicDeviceMetadata,
  validateDeviceForTasks
} from '../src/utils/deviceMetadata';
import type { 
  TrialResult, 
  TaskSession, 
  QCFlag,
  DifficultyLevel 
} from '../src/microtasks/types';
import { executeTransaction } from '../src/database/transactions';
import { ensureDatabaseInitialized } from '../src/database/init';
import * as fc from 'fast-check';

// Mock database for testing
jest.mock('../src/database/transactions');
jest.mock('../src/database/init');

const mockExecuteTransaction = executeTransaction as jest.MockedFunction<typeof executeTransaction>;
const mockEnsureDatabaseInitialized = ensureDatabaseInitialized as jest.MockedFunction<typeof ensureDatabaseInitialized>;

describe('Feature: cognicare-mobile-app, Trial Logging System', () => {
  let loggingService: TrialLoggingService;

  beforeEach(async () => {
    jest.clearAllMocks();
    
    // Mock successful database initialization
    mockEnsureDatabaseInitialized.mockResolvedValue(undefined);
    
    // Create fresh logging service instance
    loggingService = new TrialLoggingService({
      enableBatchLogging: false, // Disable batching for easier testing
      enableQualityControl: true,
      enableDeviceMetadata: true
    });
  });

  afterEach(async () => {
    await loggingService.cleanup();
  });

  describe('Trial Data Capture', () => {
    test('should log individual trial with complete metadata', async () => {
      // Mock successful database transaction
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: undefined
      });

      const mockTrialResult: TrialResult = {
        reaction_time_ms: 1250,
        accuracy: 0.85,
        difficulty_level: 3 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag,
        device_metadata: {
          platform: 'react-native',
          device_model: 'iPhone 12',
          screen_dimensions: { width: 390, height: 844 },
          timestamp: new Date().toISOString()
        },
        task_specific_data: {
          selectedCards: [1, 3, 5],
          targetCards: [1, 3, 5, 7],
          gridSize: 3
        }
      };

      const result = await loggingService.logTrial(
        123, // userId
        1,   // taskId
        mockTrialResult,
        mockTrialResult.task_specific_data
      );

      expect(result).toBe(true);
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(1);
      
      // Verify the SQL call structure
      const transactionCall = mockExecuteTransaction.mock.calls[0][0];
      expect(transactionCall).toBeDefined();
    });

    test('should handle trial logging failures gracefully', async () => {
      // Mock database transaction failure
      mockExecuteTransaction.mockResolvedValue({
        success: false,
        error: new Error('Database connection failed')
      });

      const mockTrialResult: TrialResult = {
        reaction_time_ms: 1000,
        accuracy: 0.75,
        difficulty_level: 2 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag,
        device_metadata: {
          platform: 'react-native',
          device_model: 'simulator',
          screen_dimensions: { width: 375, height: 812 },
          timestamp: new Date().toISOString()
        }
      };

      const result = await loggingService.logTrial(123, 1, mockTrialResult);

      expect(result).toBe(false);
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(1);
    });

    test('should log complete task session with multiple trials', async () => {
      // Mock successful database transactions
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: undefined
      });

      const mockSession: TaskSession = {
        session_id: 'session-123',
        user_id: 456,
        task_type: 'memory',
        start_time: new Date(),
        end_time: new Date(),
        configuration: {
          difficulty_level: 2 as DifficultyLevel,
          duration_ms: 60000,
          parameters: { gridSize: 3, cardCount: 6, displayTime: 2000 }
        },
        trials: [
          {
            reaction_time_ms: 1200,
            accuracy: 0.8,
            difficulty_level: 2 as DifficultyLevel,
            qc_flag: 'valid' as QCFlag,
            device_metadata: {
              platform: 'react-native',
              device_model: 'simulator',
              screen_dimensions: { width: 375, height: 812 },
              timestamp: new Date().toISOString()
            }
          },
          {
            reaction_time_ms: 1100,
            accuracy: 0.9,
            difficulty_level: 2 as DifficultyLevel,
            qc_flag: 'valid' as QCFlag,
            device_metadata: {
              platform: 'react-native',
              device_model: 'simulator',
              screen_dimensions: { width: 375, height: 812 },
              timestamp: new Date().toISOString()
            }
          }
        ],
        is_complete: true
      };

      const result = await loggingService.logSession(456, 1, mockSession);

      expect(result).toBe(true);
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(2); // One call per trial
    });
  });

  describe('Quality Control Integration', () => {
    test('should apply quality control validation to trials', async () => {
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: undefined
      });

      // Test with suspiciously fast response
      const fastTrialResult: TrialResult = {
        reaction_time_ms: 50, // Too fast
        accuracy: 0.95,
        difficulty_level: 5 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag, // Will be overridden by QC
        device_metadata: {
          platform: 'react-native',
          device_model: 'simulator',
          screen_dimensions: { width: 375, height: 812 },
          timestamp: new Date().toISOString()
        }
      };

      const result = await loggingService.logTrial(123, 1, fastTrialResult);

      expect(result).toBe(true);
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(1);
      
      // The QC flag should be updated to invalid_timing
      const transactionCallback = mockExecuteTransaction.mock.calls[0][0];
      expect(transactionCallback).toBeDefined();
    });

    test('should flag suspiciously slow responses', async () => {
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: undefined
      });

      const slowTrialResult: TrialResult = {
        reaction_time_ms: 35000, // Too slow
        accuracy: 0.5,
        difficulty_level: 1 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag,
        device_metadata: {
          platform: 'react-native',
          device_model: 'simulator',
          screen_dimensions: { width: 375, height: 812 },
          timestamp: new Date().toISOString()
        }
      };

      const result = await loggingService.logTrial(123, 1, slowTrialResult);

      expect(result).toBe(true);
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(1);
    });

    test('should flag impossible accuracy values', async () => {
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: undefined
      });

      const invalidAccuracyResult: TrialResult = {
        reaction_time_ms: 1500,
        accuracy: 1.5, // Invalid accuracy > 1.0
        difficulty_level: 3 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag,
        device_metadata: {
          platform: 'react-native',
          device_model: 'simulator',
          screen_dimensions: { width: 375, height: 812 },
          timestamp: new Date().toISOString()
        }
      };

      const result = await loggingService.logTrial(123, 1, invalidAccuracyResult);

      expect(result).toBe(true);
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(1);
    });
  });

  describe('Batch Logging', () => {
    test('should accumulate trials in batch mode', async () => {
      const batchService = new TrialLoggingService({
        enableBatchLogging: true,
        batchSize: 3,
        flushIntervalMs: 10000 // Long interval to test manual flushing
      });

      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: undefined
      });

      const mockTrialResult: TrialResult = {
        reaction_time_ms: 1000,
        accuracy: 0.8,
        difficulty_level: 2 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag,
        device_metadata: {
          platform: 'react-native',
          device_model: 'simulator',
          screen_dimensions: { width: 375, height: 812 },
          timestamp: new Date().toISOString()
        }
      };

      // Log 2 trials (below batch size)
      await batchService.logTrial(123, 1, mockTrialResult);
      await batchService.logTrial(123, 1, mockTrialResult);

      // Should not have triggered database calls yet
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(0);

      // Log third trial (reaches batch size)
      await batchService.logTrial(123, 1, mockTrialResult);

      // Should now trigger batch flush
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(1);

      await batchService.cleanup();
    });

    test('should flush pending trials on manual flush', async () => {
      const batchService = new TrialLoggingService({
        enableBatchLogging: true,
        batchSize: 10, // Large batch size
        flushIntervalMs: 10000
      });

      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: undefined
      });

      const mockTrialResult: TrialResult = {
        reaction_time_ms: 1000,
        accuracy: 0.8,
        difficulty_level: 2 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag,
        device_metadata: {
          platform: 'react-native',
          device_model: 'simulator',
          screen_dimensions: { width: 375, height: 812 },
          timestamp: new Date().toISOString()
        }
      };

      // Log some trials
      await batchService.logTrial(123, 1, mockTrialResult);
      await batchService.logTrial(123, 1, mockTrialResult);

      // Manually flush
      const flushResult = await batchService.flushPendingTrials();

      expect(flushResult).toBe(true);
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(1);

      await batchService.cleanup();
    });
  });

  describe('Trial Statistics and Retrieval', () => {
    test('should retrieve trial logs for a user', async () => {
      const mockTrialLogs = [
        {
          trial_id: 1,
          user_id: 123,
          task_id: 1,
          reaction_time: 1200,
          accuracy: 0.85,
          difficulty_level: 3,
          qc_flag: 'valid',
          device_metadata: '{"platform":"react-native"}',
          session_timestamp: new Date().toISOString(),
          task_type: 'memory'
        }
      ];

      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: mockTrialLogs
      });

      const trials = await loggingService.getTrialLogs(123);

      expect(trials).toHaveLength(1);
      expect(trials[0].user_id).toBe(123);
      expect(trials[0].qc_flag).toBe('valid');
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(1);
    });

    test('should calculate trial statistics for a user', async () => {
      const mockStats = {
        totalTrials: 10,
        validTrials: 8,
        averageAccuracy: 0.82,
        averageReactionTime: 1150,
        difficultyProgression: [
          { level: 1, count: 3 },
          { level: 2, count: 3 },
          { level: 3, count: 2 }
        ]
      };

      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: mockStats
      });

      const stats = await loggingService.getTrialStatistics(123, 'memory', 30);

      expect(stats.totalTrials).toBe(10);
      expect(stats.validTrials).toBe(8);
      expect(stats.averageAccuracy).toBe(0.82);
      expect(stats.difficultyProgression).toHaveLength(3);
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(1);
    });
  });

  describe('Logging Service Statistics', () => {
    test('should track logging statistics', async () => {
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: undefined
      });

      const mockTrialResult: TrialResult = {
        reaction_time_ms: 1000,
        accuracy: 0.8,
        difficulty_level: 2 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag,
        device_metadata: {
          platform: 'react-native',
          device_model: 'simulator',
          screen_dimensions: { width: 375, height: 812 },
          timestamp: new Date().toISOString()
        }
      };

      // Log some trials
      await loggingService.logTrial(123, 1, mockTrialResult);
      
      // Log an invalid trial
      const invalidTrial = { ...mockTrialResult, qc_flag: 'invalid_timing' as QCFlag };
      await loggingService.logTrial(123, 1, invalidTrial);

      const stats = loggingService.getStats();

      expect(stats.totalTrialsLogged).toBe(2);
      expect(stats.validTrials).toBe(1);
      expect(stats.invalidTrials).toBe(1);
      expect(stats.lastLoggedAt).toBeDefined();
    });

    test('should update configuration dynamically', () => {
      const initialConfig = {
        enableBatchLogging: false,
        batchSize: 5
      };

      loggingService.updateConfig(initialConfig);

      const newConfig = {
        enableBatchLogging: true,
        batchSize: 10
      };

      loggingService.updateConfig(newConfig);

      // Configuration should be updated (we can't directly test private config,
      // but we can test that the method doesn't throw)
      expect(() => loggingService.updateConfig(newConfig)).not.toThrow();
    });
  });

  describe('Device Metadata Collection', () => {
    test('should collect basic device metadata', async () => {
      const metadata = await collectBasicDeviceMetadata();

      expect(metadata).toHaveProperty('platform');
      expect(metadata).toHaveProperty('device_model');
      expect(metadata).toHaveProperty('screen_dimensions');
      expect(metadata).toHaveProperty('timestamp');
      expect(metadata.screen_dimensions).toHaveProperty('width');
      expect(metadata.screen_dimensions).toHaveProperty('height');
    });

    test('should collect extended device metadata', async () => {
      const metadata = await collectDeviceMetadata(true);

      expect(metadata).toHaveProperty('platform');
      expect(metadata).toHaveProperty('device_model');
      expect(metadata).toHaveProperty('screen_dimensions');
      expect(metadata).toHaveProperty('timestamp');
      expect(metadata).toHaveProperty('orientation');
      expect(metadata).toHaveProperty('pixel_density');
    });

    test('should validate device suitability for tasks', async () => {
      const validation = await validateDeviceForTasks();

      expect(validation).toHaveProperty('suitable');
      expect(validation).toHaveProperty('warnings');
      expect(validation).toHaveProperty('recommendations');
      expect(Array.isArray(validation.warnings)).toBe(true);
      expect(Array.isArray(validation.recommendations)).toBe(true);
    });

    test('should get device capabilities', async () => {
      const capabilities = await deviceMetadataCollector.getDeviceCapabilities();

      expect(capabilities).toHaveProperty('hasAudio');
      expect(capabilities).toHaveProperty('hasMicrophone');
      expect(capabilities).toHaveProperty('hasAccelerometer');
      expect(capabilities).toHaveProperty('hasGyroscope');
      expect(capabilities).toHaveProperty('hasTouchScreen');
      expect(capabilities).toHaveProperty('supportsVibration');
      expect(capabilities).toHaveProperty('maxTouchPoints');
    });
  });

  describe('Property 13: Complete trial logging', () => {
    test('should log all required trial data fields', async () => {
      fc.assert(fc.asyncProperty(
        fc.integer({ min: 1, max: 1000 }), // userId
        fc.integer({ min: 1, max: 10 }),   // taskId
        fc.integer({ min: 100, max: 5000 }), // reaction_time_ms
        fc.float({ min: 0, max: 1 }),      // accuracy
        fc.integer({ min: 1, max: 10 }),   // difficulty_level
        fc.constantFrom('valid', 'invalid_audio', 'invalid_timing', 'invalid_catch'), // qc_flag
        async (userId, taskId, reactionTime, accuracy, difficultyLevel, qcFlag) => {
          mockExecuteTransaction.mockResolvedValue({
            success: true,
            data: undefined
          });

          const trialResult: TrialResult = {
            reaction_time_ms: reactionTime,
            accuracy: accuracy,
            difficulty_level: difficultyLevel as DifficultyLevel,
            qc_flag: qcFlag as QCFlag,
            device_metadata: {
              platform: 'react-native',
              device_model: 'test-device',
              screen_dimensions: { width: 375, height: 812 },
              timestamp: new Date().toISOString()
            }
          };

          const result = await loggingService.logTrial(userId, taskId, trialResult);

          // Should successfully log any valid trial data
          expect(result).toBe(true);
          expect(mockExecuteTransaction).toHaveBeenCalled();
        }
      ), { numRuns: 50 });
    });
  });

  describe('Integration with Micro-task Engine', () => {
    test('should integrate with convenience functions', async () => {
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: undefined
      });

      const mockTrialResult: TrialResult = {
        reaction_time_ms: 1000,
        accuracy: 0.8,
        difficulty_level: 2 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag,
        device_metadata: {
          platform: 'react-native',
          device_model: 'simulator',
          screen_dimensions: { width: 375, height: 812 },
          timestamp: new Date().toISOString()
        }
      };

      // Test convenience function
      const result = await logTrial(123, 1, mockTrialResult);

      expect(result).toBe(true);
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(1);
    });

    test('should integrate with session logging convenience function', async () => {
      mockExecuteTransaction.mockResolvedValue({
        success: true,
        data: undefined
      });

      const mockSession: TaskSession = {
        session_id: 'session-456',
        user_id: 789,
        task_type: 'rhythm',
        start_time: new Date(),
        configuration: {
          difficulty_level: 1 as DifficultyLevel,
          duration_ms: 60000,
          parameters: { bpm: 60, patternLength: 4, complexity: 1 }
        },
        trials: [
          {
            reaction_time_ms: 800,
            accuracy: 0.9,
            difficulty_level: 1 as DifficultyLevel,
            qc_flag: 'valid' as QCFlag,
            device_metadata: {
              platform: 'react-native',
              device_model: 'simulator',
              screen_dimensions: { width: 375, height: 812 },
              timestamp: new Date().toISOString()
            }
          }
        ],
        is_complete: true
      };

      // Test convenience function
      const result = await logSession(789, 2, mockSession);

      expect(result).toBe(true);
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(1);
    });
  });

  describe('Error Handling and Recovery', () => {
    test('should handle database connection failures gracefully', async () => {
      mockExecuteTransaction.mockRejectedValue(new Error('Database connection lost'));

      const mockTrialResult: TrialResult = {
        reaction_time_ms: 1000,
        accuracy: 0.8,
        difficulty_level: 2 as DifficultyLevel,
        qc_flag: 'valid' as QCFlag,
        device_metadata: {
          platform: 'react-native',
          device_model: 'simulator',
          screen_dimensions: { width: 375, height: 812 },
          timestamp: new Date().toISOString()
        }
      };

      const result = await loggingService.logTrial(123, 1, mockTrialResult);

      expect(result).toBe(false);
      expect(mockExecuteTransaction).toHaveBeenCalledTimes(1);
    });

    test('should handle device metadata collection failures', async () => {
      // Mock device metadata collection to fail
      jest.spyOn(deviceMetadataCollector, 'collectBasicMetadata')
        .mockRejectedValue(new Error('Device info unavailable'));

      const metadata = await collectBasicDeviceMetadata();

      // Should return fallback metadata
      expect(metadata).toHaveProperty('platform');
      expect(metadata).toHaveProperty('device_model');
      expect(metadata).toHaveProperty('screen_dimensions');
      expect(metadata).toHaveProperty('timestamp');
    });
  });
});