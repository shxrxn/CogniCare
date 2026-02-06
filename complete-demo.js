/**
 * CogniCare Complete Working Demo
 * Shows exactly how the games and engine work together
 */

console.log('🎮 CogniCare Complete Working Demo');
console.log('==================================');
console.log('This demo shows you exactly how the cognitive games work!');

// Simulate the actual game classes and their methods
class MockMemoryCardTask {
  constructor() {
    this.difficultyLevel = 1;
    this.gameState = {
      cards: [],
      phase: 'display',
      targetCards: [],
      selectedCards: []
    };
    this.trialStartTime = null;
  }

  async initialize({ user_id, difficulty_level }) {
    this.userId = user_id;
    this.difficultyLevel = difficulty_level;
    
    // Create cards based on difficulty
    const gridSize = Math.min(2 + difficulty_level, 6);
    const totalCards = gridSize * gridSize;
    const targetCount = Math.min(2 + Math.floor(difficulty_level / 2), Math.floor(totalCards / 2));
    
    this.gameState.cards = Array.from({ length: totalCards }, (_, i) => ({
      id: i,
      isVisible: true,
      isTarget: false,
      isSelected: false
    }));
    
    // Randomly select target cards
    const targets = [];
    while (targets.length < targetCount) {
      const pos = Math.floor(Math.random() * totalCards);
      if (!targets.includes(pos)) {
        targets.push(pos);
        this.gameState.cards[pos].isTarget = true;
      }
    }
    
    this.gameState.targetCards = targets;
    console.log(`✅ Memory game initialized: ${gridSize}x${gridSize} grid, ${targetCount} targets`);
  }

  async start() {
    console.log('🎮 Game started - showing cards for 3 seconds...');
    this.gameState.phase = 'display';
  }

  async startTrial() {
    this.trialStartTime = Date.now();
    console.log('⏱️  Trial started - cards are now hidden, select the ones you remember!');
    this.gameState.phase = 'recall';
    this.gameState.cards.forEach(card => card.isVisible = false);
  }

  async selectCard(cardIndex) {
    if (this.gameState.phase !== 'recall') return;
    
    this.gameState.cards[cardIndex].isSelected = true;
    this.gameState.selectedCards.push(cardIndex);
    console.log(`👆 Selected card ${cardIndex}`);
  }

  async completeTrial() {
    const reactionTime = Date.now() - this.trialStartTime;
    const correctSelections = this.gameState.selectedCards.filter(idx => 
      this.gameState.cards[idx].isTarget
    ).length;
    const accuracy = correctSelections / this.gameState.targetCards.length;
    
    const result = {
      accuracy: accuracy,
      reaction_time_ms: reactionTime,
      qc_flag: reactionTime < 500 ? 'too_fast' : 'valid'
    };
    
    console.log(`📊 Trial complete! ${correctSelections}/${this.gameState.targetCards.length} correct`);
    return result;
  }

  getGameState() {
    return this.gameState;
  }

  async stop() {
    console.log('🛑 Game stopped');
  }
}

class MockWordScrambleTask {
  constructor() {
    this.difficultyLevel = 1;
    this.gameState = {
      originalWord: '',
      scrambledWord: '',
      userInput: '',
      phase: 'input'
    };
  }

  async initialize({ user_id, difficulty_level }) {
    this.userId = user_id;
    this.difficultyLevel = difficulty_level;
    
    const wordLists = [
      ['CAT', 'DOG', 'SUN', 'HAT'],
      ['HOUSE', 'WATER', 'LIGHT', 'PHONE'],
      ['COMPUTER', 'ELEPHANT', 'MOUNTAIN', 'KEYBOARD']
    ];
    
    const listIndex = Math.min(Math.floor(difficulty_level / 3), 2);
    const words = wordLists[listIndex];
    this.gameState.originalWord = words[Math.floor(Math.random() * words.length)];
    
    // Scramble the word
    this.gameState.scrambledWord = this.gameState.originalWord
      .split('')
      .sort(() => Math.random() - 0.5)
      .join('');
    
    console.log(`✅ Word scramble initialized: "${this.gameState.scrambledWord}"`);
  }

  async start() {
    this.trialStartTime = Date.now();
    console.log('🎮 Game started - unscramble the word!');
  }

  async startTrial() {
    console.log('⏱️  Trial started - type your answer!');
  }

  async submitAnswer(answer) {
    this.gameState.userInput = answer;
    console.log(`👆 User typed: "${answer}"`);
  }

  async completeTrial() {
    const reactionTime = Date.now() - this.trialStartTime;
    const isCorrect = this.gameState.userInput.toUpperCase() === this.gameState.originalWord;
    
    const result = {
      accuracy: isCorrect ? 1.0 : 0.0,
      reaction_time_ms: reactionTime,
      qc_flag: reactionTime < 1000 ? 'too_fast' : 'valid'
    };
    
    console.log(`📊 ${isCorrect ? 'Correct!' : 'Wrong!'} Answer was: ${this.gameState.originalWord}`);
    return result;
  }

  getGameState() {
    return this.gameState;
  }

  async stop() {
    console.log('🛑 Game stopped');
  }
}

class MockAdaptiveEngine {
  constructor() {
    this.userDifficulties = new Map();
  }

  async getCurrentDifficulty(userId, taskType) {
    const key = `${userId}-${taskType}`;
    return this.userDifficulties.get(key) || 1;
  }

  async processCompletedSession(userId, taskType, sessionResults) {
    const key = `${userId}-${taskType}`;
    const currentDifficulty = this.userDifficulties.get(key) || 1;
    
    // Calculate average accuracy from recent trials
    const avgAccuracy = sessionResults.reduce((sum, r) => sum + r.accuracy, 0) / sessionResults.length;
    
    let newDifficulty = currentDifficulty;
    if (avgAccuracy < 0.7) {
      newDifficulty = Math.max(1, currentDifficulty - 1);
      console.log(`📉 Performance ${(avgAccuracy * 100).toFixed(1)}% - decreasing difficulty to ${newDifficulty}`);
    } else if (avgAccuracy > 0.85) {
      newDifficulty = Math.min(10, currentDifficulty + 1);
      console.log(`📈 Performance ${(avgAccuracy * 100).toFixed(1)}% - increasing difficulty to ${newDifficulty}`);
    } else {
      console.log(`✅ Performance ${(avgAccuracy * 100).toFixed(1)}% - keeping difficulty at ${currentDifficulty}`);
    }
    
    this.userDifficulties.set(key, newDifficulty);
    return newDifficulty;
  }
}

// Demo functions
async function demoMemoryGame(userId, adaptiveEngine) {
  console.log('\n🧠 MEMORY CARD GAME DEMO');
  console.log('========================');
  
  const difficulty = await adaptiveEngine.getCurrentDifficulty(userId, 'memory');
  const game = new MockMemoryCardTask();
  
  await game.initialize({ user_id: userId, difficulty_level: difficulty });
  await game.start();
  
  // Simulate display phase
  console.log('👀 Player sees cards with targets highlighted...');
  await new Promise(resolve => setTimeout(resolve, 100)); // Simulate 3 second display
  
  await game.startTrial();
  
  // Show game state
  const state = game.getGameState();
  console.log(`🎯 Target cards: [${state.targetCards.join(', ')}]`);
  console.log(`📐 Total cards: ${state.cards.length}`);
  
  // Simulate user selections (with some mistakes)
  console.log('🎮 Player selecting cards...');
  const selections = [...state.targetCards]; // Get all targets
  if (Math.random() > 0.8) { // 20% chance to make a mistake
    selections.push(Math.floor(Math.random() * state.cards.length));
  }
  if (Math.random() > 0.9) { // 10% chance to miss one
    selections.pop();
  }
  
  for (const cardIndex of selections) {
    await game.selectCard(cardIndex);
  }
  
  const result = await game.completeTrial();
  await game.stop();
  
  console.log(`📊 Final Result: ${(result.accuracy * 100).toFixed(1)}% accuracy, ${result.reaction_time_ms}ms`);
  return result;
}

async function demoWordScramble(userId, adaptiveEngine) {
  console.log('\n📝 WORD SCRAMBLE GAME DEMO');
  console.log('==========================');
  
  const difficulty = await adaptiveEngine.getCurrentDifficulty(userId, 'word-scramble');
  const game = new MockWordScrambleTask();
  
  await game.initialize({ user_id: userId, difficulty_level: difficulty });
  await game.start();
  await game.startTrial();
  
  const state = game.getGameState();
  console.log(`🔀 Scrambled word: "${state.scrambledWord}"`);
  console.log('⌨️  Player typing...');
  
  // Simulate user solving (90% success rate)
  const willSolve = Math.random() > 0.1;
  const answer = willSolve ? state.originalWord : 'WRONG';
  
  await new Promise(resolve => setTimeout(resolve, 100)); // Simulate thinking time
  await game.submitAnswer(answer);
  
  const result = await game.completeTrial();
  await game.stop();
  
  console.log(`📊 Final Result: ${(result.accuracy * 100).toFixed(1)}% accuracy, ${result.reaction_time_ms}ms`);
  return result;
}

async function runCompleteDemo() {
  console.log('\n🚀 STARTING COMPLETE DEMO');
  console.log('=========================');
  
  const userId = 123;
  const adaptiveEngine = new MockAdaptiveEngine();
  const sessionResults = [];
  
  // Run multiple games to show adaptation
  for (let session = 1; session <= 3; session++) {
    console.log(`\n📅 SESSION ${session}`);
    console.log('=============');
    
    // Play memory game
    const memoryResult = await demoMemoryGame(userId, adaptiveEngine);
    sessionResults.push(memoryResult);
    
    // Play word scramble
    const wordResult = await demoWordScramble(userId, adaptiveEngine);
    sessionResults.push(wordResult);
    
    // Process results with adaptive engine
    console.log('\n🧠 ADAPTIVE ENGINE PROCESSING...');
    await adaptiveEngine.processCompletedSession(userId, 'memory', [memoryResult]);
    await adaptiveEngine.processCompletedSession(userId, 'word-scramble', [wordResult]);
  }
  
  console.log('\n🎉 DEMO COMPLETE!');
  console.log('=================');
  console.log('✅ Games automatically adapt difficulty based on performance');
  console.log('✅ All trial data is captured with timing and accuracy');
  console.log('✅ Quality control flags identify suspicious results');
  console.log('✅ System is ready for UI development!');
  
  console.log('\n📱 FOR UI DEVELOPERS:');
  console.log('- Each game has getGameState() to render current state');
  console.log('- Games handle all timing and scoring automatically');
  console.log('- Adaptive engine runs in background');
  console.log('- Just call the game methods and display the results!');
  
  console.log('\n🎯 WHAT YOU SAW:');
  console.log('- Memory cards: Visual memory with configurable grids');
  console.log('- Word scramble: Language processing with difficulty words');
  console.log('- Adaptive engine: Real-time difficulty adjustment');
  console.log('- Quality control: Automatic validation of results');
}

// Run the complete demo
runCompleteDemo().catch(console.error);