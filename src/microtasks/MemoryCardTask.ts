/**
 * Memory Card Game Micro-task Implementation
 * Visual memory assessment with configurable difficulty progression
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
 * Memory card game input interface
 */
export interface MemoryCardInput {
  selectedCards: number[]; // Array of card indices selected by user
  selectionStartTime: Date;
  selectionEndTime: Date;
}

/**
 * Memory card game state
 */
export interface MemoryCardState {
  cards: MemoryCard[];
  targetCards: number[]; // Indices of cards that should be remembered
  currentPhase: 'display' | 'recall' | 'feedback';
  trialNumber: number;
  correctSelections: number;
  totalSelections: number;
}

/**
 * Individual memory card representation
 */
export interface MemoryCard {
  id: number;
  position: { row: number; col: number };
  isTarget: boolean;
  isSelected: boolean;
  isRevealed: boolean;
}

/**
 * Memory card game micro-task implementation
 */
export class MemoryCardTask extends BaseTask {
  private gameState: MemoryCardState;
  private displayTimer: NodeJS.Timeout | null = null;


  constructor() {
    super('memory');
    this.gameState = this.createInitialGameState();
  }

  /**
   * Get default configuration for memory task
   */
  protected getDefaultConfiguration(): TaskConfiguration {
    return {
      difficulty_level: 1 as DifficultyLevel,
      duration_ms: 60000,
      parameters: {
        gridSize: 2,
        cardCount: 4,
        displayTime: 3000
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
        factoryConfig = taskFactory.getDefaultConfiguration('memory', params.difficulty_level);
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
   * Validate memory card input
   */
  protected validateTaskInput(input: any): boolean {
    if (!input || typeof input !== 'object') {
      return false;
    }

    const memoryInput = input as MemoryCardInput;
    
    // Validate required fields
    if (!Array.isArray(memoryInput.selectedCards)) {
      return false;
    }

    if (!(memoryInput.selectionStartTime instanceof Date) || 
        !(memoryInput.selectionEndTime instanceof Date)) {
      return false;
    }

    // Validate selection timing
    if (memoryInput.selectionEndTime <= memoryInput.selectionStartTime) {
      return false;
    }

    // Validate card indices (only if cards are generated)
    if (this.gameState.cards.length > 0) {
      const maxCardIndex = this.gameState.cards.length - 1;
      return memoryInput.selectedCards.every(index => 
        Number.isInteger(index) && index >= 0 && index <= maxCardIndex
      );
    }
    
    // Basic validation for card indices when no cards are generated yet
    return memoryInput.selectedCards.every(index => 
      Number.isInteger(index) && index >= 0
    );
  }

  /**
   * Calculate trial result from user input
   */
  protected calculateTrialResult(input: any, startTime: Date): TrialResult {
    const memoryInput = input as MemoryCardInput;
    
    // Calculate reaction time (time from trial start to first selection)
    const reactionTimeMs = Math.abs(memoryInput.selectionStartTime.getTime() - startTime.getTime());
    
    // Calculate accuracy based on correct card selections
    const accuracy = this.calculateAccuracy(memoryInput.selectedCards);
    
    // Update game state
    this.updateGameStateWithSelection(memoryInput.selectedCards);
    
    // Determine QC flag based on timing and accuracy patterns
    const qcFlag = this.determineQCFlag(reactionTimeMs, accuracy, memoryInput);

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
        gridSize: this._configuration.parameters.gridSize,
        cardCount: this._configuration.parameters.cardCount,
        displayTime: this._configuration.parameters.displayTime,
        targetCards: [...this.gameState.targetCards],
        selectedCards: [...memoryInput.selectedCards],
        trialNumber: this.gameState.trialNumber,
        selectionDuration: memoryInput.selectionEndTime.getTime() - memoryInput.selectionStartTime.getTime()
      }
    };
  }

  /**
   * Perform memory task specific validation
   */
  protected async performTaskSpecificValidation(): Promise<QCFlag> {
    try {
      // Validate configuration parameters
      if (!this.validateMemoryParameters()) {
        return 'invalid_timing';
      }

      return 'valid';
    } catch (error) {
      console.error('Memory task validation error:', error);
      return 'invalid_audio'; // Generic validation failure
    }
  }

  /**
   * Start a new memory trial
   */
  public async startTrial(): Promise<void> {
    if (this._state !== TaskState.RUNNING) {
      throw new Error('Task must be running to start trial');
    }

    // Generate new card layout
    this.generateCardLayout();
    
    // Start display phase
    this.gameState.currentPhase = 'display';
    this.gameState.trialNumber++;
    
    // Set timer for display duration
    this.displayTimer = setTimeout(() => {
      this.transitionToRecallPhase();
    }, this._configuration.parameters.displayTime);
  }

  /**
   * Get current game state for UI rendering
   */
  public getGameState(): MemoryCardState {
    return {
      ...this.gameState,
      cards: this.gameState.cards.map(card => ({ ...card })),
      targetCards: [...this.gameState.targetCards]
    };
  }

  /**
   * Handle card selection during recall phase
   */
  public async selectCard(cardIndex: number): Promise<void> {
    if (this.gameState.currentPhase !== 'recall') {
      throw new Error('Cards can only be selected during recall phase');
    }

    if (cardIndex < 0 || cardIndex >= this.gameState.cards.length) {
      throw new Error('Invalid card index');
    }

    // Toggle card selection
    this.gameState.cards[cardIndex].isSelected = !this.gameState.cards[cardIndex].isSelected;
  }

  /**
   * Complete current trial and process results
   */
  public async completeTrial(): Promise<TrialResult> {
    if (this.gameState.currentPhase !== 'recall') {
      throw new Error('Trial can only be completed during recall phase');
    }

    const selectedCardIndices = this.gameState.cards
      .map((card, index) => card.isSelected ? index : -1)
      .filter(index => index !== -1);

    const now = new Date();
    const input: MemoryCardInput = {
      selectedCards: selectedCardIndices,
      selectionStartTime: new Date(now.getTime() - 1000), // 1 second ago
      selectionEndTime: now
    };

    return await this.processInput(input);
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
   * Create initial game state
   */
  private createInitialGameState(): MemoryCardState {
    return {
      cards: [],
      targetCards: [],
      currentPhase: 'display',
      trialNumber: 0,
      correctSelections: 0,
      totalSelections: 0
    };
  }

  /**
   * Generate card layout for current trial
   */
  private generateCardLayout(): void {
    const { gridSize, cardCount } = this._configuration.parameters;
    const totalPositions = gridSize * gridSize;
    
    if (cardCount > totalPositions) {
      throw new Error(`Card count (${cardCount}) exceeds grid capacity (${totalPositions})`);
    }

    // Create all possible positions
    const positions: { row: number; col: number }[] = [];
    for (let row = 0; row < gridSize; row++) {
      for (let col = 0; col < gridSize; col++) {
        positions.push({ row, col });
      }
    }

    // Randomly select positions for cards
    const selectedPositions = this.shuffleArray(positions).slice(0, cardCount);
    
    // Create cards
    this.gameState.cards = selectedPositions.map((position, index) => ({
      id: index,
      position,
      isTarget: false,
      isSelected: false,
      isRevealed: true // Initially revealed during display phase
    }));

    // Randomly select target cards (cards to remember)
    const targetCount = Math.max(2, Math.floor(cardCount * 0.5)); // At least 2, up to half of cards
    const targetIndices = this.shuffleArray(Array.from({ length: cardCount }, (_, i) => i))
      .slice(0, targetCount);
    
    this.gameState.targetCards = targetIndices;
    targetIndices.forEach(index => {
      this.gameState.cards[index].isTarget = true;
    });
  }

  /**
   * Transition from display to recall phase
   */
  private transitionToRecallPhase(): void {
    this.gameState.currentPhase = 'recall';
    
    // Hide all cards
    this.gameState.cards.forEach(card => {
      card.isRevealed = false;
      card.isSelected = false;
    });
  }

  /**
   * Force transition to recall phase (for testing)
   */
  public forceRecallPhase(): void {
    this.transitionToRecallPhase();
  }

  /**
   * Calculate accuracy based on selected cards
   */
  private calculateAccuracy(selectedCards: number[]): number {
    const targetSet = new Set(this.gameState.targetCards);
    const selectedSet = new Set(selectedCards);
    
    // Calculate true positives, false positives, and false negatives
    const truePositives = [...selectedSet].filter(card => targetSet.has(card)).length;
    const falsePositives = [...selectedSet].filter(card => !targetSet.has(card)).length;
    const falseNegatives = [...targetSet].filter(card => !selectedSet.has(card)).length;
    
    // Use F1 score as accuracy metric (harmonic mean of precision and recall)
    const precision = truePositives / (truePositives + falsePositives) || 0;
    const recall = truePositives / (truePositives + falseNegatives) || 0;
    
    if (precision + recall === 0) return 0;
    
    const f1Score = 2 * (precision * recall) / (precision + recall);
    return Math.max(0, Math.min(1, f1Score)); // Clamp to [0, 1]
  }

  /**
   * Update game state with user selection
   */
  private updateGameStateWithSelection(selectedCards: number[]): void {
    const correctSelections = selectedCards.filter(card => 
      this.gameState.targetCards.includes(card)
    ).length;
    
    this.gameState.correctSelections += correctSelections;
    this.gameState.totalSelections += selectedCards.length;
    this.gameState.currentPhase = 'feedback';
  }

  /**
   * Determine quality control flag based on performance patterns
   */
  private determineQCFlag(reactionTime: number, accuracy: number, input: MemoryCardInput): QCFlag {
    // Check for suspiciously fast responses (likely random clicking)
    if (reactionTime < 200) {
      return 'invalid_timing';
    }

    // Check for suspiciously slow responses (likely distracted)
    if (reactionTime > 30000) {
      return 'invalid_timing';
    }

    // Check for selection patterns that suggest random behavior
    const selectionDuration = input.selectionEndTime.getTime() - input.selectionStartTime.getTime();
    if (selectionDuration < 100 && input.selectedCards.length > 2) {
      return 'invalid_timing'; // Too fast for deliberate selection
    }

    // Check for perfect accuracy at high difficulty (potential cheating)
    if (accuracy === 1.0 && this._configuration.difficulty_level >= 7) {
      return 'invalid_catch';
    }

    return 'valid';
  }

  /**
   * Validate memory task parameters
   */
  private validateMemoryParameters(): boolean {
    const { gridSize, cardCount, displayTime } = this._configuration.parameters;
    
    const isValid = (
      gridSize >= 2 && gridSize <= 6 &&
      cardCount >= 4 && cardCount <= (gridSize * gridSize) &&
      displayTime >= 500 && displayTime <= 5000
    );
    
    if (!isValid) {
      console.log('Memory parameters validation failed:', { gridSize, cardCount, displayTime });
    }
    
    return isValid;
  }

  /**
   * Shuffle array using Fisher-Yates algorithm
   */
  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  /**
   * Clear all active timers
   */
  private clearTimers(): void {
    if (this.displayTimer) {
      clearTimeout(this.displayTimer);
      this.displayTimer = null;
    }
  }
}