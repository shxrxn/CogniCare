/**
 * Rhythm Tapping Micro-task Implementation
 * Motor timing and coordination measurement with audio-visual beat indicators
 */

import { BaseTask, TaskState } from './BaseTask';
import { 
  TaskConfiguration, 
  TrialResult, 
  QCFlag,
  DifficultyLevel,
  TaskInitParams
} from './types';
import { taskFactory } from './TaskFactory';

/**
 * Rhythm tapping input interface
 */
export interface RhythmTappingInput {
  tapTimes: number[]; // Array of tap timestamps in milliseconds
  expectedTapTimes: number[]; // Expected tap times based on rhythm pattern
  sessionStartTime: number; // Session start timestamp
  sessionEndTime: number; // Session end timestamp
}

/**
 * Rhythm pattern representation
 */
export interface RhythmPattern {
  beats: RhythmBeat[];
  totalDuration: number; // Total pattern duration in milliseconds
  bpm: number; // Beats per minute
  complexity: number; // Pattern complexity level (1-4)
}

/**
 * Individual rhythm beat
 */
export interface RhythmBeat {
  timestamp: number; // When the beat should occur (ms from pattern start)
  intensity: 'strong' | 'weak' | 'accent'; // Beat emphasis
  isRequired: boolean; // Whether user must tap on this beat
}

/**
 * Rhythm tapping game state
 */
export interface RhythmTappingState {
  currentPattern: RhythmPattern | null;
  currentPhase: 'listening' | 'tapping' | 'feedback';
  patternRepetitions: number;
  userTaps: number[];
  expectedTaps: number[];
  sessionStartTime: number | null;
  trialNumber: number;
  correctTaps: number;
  totalTaps: number;
  isPlaying: boolean;
}

/**
 * Rhythm tapping micro-task implementation
 */
export class RhythmTappingTask extends BaseTask {
  private gameState: RhythmTappingState;
  private patternTimer: NodeJS.Timeout | null = null;
  private beatTimer: NodeJS.Timeout | null = null;

  constructor() {
    super('rhythm');
    this.gameState = this.createInitialGameState();
  }

  /**
   * Get default configuration for rhythm task
   */
  protected getDefaultConfiguration(): TaskConfiguration {
    return {
      difficulty_level: 1 as DifficultyLevel,
      duration_ms: 60000,
      parameters: {
        bpm: 60,
        patternLength: 4,
        complexity: 1
      }
    };
  }

  /**
   * Initialize the task with user parameters, using TaskFactory configuration
   */
  public async initialize(params: TaskInitParams): Promise<void> {
    try {
      if (this._state !== TaskState.UNINITIALIZED) {
        throw new Error(`Cannot initialize task in state: ${this._state}`);
      }

      // Get configuration from TaskFactory if available
      let factoryConfig: TaskConfiguration;
      try {
        factoryConfig = taskFactory.getDefaultConfiguration('rhythm', params.difficulty_level);
      } catch (error) {
        // Fall back to default configuration if TaskFactory fails
        factoryConfig = this.getDefaultConfiguration();
      }

      // Merge TaskFactory configuration with any provided overrides
      this._configuration = {
        ...factoryConfig,
        difficulty_level: params.difficulty_level,
        ...params.configuration
      };

      // Create new session
      this._session = {
        session_id: this.generateUUID(),
        user_id: params.user_id,
        task_type: this._taskType,
        start_time: new Date(),
        configuration: this._configuration,
        trials: [],
        is_complete: false
      };

      this._state = TaskState.INITIALIZED;
    } catch (error) {
      this._state = TaskState.ERROR;
      this.handleError(error as Error);
      throw error;
    }
  }

  /**
   * Validate rhythm tapping input
   */
  protected validateTaskInput(input: any): boolean {
    if (!input || typeof input !== 'object') {
      return false;
    }

    const rhythmInput = input as RhythmTappingInput;
    
    // Validate required fields
    if (!Array.isArray(rhythmInput.tapTimes) || !Array.isArray(rhythmInput.expectedTapTimes)) {
      return false;
    }

    if (typeof rhythmInput.sessionStartTime !== 'number' || 
        typeof rhythmInput.sessionEndTime !== 'number') {
      return false;
    }

    // Validate timing
    if (rhythmInput.sessionEndTime <= rhythmInput.sessionStartTime) {
      return false;
    }

    // Validate tap times are numbers and in ascending order
    for (let i = 0; i < rhythmInput.tapTimes.length; i++) {
      if (typeof rhythmInput.tapTimes[i] !== 'number') {
        return false;
      }
      if (i > 0 && rhythmInput.tapTimes[i] < rhythmInput.tapTimes[i - 1]) {
        return false;
      }
    }

    return true;
  }

  /**
   * Calculate trial result from user input
   */
  protected calculateTrialResult(input: any, _startTime: Date): TrialResult {
    const rhythmInput = input as RhythmTappingInput;
    
    // Calculate reaction time (time to first tap)
    const reactionTimeMs = rhythmInput.tapTimes.length > 0 
      ? Math.max(1, Math.abs(rhythmInput.tapTimes[0] - rhythmInput.sessionStartTime))
      : rhythmInput.sessionEndTime - rhythmInput.sessionStartTime;
    
    // Calculate timing accuracy
    const accuracy = this.calculateTimingAccuracy(rhythmInput.tapTimes, rhythmInput.expectedTapTimes);
    
    // Update game state
    this.updateGameStateWithTaps(rhythmInput.tapTimes, rhythmInput.expectedTapTimes);
    
    // Determine QC flag based on timing patterns
    const qcFlag = this.determineQCFlag(reactionTimeMs, accuracy, rhythmInput);

    return {
      reaction_time_ms: reactionTimeMs,
      accuracy: accuracy,
      difficulty_level: this._configuration.difficulty_level,
      qc_flag: qcFlag,
      device_metadata: {
        platform: 'react-native',
        device_model: 'simulator',
        screen_dimensions: { width: 375, height: 812 },
        timestamp: new Date().toISOString()
      },
      task_specific_data: {
        bpm: this._configuration.parameters.bpm,
        patternLength: this._configuration.parameters.patternLength,
        complexity: this._configuration.parameters.complexity,
        userTaps: [...rhythmInput.tapTimes],
        expectedTaps: [...rhythmInput.expectedTapTimes],
        trialNumber: this.gameState.trialNumber,
        sessionDuration: rhythmInput.sessionEndTime - rhythmInput.sessionStartTime,
        timingDeviations: this.calculateTimingDeviations(rhythmInput.tapTimes, rhythmInput.expectedTapTimes)
      }
    };
  }

  /**
   * Perform rhythm task specific validation
   */
  protected async performTaskSpecificValidation(): Promise<QCFlag> {
    try {
      // Validate configuration parameters
      if (!this.validateRhythmParameters()) {
        return 'invalid_timing';
      }

      return 'valid';
    } catch (error) {
      console.error('Rhythm task validation error:', error);
      return 'invalid_audio'; // Generic validation failure
    }
  }

  /**
   * Start a new rhythm trial
   */
  public async startTrial(): Promise<void> {
    if (this._state !== TaskState.RUNNING) {
      throw new Error('Task must be running to start trial');
    }

    // Generate new rhythm pattern
    this.generateRhythmPattern();
    
    // Start listening phase
    this.gameState.currentPhase = 'listening';
    this.gameState.trialNumber++;
    this.gameState.sessionStartTime = Date.now();
    this.gameState.userTaps = [];
    this.gameState.isPlaying = true;
    
    // Play the rhythm pattern for listening
    await this.playRhythmPattern();
  }

  /**
   * Record a user tap
   */
  public async recordTap(): Promise<void> {
    if (this.gameState.currentPhase !== 'tapping') {
      throw new Error('Taps can only be recorded during tapping phase');
    }

    const tapTime = Date.now();
    this.gameState.userTaps.push(tapTime);
  }

  /**
   * Complete current trial and process results
   */
  public async completeTrial(): Promise<TrialResult> {
    if (this.gameState.currentPhase !== 'tapping') {
      throw new Error('Trial can only be completed during tapping phase');
    }

    const sessionEndTime = Date.now();
    const sessionStartTime = this.gameState.sessionStartTime || (sessionEndTime - 1000);
    
    const input: RhythmTappingInput = {
      tapTimes: [...this.gameState.userTaps].sort((a, b) => a - b), // Ensure sorted
      expectedTapTimes: [...this.gameState.expectedTaps],
      sessionStartTime: sessionStartTime,
      sessionEndTime: sessionEndTime
    };

    return await this.processInput(input);
  }

  /**
   * Get current game state for UI rendering
   */
  public getGameState(): RhythmTappingState {
    return {
      ...this.gameState,
      userTaps: [...this.gameState.userTaps],
      expectedTaps: [...this.gameState.expectedTaps],
      currentPattern: this.gameState.currentPattern ? {
        ...this.gameState.currentPattern,
        beats: [...this.gameState.currentPattern.beats]
      } : null
    };
  }

  /**
   * Force transition to tapping phase (for testing)
   */
  public forceTappingPhase(): void {
    this.gameState.currentPhase = 'tapping';
    this.gameState.isPlaying = false;
  }

  /**
   * Reset task for new session
   */
  public async reset(): Promise<void> {
    await super.reset();
    this.gameState = this.createInitialGameState();
    this.clearTimers();
  }

  /**
   * Stop task and cleanup
   */
  public async stop(): Promise<void> {
    this.clearTimers();
    await super.stop();
  }

  /**
   * Generate UUID (temporary implementation)
   */
  private generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  /**
   * Create initial game state
   */
  private createInitialGameState(): RhythmTappingState {
    return {
      currentPattern: null,
      currentPhase: 'listening',
      patternRepetitions: 0,
      userTaps: [],
      expectedTaps: [],
      sessionStartTime: null,
      trialNumber: 0,
      correctTaps: 0,
      totalTaps: 0,
      isPlaying: false
    };
  }

  /**
   * Generate rhythm pattern based on current configuration
   */
  private generateRhythmPattern(): void {
    const { bpm, patternLength, complexity } = this._configuration.parameters;
    
    // Calculate beat interval in milliseconds
    const beatInterval = (60 / bpm) * 1000;
    
    // Generate beats based on pattern length and complexity
    const beats: RhythmBeat[] = [];
    const expectedTaps: number[] = [];
    
    for (let i = 0; i < patternLength; i++) {
      const timestamp = i * beatInterval;
      const isStrong = i % 4 === 0; // Every 4th beat is strong
      const isAccent = complexity > 2 && i % 3 === 0; // Accents for higher complexity
      
      let intensity: 'strong' | 'weak' | 'accent' = 'weak';
      if (isAccent && complexity > 2) {
        intensity = 'accent';
      } else if (isStrong) {
        intensity = 'strong';
      }
      
      // Determine if user should tap on this beat based on complexity
      let isRequired = true;
      if (complexity === 1) {
        isRequired = true; // Tap on every beat
      } else if (complexity === 2) {
        isRequired = i % 2 === 0; // Tap on every other beat
      } else if (complexity === 3) {
        isRequired = i % 2 === 0 || i % 3 === 0; // More complex pattern
      } else {
        isRequired = i % 2 === 0 && i % 3 !== 1; // Most complex pattern
      }
      
      beats.push({
        timestamp,
        intensity,
        isRequired
      });
      
      if (isRequired) {
        expectedTaps.push(timestamp);
      }
    }
    
    this.gameState.currentPattern = {
      beats,
      totalDuration: patternLength * beatInterval,
      bpm,
      complexity
    };
    
    this.gameState.expectedTaps = expectedTaps;
  }

  /**
   * Play the rhythm pattern (simulated for now)
   */
  private async playRhythmPattern(): Promise<void> {
    if (!this.gameState.currentPattern) {
      throw new Error('No pattern to play');
    }

    const pattern = this.gameState.currentPattern;
    
    // Simulate playing the pattern
    // In a real implementation, this would trigger audio playback
    
    // Wait for pattern duration, then transition to tapping phase
    this.patternTimer = setTimeout(() => {
      this.transitionToTappingPhase();
    }, pattern.totalDuration);
  }

  /**
   * Transition from listening to tapping phase
   */
  private transitionToTappingPhase(): void {
    this.gameState.currentPhase = 'tapping';
    this.gameState.isPlaying = false;
    this.gameState.sessionStartTime = Date.now();
  }

  /**
   * Calculate timing accuracy between user taps and expected taps
   */
  private calculateTimingAccuracy(userTaps: number[], expectedTaps: number[]): number {
    if (expectedTaps.length === 0) return 0;
    if (userTaps.length === 0) return 0;
    
    const tolerance = 200; // 200ms tolerance window
    let correctTaps = 0;
    
    // For each expected tap, find the closest user tap within tolerance
    for (const expectedTap of expectedTaps) {
      const closestUserTap = userTaps.find(userTap => 
        Math.abs(userTap - (this.gameState.sessionStartTime! + expectedTap)) <= tolerance
      );
      
      if (closestUserTap) {
        correctTaps++;
      }
    }
    
    // Calculate accuracy as ratio of correct taps to expected taps
    return correctTaps / expectedTaps.length;
  }

  /**
   * Calculate timing deviations for analysis
   */
  private calculateTimingDeviations(userTaps: number[], expectedTaps: number[]): number[] {
    const deviations: number[] = [];
    const sessionStart = this.gameState.sessionStartTime || 0;
    
    for (const expectedTap of expectedTaps) {
      const expectedTime = sessionStart + expectedTap;
      const closestUserTap = userTaps.reduce((closest, userTap) => {
        return Math.abs(userTap - expectedTime) < Math.abs(closest - expectedTime) ? userTap : closest;
      }, userTaps[0] || expectedTime);
      
      if (closestUserTap !== undefined) {
        deviations.push(closestUserTap - expectedTime);
      }
    }
    
    return deviations;
  }

  /**
   * Update game state with user taps
   */
  private updateGameStateWithTaps(userTaps: number[], expectedTaps: number[]): void {
    const tolerance = 200; // 200ms tolerance
    let correctTaps = 0;
    
    for (const expectedTap of expectedTaps) {
      const hasCorrectTap = userTaps.some(userTap => 
        Math.abs(userTap - (this.gameState.sessionStartTime! + expectedTap)) <= tolerance
      );
      
      if (hasCorrectTap) {
        correctTaps++;
      }
    }
    
    this.gameState.correctTaps += correctTaps;
    this.gameState.totalTaps += userTaps.length;
    this.gameState.currentPhase = 'feedback';
  }

  /**
   * Determine quality control flag based on performance patterns
   */
  private determineQCFlag(reactionTime: number, accuracy: number, input: RhythmTappingInput): QCFlag {
    // Check for suspiciously fast responses
    if (reactionTime < 100) {
      return 'invalid_timing';
    }

    // Check for no response
    if (input.tapTimes.length === 0) {
      return 'invalid_timing';
    }

    // Check for too many taps (likely random tapping)
    const expectedTapCount = input.expectedTapTimes.length;
    if (input.tapTimes.length > expectedTapCount * 3) {
      return 'invalid_catch';
    }

    // Check for perfect accuracy at high difficulty (potential cheating)
    if (accuracy === 1.0 && this._configuration.difficulty_level >= 8) {
      return 'invalid_catch';
    }

    return 'valid';
  }

  /**
   * Validate rhythm task parameters
   */
  private validateRhythmParameters(): boolean {
    const { bpm, patternLength, complexity } = this._configuration.parameters;
    
    return (
      bpm >= 40 && bpm <= 200 &&
      patternLength >= 2 && patternLength <= 16 &&
      complexity >= 1 && complexity <= 4
    );
  }

  /**
   * Clear all active timers
   */
  private clearTimers(): void {
    if (this.patternTimer) {
      clearTimeout(this.patternTimer);
      this.patternTimer = null;
    }
    if (this.beatTimer) {
      clearTimeout(this.beatTimer);
      this.beatTimer = null;
    }
  }
}