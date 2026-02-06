/**
 * CogniCare Micro-task Engine
 * Main entry point for the modular micro-task system
 */

// Core types and interfaces
export * from './types';

// Base task implementation
export { BaseTask, TaskState } from './BaseTask';

// Task factory and manager
export { TaskFactory, taskFactory } from './TaskFactory';
export { TaskManager, taskManager } from './TaskManager';

// Specific task implementations
export { MemoryCardTask } from './MemoryCardTask';
export { RhythmTappingTask } from './RhythmTappingTask';
export { WordScrambleTask } from './WordScrambleTask';

// Utility functions
export { generateUUID, generateShortUUID, isValidUUID } from '../utils/uuid';

// Re-export commonly used types for convenience
export type {
  IMicroTask,
  ITaskFactory,
  ITaskManager,
  TaskType,
  TaskConfiguration,
  TaskInitParams,
  TaskSession,
  TrialResult,
  QCFlag,
  DifficultyLevel,
  DeviceMetadata,
  TaskMetrics
} from './types';