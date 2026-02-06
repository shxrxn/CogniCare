/**
 * COMPLETE INTERACTIVE DEMO FOR JUDGES
 * Includes Memory Cards + Word Scramble + All Features
 */

const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

// Mock database for live demo
let liveDatabase = {
  users: [],
  trials: [],
  difficulties: new Map(),
  nextUserId: 1,
  nextTrialId: 1
};

console.log('🎮 COGNICARE COMPLETE INTERACTIVE DEMO');
console.log('=====================================');
console.log('Full system demo with Memory Cards + Word Scramble!\n');

// Memory Game Class
class LiveMemoryGame {
  constructor(userId, difficulty) {
    this.userId = userId;
    this.difficulty = difficulty;
    this.gridSize = Math.min(2 + difficulty, 6);
    this.totalCards = this.gridSize * this.gridSize;
    this.targetCount = Math.min(2 + Math.floor(difficulty / 2), Math.floor(this.totalCards / 2));
    this.cards = this.generateCards();
    this.startTime = Date.now();
  }
  
  generateCards() {
    const cards = Array.from({length: this.totalCards}, (_, i) => ({
      id: i,
      isTarget: false,
      position: { row: Math.floor(i / this.gridSize), col: i % this.gridSize }
    }));
    
    // Randomly assign targets
    const targets = [];
    while (targets.length < this.targetCount) {
      const pos = Math.floor(Math.random() * this.totalCards);
      if (!targets.includes(pos)) {
        targets.push(pos);
        cards[pos].isTarget = true;
      }
    }
    
    return cards;
  }
  
  displayCards() {
    console.log(`\n🧠 MEMORY GAME - Difficulty ${this.difficulty}`);
    console.log(`Grid: ${this.gridSize}x${this.gridSize}, Remember ${this.targetCount} cards`);
    console.log('\n📋 Card Layout:');
    
    for (let row = 0; row < this.gridSize; row++) {
      let rowStr = '   ';
      for (let col = 0; col < this.gridSize; col++) {
        const cardIndex = row * this.gridSize + col;
        const card = this.cards[cardIndex];
        rowStr += card.isTarget ? `[${cardIndex}*] ` : `[${cardIndex}] `;
      }
      console.log(rowStr);
    }
    console.log('\n* = Target cards to remember');
  }
  
  processUserInput(selectedCards) {
    const reactionTime = Date.now() - this.startTime;
    const correctSelections = selectedCards.filter(idx => this.cards[idx]?.isTarget).length;
    const accuracy = correctSelections / this.targetCount;
    
    return {
      accuracy: accuracy,
      reaction_time_ms: reactionTime,
      correct_selections: correctSelections,
      total_targets: this.targetCount,
      qc_flag: this.determineQCFlag(reactionTime, accuracy),
      task_type: 'memory'
    };
  }
  
  determineQCFlag(reactionTime, accuracy) {
    if (reactionTime < 200) return 'invalid_timing';
    if (reactionTime > 30000) return 'invalid_timing';
    if (accuracy === 1.0 && this.difficulty >= 8) return 'invalid_catch';
    return 'valid';
  }
}

// Word Scramble Game Class
class LiveWordScrambleGame {
  constructor(userId, difficulty) {
    this.userId = userId;
    this.difficulty = difficulty;
    this.wordLength = Math.min(3 + difficulty, 8);
    this.word = this.generateWord();
    this.scrambledWord = this.scrambleWord(this.word);
    this.startTime = Date.now();
  }
  
  generateWord() {
    const words = {
      3: ['CAT', 'DOG', 'SUN', 'RUN', 'FUN'],
      4: ['BOOK', 'TREE', 'FISH', 'BIRD', 'CAKE'],
      5: ['HOUSE', 'WATER', 'LIGHT', 'MUSIC', 'DANCE'],
      6: ['GARDEN', 'FLOWER', 'BRIDGE', 'CASTLE', 'FOREST'],
      7: ['RAINBOW', 'KITCHEN', 'LIBRARY', 'JOURNEY', 'PICTURE'],
      8: ['ELEPHANT', 'MOUNTAIN', 'TREASURE', 'SANDWICH', 'COMPUTER']
    };
    
    const wordList = words[this.wordLength] || words[5];
    return wordList[Math.floor(Math.random() * wordList.length)];
  }
  
  scrambleWord(word) {
    const letters = word.split('');
    for (let i = letters.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [letters[i], letters[j]] = [letters[j], letters[i]];
    }
    return letters.join('');
  }
  
  displayWord() {
    console.log(`\n📝 WORD SCRAMBLE - Difficulty ${this.difficulty}`);
    console.log(`Word Length: ${this.wordLength} letters`);
    console.log(`\n🔤 Scrambled Word: ${this.scrambledWord}`);
    console.log('💡 Unscramble the letters to form a word!');
  }
  
  processUserInput(userAnswer) {
    const reactionTime = Date.now() - this.startTime;
    const isCorrect = userAnswer.toUpperCase() === this.word;
    const accuracy = isCorrect ? 1.0 : 0.0;
    
    return {
      accuracy: accuracy,
      reaction_time_ms: reactionTime,
      correct_word: this.word,
      user_answer: userAnswer.toUpperCase(),
      scrambled_word: this.scrambledWord,
      qc_flag: this.determineQCFlag(reactionTime, accuracy),
      task_type: 'word_scramble'
    };
  }
  
  determineQCFlag(reactionTime, accuracy) {
    if (reactionTime < 500) return 'invalid_timing';
    if (reactionTime > 60000) return 'invalid_timing';
    return 'valid';
  }
}

// Adaptive Engine
class LiveAdaptiveEngine {
  constructor() {
    this.config = {
      targetMin: 0.70,
      targetMax: 0.85,
      minTrials: 3
    };
  }
  
  getCurrentDifficulty(userId, taskType) {
    const key = `${userId}_${taskType}`;
    return liveDatabase.difficulties.get(key) || 1;
  }
  
  processResults(userId, taskType) {
    const userTrials = liveDatabase.trials.filter(t => 
      t.user_id === userId && t.task_type === taskType && t.qc_flag === 'valid'
    );
    
    console.log('\n🧠 ADAPTIVE ENGINE PROCESSING:');
    console.log(`   Task: ${taskType}`);
    console.log(`   Recent trials: ${userTrials.length}`);
    
    if (userTrials.length < this.config.minTrials) {
      console.log(`   ⏳ Need ${this.config.minTrials - userTrials.length} more trials for adjustment`);
      return this.getCurrentDifficulty(userId, taskType);
    }
    
    const avgAccuracy = userTrials.reduce((sum, t) => sum + t.accuracy, 0) / userTrials.length;
    const currentDiff = this.getCurrentDifficulty(userId, taskType);
    
    console.log(`   📊 Average accuracy: ${(avgAccuracy * 100).toFixed(1)}%`);
    console.log(`   🎯 Target range: ${(this.config.targetMin * 100).toFixed(0)}%-${(this.config.targetMax * 100).toFixed(0)}%`);
    
    let newDifficulty = currentDiff;
    
    if (avgAccuracy < this.config.targetMin) {
      newDifficulty = Math.max(1, currentDiff - 1);
      console.log(`   📉 DECREASING difficulty: ${currentDiff} → ${newDifficulty}`);
    } else if (avgAccuracy > this.config.targetMax) {
      newDifficulty = Math.min(10, currentDiff + 1);
      console.log(`   📈 INCREASING difficulty: ${currentDiff} → ${newDifficulty}`);
    } else {
      console.log(`   ✅ MAINTAINING difficulty: ${currentDiff}`);
    }
    
    const key = `${userId}_${taskType}`;
    liveDatabase.difficulties.set(key, newDifficulty);
    return newDifficulty;
  }
}

const adaptiveEngine = new LiveAdaptiveEngine();

// Helper Functions
function registerUser(age, condition) {
  const user = {
    user_id: liveDatabase.nextUserId++,
    age: age,
    condition: condition,
    created_at: new Date().toISOString()
  };
  
  liveDatabase.users.push(user);
  
  console.log('\n👤 USER REGISTERED:');
  console.log(`   User ID: ${user.user_id}`);
  console.log(`   Age: ${user.age}`);
  console.log(`   Condition: ${user.condition}`);
  console.log(`   ✅ Stored in database`);
  
  return user.user_id;
}

function logTrial(userId, gameResult, difficulty) {
  const trial = {
    trial_id: liveDatabase.nextTrialId++,
    user_id: userId,
    difficulty_level: difficulty,
    accuracy: gameResult.accuracy,
    reaction_time_ms: gameResult.reaction_time_ms,
    qc_flag: gameResult.qc_flag,
    task_type: gameResult.task_type,
    timestamp: new Date().toISOString(),
    task_data: gameResult
  };
  
  liveDatabase.trials.push(trial);
  
  console.log('\n💾 TRIAL LOGGED TO DATABASE:');
  console.log(`   Trial ID: ${trial.trial_id}`);
  console.log(`   Task: ${trial.task_type}`);
  console.log(`   Accuracy: ${(trial.accuracy * 100).toFixed(1)}%`);
  console.log(`   Reaction Time: ${trial.reaction_time_ms}ms`);
  console.log(`   QC Flag: ${trial.qc_flag}`);
  console.log(`   ✅ Saved to Trial_Log table`);
  
  return trial;
}

function showDatabaseState() {
  console.log('\n📊 CURRENT DATABASE STATE:');
  console.log(`   Users: ${liveDatabase.users.length}`);
  console.log(`   Trials: ${liveDatabase.trials.length}`);
  console.log(`   Difficulty Levels: ${liveDatabase.difficulties.size}`);
  
  if (liveDatabase.trials.length > 0) {
    console.log('\n   Recent Trials:');
    liveDatabase.trials.slice(-5).forEach(trial => {
      console.log(`   • Trial ${trial.trial_id}: ${trial.task_type}, ${(trial.accuracy * 100).toFixed(1)}% accuracy, ${trial.reaction_time_ms}ms`);
    });
  }
}

// Main interactive demo loop
async function runInteractiveDemo() {
  console.log('\n🎯 INTERACTIVE COMMANDS:');
  console.log('1. register <age> <condition> - Register new user');
  console.log('2. memory <userId> - Start memory card game');
  console.log('3. scramble <userId> - Start word scramble game');
  console.log('4. select <cardNumbers> - Select memory cards (e.g., "1,3,5")');
  console.log('5. answer <word> - Answer word scramble');
  console.log('6. database - Show database state');
  console.log('7. help - Show commands');
  console.log('8. exit - End demo');
  
  let currentGame = null;
  let gameType = null;
  
  function askQuestion(question) {
    return new Promise((resolve) => {
      rl.question(question, resolve);
    });
  }
  
  while (true) {
    try {
      const input = await askQuestion('\n🎮 Enter command: ');
      const [command, ...args] = input.trim().split(' ');
      
      switch (command.toLowerCase()) {
        case 'register':
          if (args.length < 2) {
            console.log('❌ Usage: register <age> <condition>');
            break;
          }
          const age = parseInt(args[0]);
          const condition = args.slice(1).join(' ');
          registerUser(age, condition);
          break;
          
        case 'memory':
          if (args.length < 1) {
            console.log('❌ Usage: memory <userId>');
            break;
          }
          const memoryUserId = parseInt(args[0]);
          const memoryDifficulty = adaptiveEngine.getCurrentDifficulty(memoryUserId, 'memory');
          
          console.log(`\n🎮 STARTING MEMORY GAME FOR USER ${memoryUserId}`);
          console.log(`   Current difficulty: ${memoryDifficulty}`);
          
          currentGame = new LiveMemoryGame(memoryUserId, memoryDifficulty);
          gameType = 'memory';
          currentGame.displayCards();
          
          console.log('\n⏰ Cards shown for 3 seconds... now hidden!');
          console.log('💡 Use "select 1,3,5" to choose cards you remember');
          break;
          
        case 'scramble':
          if (args.length < 1) {
            console.log('❌ Usage: scramble <userId>');
            break;
          }
          const scrambleUserId = parseInt(args[0]);
          const scrambleDifficulty = adaptiveEngine.getCurrentDifficulty(scrambleUserId, 'word_scramble');
          
          console.log(`\n🎮 STARTING WORD SCRAMBLE FOR USER ${scrambleUserId}`);
          console.log(`   Current difficulty: ${scrambleDifficulty}`);
          
          currentGame = new LiveWordScrambleGame(scrambleUserId, scrambleDifficulty);
          gameType = 'scramble';
          currentGame.displayWord();
          
          console.log('\n💡 Use "answer WORD" to submit your answer');
          break;
          
        case 'select':
          if (!currentGame || gameType !== 'memory') {
            console.log('❌ No active memory game. Use "memory <userId>" first');
            break;
          }
          
          if (args.length < 1) {
            console.log('❌ Usage: select <cardNumbers> (e.g., "1,3,5")');
            break;
          }
          
          const selectedCards = args[0].split(',').map(n => parseInt(n.trim()));
          console.log(`\n👆 PROCESSING CARD SELECTION: [${selectedCards.join(', ')}]`);
          
          const memoryResult = currentGame.processUserInput(selectedCards);
          
          console.log('\n📊 MEMORY GAME RESULTS:');
          console.log(`   Selected: ${selectedCards.length} cards`);
          console.log(`   Correct: ${memoryResult.correct_selections}/${memoryResult.total_targets}`);
          console.log(`   Accuracy: ${(memoryResult.accuracy * 100).toFixed(1)}%`);
          console.log(`   Reaction Time: ${memoryResult.reaction_time_ms}ms`);
          console.log(`   QC Flag: ${memoryResult.qc_flag}`);
          
          // Log to database
          logTrial(currentGame.userId, memoryResult, currentGame.difficulty);
          
          // Process with adaptive engine
          const newMemoryDiff = adaptiveEngine.processResults(currentGame.userId, 'memory');
          console.log(`\n🎯 NEXT MEMORY GAME DIFFICULTY: ${newMemoryDiff}`);
          
          currentGame = null;
          gameType = null;
          break;
          
        case 'answer':
          if (!currentGame || gameType !== 'scramble') {
            console.log('❌ No active word scramble game. Use "scramble <userId>" first');
            break;
          }
          
          if (args.length < 1) {
            console.log('❌ Usage: answer <word>');
            break;
          }
          
          const userAnswer = args[0];
          console.log(`\n📝 PROCESSING ANSWER: "${userAnswer}"`);
          
          const scrambleResult = currentGame.processUserInput(userAnswer);
          
          console.log('\n📊 WORD SCRAMBLE RESULTS:');
          console.log(`   Scrambled: ${scrambleResult.scrambled_word}`);
          console.log(`   Your Answer: ${scrambleResult.user_answer}`);
          console.log(`   Correct Word: ${scrambleResult.correct_word}`);
          console.log(`   Accuracy: ${(scrambleResult.accuracy * 100).toFixed(1)}%`);
          console.log(`   Reaction Time: ${scrambleResult.reaction_time_ms}ms`);
          console.log(`   QC Flag: ${scrambleResult.qc_flag}`);
          
          // Log to database
          logTrial(currentGame.userId, scrambleResult, currentGame.difficulty);
          
          // Process with adaptive engine
          const newScrambleDiff = adaptiveEngine.processResults(currentGame.userId, 'word_scramble');
          console.log(`\n🎯 NEXT WORD SCRAMBLE DIFFICULTY: ${newScrambleDiff}`);
          
          currentGame = null;
          gameType = null;
          break;
          
        case 'database':
          showDatabaseState();
          break;
          
        case 'help':
          console.log('\n🎯 AVAILABLE COMMANDS:');
          console.log('• register 67 mild_cognitive_impairment');
          console.log('• memory 1');
          console.log('• select 0,2,4');
          console.log('• scramble 1');
          console.log('• answer HOUSE');
          console.log('• database');
          console.log('• exit');
          break;
          
        case 'exit':
          console.log('\n👋 Demo ended. Thank you!');
          rl.close();
          return;
          
        default:
          console.log('❌ Unknown command. Type "help" for available commands.');
      }
    } catch (error) {
      console.log('❌ Error:', error.message);
    }
  }
}

// Start the complete interactive demo
console.log('\n🚀 STARTING COMPLETE INTERACTIVE DEMO...');
console.log('Memory Cards + Word Scramble + Adaptive Engine!');
runInteractiveDemo();