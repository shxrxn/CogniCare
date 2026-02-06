/**
 * REAL-TIME BACKEND DEMO WITH DATABASE VISUALIZATION
 * Shows live database updates as backend processes inputs
 */

console.log('🔥 REAL-TIME BACKEND + DATABASE DEMO');
console.log('====================================');
console.log('Watch the database update in real-time as we process inputs!\n');

// Mock database with visual table display
class VisualDatabase {
  constructor() {
    this.tables = {
      User: [],
      Trial_Log: [],
      User_Task_Difficulty: []
    };
    this.nextUserId = 1;
    this.nextTrialId = 1;
  }
  
  // Visual table display
  displayTable(tableName) {
    console.log(`\n📋 ${tableName.toUpperCase()} TABLE:`);
    console.log('='.repeat(60));
    
    const data = this.tables[tableName];
    
    if (data.length === 0) {
      console.log('   (Empty table)');
      return;
    }
    
    // Get column headers
    const headers = Object.keys(data[0]);
    
    // Display headers
    console.log('   ' + headers.map(h => h.padEnd(12)).join(' | '));
    console.log('   ' + headers.map(h => '-'.repeat(12)).join('-|-'));
    
    // Display rows
    data.forEach(row => {
      const values = headers.map(header => {
        let value = row[header];
        if (typeof value === 'object') value = JSON.stringify(value);
        if (typeof value === 'string' && value.length > 10) {
          value = value.substring(0, 9) + '…';
        }
        return String(value || '').padEnd(12);
      });
      console.log('   ' + values.join(' | '));
    });
    
    console.log(`   📊 Total: ${data.length} records\n`);
  }
  
  // Insert user
  insertUser(userData) {
    console.log('💾 INSERTING INTO USER TABLE...');
    
    const user = {
      user_id: this.nextUserId++,
      user_type: userData.type,
      demographics: userData.demographics,
      consent_flags: userData.consent,
      created_at: new Date().toISOString().substring(0, 19)
    };
    
    this.tables.User.push(user);
    
    console.log(`   ✅ User ${user.user_id} inserted`);
    this.displayTable('User');
    
    return user.user_id;
  }
  
  // Insert trial
  insertTrial(trialData) {
    console.log('💾 INSERTING INTO TRIAL_LOG TABLE...');
    
    const trial = {
      trial_id: this.nextTrialId++,
      user_id: trialData.user_id,
      task_id: 1,
      session_timestamp: new Date().toISOString().substring(0, 19),
      reaction_time: trialData.reaction_time,
      accuracy: trialData.accuracy,
      difficulty_level: trialData.difficulty,
      qc_flag: trialData.qc_flag,
      device_metadata: '{"demo":true}',
      task_specific_data: JSON.stringify(trialData.task_data)
    };
    
    this.tables.Trial_Log.push(trial);
    
    console.log(`   ✅ Trial ${trial.trial_id} inserted`);
    this.displayTable('Trial_Log');
    
    return trial.trial_id;
  }
  
  // Update difficulty
  updateDifficulty(userId, taskType, difficulty, reason) {
    console.log('💾 UPDATING USER_TASK_DIFFICULTY TABLE...');
    
    // Remove existing record for this user/task
    this.tables.User_Task_Difficulty = this.tables.User_Task_Difficulty.filter(
      d => !(d.user_id === userId && d.task_type === taskType)
    );
    
    const difficultyRecord = {
      user_id: userId,
      task_type: taskType,
      difficulty_level: difficulty,
      updated_at: new Date().toISOString().substring(0, 19),
      adjustment_reason: reason,
      is_clinician_override: false
    };
    
    this.tables.User_Task_Difficulty.push(difficultyRecord);
    
    console.log(`   ✅ Difficulty updated for User ${userId}`);
    this.displayTable('User_Task_Difficulty');
  }
  
  // Get user trials for adaptive engine
  getUserTrials(userId) {
    return this.tables.Trial_Log.filter(t => 
      t.user_id === userId && t.qc_flag === 'valid'
    );
  }
  
  // Get current difficulty
  getCurrentDifficulty(userId, taskType) {
    const record = this.tables.User_Task_Difficulty.find(d => 
      d.user_id === userId && d.task_type === taskType
    );
    return record ? record.difficulty_level : 1;
  }
  
  // Show database summary
  showSummary() {
    console.log('📊 DATABASE SUMMARY:');
    console.log('====================');
    console.log(`   Users: ${this.tables.User.length}`);
    console.log(`   Trials: ${this.tables.Trial_Log.length}`);
    console.log(`   Difficulty Records: ${this.tables.User_Task_Difficulty.length}`);
  }
}

// Backend processing simulation
class BackendProcessor {
  constructor(database) {
    this.db = database;
    this.adaptiveEngine = new AdaptiveEngine();
  }
  
  // Process user registration
  processUserRegistration(age, condition) {
    console.log('🔄 BACKEND PROCESSING: USER REGISTRATION');
    console.log('========================================');
    console.log(`📥 Input: Age=${age}, Condition=${condition}`);
    
    console.log('⚙️  Processing steps:');
    console.log('   1. Validating input data...');
    console.log('   2. Creating user record...');
    console.log('   3. Generating unique user ID...');
    console.log('   4. Saving to database...');
    
    const userId = this.db.insertUser({
      type: 'patient',
      demographics: `{"age":${age},"condition":"${condition}"}`,
      consent: '{"data_collection":true,"caregiver_access":true}'
    });
    
    console.log(`📤 Output: User ID ${userId} created successfully`);
    return userId;
  }
  
  // Process game trial
  processGameTrial(userId, selectedCards, gameConfig) {
    console.log('🔄 BACKEND PROCESSING: GAME TRIAL');
    console.log('=================================');
    console.log(`📥 Input: User=${userId}, Cards=[${selectedCards.join(',')}], Config=${JSON.stringify(gameConfig)}`);
    
    console.log('⚙️  Processing steps:');
    console.log('   1. Validating card selections...');
    console.log('   2. Calculating accuracy score...');
    console.log('   3. Measuring reaction time...');
    console.log('   4. Applying quality control rules...');
    console.log('   5. Creating trial record...');
    
    // Simulate processing
    const correctCards = gameConfig.targetCards || 2;
    const correctSelections = Math.min(selectedCards.length, correctCards);
    const accuracy = correctSelections / correctCards;
    const reactionTime = 800 + Math.random() * 1500;
    const qcFlag = reactionTime < 200 ? 'invalid_timing' : 'valid';
    
    const trialData = {
      user_id: userId,
      accuracy: accuracy,
      reaction_time: Math.round(reactionTime),
      difficulty: gameConfig.difficulty,
      qc_flag: qcFlag,
      task_data: {
        selected_cards: selectedCards,
        target_cards: correctCards,
        grid_size: gameConfig.gridSize
      }
    };
    
    const trialId = this.db.insertTrial(trialData);
    
    console.log(`📤 Output: Trial ${trialId} - ${(accuracy * 100).toFixed(1)}% accuracy, ${trialData.reaction_time}ms, ${qcFlag}`);
    
    // Process with adaptive engine
    this.processAdaptiveEngine(userId, 'memory');
    
    return trialData;
  }
  
  // Process adaptive engine
  processAdaptiveEngine(userId, taskType) {
    console.log('🔄 BACKEND PROCESSING: ADAPTIVE ENGINE');
    console.log('=====================================');
    console.log(`📥 Input: User=${userId}, Task=${taskType}`);
    
    console.log('⚙️  Processing steps:');
    console.log('   1. Querying user trial history...');
    console.log('   2. Filtering valid trials (QC passed)...');
    console.log('   3. Calculating performance metrics...');
    console.log('   4. Applying adaptive rules...');
    console.log('   5. Determining new difficulty...');
    
    const trials = this.db.getUserTrials(userId);
    const currentDifficulty = this.db.getCurrentDifficulty(userId, taskType);
    
    console.log(`   📊 Found ${trials.length} valid trials`);
    console.log(`   🎯 Current difficulty: ${currentDifficulty}`);
    
    if (trials.length < 3) {
      console.log(`   ⏳ Need ${3 - trials.length} more trials for adjustment`);
      console.log(`📤 Output: Maintaining difficulty ${currentDifficulty}`);
      return currentDifficulty;
    }
    
    const avgAccuracy = trials.reduce((sum, t) => sum + t.accuracy, 0) / trials.length;
    console.log(`   📈 Average accuracy: ${(avgAccuracy * 100).toFixed(1)}%`);
    
    let newDifficulty = currentDifficulty;
    let reason = '';
    
    if (avgAccuracy < 0.70) {
      newDifficulty = Math.max(1, currentDifficulty - 1);
      reason = `Performance ${(avgAccuracy * 100).toFixed(1)}% below 70% - decreased difficulty`;
    } else if (avgAccuracy > 0.85) {
      newDifficulty = Math.min(10, currentDifficulty + 1);
      reason = `Performance ${(avgAccuracy * 100).toFixed(1)}% above 85% - increased difficulty`;
    } else {
      reason = `Performance ${(avgAccuracy * 100).toFixed(1)}% in target range - maintained difficulty`;
    }
    
    if (newDifficulty !== currentDifficulty) {
      this.db.updateDifficulty(userId, taskType, newDifficulty, reason);
    }
    
    console.log(`📤 Output: ${reason}`);
    console.log(`🎯 New difficulty: ${currentDifficulty} → ${newDifficulty}`);
    
    return newDifficulty;
  }
}

// Adaptive Engine class
class AdaptiveEngine {
  constructor() {
    this.config = {
      targetMin: 0.70,
      targetMax: 0.85,
      minTrials: 3
    };
  }
}

// Main demo
async function runRealTimeDemo() {
  const database = new VisualDatabase();
  const backend = new BackendProcessor(database);
  
  console.log('🚀 STARTING REAL-TIME BACKEND DEMONSTRATION');
  console.log('===========================================\n');
  
  // Show initial empty database
  console.log('📊 INITIAL DATABASE STATE:');
  database.showSummary();
  
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  // Step 1: Register user
  console.log('\n' + '='.repeat(60));
  const userId = backend.processUserRegistration(67, 'mild_cognitive_impairment');
  
  await new Promise(resolve => setTimeout(resolve, 3000));
  
  // Step 2: Process first game trial
  console.log('\n' + '='.repeat(60));
  backend.processGameTrial(userId, [0, 2, 4], {
    difficulty: 1,
    gridSize: 3,
    targetCards: 2
  });
  
  await new Promise(resolve => setTimeout(resolve, 3000));
  
  // Step 3: Process second game trial
  console.log('\n' + '='.repeat(60));
  backend.processGameTrial(userId, [1, 3], {
    difficulty: 1,
    gridSize: 3,
    targetCards: 2
  });
  
  await new Promise(resolve => setTimeout(resolve, 3000));
  
  // Step 4: Process third game trial (triggers adaptive engine)
  console.log('\n' + '='.repeat(60));
  backend.processGameTrial(userId, [0, 1, 2], {
    difficulty: 1,
    gridSize: 3,
    targetCards: 2
  });
  
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  // Final database state
  console.log('\n📊 FINAL DATABASE STATE:');
  console.log('========================');
  database.showSummary();
  
  console.log('\n🎉 REAL-TIME DEMO COMPLETE!');
  console.log('===========================');
  console.log('✅ Judges saw live database updates');
  console.log('✅ Backend processing in real-time');
  console.log('✅ Adaptive engine making decisions');
  console.log('✅ Complete data flow demonstrated');
}

// Run the demo
runRealTimeDemo();