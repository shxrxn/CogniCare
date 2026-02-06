# UI Integration Examples 🔌

## 🎮 Complete Game Integration Examples

### Memory Card Game Component

```typescript
import React, { useState, useEffect } from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { MemoryCardTask } from '../src/microtasks/MemoryCardTask';

export const MemoryCardGameScreen = ({ userId }) => {
  const [game, setGame] = useState(null);
  const [gameState, setGameState] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    initializeGame();
  }, []);

  const initializeGame = async () => {
    try {
      const memoryGame = new MemoryCardTask();
      await memoryGame.initialize({
        user_id: userId,
        task_type: 'memory',
        difficulty_level: 1 // Will be auto-adjusted by adaptive engine
      });
      
      await memoryGame.start();
      await memoryGame.startTrial();
      
      setGame(memoryGame);
      setGameState(memoryGame.getGameState());
      setIsLoading(false);
    } catch (error) {
      console.error('Failed to initialize game:', error);
    }
  };

  const handleCardPress = async (cardIndex) => {
    if (gameState.currentPhase !== 'recall') return;
    
    try {
      await game.selectCard(cardIndex);
      setGameState(game.getGameState());
    } catch (error) {
      console.error('Card selection error:', error);
    }
  };

  const completeGame = async () => {
    try {
      const result = await game.completeTrial();
      
      // Show results to user
      alert(`Game Complete! Accuracy: ${(result.accuracy * 100).toFixed(1)}%`);
      
      // Game automatically logs to database and updates difficulty!
      // Start next game or return to menu
      
    } catch (error) {
      console.error('Game completion error:', error);
    }
  };

  if (isLoading) {
    return <Text>Loading game...</Text>;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Memory Card Game</Text>
      <Text style={styles.phase}>Phase: {gameState.currentPhase}</Text>
      
      <View style={styles.grid}>
        {gameState.cards.map((card, index) => (
          <TouchableOpacity
            key={card.id}
            style={[
              styles.card,
              card.isSelected && styles.selectedCard,
              card.isRevealed && styles.revealedCard
            ]}
            onPress={() => handleCardPress(index)}
          >
            <Text style={styles.cardText}>
              {card.isRevealed ? '🎯' : '❓'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {gameState.currentPhase === 'recall' && (
        <TouchableOpacity style={styles.completeButton} onPress={completeGame}>
          <Text style={styles.buttonText}>Complete Game</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  title: { fontSize: 24, fontWeight: 'bold', textAlign: 'center' },
  phase: { fontSize: 16, textAlign: 'center', marginVertical: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  card: {
    width: 80,
    height: 80,
    margin: 5,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },
  selectedCard: { backgroundColor: '#4CAF50' },
  revealedCard: { backgroundColor: '#2196F3' },
  cardText: { fontSize: 24 },
  completeButton: {
    backgroundColor: '#FF9800',
    padding: 15,
    borderRadius: 8,
    marginTop: 20,
  },
  buttonText: { color: 'white', textAlign: 'center', fontSize: 18 }
});
```

### Word Scramble Game Component

```typescript
import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { WordScrambleTask } from '../src/microtasks/WordScrambleTask';

export const WordScrambleGameScreen = ({ userId }) => {
  const [game, setGame] = useState(null);
  const [gameState, setGameState] = useState(null);
  const [selectedLetters, setSelectedLetters] = useState([]);

  useEffect(() => {
    initializeGame();
  }, []);

  const initializeGame = async () => {
    try {
      const scrambleGame = new WordScrambleTask();
      await scrambleGame.initialize({
        user_id: userId,
        task_type: 'sequence',
        difficulty_level: 1
      });
      
      await scrambleGame.start();
      await scrambleGame.startTrial();
      
      setGame(scrambleGame);
      setGameState(scrambleGame.getGameState());
    } catch (error) {
      console.error('Failed to initialize word scramble:', error);
    }
  };

  const handleLetterPress = (letter, index) => {
    setSelectedLetters([...selectedLetters, letter]);
  };

  const submitWord = async () => {
    try {
      const wordIndex = gameState.currentWordIndex;
      const isCorrect = await game.arrangeLetters(wordIndex, selectedLetters);
      
      if (isCorrect) {
        alert('Correct word!');
        setSelectedLetters([]);
        setGameState(game.getGameState());
      } else {
        alert('Try again!');
        setSelectedLetters([]);
      }
    } catch (error) {
      console.error('Word submission error:', error);
    }
  };

  if (!gameState) {
    return <Text>Loading word scramble...</Text>;
  }

  const currentWordLetters = gameState.scrambledLetters[gameState.currentWordIndex] || [];

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Word Scramble Game</Text>
      <Text style={styles.subtitle}>Unscramble the letters to form a word</Text>
      
      <View style={styles.lettersContainer}>
        {currentWordLetters.map((letter, index) => (
          <TouchableOpacity
            key={index}
            style={styles.letterButton}
            onPress={() => handleLetterPress(letter, index)}
          >
            <Text style={styles.letterText}>{letter.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.selectedContainer}>
        <Text style={styles.selectedTitle}>Your Word:</Text>
        <Text style={styles.selectedWord}>
          {selectedLetters.join('').toUpperCase()}
        </Text>
      </View>

      <TouchableOpacity style={styles.submitButton} onPress={submitWord}>
        <Text style={styles.buttonText}>Submit Word</Text>
      </TouchableOpacity>

      <TouchableOpacity 
        style={styles.clearButton} 
        onPress={() => setSelectedLetters([])}
      >
        <Text style={styles.buttonText}>Clear</Text>
      </TouchableOpacity>
    </View>
  );
};
```

### User Registration Component

```typescript
import React, { useState } from 'react';
import { View, TextInput, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { registerPatient } from '../src/services/userService';

export const RegistrationScreen = ({ navigation }) => {
  const [age, setAge] = useState('');
  const [condition, setCondition] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleRegistration = async () => {
    setIsLoading(true);
    
    try {
      const result = await registerPatient({
        demographics: {
          age: parseInt(age),
          condition: condition,
          registration_date: new Date().toISOString()
        },
        consent_flags: {
          data_collection: true,
          caregiver_access: true,
          research_participation: false
        }
      });

      if (result.success) {
        // Registration successful! Navigate to main app
        navigation.navigate('GameSelection', { userId: result.user_id });
      } else {
        alert('Registration failed: ' + result.error);
      }
    } catch (error) {
      alert('Registration error: ' + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>CogniCare Registration</Text>
      
      <TextInput
        style={styles.input}
        placeholder="Age"
        value={age}
        onChangeText={setAge}
        keyboardType="numeric"
      />
      
      <TextInput
        style={styles.input}
        placeholder="Condition (optional)"
        value={condition}
        onChangeText={setCondition}
      />
      
      <TouchableOpacity 
        style={styles.registerButton} 
        onPress={handleRegistration}
        disabled={isLoading}
      >
        <Text style={styles.buttonText}>
          {isLoading ? 'Registering...' : 'Register'}
        </Text>
      </TouchableOpacity>
    </View>
  );
};
```

### Game Selection Screen

```typescript
import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';

export const GameSelectionScreen = ({ navigation, route }) => {
  const { userId } = route.params;

  const games = [
    {
      id: 'memory',
      title: 'Memory Card Game',
      description: 'Test your visual memory',
      icon: '🧠',
      screen: 'MemoryCardGame'
    },
    {
      id: 'word-scramble',
      title: 'Word Scramble',
      description: 'Unscramble letters to form words',
      icon: '📝',
      screen: 'WordScrambleGame'
    },
    {
      id: 'rhythm',
      title: 'Rhythm Tapping',
      description: 'Follow the beat patterns',
      icon: '🎵',
      screen: 'RhythmTappingGame'
    }
  ];

  const selectGame = (game) => {
    navigation.navigate(game.screen, { userId });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Choose a Game</Text>
      
      {games.map((game) => (
        <TouchableOpacity
          key={game.id}
          style={styles.gameButton}
          onPress={() => selectGame(game)}
        >
          <Text style={styles.gameIcon}>{game.icon}</Text>
          <View style={styles.gameInfo}>
            <Text style={styles.gameTitle}>{game.title}</Text>
            <Text style={styles.gameDescription}>{game.description}</Text>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
};
```

## 🔄 Navigation Setup

```typescript
// App.js
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';

import { RegistrationScreen } from './screens/RegistrationScreen';
import { GameSelectionScreen } from './screens/GameSelectionScreen';
import { MemoryCardGameScreen } from './screens/MemoryCardGameScreen';
import { WordScrambleGameScreen } from './screens/WordScrambleGameScreen';

const Stack = createStackNavigator();

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Registration">
        <Stack.Screen name="Registration" component={RegistrationScreen} />
        <Stack.Screen name="GameSelection" component={GameSelectionScreen} />
        <Stack.Screen name="MemoryCardGame" component={MemoryCardGameScreen} />
        <Stack.Screen name="WordScrambleGame" component={WordScrambleGameScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
```

## 📊 Progress Tracking Component

```typescript
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { getTrialStatistics } from '../src/services/trialLoggingService';

export const ProgressScreen = ({ userId }) => {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    loadProgress();
  }, []);

  const loadProgress = async () => {
    try {
      const memoryStats = await getTrialStatistics(userId, 'memory', 7); // Last 7 days
      const wordStats = await getTrialStatistics(userId, 'sequence', 7);
      
      setStats({
        memory: memoryStats,
        wordScramble: wordStats
      });
    } catch (error) {
      console.error('Failed to load progress:', error);
    }
  };

  if (!stats) {
    return <Text>Loading progress...</Text>;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Your Progress</Text>
      
      <View style={styles.gameStats}>
        <Text style={styles.gameTitle}>Memory Game</Text>
        <Text>Total Trials: {stats.memory.totalTrials}</Text>
        <Text>Average Accuracy: {(stats.memory.averageAccuracy * 100).toFixed(1)}%</Text>
        <Text>Average Time: {(stats.memory.averageReactionTime / 1000).toFixed(1)}s</Text>
      </View>

      <View style={styles.gameStats}>
        <Text style={styles.gameTitle}>Word Scramble</Text>
        <Text>Total Trials: {stats.wordScramble.totalTrials}</Text>
        <Text>Average Accuracy: {(stats.wordScramble.averageAccuracy * 100).toFixed(1)}%</Text>
        <Text>Average Time: {(stats.wordScramble.averageReactionTime / 1000).toFixed(1)}s</Text>
      </View>
    </View>
  );
};
```

## 🎯 Key Integration Points

### 1. **Game Initialization**
```typescript
// Always initialize games with user_id for adaptive engine
await game.initialize({
  user_id: currentUserId,
  task_type: 'memory', // or 'sequence', 'rhythm'
  difficulty_level: 1  // Will be auto-adjusted
});
```

### 2. **Automatic Data Logging**
```typescript
// Games automatically log results when completed
const result = await game.completeTrial();
// No manual database calls needed!
```

### 3. **Adaptive Difficulty**
```typescript
// Check current difficulty (optional - games handle this automatically)
import { getCurrentTaskDifficulty } from '../src/services/adaptiveEngine';
const difficulty = await getCurrentTaskDifficulty(userId, 'memory');
```

**Everything else is handled automatically by the backend!** 🚀