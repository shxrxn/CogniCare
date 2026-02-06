# CogniCare Mobile App

A local-first React Native mobile application for cognitive assessment and training, designed for patients experiencing early cognitive impairment and their caregivers.

## Project Structure

```
CogniCare/
├── src/
│   ├── components/     # Reusable UI components
│   ├── screens/        # Main app screens
│   ├── services/       # Business logic and API calls
│   ├── database/       # SQLite configuration and models
│   ├── types/          # TypeScript type definitions
│   ├── utils/          # Helper functions and utilities
│   ├── microtasks/     # Cognitive task implementations
│   └── adaptive/       # Adaptive engine implementation
├── __tests__/          # Unit and property-based tests
├── assets/             # Static assets (images, fonts, etc.)
└── ...
```

## Technology Stack

- **Framework**: React Native with Expo managed workflow
- **Database**: SQLite with react-native-sqlite-storage
- **Language**: TypeScript for type safety
- **Testing**: Jest + fast-check for property-based testing
- **Architecture**: Modular, privacy-first design

## Getting Started

### Prerequisites

- Node.js (v20.17.0 or higher)
- npm or yarn
- Expo CLI

### Installation

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the development server:
   ```bash
   npm start
   ```

3. Run tests:
   ```bash
   npm test
   ```

### Available Scripts

- `npm start` - Start Expo development server
- `npm run android` - Start on Android device/emulator
- `npm run ios` - Start on iOS device/simulator
- `npm run web` - Start web version
- `npm test` - Run tests once
- `npm run test:watch` - Run tests in watch mode
- `npm run test:coverage` - Run tests with coverage report

## Key Features

- **Privacy-First**: All data stored locally using SQLite
- **ACID Compliance**: Transactional database operations for clinical data integrity
- **Adaptive Engine**: Dynamic difficulty adjustment maintaining 70-85% success rates
- **Quality Control**: Comprehensive session validation and data quality measures
- **Accessibility**: Large controls, adjustable text, audio guidance for diverse users
- **Property-Based Testing**: Comprehensive correctness validation using fast-check

## Development Guidelines

- Follow TypeScript strict mode for type safety
- Use modular architecture with clear separation of concerns
- Implement both unit tests and property-based tests
- Maintain ACID compliance for all database operations
- Prioritize accessibility in all UI components

## Database Schema

The application uses SQLite with the following core tables:
- `User` - Patient and caregiver accounts
- `Task` - Cognitive task definitions
- `Trial_Log` - Granular performance data
- `Metric` - Aggregated performance metrics
- `Caregiver_Patient_Link` - Consent-based relationships
- `Export_Audit` - Data sharing audit trail

## Testing Strategy

The project implements a dual testing approach:
- **Unit Tests**: Specific scenarios and edge cases
- **Property-Based Tests**: Universal correctness properties using fast-check
- **Integration Tests**: End-to-end workflow validation

Run tests with:
```bash
npm test
```

## License

Private - CogniCare Mobile Application