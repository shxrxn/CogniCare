/**
 * LIVE INTERACTIVE DEMO FOR JUDGES
 * Real-time input/output demonstration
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

console.log('🎮 COGNICARE LIVE INTERACTIVE DEMO');
console.log('==================================');
console.log('Judges can give inputs and see real-time backend responses!\n');

// Interactive Memory Game Class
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
    console.log(`\n🎯 MEMORY GAME - Difficulty ${this.difficulty}`);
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
      qc_flag: this.determineQCFlag(reactionTime, accuracy)
    };
  }
  
  determineQCFlag(reactionTime, accuracy) {
    if (reactionTime < 200) return 'invalid_timing';
    if (reactionTime > 30000) return 'invalid_timing';
    if (accuracy === 1.0 && this.difficulty >= 8) return 'invalid_catch';
    return 'valid';
  }
}
// Adaptive Engine for live demo
class LiveAdaptiveEngine {
  constructor() {
    this.config = {
      targetMin: 0.70,
      targetMax: 0.85,
      minTrials: 3
    };
  }
  
  getCurrentDifficulty(userId) {
    return liveDatabase.difficulties.get(userId) || 1;
  }
  
  processResults(userId, newResult) {
    const userTrials = liveDatabase.trials.filter(t => 
      t.user_id === userId && t.qc_flag === 'valid'
    );
    
    console.log('\n🧠 ADAPTIVE ENGINE PROCESSING:');
    console.log(`   Recent trials: ${userTrials.length}`);
    
    if (userTrials.length < this.config.minTrials) {
      console.log(`   ⏳ Need ${this.config.minTrials - userTrials.length} more trials for adjustment`);
      return this.getCurrentDifficulty(userId);
    }
    
    const avgAccuracy = userTrials.reduce((sum, t) => sum + t.accuracy, 0) / userTrials.length;
    const currentDiff = this.getCurrentDifficulty(userId);
    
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
    
    liveDatabase.difficulties.set(userId, newDifficulty);
    return newDifficulty;
  }
}

const adaptiveEngine = new LiveAdaptiveEngine();

// Interactive functions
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
    timestamp: new Date().toISOString(),
    device_metadata: {
      platform: 'demo',
      timestamp: new Date().toISOString()
    }
  };
  
  liveDatabase.trials.push(trial);
  
  console.log('\n💾 TRIAL LOGGED TO DATABASE:');
  console.log(`   Trial ID: ${trial.trial_id}`);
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
    liveDatabase.trials.slice(-3).forEach(trial => {
      console.log(`   • Trial ${trial.trial_id}: ${(trial.accuracy * 100).toFixed(1)}% accuracy, ${trial.reaction_time_ms}ms, ${trial.qc_flag}`);
    });
  }
}
// Main interactive demo loop
async function runInteractiveDemo() {
  console.log('\n🎯 INTERACTIVE COMMANDS:');
  console.log('1. register <age> <condition> - Register new user');
  console.log('2. play <userId> - Start memory game');
  console.log('3. select <cardNumbers> - Select cards (e.g., "1,3,5")');
  console.log('4. database - Show database state');
  console.log('5. help - Show commands');
  console.log('6. exit - End demo');
  
  let currentGame = null;
  let currentUserId = null;
  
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
          currentUserId = registerUser(age, condition);
          break;
          
        case 'play':
          if (args.length < 1) {
            console.log('❌ Usage: play <userId>');
            break;
          }
          const userId = parseInt(args[0]);
          const difficulty = adaptiveEngine.getCurrentDifficulty(userId);
          
          console.log(`\n🎮 STARTING GAME FOR USER ${userId}`);
          console.log(`   Current difficulty: ${difficulty}`);
          
          currentGame = new LiveMemoryGame(userId, difficulty);
          currentGame.displayCards();
          
          console.log('\n⏰ Cards shown for 3 seconds... now hidden!');
          console.log('💡 Use "select 1,3,5" to choose cards you remember');
          break;
          
        case 'select':
          if (!currentGame) {
            console.log('❌ No active game. Use "play <userId>" first');
            break;
          }
          
          if (args.length < 1) {
            console.log('❌ Usage: select <cardNumbers> (e.g., "1,3,5")');
            break;
          }
          
          const selectedCards = args[0].split(',').map(n => parseInt(n.trim()));
          console.log(`\n👆 PROCESSING CARD SELECTION: [${selectedCards.join(', ')}]`);
          
          const result = currentGame.processUserInput(selectedCards);
          
          console.log('\n📊 GAME RESULTS:');
          console.log(`   Selected: ${selectedCards.length} cards`);
          console.log(`   Correct: ${result.correct_selections}/${result.total_targets}`);
          console.log(`   Accuracy: ${(result.accuracy * 100).toFixed(1)}%`);
          console.log(`   Reaction Time: ${result.reaction_time_ms}ms`);
          console.log(`   QC Flag: ${result.qc_flag}`);
          
          // Log to database
          const trial = logTrial(currentGame.userId, result, currentGame.difficulty);
          
          // Process with adaptive engine
          const newDifficulty = adaptiveEngine.processResults(currentGame.userId, result);
          
          console.log(`\n🎯 NEXT GAME DIFFICULTY: ${newDifficulty}`);
          currentGame = null;
          break;
          
        case 'database':
          showDatabaseState();
          break;
          
        case 'help':
          console.log('\n🎯 AVAILABLE COMMANDS:');
          console.log('• register 67 mild_cognitive_impairment');
          console.log('• play 1');
          console.log('• select 0,2,4');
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

// Start the interactive demo
console.log('\n🚀 STARTING LIVE INTERACTIVE DEMO...');
console.log('Judges can now give inputs and see real-time responses!');
runInteractiveDemo();