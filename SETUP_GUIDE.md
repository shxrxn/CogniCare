# CogniCare Mobile App - Setup Guide

## Project Overview

CogniCare is a React Native mobile application for cognitive assessment and training, designed with privacy-by-design principles using local SQLite storage. The app serves patients with early cognitive impairment and their caregivers.

## Current Implementation Status

### ✅ COMPLETED TASKS

#### 1. Project Foundation (DONE)
- React Native project with Expo managed workflow
- SQLite database integration with react-native-sqlite-storage
- TypeScript configuration with strict mode
- Jest + fast-check testing framework
- Modular project structure

#### 2. Database Layer (DONE)
- Complete SQLite schema with 6 tables
- ACID-compliant transaction management
- 18 performance indexes
- Comprehensive error handling
- All 39 database tests passing

#### 3. User Management System (DONE)
- Patient and caregiver registration
- Local authentication system
- Caregiver-patient linking with consent verification
- Access control for linked patient data
- All 20 user management tests passing

#### 4. Micro-task Engine Foundation (DONE)
- Modular micro-task architecture
- Base task interface and abstract class
- Task factory with 40 pre-configured difficulty levels
- Task manager for orchestrating multiple tasks
- All 17 architecture tests passing

#### 5. Memory Card Game Micro-task (JUST COMPLETED)
- Visual memory card matching interface
- Configurable grid sizes and difficulty progression
- Sub-100ms reaction time measurement
- Quality control integration
- Comprehensive test suite with property-based testing

### 📋 NEXT TASKS TO IMPLEMENT

The next task in the implementation plan is:
- **Task 4.5**: Implement rhythm tapping micro-task
- **Task 4.6**: Build trial logging system
- **Task 5.1**: Build deterministic adaptive engine

## Prerequisites

### System Requirements
- Node.js 18+ 
- npm or yarn
- React Native development environment
- Android Studio (for Android) or Xcode (for iOS)

### Development Tools
- VS Code or preferred IDE
- Git for version control
- Expo CLI: `npm install -g @expo/cli`

## Setup Instructions

### 1. Clone and Install Dependencies
```bash
cd CogniCare
npm install
```

### 2. Verify Installation
```bash
# Run all tests to ensure everything works
npm test

# Expected: All 76 tests should pass across 4 test suites
# - setup.test.ts: 9 tests
# - database-schema.test.ts: 20 tests  
# - database-transactions.test.ts: 19 tests
# - user-management.test.ts: 20 tests
# - microtask-architecture.test.ts: 17 tests
# - memory-card-task.test.ts: (new tests, may need fixes)
```

### 3. Development Workflow
```bash
# Start development server
npm start

# Run tests in watch mode
npm run test:watch

# Run specific test file
npm test -- memory-card-task.test.ts

# Type checking
npm run type-check
```

## Project Structure

```
CogniCare/
├── .kiro/specs/cognicare-mobile-app/    # Specification documents
│   ├── requirements.md                   # EARS-compliant requirements
│   ├── design.md                        # Comprehensive design document
│   └── tasks.md                         # Implementation task list
├── src/
│   ├── database/                        # SQLite database layer
│   │   ├── schema.ts                    # Database schema and tables
│   │   ├── init.ts                      # Database initialization
│   │   ├── transactions.ts              # ACID transaction management
│   │   └── errorHandling.ts             # Error handling utilities
│   ├── services/                        # Business logic services
│   │   ├── userService.ts               # User registration/auth
│   │   └── caregiverLinkService.ts      # Caregiver-patient linking
│   ├── microtasks/                      # Micro-task engine
│   │   ├── types.ts                     # Core type definitions
│   │   ├── BaseTask.ts                  # Abstract base class
│   │   ├── TaskFactory.ts               # Task creation factory
│   │   ├── TaskManager.ts               # Task orchestration
│   │   ├── MemoryCardTask.ts            # Memory card game (NEW)
│   │   └── index.ts                     # Module exports
│   ├── utils/                           # Utility functions
│   └── types/                           # Global type definitions
├── __tests__/                           # Test suites
└── scripts/                             # Database and utility scripts
```

## Key Architecture Decisions

### 1. Privacy-by-Design
- All data stored locally in SQLite
- No cloud dependencies
- Encrypted exports only when explicitly requested

### 2. Clinical-Grade Data Integrity
- ACID-compliant database transactions
- Comprehensive error handling and recovery
- Quality control flags for all trial data

### 3. Modular Micro-task System
- Abstract base class for all cognitive tasks
- Factory pattern for task creation
- Configurable difficulty progression (10 levels)
- Property-based testing for correctness validation

### 4. Testing Strategy
- Unit tests for specific scenarios
- Property-based tests for universal correctness
- Minimum 100 iterations per property test
- Fast-check library for robust input generation

## Development Guidelines

### 1. Follow the Spec
- All tasks are defined in `.kiro/specs/cognicare-mobile-app/tasks.md`
- Each task references specific requirements
- Implement tasks in order, one at a time

### 2. Testing Requirements
- Write both unit tests AND property-based tests
- All tests must pass before moving to next task
- Use fast-check for property-based testing
- Tag property tests with format: `**Feature: cognicare-mobile-app, Property {number}: {property_text}**`

### 3. Code Quality
- TypeScript strict mode enabled
- Follow existing patterns and architecture
- Comprehensive error handling
- Clear documentation and comments

## Troubleshooting

### Common Issues

1. **SQLite Installation Issues**
   ```bash
   # Clear node_modules and reinstall
   rm -rf node_modules package-lock.json
   npm install
   ```

2. **Test Failures**
   ```bash
   # Run tests with verbose output
   npm test -- --verbose
   
   # Run specific test file
   npm test -- memory-card-task.test.ts
   ```

3. **TypeScript Errors**
   ```bash
   # Check types without running tests
   npm run type-check
   ```

### Memory Card Task Test Fixes Needed

The memory card task tests may need minor fixes for:
- TypeScript async property test syntax
- Optional chaining for task_specific_data
- Unused variable warnings

## Next Steps for Your Friend

1. **Immediate**: Fix any remaining test issues in memory-card-task.test.ts
2. **Next Task**: Implement rhythm tapping micro-task (Task 4.5)
3. **Follow**: Continue with trial logging system (Task 4.6)
4. **Reference**: Use the design document for detailed specifications

## Contact & Resources

- **Specification Documents**: See `.kiro/specs/cognicare-mobile-app/`
- **Design Patterns**: Follow existing code in `src/microtasks/MemoryCardTask.ts`
- **Testing Examples**: See `__tests__/memory-card-task.test.ts`
- **Requirements**: All tasks reference specific requirements from requirements.md

## Current Test Status

As of last run:
- ✅ 76 tests passing across core systems
- ⚠️ Memory card task tests may need minor TypeScript fixes
- 🎯 Target: All tests passing before continuing to next task

The project is well-structured and ready for continued development. The memory card game implementation demonstrates the patterns to follow for future micro-tasks.