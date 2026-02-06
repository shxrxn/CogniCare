/**
 * Word Scramble Game Micro-task Implementation
 * Dyslexia assessment through letter rearrangement and word sequencing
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
 * Word scramble game input interface
 */
export interface WordScrambleInput {
  rearrangedLetters: string[]; // Letters arranged by user to form word
  wordSequence: string[]; // Final sequence of solved words
  letterArrangementTime: Date; // When user finished arranging letters
  sequenceCompletionTime: Date; // When user finished word sequence
  startTime: Date; // When trial started
}

/**
 * Word scramble game state
 */
export interface WordScrambleState {
  currentPhase: 'letter_arrangement' | 'word_sequencing' | 'feedback';
  targetWords: string[]; // Words that should be formed and sequenced
  scrambledLetters: string[][]; // Scrambled letters for each word
  solvedWords: string[]; // Words successfully formed by user
  currentWordIndex: number; // Which word is currently being worked on
  trialNumber: number;
  correctArrangements: number;
  totalAttempts: number;
  timePerWord: number[]; // Time taken for each word arrangement
}

/**
 * Individual word data
 */
export interface WordData {
  original: string;
  scrambled: string[];
  difficulty: number; // 1-10 based on word complexity
  category: 'common' | 'phonetic' | 'irregular'; // Word type for dyslexia assessment
}

/**
 * Word scramble game micro-task implementation for dyslexia assessment
 */
export class WordScrambleTask extends BaseTask {
  private gameState: WordScrambleState;
  private wordDatabase: WordData[];
  private phaseTimer: NodeJS.Timeout | null = null;

  constructor() {
    super('sequence'); // Using 'sequence' task type for word scramble
    this.gameState = this.createInitialGameState();
    this.wordDatabase = this.initializeWordDatabase();
  }

  /**
   * Get default configuration for word scramble task
   */
  protected getDefaultConfiguration(): TaskConfiguration {
    return {
      difficulty_level: 1 as DifficultyLevel,
      duration_ms: 90000, // 90 seconds for dyslexia assessment
      parameters: {
        wordCount: 3, // Number of words to scramble and sequence
        maxWordLength: 5, // Maximum letters per word
        timeLimit: 30000, // Time limit per word (30 seconds)
        includePhonetic: true, // Include phonetically challenging words
        includeIrregular: false // Include irregular spelling words (higher difficulty)
      }
    };
  }

  /**
   * Initialize the task with user parameters
   */
  public async initialize(params: TaskInitParams): Promise<void> {
    try {
      if (this._state !== TaskState.UNINITIALIZED) {
        throw new Error(`Cannot initialize task in state: ${this._state}`);
      }

      // Get configuration from TaskFactory if available
      let factoryConfig: TaskConfiguration;
      try {
        factoryConfig = taskFactory.getDefaultConfiguration('sequence', params.difficulty_level);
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
   * Validate word scramble input
   */
  protected validateTaskInput(input: any): boolean {
    if (!input || typeof input !== 'object') {
      return false;
    }

    const scrambleInput = input as WordScrambleInput;
    
    // Validate required fields
    if (!Array.isArray(scrambleInput.rearrangedLetters) || 
        !Array.isArray(scrambleInput.wordSequence)) {
      return false;
    }

    // Validate timestamps
    if (!(scrambleInput.startTime instanceof Date) ||
        !(scrambleInput.letterArrangementTime instanceof Date) ||
        !(scrambleInput.sequenceCompletionTime instanceof Date)) {
      return false;
    }

    // Validate timing sequence
    if (scrambleInput.letterArrangementTime <= scrambleInput.startTime ||
        scrambleInput.sequenceCompletionTime <= scrambleInput.letterArrangementTime) {
      return false;
    }

    return true;
  }

  /**
   * Calculate trial result from user input
   */
  protected calculateTrialResult(input: any, startTime: Date): TrialResult {
    const scrambleInput = input as WordScrambleInput;
    
    // Calculate total reaction time (time to complete entire trial)
    const totalReactionTime = scrambleInput.sequenceCompletionTime.getTime() - startTime.getTime();
    
    // Calculate accuracy based on correct word formation and sequencing
    const accuracy = this.calculateAccuracy(scrambleInput);
    
    // Update game state
    this.updateGameStateWithResults(scrambleInput);
    
    // Determine QC flag based on timing and accuracy patterns
    const qcFlag = this.determineQCFlag(totalReactionTime, accuracy, scrambleInput);

    return {
      reaction_time_ms: totalReactionTime,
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
        wordCount: this._configuration.parameters.wordCount,
        targetWords: [...this.gameState.targetWords],
        solvedWords: [...this.gameState.solvedWords],
        wordSequence: [...scrambleInput.wordSequence],
        letterArrangementTime: scrambleInput.letterArrangementTime.getTime() - startTime.getTime(),
        sequenceCompletionTime: totalReactionTime,
        trialNumber: this.gameState.trialNumber,
        timePerWord: [...this.gameState.timePerWord],
        difficultyLevel: this._configuration.difficulty_level
      }
    };
  }

  /**
   * Perform word scramble task specific validation
   */
  protected async performTaskSpecificValidation(): Promise<QCFlag> {
    try {
      // Validate configuration parameters
      if (!this.validateWordScrambleParameters()) {
        return 'invalid_timing';
      }

      return 'valid';
    } catch (error) {
      console.error('Word scramble task validation error:', error);
      return 'invalid_audio'; // Generic validation failure
    }
  }

  /**
   * Start a new word scramble trial
   */
  public async startTrial(): Promise<void> {
    if (this._state !== TaskState.RUNNING) {
      throw new Error('Task must be running to start trial');
    }

    // Generate new word set based on difficulty
    this.generateWordSet();
    
    // Start letter arrangement phase
    this.gameState.currentPhase = 'letter_arrangement';
    this.gameState.trialNumber++;
    this.gameState.currentWordIndex = 0;
    
    // Set timer for phase duration
    this.phaseTimer = setTimeout(() => {
      this.transitionToSequencingPhase();
    }, this._configuration.parameters.timeLimit);
  }

  /**
   * Get current game state for UI rendering
   */
  public getGameState(): WordScrambleState {
    return {
      ...this.gameState,
      targetWords: [...this.gameState.targetWords],
      scrambledLetters: this.gameState.scrambledLetters.map(letters => [...letters]),
      solvedWords: [...this.gameState.solvedWords],
      timePerWord: [...this.gameState.timePerWord]
    };
  }

  /**
   * Handle letter arrangement by user
   */
  public async arrangeLetters(wordIndex: number, arrangedLetters: string[]): Promise<boolean> {
    if (this.gameState.currentPhase !== 'letter_arrangement') {
      throw new Error('Letters can only be arranged during letter arrangement phase');
    }

    if (wordIndex < 0 || wordIndex >= this.gameState.targetWords.length) {
      throw new Error('Invalid word index');
    }

    const targetWord = this.gameState.targetWords[wordIndex];
    const arrangedWord = arrangedLetters.join('').toLowerCase();
    const isCorrect = arrangedWord === targetWord.toLowerCase();

    if (isCorrect) {
      this.gameState.solvedWords[wordIndex] = targetWord;
      this.gameState.correctArrangements++;
      
      // Record time for this word
      const currentTime = Date.now();
      this.gameState.timePerWord[wordIndex] = currentTime - (this._session?.start_time?.getTime() || currentTime);
    }

    this.gameState.totalAttempts++;
    return isCorrect;
  }

  /**
   * Handle word sequence arrangement
   */
  public async arrangeWordSequence(sequence: string[]): Promise<boolean> {
    if (this.gameState.currentPhase !== 'word_sequencing') {
      throw new Error('Word sequence can only be arranged during sequencing phase');
    }

    // For dyslexia assessment, we can have different correct sequences
    // For now, we'll accept the original target order
    const isCorrectSequence = this.validateWordSequence(sequence);
    
    if (isCorrectSequence) {
      this.gameState.currentPhase = 'feedback';
    }

    return isCorrectSequence;
  }

  /**
   * Complete current trial and process results
   */
  public async completeTrial(): Promise<TrialResult> {
    if (this.gameState.currentPhase !== 'feedback') {
      throw new Error('Trial can only be completed during feedback phase');
    }

    const now = new Date();
    const startTime = this._session?.start_time || now;
    
    const input: WordScrambleInput = {
      rearrangedLetters: this.gameState.solvedWords,
      wordSequence: this.gameState.solvedWords,
      letterArrangementTime: new Date(startTime.getTime() + (this.gameState.timePerWord.reduce((a, b) => a + b, 0) / this.gameState.timePerWord.length)),
      sequenceCompletionTime: now,
      startTime: startTime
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
  private createInitialGameState(): WordScrambleState {
    return {
      currentPhase: 'letter_arrangement',
      targetWords: [],
      scrambledLetters: [],
      solvedWords: [],
      currentWordIndex: 0,
      trialNumber: 0,
      correctArrangements: 0,
      totalAttempts: 0,
      timePerWord: []
    };
  }

  /**
   * Initialize word database for different difficulty levels
   */
  private initializeWordDatabase(): WordData[] {
    return [
      // Difficulty 1-3: Common short words
      { original: 'cat', scrambled: ['t', 'a', 'c'], difficulty: 1, category: 'common' },
      { original: 'dog', scrambled: ['g', 'o', 'd'], difficulty: 1, category: 'common' },
      { original: 'sun', scrambled: ['n', 's', 'u'], difficulty: 1, category: 'common' },
      { original: 'book', scrambled: ['o', 'k', 'b', 'o'], difficulty: 2, category: 'common' },
      { original: 'tree', scrambled: ['e', 'r', 't', 'e'], difficulty: 2, category: 'common' },
      { original: 'house', scrambled: ['s', 'e', 'h', 'o', 'u'], difficulty: 3, category: 'common' },
      
      // Difficulty 4-6: Phonetically challenging words
      { original: 'phone', scrambled: ['n', 'e', 'p', 'h', 'o'], difficulty: 4, category: 'phonetic' },
      { original: 'light', scrambled: ['h', 't', 'l', 'i', 'g'], difficulty: 4, category: 'phonetic' },
      { original: 'night', scrambled: ['g', 'h', 'n', 'i', 't'], difficulty: 5, category: 'phonetic' },
      { original: 'laugh', scrambled: ['u', 'g', 'l', 'a', 'h'], difficulty: 5, category: 'phonetic' },
      { original: 'enough', scrambled: ['n', 'o', 'u', 'g', 'h', 'e'], difficulty: 6, category: 'phonetic' },
      
      // Difficulty 7-10: Irregular spelling words
      { original: 'through', scrambled: ['h', 'r', 'o', 'u', 'g', 't', 'h'], difficulty: 7, category: 'irregular' },
      { original: 'thought', scrambled: ['h', 'o', 'u', 'g', 't', 't', 'h'], difficulty: 8, category: 'irregular' },
      { original: 'beautiful', scrambled: ['e', 'a', 'u', 't', 'i', 'f', 'u', 'l', 'b'], difficulty: 9, category: 'irregular' },
      { original: 'necessary', scrambled: ['e', 'c', 'e', 's', 's', 'a', 'r', 'y', 'n'], difficulty: 10, category: 'irregular' }
    ];
  }

  /**
   * Generate word set based on current difficulty level
   */
  private generateWordSet(): void {
    const { wordCount, maxWordLength, includePhonetic, includeIrregular } = this._configuration.parameters;
    const difficultyLevel = this._configuration.difficulty_level;
    
    // Filter words based on difficulty and configuration
    let availableWords = this.wordDatabase.filter(word => {
      if (word.original.length > maxWordLength) return false;
      if (word.difficulty > difficultyLevel + 2) return false; // Allow some variation
      if (word.category === 'phonetic' && !includePhonetic) return false;
      if (word.category === 'irregular' && !includeIrregular) return false;
      return true;
    });

    // If not enough words available, include easier words
    if (availableWords.length < wordCount) {
      availableWords = this.wordDatabase.filter(word => 
        word.original.length <= maxWordLength && word.difficulty <= difficultyLevel + 3
      );
    }

    // Randomly select words
    const selectedWords = this.shuffleArray(availableWords).slice(0, wordCount);
    
    this.gameState.targetWords = selectedWords.map(word => word.original);
    this.gameState.scrambledLetters = selectedWords.map(word => this.shuffleArray([...word.scrambled]));
    this.gameState.solvedWords = new Array(wordCount).fill('');
    this.gameState.timePerWord = new Array(wordCount).fill(0);
  }

  /**
   * Transition from letter arrangement to word sequencing phase
   */
  private transitionToSequencingPhase(): void {
    this.gameState.currentPhase = 'word_sequencing';
    
    // Set timer for sequencing phase
    this.phaseTimer = setTimeout(() => {
      this.gameState.currentPhase = 'feedback';
    }, this._configuration.parameters.timeLimit);
  }

  /**
   * Calculate accuracy based on word formation and sequencing
   */
  private calculateAccuracy(input: WordScrambleInput): number {
    const totalWords = this.gameState.targetWords.length;
    let correctWords = 0;
    let sequenceScore = 0;

    // Score word formation accuracy
    for (let i = 0; i < totalWords; i++) {
      if (this.gameState.solvedWords[i] === this.gameState.targetWords[i]) {
        correctWords++;
      }
    }

    // Score sequence accuracy (for dyslexia assessment, sequence matters)
    if (this.validateWordSequence(input.wordSequence)) {
      sequenceScore = 0.3; // 30% of score for correct sequencing
    }

    // Combine word formation (70%) and sequencing (30%) scores
    const wordFormationScore = (correctWords / totalWords) * 0.7;
    const totalScore = wordFormationScore + sequenceScore;

    return Math.max(0, Math.min(1, totalScore)); // Clamp to [0, 1]
  }

  /**
   * Validate word sequence for dyslexia assessment
   */
  private validateWordSequence(sequence: string[]): boolean {
    // For dyslexia assessment, we can accept multiple valid sequences
    // For now, accept the original target order or alphabetical order
    const targetSequence = [...this.gameState.targetWords].sort();
    const userSequence = [...sequence].sort();
    
    return JSON.stringify(targetSequence) === JSON.stringify(userSequence);
  }

  /**
   * Update game state with trial results
   */
  private updateGameStateWithResults(_input: WordScrambleInput): void {
    // Update final statistics
    this.gameState.currentPhase = 'feedback';
    
    // Calculate final metrics
    const totalCorrect = this.gameState.solvedWords.filter(word => 
      this.gameState.targetWords.includes(word)
    ).length;
    
    this.gameState.correctArrangements = totalCorrect;
  }

  /**
   * Determine quality control flag based on performance patterns
   */
  private determineQCFlag(totalTime: number, accuracy: number, _input: WordScrambleInput): QCFlag {
    // Check for suspiciously fast completion (likely random)
    const minExpectedTime = this.gameState.targetWords.length * 2000; // 2 seconds per word minimum
    if (totalTime < minExpectedTime) {
      return 'invalid_timing';
    }

    // Check for suspiciously slow completion (likely distracted)
    const maxExpectedTime = this._configuration.duration_ms;
    if (totalTime > maxExpectedTime) {
      return 'invalid_timing';
    }

    // Check for impossible accuracy at low difficulty (potential cheating)
    if (accuracy === 1.0 && this._configuration.difficulty_level <= 2 && totalTime < minExpectedTime * 1.5) {
      return 'invalid_catch';
    }

    return 'valid';
  }

  /**
   * Validate word scramble task parameters
   */
  private validateWordScrambleParameters(): boolean {
    const { wordCount, maxWordLength, timeLimit } = this._configuration.parameters;
    
    const isValid = (
      wordCount >= 2 && wordCount <= 8 &&
      maxWordLength >= 3 && maxWordLength <= 12 &&
      timeLimit >= 5000 && timeLimit <= 60000
    );
    
    if (!isValid) {
      console.log('Word scramble parameters validation failed:', { wordCount, maxWordLength, timeLimit });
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
    if (this.phaseTimer) {
      clearTimeout(this.phaseTimer);
      this.phaseTimer = null;
    }
  }
}