/**
 * Rhythm Tapping Micro-task Tests
 * Comprehensive testing including property-based tests for rhythm tapping functionality
 */

import fc from 'fast-check';
import { RhythmTappingTask, RhythmTappingInput } from '../src/microtasks/RhythmTappingTask';
import { TaskState } from '../src/microtasks/BaseTask';
import { TaskInitParams, DifficultyLevel } from '../src/microtasks/types';

describe('Feature: cognicare-mobile-app, Rhythm Tapping Micro-task', () => {
  let rhythmTask: RhythmTappingTask;

  beforeEach(() => {
    rhythmTask = new RhythmTappingTask();
  });

  afterEach(async () => {
    if (rhythmTask.state !== TaskState.UNINITIALIZED) {
      await rhythmTask.reset();
    }
  });

  describe('Task Initialization and Configuration', () => {
    test('should initialize with default rhythm task configuration', () => {
      expect(rhythmTask.taskType).toBe('rhythm');
      expect(rhythmTask.taskId).toBeDefined();
      expect(rhythmTask.configuration.difficulty_level).toBe(1);
      expect(rhythmTask.configuration.parameters.bpm).toBe(60);
      expect(rhythmTask.configuration.parameters.patternLength).toBe(4);
      expect(rhythmTask.configuration.parameters.complexity).toBe(1);
    });

    test('should initialize with custom configuration parameters', async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'rhythm',
        difficulty_level: 5,
        configuration: {
          difficulty_level: 5,
          duration_ms: 90000,
          parameters: {
            bpm: 100,
            patternLength: 8,
            complexity: 2
          }
        }
      };

      await rhythmTask.initialize(params);
      
      expect(rhythmTask.configuration.difficulty_level).toBe(5);
      expect(rhythmTask.configuration.parameters.bpm).toBe(100);
      expect(rhythmTask.configuration.parameters.patternLength).toBe(8);
      expect(rhythmTask.configuration.parameters.complexity).toBe(2);
    });

    test('should validate rhythm task parameters correctly', async () => {
      // Valid configuration
      const validParams: TaskInitParams = {
        user_id: 123,
        task_type: 'rhythm',
        difficulty_level: 3,
        configuration: {
          difficulty_level: 3,
          duration_ms: 60000,
          parameters: {
            bpm: 80,
            patternLength: 6,
            complexity: 1
          }
        }
      };

      await expect(rhythmTask.initialize(validParams)).resolves.not.toThrow();
      expect(rhythmTask.state).toBe(TaskState.INITIALIZED);
    });
  });

  describe('Game State Management', () => {
    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'rhythm',
        difficulty_level: 2,
      };
      await rhythmTask.initialize(params);
      await rhythmTask.start();
    });

    test('should generate proper rhythm pattern for trial', async () => {
      await rhythmTask.startTrial();
      const gameState = rhythmTask.getGameState();

      expect(gameState.currentPattern).toBeDefined();
      expect(gameState.currentPattern!.beats).toHaveLength(4); // Default for difficulty 2
      expect(gameState.currentPattern!.bpm).toBe(70); // BPM for difficulty 2
      expect(gameState.expectedTaps.length).toBeGreaterThan(0);
      expect(gameState.currentPhase).toBe('listening');
      expect(gameState.trialNumber).toBe(1);
      expect(gameState.isPlaying).toBe(true);

      // Pattern should have correct timing
      const pattern = gameState.currentPattern!;
      expect(pattern.totalDuration).toBeGreaterThan(0);
      expect(pattern.complexity).toBe(1);
    });

    test('should transition from listening to tapping phase', async () => {
      await rhythmTask.startTrial();
      
      // Force transition to tapping phase for testing
      (rhythmTask as any).forceTappingPhase();
      
      const gameState = rhythmTask.getGameState();
      expect(gameState.currentPhase).toBe('tapping');
      expect(gameState.isPlaying).toBe(false);
      expect(gameState.sessionStartTime).toBeDefined();
    });

    test('should record user taps during tapping phase', async () => {
      await rhythmTask.startTrial();
      
      // Force transition to tapping phase for testing
      (rhythmTask as any).forceTappingPhase();
      
      // Record some taps
      await rhythmTask.recordTap();
      await rhythmTask.recordTap();
      
      const gameState = rhythmTask.getGameState();
      expect(gameState.userTaps).toHaveLength(2);
      expect(gameState.userTaps[0]).toBeGreaterThan(0);
      expect(gameState.userTaps[1]).toBeGreaterThanOrEqual(gameState.userTaps[0]);
    });

    test('should reject taps during listening phase', async () => {
      await rhythmTask.startTrial();
      
      // Try to record tap during listening phase
      await expect(rhythmTask.recordTap()).rejects.toThrow('Taps can only be recorded during tapping phase');
    });

    test('should reject trial completion during listening phase', async () => {
      await rhythmTask.startTrial();
      
      // Try to complete trial during listening phase
      await expect(rhythmTask.completeTrial()).rejects.toThrow('Trial can only be completed during tapping phase');
    });
  });

  describe('Rhythm Pattern Generation', () => {
    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'rhythm',
        difficulty_level: 1,
      };
      await rhythmTask.initialize(params);
      await rhythmTask.start();
    });

    test('should generate patterns with correct beat timing', async () => {
      await rhythmTask.startTrial();
      const gameState = rhythmTask.getGameState();
      const pattern = gameState.currentPattern!;

      // Check beat intervals are consistent with BPM
      const expectedInterval = (60 / pattern.bpm) * 1000;
      
      for (let i = 1; i < pattern.beats.length; i++) {
        const actualInterval = pattern.beats[i].timestamp - pattern.beats[i - 1].timestamp;
        expect(actualInterval).toBeCloseTo(expectedInterval, 0);
      }
    });

    test('should generate patterns with appropriate complexity', async () => {
      const difficulties = [1, 3, 5, 7, 10];
      
      for (const difficulty of difficulties) {
        const task = new RhythmTappingTask();
        const params: TaskInitParams = {
          user_id: 123,
          task_type: 'rhythm',
          difficulty_level: difficulty as DifficultyLevel
        };

        await task.initialize(params);
        await task.start();
        await task.startTrial();
        
        const gameState = task.getGameState();
        const pattern = gameState.currentPattern!;
        
        // Higher difficulty should have higher complexity
        if (difficulty >= 7) {
          expect(pattern.complexity).toBeGreaterThanOrEqual(3);
        }
        
        // Pattern length should increase with difficulty
        if (difficulty >= 5) {
          expect(pattern.beats.length).toBeGreaterThanOrEqual(8);
        }
        
        await task.reset();
      }
    });
  });

  describe('Trial Processing and Results', () => {
    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'rhythm',
        difficulty_level: 1,
      };
      await rhythmTask.initialize(params);
      await rhythmTask.start();
      await rhythmTask.startTrial();
      
      // Force transition to tapping phase for testing
      (rhythmTask as any).forceTappingPhase();
    });

    test('should process valid rhythm tapping input', async () => {
      const gameState = rhythmTask.getGameState();
      const expectedTaps = gameState.expectedTaps;
      const sessionStart = gameState.sessionStartTime!;
      
      // Simulate perfect timing taps (with small realistic delay)
      const perfectTaps = expectedTaps.map(expectedTap => sessionStart + expectedTap + 150); // 150ms reaction time
      
      // Create input directly for testing instead of using completeTrial
      const input: RhythmTappingInput = {
        tapTimes: perfectTaps,
        expectedTapTimes: expectedTaps,
        sessionStartTime: sessionStart,
        sessionEndTime: sessionStart + 5000
      };
      
      const result = await rhythmTask.processInput(input);
      
      expect(result.accuracy).toBeGreaterThan(0.8); // Should be high accuracy
      expect(result.reaction_time_ms).toBeGreaterThan(0);
      expect(result.difficulty_level).toBe(1);
      expect(result.qc_flag).toBe('valid');
      expect(result.task_specific_data).toBeDefined();
      expect(result.task_specific_data?.userTaps).toEqual(perfectTaps);
    });

    test('should calculate accuracy correctly for imperfect timing', async () => {
      const gameState = rhythmTask.getGameState();
      const expectedTaps = gameState.expectedTaps;
      const sessionStart = gameState.sessionStartTime!;
      
      // Simulate slightly off-timing taps (outside tolerance for some)
      const imperfectTaps = expectedTaps.map((expectedTap, i) => 
        sessionStart + expectedTap + (i % 2 === 0 ? 150 : 250) // Mix of within and outside tolerance
      );
      
      // Create input directly for testing instead of using completeTrial
      const input: RhythmTappingInput = {
        tapTimes: imperfectTaps,
        expectedTapTimes: expectedTaps,
        sessionStartTime: sessionStart,
        sessionEndTime: sessionStart + 5000
      };
      
      const result = await rhythmTask.processInput(input);
      
      expect(result.accuracy).toBeGreaterThan(0);
      expect(result.accuracy).toBeLessThan(1.0);
      expect(result.qc_flag).toBe('valid');
    });

    test('should handle zero accuracy gracefully', async () => {
      const gameState = rhythmTask.getGameState();
      const expectedTaps = gameState.expectedTaps;
      const sessionStart = gameState.sessionStartTime!;
      
      // Create input with no taps
      const input: RhythmTappingInput = {
        tapTimes: [], // No taps
        expectedTapTimes: expectedTaps,
        sessionStartTime: sessionStart,
        sessionEndTime: sessionStart + 5000
      };
      
      const result = await rhythmTask.processInput(input);
      
      expect(result.accuracy).toBe(0);
      expect(result.qc_flag).toBe('invalid_timing'); // No taps should be flagged
    });

    test('should calculate timing deviations correctly', async () => {
      const gameState = rhythmTask.getGameState();
      const expectedTaps = gameState.expectedTaps;
      const sessionStart = gameState.sessionStartTime!;
      
      // Simulate taps with known deviations
      const deviations = [50, -30, 100]; // ms deviations
      const userTaps = expectedTaps.slice(0, 3).map((expectedTap, i) => 
        sessionStart + expectedTap + deviations[i]
      );
      
      // Create input directly for testing instead of using completeTrial
      const input: RhythmTappingInput = {
        tapTimes: userTaps,
        expectedTapTimes: expectedTaps.slice(0, 3),
        sessionStartTime: sessionStart,
        sessionEndTime: sessionStart + 5000
      };
      
      const result = await rhythmTask.processInput(input);
      
      expect(result.task_specific_data?.timingDeviations).toBeDefined();
      const calculatedDeviations = result.task_specific_data?.timingDeviations as number[];
      
      // Check that deviations are approximately correct
      for (let i = 0; i < Math.min(deviations.length, calculatedDeviations.length); i++) {
        expect(calculatedDeviations[i]).toBeCloseTo(deviations[i], 0);
      }
    });
  });

  describe('Input Validation', () => {
    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'rhythm',
        difficulty_level: 1,
      };
      await rhythmTask.initialize(params);
    });

    test('should validate correct rhythm tapping input format', () => {
      const validInput: RhythmTappingInput = {
        tapTimes: [1000, 2000, 3000],
        expectedTapTimes: [1000, 2000, 3000],
        sessionStartTime: 0,
        sessionEndTime: 4000
      };

      // Access protected method through type assertion
      const isValid = (rhythmTask as any).validateTaskInput(validInput);
      expect(isValid).toBe(true);
    });

    test('should reject invalid input formats', () => {
      const invalidInputs = [
        null,
        undefined,
        {},
        { tapTimes: 'not-array' },
        { tapTimes: [], expectedTapTimes: 'not-array' },
        { tapTimes: [], expectedTapTimes: [], sessionStartTime: 'not-number' },
        { tapTimes: [], expectedTapTimes: [], sessionStartTime: 1000, sessionEndTime: 500 }, // End before start
        { tapTimes: [3000, 1000, 2000], expectedTapTimes: [], sessionStartTime: 0, sessionEndTime: 4000 } // Unordered taps
      ];

      invalidInputs.forEach(input => {
        const isValid = (rhythmTask as any).validateTaskInput(input);
        expect(isValid).toBe(false);
      });
    });
  });

  describe('Quality Control', () => {
    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'rhythm',
        difficulty_level: 1,
      };
      await rhythmTask.initialize(params);
      await rhythmTask.start();
    });

    test('should flag suspiciously fast responses', async () => {
      const fastInput: RhythmTappingInput = {
        tapTimes: [50], // Very fast tap
        expectedTapTimes: [1000],
        sessionStartTime: 0,
        sessionEndTime: 2000
      };

      const startTime = new Date();
      const result = (rhythmTask as any).calculateTrialResult(fastInput, startTime);
      
      expect(result.qc_flag).toBe('invalid_timing');
    });

    test('should flag excessive tapping', async () => {
      const excessiveTaps = Array.from({ length: 7 }, (_, i) => 200 + i * 100); // Start at 200ms to avoid fast response flag
      const excessiveInput: RhythmTappingInput = {
        tapTimes: excessiveTaps,
        expectedTapTimes: [1000, 2000], // Only 2 expected taps, 7 taps = 3.5x expected (> 3x threshold)
        sessionStartTime: 0,
        sessionEndTime: 3000
      };

      const startTime = new Date();
      const result = (rhythmTask as any).calculateTrialResult(excessiveInput, startTime);
      
      expect(result.qc_flag).toBe('invalid_catch');
    });

    test('should flag no response', async () => {
      const noResponseInput: RhythmTappingInput = {
        tapTimes: [], // No taps
        expectedTapTimes: [1000, 2000],
        sessionStartTime: 0,
        sessionEndTime: 3000
      };

      const startTime = new Date();
      const result = (rhythmTask as any).calculateTrialResult(noResponseInput, startTime);
      
      expect(result.qc_flag).toBe('invalid_timing');
    });

    test('should validate environment before starting', async () => {
      const qcFlag = await rhythmTask.validateEnvironment();
      expect(['valid', 'invalid_audio', 'invalid_timing']).toContain(qcFlag);
    });
  });

  describe('Property 11: UI response latency', () => {
    test('should register taps within acceptable timeframe', () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10 }), // difficulty level
          fc.integer({ min: 60, max: 150 }), // bpm
          fc.integer({ min: 4, max: 12 }), // pattern length
          async (difficulty, bpm, patternLength) => {
            const task = new RhythmTappingTask();
            const params: TaskInitParams = {
              user_id: 123,
              task_type: 'rhythm',
              difficulty_level: difficulty as DifficultyLevel,
              configuration: {
                difficulty_level: difficulty as DifficultyLevel,
                duration_ms: 60000,
                parameters: { bpm, patternLength, complexity: 1 }
              }
            };

            await task.initialize(params);
            await task.start();
            await task.startTrial();

            // Force transition to tapping phase
            (task as any).forceTappingPhase();

            const startTime = performance.now();
            await task.recordTap();
            const endTime = performance.now();
            const responseTime = endTime - startTime;

            // Response should be registered within 100ms (requirement 3.3, 9.2)
            expect(responseTime).toBeLessThan(100);

            await task.reset();
          }
        ),
        { numRuns: 20 }
      );
    });
  });

  describe('Property 9: Task module loading consistency', () => {
    test('rhythm task should load and initialize consistently', () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 100 }), // user_id
          fc.integer({ min: 1, max: 10 }), // difficulty_level
          async (userId, difficulty) => {
            const task = new RhythmTappingTask();
            const params: TaskInitParams = {
              user_id: userId,
              task_type: 'rhythm',
              difficulty_level: difficulty as DifficultyLevel
            };

            await task.initialize(params);

            // Task should be properly initialized
            expect(task.taskType).toBe('rhythm');
            expect(task.state).toBe(TaskState.INITIALIZED);
            expect(task.configuration.difficulty_level).toBe(difficulty);

            await task.reset();
          }
        ),
        { numRuns: 50 }
      );
    });
  });

  describe('Property 12: Metric calculation completeness', () => {
    test('should calculate and store complete metrics for any valid session', () => {
      fc.assert(
        fc.asyncProperty(
          fc.array(fc.integer({ min: 0, max: 5000 }), { minLength: 0, maxLength: 10 }), // tap times
          fc.integer({ min: 1000, max: 10000 }), // session duration
          async (tapTimes, sessionDuration) => {
            const task = new RhythmTappingTask();
            const params: TaskInitParams = {
              user_id: 123,
              task_type: 'rhythm',
              difficulty_level: 1
            };

            await task.initialize(params);
            await task.start();
            await task.startTrial();

            // Force transition to tapping phase
            (task as any).forceTappingPhase();

            const sessionStart = Date.now();
            const input: RhythmTappingInput = {
              tapTimes: tapTimes.sort((a, b) => a - b), // Ensure sorted
              expectedTapTimes: [1000, 2000, 3000], // Fixed expected taps
              sessionStartTime: sessionStart,
              sessionEndTime: sessionStart + sessionDuration
            };

            const result = await task.processInput(input);

            // All required metrics should be present and valid
            expect(result.reaction_time_ms).toBeGreaterThanOrEqual(0);
            expect(result.accuracy).toBeGreaterThanOrEqual(0);
            expect(result.accuracy).toBeLessThanOrEqual(1);
            expect(result.difficulty_level).toBe(1);
            expect(['valid', 'invalid_audio', 'invalid_timing', 'invalid_catch']).toContain(result.qc_flag);
            expect(result.device_metadata).toBeDefined();
            expect(result.task_specific_data).toBeDefined();

            // Task-specific data should be complete
            expect(result.task_specific_data?.bpm).toBeDefined();
            expect(result.task_specific_data?.patternLength).toBeDefined();
            expect(result.task_specific_data?.complexity).toBeDefined();
            expect(result.task_specific_data?.userTaps).toEqual(tapTimes.sort((a, b) => a - b));
            expect(result.task_specific_data?.trialNumber).toBeGreaterThan(0);
            expect(result.task_specific_data?.timingDeviations).toBeDefined();

            await task.reset();
          }
        ),
        { numRuns: 30 }
      );
    });
  });

  describe('Difficulty Progression', () => {
    test('should scale difficulty parameters correctly across levels', async () => {
      const difficulties: DifficultyLevel[] = [1, 3, 5, 7, 10];
      
      for (const difficulty of difficulties) {
        const task = new RhythmTappingTask();
        const params: TaskInitParams = {
          user_id: 123,
          task_type: 'rhythm',
          difficulty_level: difficulty
        };

        await task.initialize(params);
        const config = task.configuration;
        
        // Higher difficulty should have more challenging parameters
        if (difficulty >= 5) {
          expect(config.parameters.bpm).toBeGreaterThanOrEqual(100);
        }
        if (difficulty >= 7) {
          expect(config.parameters.complexity).toBeGreaterThanOrEqual(3);
        }
        
        // Pattern length should increase with difficulty
        if (difficulty >= 3) {
          expect(config.parameters.patternLength).toBeGreaterThanOrEqual(6);
        }
        
        await task.reset();
      }
    });
  });

  describe('Error Handling', () => {
    test('should handle task state transitions correctly', async () => {
      // Cannot start trial before initialization
      await expect(rhythmTask.startTrial()).rejects.toThrow();

      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'rhythm',
        difficulty_level: 1
      };
      await rhythmTask.initialize(params);

      // Cannot start trial before starting task
      await expect(rhythmTask.startTrial()).rejects.toThrow();

      await rhythmTask.start();
      
      // Now should be able to start trial
      await expect(rhythmTask.startTrial()).resolves.not.toThrow();
    });

    test('should cleanup resources on reset', async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'rhythm',
        difficulty_level: 1
      };
      await rhythmTask.initialize(params);
      await rhythmTask.start();
      await rhythmTask.startTrial();

      await rhythmTask.reset();

      expect(rhythmTask.state).toBe(TaskState.UNINITIALIZED);
      expect(rhythmTask.getGameState().trialNumber).toBe(0);
      expect(rhythmTask.getGameState().userTaps).toHaveLength(0);
    });

    test('should cleanup resources on stop', async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'rhythm',
        difficulty_level: 1
      };
      await rhythmTask.initialize(params);
      await rhythmTask.start();
      await rhythmTask.startTrial();

      await rhythmTask.stop();

      expect(rhythmTask.state).toBe(TaskState.COMPLETED);
      const session = rhythmTask.getCurrentState();
      expect(session.is_complete).toBe(true);
      expect(session.end_time).toBeDefined();
    });
  });
});