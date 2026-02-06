/**
 * Memory Card Game Micro-task Tests
 * Comprehensive testing including property-based tests for memory card game functionality
 */

import fc from 'fast-check';
import { MemoryCardTask, MemoryCardInput } from '../src/microtasks/MemoryCardTask';
import { TaskState } from '../src/microtasks/BaseTask';
import { TaskInitParams, DifficultyLevel } from '../src/microtasks/types';

describe('Feature: cognicare-mobile-app, Memory Card Game Micro-task', () => {
  let memoryTask: MemoryCardTask;

  beforeEach(() => {
    memoryTask = new MemoryCardTask();
  });

  afterEach(async () => {
    if (memoryTask.state !== TaskState.UNINITIALIZED) {
      await memoryTask.reset();
    }
  });

  describe('Task Initialization and Configuration', () => {
    test('should initialize with default memory task configuration', () => {
      expect(memoryTask.taskType).toBe('memory');
      expect(memoryTask.taskId).toBeDefined();
      expect(memoryTask.configuration.difficulty_level).toBe(1);
      expect(memoryTask.configuration.parameters.gridSize).toBe(2);
      expect(memoryTask.configuration.parameters.cardCount).toBe(4);
      expect(memoryTask.configuration.parameters.displayTime).toBe(3000);
    });

    test('should initialize with custom configuration parameters', async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'memory',
        difficulty_level: 5,
        configuration: {
          difficulty_level: 5,
          duration_ms: 90000,
          parameters: {
            gridSize: 3,
            cardCount: 9,
            displayTime: 1500
          }
        }
      };

      await memoryTask.initialize(params);
      
      expect(memoryTask.configuration.difficulty_level).toBe(5);
      expect(memoryTask.configuration.parameters.gridSize).toBe(3);
      expect(memoryTask.configuration.parameters.cardCount).toBe(9);
      expect(memoryTask.configuration.parameters.displayTime).toBe(1500);
    });

    test('should validate memory task parameters correctly', async () => {
      // Valid configuration
      const validParams: TaskInitParams = {
        user_id: 123,
        task_type: 'memory',
        difficulty_level: 3,
        configuration: {
          difficulty_level: 3,
          duration_ms: 60000,
          parameters: {
            gridSize: 3,
            cardCount: 6,
            displayTime: 2000
          }
        }
      };

      await expect(memoryTask.initialize(validParams)).resolves.not.toThrow();
      expect(memoryTask.state).toBe(TaskState.INITIALIZED);
    });
  });

  describe('Game State Management', () => {
    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'memory',
        difficulty_level: 2,
      };
      await memoryTask.initialize(params);
      await memoryTask.start();
    });

    test('should generate proper card layout for trial', async () => {
      await memoryTask.startTrial();
      const gameState = memoryTask.getGameState();

      expect(gameState.cards).toHaveLength(6); // Difficulty 2 has 6 cards (3x3 grid)
      expect(gameState.targetCards.length).toBeGreaterThanOrEqual(2);
      expect(gameState.targetCards.length).toBeLessThanOrEqual(3); // Half of 6 cards
      expect(gameState.currentPhase).toBe('display');
      expect(gameState.trialNumber).toBe(1);

      // All cards should be initially revealed
      gameState.cards.forEach(card => {
        expect(card.isRevealed).toBe(true);
        expect(card.isSelected).toBe(false);
      });

      // Target cards should be marked correctly
      gameState.targetCards.forEach(targetIndex => {
        expect(gameState.cards[targetIndex].isTarget).toBe(true);
      });
    });

    test('should transition from display to recall phase', async () => {
      await memoryTask.startTrial();
      
      // Force transition to recall phase for testing
      (memoryTask as any).forceRecallPhase();
      
      const gameState = memoryTask.getGameState();
      
      // Cards should be hidden in recall phase
      gameState.cards.forEach(card => {
        expect(card.isRevealed).toBe(false);
        expect(card.isSelected).toBe(false);
      });
    });

    test('should handle card selection during recall phase', async () => {
      await memoryTask.startTrial();
      
      // Force transition to recall phase for testing
      (memoryTask as any).forceRecallPhase();
      
      // Select first card
      await memoryTask.selectCard(0);
      
      const gameState = memoryTask.getGameState();
      expect(gameState.cards[0].isSelected).toBe(true);
      
      // Deselect the same card
      await memoryTask.selectCard(0);
      expect(memoryTask.getGameState().cards[0].isSelected).toBe(false);
    });

    test('should reject card selection during display phase', async () => {
      await memoryTask.startTrial();
      
      // Try to select card during display phase
      await expect(memoryTask.selectCard(0)).rejects.toThrow('Cards can only be selected during recall phase');
    });

    test('should reject invalid card indices', async () => {
      await memoryTask.startTrial();
      
      // Force transition to recall phase for testing
      (memoryTask as any).forceRecallPhase();
      
      await expect(memoryTask.selectCard(-1)).rejects.toThrow('Invalid card index');
      await expect(memoryTask.selectCard(999)).rejects.toThrow('Invalid card index');
    });
  });

  describe('Trial Processing and Results', () => {
    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'memory',
        difficulty_level: 1,
      };
      await memoryTask.initialize(params);
      await memoryTask.start();
      await memoryTask.startTrial();
      
      // Force transition to recall phase for testing
      (memoryTask as any).forceRecallPhase();
    });

    test('should process valid memory card input', async () => {
      const gameState = memoryTask.getGameState();
      const targetCards = gameState.targetCards;
      
      // Select all target cards correctly
      for (const cardIndex of targetCards) {
        await memoryTask.selectCard(cardIndex);
      }
      
      const result = await memoryTask.completeTrial();
      
      expect(result.accuracy).toBe(1.0); // Perfect accuracy
      expect(result.reaction_time_ms).toBeGreaterThan(0);
      expect(result.difficulty_level).toBe(1);
      expect(result.qc_flag).toBe('valid');
      expect(result.task_specific_data).toBeDefined();
      expect(result.task_specific_data?.targetCards).toEqual(targetCards);
    });

    test('should calculate accuracy correctly for partial matches', async () => {
      await memoryTask.startTrial();
      
      // Force transition to recall phase for testing
      (memoryTask as any).forceRecallPhase();
      
      const gameState = memoryTask.getGameState();
      const targetCards = gameState.targetCards;
      
      // Select only first target card and one non-target
      await memoryTask.selectCard(targetCards[0]);
      const nonTargetIndex = gameState.cards.findIndex((_, index) => !targetCards.includes(index));
      if (nonTargetIndex !== -1) {
        await memoryTask.selectCard(nonTargetIndex);
      }
      
      const result = await memoryTask.completeTrial();
      
      expect(result.accuracy).toBeGreaterThan(0);
      expect(result.accuracy).toBeLessThan(1.0);
      expect(result.qc_flag).toBe('valid');
    });

    test('should handle zero accuracy gracefully', async () => {
      await memoryTask.startTrial();
      
      // Force transition to recall phase for testing
      (memoryTask as any).forceRecallPhase();
      
      const gameState = memoryTask.getGameState();
      const targetCards = gameState.targetCards;
      
      // Select only non-target cards
      const nonTargetIndices = gameState.cards
        .map((_, index) => targetCards.includes(index) ? -1 : index)
        .filter(index => index !== -1);
      
      if (nonTargetIndices.length > 0) {
        await memoryTask.selectCard(nonTargetIndices[0]);
      }
      
      const result = await memoryTask.completeTrial();
      
      expect(result.accuracy).toBe(0);
      expect(result.qc_flag).toBe('valid');
    });
  });

  describe('Input Validation', () => {
    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'memory',
        difficulty_level: 1,
      };
      await memoryTask.initialize(params);
    });

    test('should validate correct memory card input format', () => {
      const validInput: MemoryCardInput = {
        selectedCards: [0, 1, 2],
        selectionStartTime: new Date(Date.now() - 1000),
        selectionEndTime: new Date()
      };

      // Access protected method through type assertion
      const isValid = (memoryTask as any).validateTaskInput(validInput);
      expect(isValid).toBe(true);
    });

    test('should reject invalid input formats', () => {
      const invalidInputs = [
        null,
        undefined,
        {},
        { selectedCards: 'not-array' },
        { selectedCards: [], selectionStartTime: 'not-date' },
        { selectedCards: [], selectionStartTime: new Date(), selectionEndTime: 'not-date' },
        { 
          selectedCards: [], 
          selectionStartTime: new Date(), 
          selectionEndTime: new Date(Date.now() - 1000) // End before start
        }
      ];

      invalidInputs.forEach(input => {
        const isValid = (memoryTask as any).validateTaskInput(input);
        expect(isValid).toBe(false);
      });
    });
  });

  describe('Quality Control', () => {
    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'memory',
        difficulty_level: 1,
      };
      await memoryTask.initialize(params);
      await memoryTask.start();
    });

    test('should flag suspiciously fast responses', async () => {
      const fastInput: MemoryCardInput = {
        selectedCards: [0, 1],
        selectionStartTime: new Date(),
        selectionEndTime: new Date(Date.now() + 50) // Very fast selection
      };

      const startTime = new Date(Date.now() - 100); // Very fast reaction time
      const result = (memoryTask as any).calculateTrialResult(fastInput, startTime);
      
      expect(result.qc_flag).toBe('invalid_timing');
    });

    test('should flag suspiciously slow responses', async () => {
      const slowInput: MemoryCardInput = {
        selectedCards: [0],
        selectionStartTime: new Date(),
        selectionEndTime: new Date(Date.now() + 1000)
      };

      const startTime = new Date(Date.now() - 35000); // Very slow reaction time
      const result = (memoryTask as any).calculateTrialResult(slowInput, startTime);
      
      expect(result.qc_flag).toBe('invalid_timing');
    });

    test('should validate environment before starting', async () => {
      const qcFlag = await memoryTask.validateEnvironment();
      expect(['valid', 'invalid_audio', 'invalid_timing']).toContain(qcFlag);
    });
  });

  describe('Property 11: UI response latency', () => {
    test('should register responses within acceptable timeframe', async () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10 }), // difficulty level
          fc.integer({ min: 2, max: 5 }), // grid size
          fc.integer({ min: 4, max: 20 }), // card count
          async (difficulty, gridSize, cardCount) => {
            const task = new MemoryCardTask();
            const params: TaskInitParams = {
              user_id: 123,
              task_type: 'memory',
              difficulty_level: difficulty as DifficultyLevel,
              configuration: {
                difficulty_level: difficulty as DifficultyLevel,
                duration_ms: 60000,
                parameters: { gridSize, cardCount: Math.min(cardCount, gridSize * gridSize), displayTime: 1000 }
              }
            };

            await task.initialize(params);
            await task.start();
            await task.startTrial();

            // Force transition to recall phase for testing
            (task as any).forceRecallPhase();

            const startTime = performance.now();
            await task.selectCard(0);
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
    test('memory task should load and initialize consistently', () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 100 }), // user_id
          fc.integer({ min: 1, max: 10 }), // difficulty_level
          async (userId, difficulty) => {
            const task = new MemoryCardTask();
            const params: TaskInitParams = {
              user_id: userId,
              task_type: 'memory',
              difficulty_level: difficulty as DifficultyLevel
            };

            await task.initialize(params);

            // Task should be properly initialized
            expect(task.taskType).toBe('memory');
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
          fc.array(fc.integer({ min: 0, max: 3 }), { minLength: 1, maxLength: 4 }), // selected cards
          fc.integer({ min: 500, max: 5000 }), // reaction time range
          async (selectedCardIndices, reactionTimeOffset) => {
            const task = new MemoryCardTask();
            const params: TaskInitParams = {
              user_id: 123,
              task_type: 'memory',
              difficulty_level: 1
            };

            await task.initialize(params);
            await task.start();
            await task.startTrial();

            // Force transition to recall phase for testing
            (task as any).forceRecallPhase();

            const baseTime = new Date();
            const input: MemoryCardInput = {
              selectedCards: selectedCardIndices,
              selectionStartTime: new Date(baseTime.getTime() + reactionTimeOffset),
              selectionEndTime: new Date(baseTime.getTime() + reactionTimeOffset + 1000)
            };

            const result = await task.processInput(input);

            // All required metrics should be present and valid
            expect(result.reaction_time_ms).toBeGreaterThan(0);
            expect(result.accuracy).toBeGreaterThanOrEqual(0);
            expect(result.accuracy).toBeLessThanOrEqual(1);
            expect(result.difficulty_level).toBe(1);
            expect(['valid', 'invalid_audio', 'invalid_timing', 'invalid_catch']).toContain(result.qc_flag);
            expect(result.device_metadata).toBeDefined();
            expect(result.task_specific_data).toBeDefined();

            // Task-specific data should be complete
            expect(result.task_specific_data?.gridSize).toBeDefined();
            expect(result.task_specific_data?.cardCount).toBeDefined();
            expect(result.task_specific_data?.displayTime).toBeDefined();
            expect(result.task_specific_data?.targetCards).toBeDefined();
            expect(result.task_specific_data?.selectedCards).toEqual(selectedCardIndices);
            expect(result.task_specific_data?.trialNumber).toBeGreaterThan(0);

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
        const task = new MemoryCardTask();
        const params: TaskInitParams = {
          user_id: 123,
          task_type: 'memory',
          difficulty_level: difficulty
        };

        await task.initialize(params);
        const config = task.configuration;
        
        // Higher difficulty should have more challenging parameters
        if (difficulty >= 3) {
          expect(config.parameters.gridSize).toBeGreaterThanOrEqual(3);
        }
        if (difficulty >= 7) {
          expect(config.parameters.displayTime).toBeLessThanOrEqual(1000);
        }
        
        // Card count should not exceed grid capacity
        expect(config.parameters.cardCount).toBeLessThanOrEqual(
          config.parameters.gridSize * config.parameters.gridSize
        );
        
        await task.reset();
      }
    });
  });

  describe('Error Handling', () => {
    test('should handle task state transitions correctly', async () => {
      // Cannot start trial before initialization
      await expect(memoryTask.startTrial()).rejects.toThrow();

      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'memory',
        difficulty_level: 1
      };
      await memoryTask.initialize(params);

      // Cannot start trial before starting task
      await expect(memoryTask.startTrial()).rejects.toThrow();

      await memoryTask.start();
      
      // Now should be able to start trial
      await expect(memoryTask.startTrial()).resolves.not.toThrow();
    });

    test('should cleanup resources on reset', async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'memory',
        difficulty_level: 1
      };
      await memoryTask.initialize(params);
      await memoryTask.start();
      await memoryTask.startTrial();

      await memoryTask.reset();

      expect(memoryTask.state).toBe(TaskState.UNINITIALIZED);
      expect(memoryTask.getGameState().trialNumber).toBe(0);
      expect(memoryTask.getGameState().cards).toHaveLength(0);
    });

    test('should cleanup resources on stop', async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'memory',
        difficulty_level: 1
      };
      await memoryTask.initialize(params);
      await memoryTask.start();
      await memoryTask.startTrial();

      await memoryTask.stop();

      expect(memoryTask.state).toBe(TaskState.COMPLETED);
      const session = memoryTask.getCurrentState();
      expect(session.is_complete).toBe(true);
      expect(session.end_time).toBeDefined();
    });
  });
});