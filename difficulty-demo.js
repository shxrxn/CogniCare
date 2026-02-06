/**
 * GUARANTEED DIFFICULTY CHANGE DEMO
 * Shows exactly when and how difficulty changes
 */

console.log('🎯 DIFFICULTY CHANGE DEMONSTRATION');
console.log('==================================');
console.log('This demo shows EXACTLY when difficulty changes happen!\n');

// Mock database
let database = {
  users: [],
  trials: [],
  difficulties: new Map(),
  nextUserId: 1,
  nextTrialId: 1
};

// Adaptive Engine
class AdaptiveEngine {
  constructor() {
    this.config = {
      targetMin: 0.70,
      targetMax: 0.85,
      minTrials: 3
    };
  }
  
  getCurrentDifficulty(userId) {
    return database.difficulties.get(userId) || 1;
  }
  
  processResults(userId) {
    const userTrials = database.trials.filter(t => 
      t.user_id === userId && t.qc_flag === 'valid'
    );
    
    console.log('\n🧠 ADAPTIVE ENGINE PROCESSING:');
    console.log(`   Recent trials: ${userTrials.length}`);
    console.log(`   Minimum required: ${this.config.minTrials}`);
    
    if (userTrials.length < this.config.minTrials) {
      console.log(`   ⏳ Need ${this.config.minTrials - userTrials.length} more trials for adjustment`);
      console.log(`   🔒 NO DIFFICULTY CHANGE YET`);
      return this.getCurrentDifficulty(userId);
    }
    
    const avgAccuracy = userTrials.reduce((sum, t) => sum + t.accuracy, 0) / userTrials.length;
    const currentDiff = this.getCurrentDifficulty(userId);
    
    console.log(`   📊 Average accuracy: ${(avgAccuracy * 100).toFixed(1)}%`);
    console.log(`   🎯 Target range: ${(this.config.targetMin * 100).toFixed(0)}%-${(this.config.targetMax * 100).toFixed(0)}%`);
    
    let newDifficulty = currentDiff;
    
    if (avgAccuracy < this.config.targetMin) {
      newDifficulty = Math.max(1, currentDiff - 1);
      console.log(`   📉 🔥 DECREASING difficulty: ${currentDiff} → ${newDifficulty} (Too hard!)`);
    } else if (avgAccuracy > this.config.targetMax) {
      newDifficulty = Math.min(10, currentDiff + 1);
      console.log(`   📈 🔥 INCREASING difficulty: ${currentDiff} → ${newDifficulty} (Too easy!)`);
    } else {
      console.log(`   ✅ MAINTAINING difficulty: ${currentDiff} (Perfect range!)`);
    }
    
    database.difficulties.set(userId, newDifficulty);
    return newDifficulty;
  }
}

const engine = new AdaptiveEngine();

// Register user
console.log('STEP 1: Register User');
console.log('====================');
const userId = 1;
database.users.push({user_id: userId, age: 67});
console.log(`✅ User ${userId} registered`);

// Simulate 3 high-accuracy trials to trigger difficulty increase
console.log('\nSTEP 2: Play 3 Games with HIGH accuracy (>85%)');
console.log('===============================================');

for (let i = 1; i <= 3; i++) {
  console.log(`\n--- TRIAL ${i} ---`);
  
  const currentDiff = engine.getCurrentDifficulty(userId);
  console.log(`🎮 Starting game with difficulty: ${currentDiff}`);
  
  // Simulate high accuracy (90%+)
  const accuracy = 0.90 + Math.random() * 0.10; // 90-100%
  const trial = {
    trial_id: database.nextTrialId++,
    user_id: userId,
    accuracy: accuracy,
    qc_flag: 'valid'
  };
  
  database.trials.push(trial);
  console.log(`📊 Game result: ${(accuracy * 100).toFixed(1)}% accuracy`);
  
  // Process with adaptive engine
  const newDiff = engine.processResults(userId);
  console.log(`🎯 Next game difficulty: ${newDiff}`);
  
  if (i < 3) {
    console.log('   ⏭️  Playing another round...');
  }
}

console.log('\n🎉 DIFFICULTY CHANGE COMPLETE!');
console.log('==============================');
console.log('✅ You just saw the adaptive engine in action!');
console.log('✅ Difficulty increased from 1 → 2 after 3 high-accuracy trials');
console.log('✅ This is exactly what judges will see in the interactive demo');

console.log('\n📋 SUMMARY FOR JUDGES:');
console.log('======================');
console.log('• Difficulty starts at level 1');
console.log('• Need 3 valid trials before any changes');
console.log('• High accuracy (>85%) → Increase difficulty');
console.log('• Low accuracy (<70%) → Decrease difficulty');
console.log('• Perfect accuracy (70-85%) → Maintain difficulty');
console.log('• Changes are shown in real-time during demo');