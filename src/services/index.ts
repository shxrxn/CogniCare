/**
 * Services module exports for CogniCare application
 * Provides centralized access to all service layer functionality
 */

// User management services
export {
  UserService,
  registerPatient,
  registerCaregiver,
  authenticatePatient,
  authenticateCaregiver
} from './userService';

export type {
  UserRegistrationData,
  UserCredentials,
  AuthenticationResult,
  RegistrationResult
} from './userService';

// Caregiver-patient linking services
export {
  CaregiverLinkService,
  requestPatientConsent,
  grantCaregiverAccess,
  verifyPatientConsent,
  revokePatientConsent
} from './caregiverLinkService';

export type {
  LinkRequestData,
  LinkResult,
  PatientAccessData
} from './caregiverLinkService';

// Trial logging services
export {
  TrialLoggingService,
  trialLoggingService,
  logTrial,
  logSession,
  getTrialStatistics
} from './trialLoggingService';

export type {
  TrialLogEntry,
  TrialLoggingConfig,
  TrialLoggingStats
} from './trialLoggingService';

// Adaptive engine services
export {
  AdaptiveEngine,
  adaptiveEngine,
  evaluateUserPerformance,
  processSessionCompletion,
  getCurrentTaskDifficulty
} from './adaptiveEngine';

export type {
  PerformanceEvaluation,
  AdaptiveEngineConfig,
  DifficultyAdjustment,
  SessionThreshold
} from './adaptiveEngine';