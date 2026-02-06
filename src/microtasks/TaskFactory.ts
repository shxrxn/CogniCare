/**
 * Task factory for creating and configuring micro-task instances
 * Implements the factory pattern for modular task creation
 */

import { 
  ITaskFactory, 
  IMicroTask, 
  TaskType, 
  TaskInitParams, 
  TaskConfiguration, 
  DifficultyLevel 
} from './types';
import { MemoryCardTask } from './MemoryCardTask';
import { RhythmTappingTask } from './RhythmTappingTask';

/**
 * Task factory implementation
 */
export class TaskFactory implements ITaskFactory {
  private taskRegistry: Map<TaskType, new () => IMicroTask> = new Map();
  private defaultConfigurations: Map<TaskType, TaskConfiguration[]> = new Map();

  constructor() {
    this.initializeDefaultConfigurations();
    this.registerDefaultTasks();
  }

  /**
   * Register a task class for a specific task type
   */
  public registerTask(taskType: TaskType, taskClass: new () => IMicroTask): void {
    this.taskRegistry.set(taskType, taskClass);
  }

  /**
   * Create a task instance of the specified type
   */
  public async createTask(taskType: TaskType, params: TaskInitParams): Promise<IMicroTask> {
    const TaskClass = this.taskRegistry.get(taskType);
    
    if (!TaskClass) {
      throw new Error(`Task type '${taskType}' is not registered`);
    }

    try {
      const task = new TaskClass();
      await task.initialize(params);
      return task;
    } catch (error) {
      throw new Error(`Failed to create task '${taskType}': ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Get all supported task types
   */
  public getSupportedTaskTypes(): TaskType[] {
    return Array.from(this.taskRegistry.keys());
  }

  /**
   * Get default configuration for a task type and difficulty level
   */
  public getDefaultConfiguration(taskType: TaskType, difficulty: DifficultyLevel): TaskConfiguration {
    const configurations = this.defaultConfigurations.get(taskType);
    
    if (!configurations) {
      throw new Error(`No default configuration found for task type '${taskType}'`);
    }

    // Return configuration for the specified difficulty level (1-indexed)
    const configIndex = Math.min(difficulty - 1, configurations.length - 1);
    return { ...configurations[configIndex] };
  }

  /**
   * Initialize default configurations for all task types
   */
  private initializeDefaultConfigurations(): void {
    // Memory task configurations (difficulty 1-10)
    this.defaultConfigurations.set('memory', [
      { difficulty_level: 1, duration_ms: 60000, parameters: { gridSize: 2, cardCount: 4, displayTime: 3000 } },
      { difficulty_level: 2, duration_ms: 60000, parameters: { gridSize: 3, cardCount: 6, displayTime: 2500 } },
      { difficulty_level: 3, duration_ms: 60000, parameters: { gridSize: 3, cardCount: 6, displayTime: 2000 } },
      { difficulty_level: 4, duration_ms: 60000, parameters: { gridSize: 3, cardCount: 8, displayTime: 1800 } },
      { difficulty_level: 5, duration_ms: 60000, parameters: { gridSize: 3, cardCount: 9, displayTime: 1500 } },
      { difficulty_level: 6, duration_ms: 60000, parameters: { gridSize: 4, cardCount: 10, displayTime: 1200 } },
      { difficulty_level: 7, duration_ms: 60000, parameters: { gridSize: 4, cardCount: 12, displayTime: 1000 } },
      { difficulty_level: 8, duration_ms: 60000, parameters: { gridSize: 4, cardCount: 14, displayTime: 800 } },
      { difficulty_level: 9, duration_ms: 60000, parameters: { gridSize: 5, cardCount: 16, displayTime: 600 } },
      { difficulty_level: 10, duration_ms: 60000, parameters: { gridSize: 5, cardCount: 20, displayTime: 500 } }
    ]);

    // Rhythm task configurations (difficulty 1-10)
    this.defaultConfigurations.set('rhythm', [
      { difficulty_level: 1, duration_ms: 60000, parameters: { bpm: 60, patternLength: 4, complexity: 1 } },
      { difficulty_level: 2, duration_ms: 60000, parameters: { bpm: 70, patternLength: 4, complexity: 1 } },
      { difficulty_level: 3, duration_ms: 60000, parameters: { bpm: 80, patternLength: 6, complexity: 1 } },
      { difficulty_level: 4, duration_ms: 60000, parameters: { bpm: 90, patternLength: 6, complexity: 2 } },
      { difficulty_level: 5, duration_ms: 60000, parameters: { bpm: 100, patternLength: 8, complexity: 2 } },
      { difficulty_level: 6, duration_ms: 60000, parameters: { bpm: 110, patternLength: 8, complexity: 2 } },
      { difficulty_level: 7, duration_ms: 60000, parameters: { bpm: 120, patternLength: 10, complexity: 3 } },
      { difficulty_level: 8, duration_ms: 60000, parameters: { bpm: 130, patternLength: 10, complexity: 3 } },
      { difficulty_level: 9, duration_ms: 60000, parameters: { bpm: 140, patternLength: 12, complexity: 3 } },
      { difficulty_level: 10, duration_ms: 60000, parameters: { bpm: 150, patternLength: 12, complexity: 4 } }
    ]);

    // Attention task configurations (difficulty 1-10)
    this.defaultConfigurations.set('attention', [
      { difficulty_level: 1, duration_ms: 60000, parameters: { targetCount: 5, distractorCount: 10, displayTime: 2000 } },
      { difficulty_level: 2, duration_ms: 60000, parameters: { targetCount: 6, distractorCount: 12, displayTime: 1800 } },
      { difficulty_level: 3, duration_ms: 60000, parameters: { targetCount: 7, distractorCount: 14, displayTime: 1600 } },
      { difficulty_level: 4, duration_ms: 60000, parameters: { targetCount: 8, distractorCount: 16, displayTime: 1400 } },
      { difficulty_level: 5, duration_ms: 60000, parameters: { targetCount: 9, distractorCount: 18, displayTime: 1200 } },
      { difficulty_level: 6, duration_ms: 60000, parameters: { targetCount: 10, distractorCount: 20, displayTime: 1000 } },
      { difficulty_level: 7, duration_ms: 60000, parameters: { targetCount: 11, distractorCount: 22, displayTime: 900 } },
      { difficulty_level: 8, duration_ms: 60000, parameters: { targetCount: 12, distractorCount: 24, displayTime: 800 } },
      { difficulty_level: 9, duration_ms: 60000, parameters: { targetCount: 13, distractorCount: 26, displayTime: 700 } },
      { difficulty_level: 10, duration_ms: 60000, parameters: { targetCount: 15, distractorCount: 30, displayTime: 600 } }
    ]);

    // Sequence task configurations (difficulty 1-10)
    this.defaultConfigurations.set('sequence', [
      { difficulty_level: 1, duration_ms: 60000, parameters: { sequenceLength: 3, itemCount: 4, displayTime: 1500 } },
      { difficulty_level: 2, duration_ms: 60000, parameters: { sequenceLength: 4, itemCount: 4, displayTime: 1400 } },
      { difficulty_level: 3, duration_ms: 60000, parameters: { sequenceLength: 4, itemCount: 6, displayTime: 1300 } },
      { difficulty_level: 4, duration_ms: 60000, parameters: { sequenceLength: 5, itemCount: 6, displayTime: 1200 } },
      { difficulty_level: 5, duration_ms: 60000, parameters: { sequenceLength: 5, itemCount: 8, displayTime: 1100 } },
      { difficulty_level: 6, duration_ms: 60000, parameters: { sequenceLength: 6, itemCount: 8, displayTime: 1000 } },
      { difficulty_level: 7, duration_ms: 60000, parameters: { sequenceLength: 6, itemCount: 10, displayTime: 900 } },
      { difficulty_level: 8, duration_ms: 60000, parameters: { sequenceLength: 7, itemCount: 10, displayTime: 800 } },
      { difficulty_level: 9, duration_ms: 60000, parameters: { sequenceLength: 7, itemCount: 12, displayTime: 700 } },
      { difficulty_level: 10, duration_ms: 60000, parameters: { sequenceLength: 8, itemCount: 12, displayTime: 600 } }
    ]);
  }

  /**
   * Register default task implementations
   */
  private registerDefaultTasks(): void {
    this.registerTask('memory', MemoryCardTask);
    this.registerTask('rhythm', RhythmTappingTask);
    // Other task types will be registered when implemented
    // this.registerTask('attention', AttentionTask);
    // this.registerTask('sequence', SequenceTask);
  }

  /**
   * Validate task configuration parameters
   */
  public validateConfiguration(taskType: TaskType, configuration: TaskConfiguration): boolean {
    try {
      // Basic validation
      if (configuration.difficulty_level < 1 || configuration.difficulty_level > 10) {
        return false;
      }

      if (configuration.duration_ms <= 0) {
        return false;
      }

      // Task-specific validation
      switch (taskType) {
        case 'memory':
          return this.validateMemoryConfiguration(configuration);
        case 'rhythm':
          return this.validateRhythmConfiguration(configuration);
        case 'attention':
          return this.validateAttentionConfiguration(configuration);
        case 'sequence':
          return this.validateSequenceConfiguration(configuration);
        default:
          return false;
      }
    } catch (error) {
      console.error('Configuration validation error:', error);
      return false;
    }
  }

  /**
   * Validate memory task configuration
   */
  private validateMemoryConfiguration(config: TaskConfiguration): boolean {
    const params = config.parameters;
    return (
      params.gridSize >= 2 && params.gridSize <= 6 &&
      params.cardCount >= 4 && params.cardCount <= 30 &&
      params.displayTime >= 500 && params.displayTime <= 5000
    );
  }

  /**
   * Validate rhythm task configuration
   */
  private validateRhythmConfiguration(config: TaskConfiguration): boolean {
    const params = config.parameters;
    return (
      params.bpm >= 40 && params.bpm <= 200 &&
      params.patternLength >= 2 && params.patternLength <= 16 &&
      params.complexity >= 1 && params.complexity <= 5
    );
  }

  /**
   * Validate attention task configuration
   */
  private validateAttentionConfiguration(config: TaskConfiguration): boolean {
    const params = config.parameters;
    return (
      params.targetCount >= 1 && params.targetCount <= 20 &&
      params.distractorCount >= 0 && params.distractorCount <= 50 &&
      params.displayTime >= 500 && params.displayTime <= 3000
    );
  }

  /**
   * Validate sequence task configuration
   */
  private validateSequenceConfiguration(config: TaskConfiguration): boolean {
    const params = config.parameters;
    return (
      params.sequenceLength >= 2 && params.sequenceLength <= 12 &&
      params.itemCount >= 3 && params.itemCount <= 15 &&
      params.displayTime >= 500 && params.displayTime <= 2000
    );
  }
}

// Export singleton instance
export const taskFactory = new TaskFactory();