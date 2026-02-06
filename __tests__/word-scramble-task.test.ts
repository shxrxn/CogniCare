/**
 * Word Scramble Game Micro-task Tests
 * Comprehensive testing for dyslexia assessment functionality
 */

import fc from 'fast-check';
import { WordScrambleTask, WordScrambleInput } from '../src/microtasks/WordScrambleTask';
import { TaskState } from '../src/microtasks/BaseTask';
import { TaskInitParams, DifficultyLevel } from '../src/microtasks/types';

describe('Feature: cognicare-mobile-app, Word Scramble Game Micro-task', () => {
  let scrambleTask: WordScrambleTask;

  beforeEach(() => {
    scrambleTask = new WordScrambleTask();
  });

  afterEach(async () => {
    if (scrambleTask.state !== TaskState.UNINITIALIZED) {
      await scrambleTask.reset();
    }
  });

  describe('Task Initialization and Configuration', () => {
    test('should initialize with default word scramble configuration', () => {
      expect(scrambleTask.taskType).toBe('sequence');
      expect(scrambleTask.taskId).toBeDefined();
      expect(scrambleTask.configuration.difficulty_level).toBe(1);
      expect(scrambleTask.configuration.parameters.wordCount).toBe(3);
      expect(scrambleTask.configuration.parameters.maxWordLength).toBe(5);
      expect(scrambleTask.configuration.parameters.timeLimit).toBe(30000);
    });

    test('should initialize with custom configuration parameters', async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'sequence',
        difficulty_level: 5,
        configuration: {
          difficulty_level: 5,
          duration_ms: 120000,
          parameters: {
            wordCount: 5,
            maxWordLength: 8,
            timeLimit: 45000,
            includePhonetic: true,
            includeIrregular: true
          }
        }
      };

      await scrambleTask.initialize(params);
      
      expect(scrambleTask.configuration.difficulty_level).toBe(5);
      expect(scrambleTask.configuration.parameters.wordCount).toBe(5);
      expect(scrambleTask.configuration.parameters.maxWordLength).toBe(8);
      expect(scrambleTask.configuration.parameters.timeLimit).toBe(45000);
      expect(scrambleTask.configuration.parameters.includePhonetic).toBe(true);
      expect(scrambleTask.configuration.parameters.includeIrregular).toBe(true);
    });

    test('should validate word scramble parameters correctly', async () => {
      const validParams: TaskInitParams = {
        user_id: 123,
        task_type: 'sequence',
        difficulty_level: 3,
        configuration: {
          difficulty_level: 3,
          duration_ms: 90000,
          parameters: {
            wordCount: 4,
            maxWordLength: 6,
            timeLimit: 25000
          }
        }
      };

      await expect(scrambleTask.initialize(validParams)).resolves.not.toThrow();
      expect(scrambleTask.state).toBe(TaskState.INITIALIZED);
    });
  });

  describe('Game State Management', () => {
    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'sequence',
        difficulty_level: 2,
      };
      await scrambleTask.initialize(params);
      await scrambleTask.start();
    });

    test('should generate proper word set for trial', async () => {
      await scrambleTask.startTrial();
      const gameState = scrambleTask.getGameState();

      expect(gameState.targetWords).toHaveLength(3); // Default word count
      expect(gameState.scrambledLetters).toHaveLength(3);
      expect(gameState.solvedWords).toHaveLength(3);
      expect(gameState.currentPhase).toBe('letter_arrangement');
      expect(gameState.trialNumber).toBe(1);

      // All target words should be valid strings
      gameState.targetWords.forEach(word => {
        expect(typeof word).toBe('string');
        expect(word.length).toBeGreaterThan(0);
        expect(word.length).toBeLessThanOrEqual(5); // Max word length for difficulty 2
      });

      // Scrambled letters should match target words
      gameState.scrambledLetters.forEach((letters, index) => {
        const targetWord = gameState.targetWords[index];
        expect(letters).toHaveLength(targetWord.length);
        
        // Check that scrambled letters contain same letters as target word
        const sortedTarget = targetWord.toLowerCase().split('').sort();
        const sortedScrambled = letters.map(l => l.toLowerCase()).sort();
        expect(sortedScrambled).toEqual(sortedTarget);
      });
    });

    test('should handle letter arrangement correctly', async () => {
      await scrambleTask.startTrial();
      const gameState = scrambleTask.getGameState();
      
      // Try to arrange first word correctly
      const targetWord = gameState.targetWords[0];
      const correctArrangement = targetWord.split('');
      
      const result = await scrambleTask.arrangeLetters(0, correctArrangement);
      
      expect(result).toBe(true);
      
      const updatedState = scrambleTask.getGameState();
      expect(updatedState.solvedWords[0]).toBe(targetWord);
      expect(updatedState.correctArrangements).toBe(1);
    });

    test('should reject incorrect letter arrangements', async () => {
      await scrambleTask.startTrial();
      
      // Try to arrange first word incorrectly
      const incorrectArrangement = ['x', 'y', 'z'];
      
      const result = await scrambleTask.arrangeLetters(0, incorrectArrangement);
      
      expect(result).toBe(false);
      
      const updatedState = scrambleTask.getGameState();
      expect(updatedState.solvedWords[0]).toBe('');
      expect(updatedState.totalAttempts).toBe(1);
    });

    test('should reject letter arrangement during wrong phase', async () => {
      await scrambleTask.startTrial();
      
      // Force transition to sequencing phase
      (scrambleTask as any).transitionToSequencingPhase();
      
      await expect(scrambleTask.arrangeLetters(0, ['c', 'a', 't']))
        .rejects.toThrow('Letters can only be arranged during letter arrangement phase');
    });

    test('should reject invalid word indices', async () => {
      await scrambleTask.startTrial();
      
      await expect(scrambleTask.arrangeLetters(-1, ['c', 'a', 't']))
        .rejects.toThrow('Invalid word index');
      await expect(scrambleTask.arrangeLetters(999, ['c', 'a', 't']))
        .rejects.toThrow('Invalid word index');
    });
  });

  describe('Word Sequencing Phase', () => {
    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'sequence',
        difficulty_level: 1,
      };
      await scrambleTask.initialize(params);
      await scrambleTask.start();
      await scrambleTask.startTrial();
    });

    test('should handle word sequence arrangement', async () => {
      // Force transition to sequencing phase
      (scrambleTask as any).transitionToSequencingPhase();
      
      const gameState = scrambleTask.getGameState();
      const correctSequence = [...gameState.targetWords];
      
      const result = await scrambleTask.arrangeWordSequence(correctSequence);
      
      expect(result).toBe(true);
      expect(scrambleTask.getGameState().currentPhase).toBe('feedback');
    });

    test('should reject sequence arrangement during wrong phase', async () => {
      // Try to arrange sequence during letter arrangement phase
      const gameState = scrambleTask.getGameState();
      
      await expect(scrambleTask.arrangeWordSequence(gameState.targetWords))
        .rejects.toThrow('Word sequence can only be arranged during sequencing phase');
    });
  });

  describe('Trial Processing and Results', () => {
    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'sequence',
        difficulty_level: 1,
      };
      await scrambleTask.initialize(params);
      await scrambleTask.start();
      await scrambleTask.startTrial();
    });

    test('should process valid word scramble input', async () => {
      const gameState = scrambleTask.getGameState();
      
      // Solve all words correctly
      for (let i = 0; i < gameState.targetWords.length; i++) {
        const targetWord = gameState.targetWords[i];
        await scrambleTask.arrangeLetters(i, targetWord.split(''));
      }
      
      // Transition to sequencing and complete
      (scrambleTask as any).transitionToSequencingPhase();
      await scrambleTask.arrangeWordSequence(gameState.targetWords);
      
      const result = await scrambleTask.completeTrial();
      
      expect(result.accuracy).toBeGreaterThan(0.5); // Should have good accuracy
      expect(result.reaction_time_ms).toBeGreaterThan(0);
      expect(result.difficulty_level).toBe(1);
      expect(result.qc_flag).toBe('valid');
      expect(result.task_specific_data).toBeDefined();
      expect(result.task_specific_data?.targetWords).toEqual(gameState.targetWords);
    });

    test('should calculate accuracy correctly for partial completion', async () => {
      const gameState = scrambleTask.getGameState();
      
      // Solve only first word correctly
      const firstWord = gameState.targetWords[0];
      await scrambleTask.arrangeLetters(0, firstWord.split(''));
      
      // Transition to sequencing and complete
      (scrambleTask as any).transitionToSequencingPhase();
      await scrambleTask.arrangeWordSequence([firstWord]);
      
      const result = await scrambleTask.completeTrial();
      
      expect(result.accuracy).toBeGreaterThan(0);
      expect(result.accuracy).toBeLessThan(1.0);
      expect(result.qc_flag).toBe('valid');
    });

    test('should handle zero accuracy gracefully', async () => {
      // Don't solve any words, just complete
      (scrambleTask as any).transitionToSequencingPhase();
      await scrambleTask.arrangeWordSequence([]);
      
      const result = await scrambleTask.completeTrial();
      
      expect(result.accuracy).toBe(0);
      expect(result.qc_flag).toBe('valid');
    });
  });

  describe('Input Validation', () => {
    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'sequence',
        difficulty_level: 1,
      };
      await scrambleTask.initialize(params);
    });

    test('should validate correct word scramble input format', () => {
      const validInput: WordScrambleInput = {
        rearrangedLetters: ['c', 'a', 't'],
        wordSequence: ['cat', 'dog'],
        letterArrangementTime: new Date(Date.now() + 5000),
        sequenceCompletionTime: new Date(Date.now() + 10000),
        startTime: new Date()
      };

      const isValid = (scrambleTask as any).validateTaskInput(validInput);
      expect(isValid).toBe(true);
    });

    test('should reject invalid input formats', () => {
      const invalidInputs = [
        null,
        undefined,
        {},
        { rearrangedLetters: 'not-array' },
        { rearrangedLetters: [], wordSequence: 'not-array' },
        { 
          rearrangedLetters: [], 
          wordSequence: [],
          letterArrangementTime: 'not-date'
        },
        { 
          rearrangedLetters: [], 
          wordSequence: [],
          letterArrangementTime: new Date(),
          sequenceCompletionTime: new Date(Date.now() - 1000), // Before arrangement time
          startTime: new Date()
        }
      ];

      invalidInputs.forEach(input => {
        const isValid = (scrambleTask as any).validateTaskInput(input);
        expect(isValid).toBe(false);
      });
    });
  });

  describe('Quality Control', () => {
    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'sequence',
        difficulty_level: 1,
      };
      await scrambleTask.initialize(params);
      await scrambleTask.start();
    });

    test('should flag suspiciously fast completion', async () => {
      const fastInput: WordScrambleInput = {
        rearrangedLetters: ['c', 'a', 't'],
        wordSequence: ['cat'],
        letterArrangementTime: new Date(Date.now() + 500),
        sequenceCompletionTime: new Date(Date.now() + 1000), // Very fast
        startTime: new Date()
      };

      const result = (scrambleTask as any).calculateTrialResult(fastInput, new Date());
      
      expect(result.qc_flag).toBe('invalid_timing');
    });

    test('should flag suspiciously slow completion', async () => {
      const slowInput: WordScrambleInput = {
        rearrangedLetters: ['c', 'a', 't'],
        wordSequence: ['cat'],
        letterArrangementTime: new Date(Date.now() + 30000),
        sequenceCompletionTime: new Date(Date.now() + 120000), // Very slow
        startTime: new Date()
      };

      const result = (scrambleTask as any).calculateTrialResult(slowInput, new Date());
      
      expect(result.qc_flag).toBe('invalid_timing');
    });

    test('should validate environment before starting', async () => {
      const qcFlag = await scrambleTask.validateEnvironment();
      expect(['valid', 'invalid_audio', 'invalid_timing']).toContain(qcFlag);
    });
  });

  describe('Difficulty Progression', () => {
    test('should scale difficulty parameters correctly across levels', async () => {
      const difficulties: DifficultyLevel[] = [1, 3, 5, 7, 10];
      
      for (const difficulty of difficulties) {
        const task = new WordScrambleTask();
        const params: TaskInitParams = {
          user_id: 123,
          task_type: 'sequence',
          difficulty_level: difficulty
        };

        await task.initialize(params);
        await task.start();
        await task.startTrial();
        
        const gameState = task.getGameState();
        
        // Higher difficulty should have more challenging words
        if (difficulty >= 5) {
          // Should include phonetic words at higher difficulties
          expect(task.configuration.parameters.includePhonetic).toBe(true);
        }
        
        if (difficulty >= 7) {
          // Should include irregular words at highest difficulties
          expect(task.configuration.parameters.includeIrregular).toBe(true);
        }
        
        // Word count should be reasonable
        expect(gameState.targetWords.length).toBeGreaterThanOrEqual(2);
        expect(gameState.targetWords.length).toBeLessThanOrEqual(8);
        
        await task.reset();
      }
    });
  });

  describe('Property 10: Word formation consistency', () => {
    test('should consistently validate word formation across different inputs', () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10 }), // difficulty level
          fc.integer({ min: 2, max: 6 }), // word count
          fc.integer({ min: 3, max: 8 }), // max word length
          async (difficulty, wordCount, maxWordLength) => {
            const task = new WordScrambleTask();
            const params: TaskInitParams = {
              user_id: 123,
              task_type: 'sequence',
              difficulty_level: difficulty as DifficultyLevel,
              configuration: {
                difficulty_level: difficulty as DifficultyLevel,
                duration_ms: 90000,
                parameters: { wordCount, maxWordLength, timeLimit: 30000 }
              }
            };

            await task.initialize(params);
            await task.start();
            await task.startTrial();

            const gameState = task.getGameState();

            // Should generate correct number of words
            expect(gameState.targetWords).toHaveLength(wordCount);
            expect(gameState.scrambledLetters).toHaveLength(wordCount);

            // Each word should be within length limits
            gameState.targetWords.forEach(word => {
              expect(word.length).toBeLessThanOrEqual(maxWordLength);
              expect(word.length).toBeGreaterThan(0);
            });

            await task.reset();
          }
        ),
        { numRuns: 20 }
      );
    });
  });

  describe('Error Handling', () => {
    test('should handle task state transitions correctly', async () => {
      // Cannot start trial before initialization
      await expect(scrambleTask.startTrial()).rejects.toThrow();

      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'sequence',
        difficulty_level: 1
      };
      await scrambleTask.initialize(params);

      // Cannot start trial before starting task
      await expect(scrambleTask.startTrial()).rejects.toThrow();

      await scrambleTask.start();
      
      // Now should be able to start trial
      await expect(scrambleTask.startTrial()).resolves.not.toThrow();
    });

    test('should cleanup resources on reset', async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'sequence',
        difficulty_level: 1
      };
      await scrambleTask.initialize(params);
      await scrambleTask.start();
      await scrambleTask.startTrial();

      await scrambleTask.reset();

      expect(scrambleTask.state).toBe(TaskState.UNINITIALIZED);
      expect(scrambleTask.getGameState().trialNumber).toBe(0);
      expect(scrambleTask.getGameState().targetWords).toHaveLength(0);
    });

    test('should cleanup resources on stop', async () => {
      const params: TaskInitParams = {
        user_id: 123,
        task_type: 'sequence',
        difficulty_level: 1
      };
      await scrambleTask.initialize(params);
      await scrambleTask.start();
      await scrambleTask.startTrial();

      await scrambleTask.stop();

      expect(scrambleTask.state).toBe(TaskState.COMPLETED);
      const session = scrambleTask.getCurrentState();
      expect(session.is_complete).toBe(true);
      expect(session.end_time).toBeDefined();
    });
  });
});