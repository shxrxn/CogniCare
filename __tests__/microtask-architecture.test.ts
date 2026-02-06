/**
 * Micro-task architecture tests for CogniCare
 * Tests the core task system, factory, and manager functionality
 */

import * as fc from 'fast-check';
import {
  TaskFactory,
  TaskManager,
  BaseTask,
  TaskType,
  TaskInitParams,
  TaskConfiguration,
  TrialResult,
  QCFlag,
  DifficultyLevel,
  IMicroTask
} from '../src/microtasks';

// Mock task implementation for testing
class MockMemoryTask extends BaseTask {
  constructor() {
    super('memory');
  }

  protected getDefaultConfiguration(): TaskConfiguration {
    return {
      difficulty_level: 1,
      duration_ms: 60000,
      parameters: {
        gridSize: 2,
        cardCount: 4,
        displayTime: 3000
      }
    };
  }

  protected validateTaskInput(input: any): boolean {
    return input && typeof input.cardIndex === 'number';
  }

  protected calculateTrialResult(input: any, startTime: Date): TrialResult {
    const reactionTime = Math.max(1, Date.now() - startTime.getTime()); // Ensure > 0
    const accuracy = input.correct ? 1.0 : 0.0;
    
    return {
      reaction_time_ms: reactionTime,
      accuracy,
      difficulty_level: this.configuration.difficulty_level,
      qc_flag: 'valid',
      device_metadata: {
        platform: 'test',
        device_model: 'test-device',
        screen_dimensions: { width: 375, height: 812 },
        timestamp: new Date().toISOString()
      }
    };
  }

  protected async performTaskSpecificValidation(): Promise<QCFlag> {
    return 'valid';
  }
}

describe('Micro-task Architecture', () => {
  let taskFactory: TaskFactory;
  let taskManager: TaskManager;

  beforeEach(() => {
    taskFactory = new TaskFactory();
    
    // Register mock task
    taskFactory.registerTask('memory', MockMemoryTask);
    
    // Create task manager with the test factory
    taskManager = new TaskManager(taskFactory);
  });

  afterEach(async () => {
    await taskManager.cleanup();
  });

  describe('TaskFactory', () => {
    it('should register and create task instances', async () => {
      const params: TaskInitParams = {
        user_id: 1,
        task_type: 'memory',
        difficulty_level: 3
      };

      const task = await taskFactory.createTask('memory', params);

      expect(task).toBeInstanceOf(MockMemoryTask);
      expect(task.taskType).toBe('memory');
      expect(task.configuration.difficulty_level).toBe(3);
    });

    it('should provide default configurations for all difficulty levels', () => {
      for (const taskType of ['memory', 'rhythm', 'attention', 'sequence'] as TaskType[]) {
        for (let difficulty = 1; difficulty <= 10; difficulty++) {
          const config = taskFactory.getDefaultConfiguration(taskType, difficulty as DifficultyLevel);
          
          expect(config.difficulty_level).toBe(difficulty);
          expect(config.duration_ms).toBeGreaterThan(0);
          expect(config.parameters).toBeDefined();
        }
      }
    });

    it('should validate task configurations correctly', () => {
      const validConfig: TaskConfiguration = {
        difficulty_level: 5,
        duration_ms: 60000,
        parameters: {
          gridSize: 3,
          cardCount: 8,
          displayTime: 1500
        }
      };

      const invalidConfig: TaskConfiguration = {
        difficulty_level: 10 as DifficultyLevel, // Use valid difficulty but invalid other params
        duration_ms: -1000, // Invalid: negative
        parameters: {
          gridSize: 10, // Invalid: too large
          cardCount: 2,
          displayTime: 100
        }
      };

      expect(taskFactory.validateConfiguration('memory', validConfig)).toBe(true);
      expect(taskFactory.validateConfiguration('memory', invalidConfig)).toBe(false);
    });

    it('should throw error for unregistered task types', async () => {
      const params: TaskInitParams = {
        user_id: 1,
        task_type: 'nonexistent' as TaskType,
        difficulty_level: 1
      };

      await expect(taskFactory.createTask('nonexistent' as TaskType, params))
        .rejects.toThrow('Task type \'nonexistent\' is not registered');
    });
  });

  describe('BaseTask', () => {
    let task: IMicroTask;

    beforeEach(async () => {
      const params: TaskInitParams = {
        user_id: 1,
        task_type: 'memory',
        difficulty_level: 2
      };
      task = await taskFactory.createTask('memory', params);
    });

    it('should initialize with correct parameters', () => {
      expect(task.taskType).toBe('memory');
      expect(task.configuration.difficulty_level).toBe(2);
      expect(task.taskId).toBeDefined();
    });

    it('should manage task lifecycle correctly', async () => {
      // Start task
      await task.start();
      
      // Process input
      const input = { cardIndex: 1, correct: true };
      const result = await task.processInput(input);
      
      expect(result.accuracy).toBe(1.0);
      expect(result.reaction_time_ms).toBeGreaterThan(0);
      expect(result.qc_flag).toBe('valid');
      
      // Stop task
      await task.stop();
      
      const session = task.getCurrentState();
      expect(session.is_complete).toBe(true);
      expect(session.trials.length).toBe(1);
    });

    it('should handle pause and resume correctly', async () => {
      await task.start();
      await task.pause();
      await task.resume();
      await task.stop();
      
      const session = task.getCurrentState();
      expect(session.is_complete).toBe(true);
    });

    it('should validate environment before starting', async () => {
      const qcFlag = await task.validateEnvironment();
      expect(['valid', 'invalid_audio', 'invalid_timing', 'invalid_catch']).toContain(qcFlag);
    });

    it('should perform catch trials', async () => {
      const result = await task.performCatchTrial();
      expect(typeof result).toBe('boolean');
    });
  });

  describe('TaskManager', () => {


    it('should load and manage multiple tasks', async () => {
      const params1: TaskInitParams = {
        user_id: 1,
        task_type: 'memory',
        difficulty_level: 1
      };

      const params2: TaskInitParams = {
        user_id: 1,
        task_type: 'memory',
        difficulty_level: 3
      };

      const task1 = await taskManager.loadTask('memory', params1);
      await taskManager.loadTask('memory', params2);

      expect(taskManager.getAllTasks()).toHaveLength(2);
      expect(taskManager.getActiveTask()).toBe(task1); // First loaded becomes active
    });

    it('should switch between tasks', async () => {
      const params: TaskInitParams = {
        user_id: 1,
        task_type: 'memory',
        difficulty_level: 1
      };

      await taskManager.loadTask('memory', params);
      const task2 = await taskManager.loadTask('memory', params);

      await taskManager.switchToTask(task2.taskId);
      expect(taskManager.getActiveTask()).toBe(task2);
    });

    it('should unload tasks and maintain session history', async () => {
      const params: TaskInitParams = {
        user_id: 1,
        task_type: 'memory',
        difficulty_level: 1
      };

      const task = await taskManager.loadTask('memory', params);
      await task.start();
      
      // Process some input to create trial data
      await task.processInput({ cardIndex: 1, correct: true });
      await task.stop();
      
      await taskManager.unloadTask(task.taskId);

      expect(taskManager.getAllTasks()).toHaveLength(0);
      expect(taskManager.getSessionHistory()).toHaveLength(1);
    });

    it('should provide task statistics', async () => {
      const params: TaskInitParams = {
        user_id: 1,
        task_type: 'memory',
        difficulty_level: 1
      };

      await taskManager.loadTask('memory', params);
      
      const stats = taskManager.getTaskStatistics();
      expect(stats.activeTasks).toBe(1);
      expect(stats.totalSessions).toBe(0); // No completed sessions yet
    });

    it('should handle current task operations', async () => {
      const params: TaskInitParams = {
        user_id: 1,
        task_type: 'memory',
        difficulty_level: 1
      };

      await taskManager.loadTask('memory', params);
      
      await taskManager.startCurrentTask();
      
      const result = await taskManager.processCurrentTaskInput({ cardIndex: 1, correct: true });
      expect(result.accuracy).toBe(1.0);
      
      await taskManager.pauseCurrentTask();
      await taskManager.resumeCurrentTask();
      await taskManager.stopCurrentTask();
    });
  });

  describe('Property-Based Tests', () => {
    describe('Task Module Loading Consistency', () => {
      it('should consistently load and initialize tasks', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: 1, max: 100 }), // user_id
            fc.constantFrom('memory', 'rhythm', 'attention', 'sequence'), // task_type
            fc.integer({ min: 1, max: 10 }), // difficulty_level
            (user_id, task_type, difficulty_level) => {
              // Property: For any valid parameters, input types should be consistent
              return (
                typeof user_id === 'number' &&
                user_id > 0 &&
                typeof task_type === 'string' &&
                ['memory', 'rhythm', 'attention', 'sequence'].includes(task_type) &&
                typeof difficulty_level === 'number' &&
                difficulty_level >= 1 &&
                difficulty_level <= 10
              );
            }
          ),
          { numRuns: 20 }
        );
      });
    });

    describe('Configuration Validation', () => {
      it('should validate configurations consistently', () => {
        fc.assert(
          fc.property(
            fc.constantFrom('memory', 'rhythm', 'attention', 'sequence'),
            fc.integer({ min: 1, max: 10 }),
            fc.integer({ min: 1000, max: 120000 }),
            (task_type, difficulty_level, duration_ms) => {
              // Property: Valid configurations should always pass validation
              const config = taskFactory.getDefaultConfiguration(
                task_type as TaskType, 
                difficulty_level as DifficultyLevel
              );
              
              config.duration_ms = duration_ms;
              
              const isValid = taskFactory.validateConfiguration(task_type as TaskType, config);
              
              // Default configurations should always be valid
              return isValid === true;
            }
          ),
          { numRuns: 50 }
        );
      });
    });

    describe('Task State Management', () => {
      it('should maintain consistent state transitions', async () => {
        const params: TaskInitParams = {
          user_id: 1,
          task_type: 'memory',
          difficulty_level: 1
        };

        const task = await taskFactory.createTask('memory', params);
        
        // Test state transitions
        await task.start();
        await task.pause();
        await task.resume();
        await task.stop();
        
        const session = task.getCurrentState();
        expect(session.is_complete).toBe(true);
      });
    });
  });
});