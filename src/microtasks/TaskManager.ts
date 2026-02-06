/**
 * Task manager for orchestrating micro-task execution
 * Handles task lifecycle, session management, and resource cleanup
 */

import { 
  ITaskManager, 
  IMicroTask, 
  TaskType, 
  TaskInitParams, 
  TaskSession,
  TrialResult 
} from './types';
import { TaskFactory, taskFactory } from './TaskFactory';

/**
 * Task manager implementation
 */
export class TaskManager implements ITaskManager {
  private activeTasks: Map<string, IMicroTask> = new Map();
  private currentTask: IMicroTask | null = null;
  private sessionHistory: TaskSession[] = [];
  private factory: TaskFactory;

  // Event handlers
  public onTaskComplete?: (session: TaskSession) => void;
  public onTrialComplete?: (result: TrialResult) => void;
  public onError?: (error: Error, taskId?: string) => void;

  constructor(factory?: TaskFactory) {
    this.factory = factory || taskFactory;
  }

  /**
   * Load and initialize a new task
   */
  public async loadTask(taskType: TaskType, params: TaskInitParams): Promise<IMicroTask> {
    try {
      // Create task instance
      const task = await this.factory.createTask(taskType, params);
      
      // Set up event handlers
      this.setupTaskEventHandlers(task);
      
      // Store task reference
      this.activeTasks.set(task.taskId, task);
      
      // Set as current task if none is active
      if (!this.currentTask) {
        this.currentTask = task;
      }

      return task;
    } catch (error) {
      this.handleError(error as Error);
      throw error;
    }
  }

  /**
   * Unload a task and clean up resources
   */
  public async unloadTask(taskId: string): Promise<void> {
    try {
      const task = this.activeTasks.get(taskId);
      
      if (!task) {
        throw new Error(`Task with ID '${taskId}' not found`);
      }

      // Stop task if running
      await task.stop();
      
      // Store session in history
      const session = task.getCurrentState();
      if (session.trials.length > 0) {
        this.sessionHistory.push(session);
      }

      // Remove from active tasks
      this.activeTasks.delete(taskId);
      
      // Clear current task if it's the one being unloaded
      if (this.currentTask?.taskId === taskId) {
        this.currentTask = null;
      }

    } catch (error) {
      this.handleError(error as Error, taskId);
      throw error;
    }
  }

  /**
   * Get the currently active task
   */
  public getActiveTask(): IMicroTask | null {
    return this.currentTask;
  }

  /**
   * Get all loaded tasks
   */
  public getAllTasks(): IMicroTask[] {
    return Array.from(this.activeTasks.values());
  }

  /**
   * Switch to a different active task
   */
  public async switchToTask(taskId: string): Promise<void> {
    const task = this.activeTasks.get(taskId);
    
    if (!task) {
      throw new Error(`Task with ID '${taskId}' not found`);
    }

    // Pause current task if running
    if (this.currentTask) {
      try {
        await this.currentTask.pause();
      } catch (error) {
        console.warn('Failed to pause current task:', error);
      }
    }

    this.currentTask = task;
  }

  /**
   * Start the current task
   */
  public async startCurrentTask(): Promise<void> {
    if (!this.currentTask) {
      throw new Error('No active task to start');
    }

    await this.currentTask.start();
  }

  /**
   * Pause the current task
   */
  public async pauseCurrentTask(): Promise<void> {
    if (!this.currentTask) {
      throw new Error('No active task to pause');
    }

    await this.currentTask.pause();
  }

  /**
   * Resume the current task
   */
  public async resumeCurrentTask(): Promise<void> {
    if (!this.currentTask) {
      throw new Error('No active task to resume');
    }

    await this.currentTask.resume();
  }

  /**
   * Stop the current task
   */
  public async stopCurrentTask(): Promise<void> {
    if (!this.currentTask) {
      throw new Error('No active task to stop');
    }

    await this.currentTask.stop();
  }

  /**
   * Process input for the current task
   */
  public async processCurrentTaskInput(input: any): Promise<TrialResult> {
    if (!this.currentTask) {
      throw new Error('No active task to process input');
    }

    return await this.currentTask.processInput(input);
  }

  /**
   * Get session history
   */
  public getSessionHistory(): TaskSession[] {
    return [...this.sessionHistory];
  }

  /**
   * Get session history for a specific user
   */
  public getUserSessionHistory(userId: number): TaskSession[] {
    return this.sessionHistory.filter(session => session.user_id === userId);
  }

  /**
   * Get session history for a specific task type
   */
  public getTaskTypeSessionHistory(taskType: TaskType): TaskSession[] {
    return this.sessionHistory.filter(session => session.task_type === taskType);
  }

  /**
   * Clear session history
   */
  public clearSessionHistory(): void {
    this.sessionHistory = [];
  }

  /**
   * Unload all tasks and clean up
   */
  public async cleanup(): Promise<void> {
    const taskIds = Array.from(this.activeTasks.keys());
    
    for (const taskId of taskIds) {
      try {
        await this.unloadTask(taskId);
      } catch (error) {
        console.error(`Failed to unload task ${taskId}:`, error);
      }
    }

    this.currentTask = null;
    this.activeTasks.clear();
  }

  /**
   * Get task statistics
   */
  public getTaskStatistics(): {
    activeTasks: number;
    totalSessions: number;
    totalTrials: number;
    averageSessionDuration: number;
  } {
    const totalTrials = this.sessionHistory.reduce(
      (sum, session) => sum + session.trials.length, 
      0
    );

    const completedSessions = this.sessionHistory.filter(session => session.is_complete);
    const totalDuration = completedSessions.reduce((sum, session) => {
      if (session.end_time) {
        return sum + (session.end_time.getTime() - session.start_time.getTime());
      }
      return sum;
    }, 0);

    const averageSessionDuration = completedSessions.length > 0 
      ? totalDuration / completedSessions.length 
      : 0;

    return {
      activeTasks: this.activeTasks.size,
      totalSessions: this.sessionHistory.length,
      totalTrials,
      averageSessionDuration
    };
  }

  /**
   * Set up event handlers for a task
   */
  private setupTaskEventHandlers(task: IMicroTask): void {
    task.onTrialComplete = (result: TrialResult) => {
      if (this.onTrialComplete) {
        this.onTrialComplete(result);
      }
    };

    task.onSessionComplete = (session: TaskSession) => {
      // Don't store here - will be stored in unloadTask to avoid duplicates
      if (this.onTaskComplete) {
        this.onTaskComplete(session);
      }
    };

    task.onError = (error: Error) => {
      this.handleError(error, task.taskId);
    };
  }

  /**
   * Handle errors consistently
   */
  private handleError(error: Error, taskId?: string): void {
    console.error('TaskManager error:', error, taskId ? `(Task: ${taskId})` : '');
    
    if (this.onError) {
      this.onError(error, taskId);
    }
  }
}

// Export singleton instance
export const taskManager = new TaskManager();