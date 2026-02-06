/**
 * User service for CogniCare application
 * Handles user registration, authentication, and profile management
 */

import { 
  executeTransaction, 
  executeSafeSQL, 
  ensureDatabaseInitialized 
} from '../database';
import { 
  User, 
  UserRole, 
  Demographics, 
  BaselineScores, 
  ConsentFlags 
} from '../types';

/**
 * User registration data interface
 */
export interface UserRegistrationData {
  role: UserRole;
  demographics?: Demographics | undefined;
  baseline_scores?: BaselineScores | undefined;
  consent_flags?: ConsentFlags | undefined;
}

/**
 * User authentication credentials
 */
export interface UserCredentials {
  user_id: number;
  role: UserRole;
}

/**
 * User authentication result
 */
export interface AuthenticationResult {
  success: boolean;
  user?: User;
  error?: string;
}

/**
 * User registration result
 */
export interface RegistrationResult {
  success: boolean;
  user_id?: number;
  user?: User;
  error?: string;
}

/**
 * User service class for managing user operations
 */
export class UserService {
  
  /**
   * Initialize the user service and ensure database is ready
   */
  static async initialize(): Promise<void> {
    await ensureDatabaseInitialized();
  }

  /**
   * Register a new user (patient or caregiver)
   * @param registrationData User registration information
   * @returns Promise<RegistrationResult>
   */
  static async registerUser(registrationData: UserRegistrationData): Promise<RegistrationResult> {
    try {
      // Validate registration data
      const validationError = this.validateRegistrationData(registrationData);
      if (validationError) {
        return { success: false, error: validationError };
      }

      // Prepare data for database insertion
      const demographicsJson = registrationData.demographics ? 
        JSON.stringify(registrationData.demographics) : null;
      const baselineScoresJson = registrationData.baseline_scores ? 
        JSON.stringify(registrationData.baseline_scores) : null;
      const consentFlagsJson = registrationData.consent_flags ? 
        JSON.stringify(registrationData.consent_flags) : null;

      // Insert user into database
      const result = await executeTransaction(async (tx) => {
        return new Promise<number>((resolve, reject) => {
          tx.executeSql(
            `INSERT INTO User (role, demographics, baseline_scores, consent_flags) 
             VALUES (?, ?, ?, ?)`,
            [registrationData.role, demographicsJson, baselineScoresJson, consentFlagsJson],
            (_, result) => {
              resolve(result.insertId);
            },
            (_, error) => {
              reject(error);
              return false;
            }
          );
        });
      });

      if (!result.success || !result.data) {
        return { 
          success: false, 
          error: `Registration failed: ${result.error?.message || 'Unknown error'}` 
        };
      }

      // Retrieve the created user
      const user = await this.getUserById(result.data);
      if (!user) {
        return { success: false, error: 'User created but could not be retrieved' };
      }

      return { 
        success: true, 
        user_id: result.data, 
        user 
      };

    } catch (error) {
      return { 
        success: false, 
        error: `Registration error: ${error instanceof Error ? error.message : String(error)}` 
      };
    }
  }

  /**
   * Authenticate a user by user ID and role
   * @param user_id User ID
   * @param role Expected user role
   * @returns Promise<AuthenticationResult>
   */
  static async authenticateUser(user_id: number, role: UserRole): Promise<AuthenticationResult> {
    try {
      const user = await this.getUserById(user_id);
      
      if (!user) {
        return { success: false, error: 'User not found' };
      }

      if (user.role !== role) {
        return { success: false, error: 'Invalid role for user' };
      }

      return { success: true, user };

    } catch (error) {
      return { 
        success: false, 
        error: `Authentication error: ${error instanceof Error ? error.message : String(error)}` 
      };
    }
  }

  /**
   * Get user by ID
   * @param user_id User ID
   * @returns Promise<User | null>
   */
  static async getUserById(user_id: number): Promise<User | null> {
    try {
      const result = await executeSafeSQL(
        'SELECT * FROM User WHERE user_id = ?',
        [user_id]
      );

      if (!result.success || !result.data || result.data.rows.length === 0) {
        return null;
      }

      const row = result.data.rows.item(0);
      return this.mapRowToUser(row);

    } catch (error) {
      console.error('Error getting user by ID:', error);
      return null;
    }
  }

  /**
   * Get users by role
   * @param role User role to filter by
   * @returns Promise<User[]>
   */
  static async getUsersByRole(role: UserRole): Promise<User[]> {
    try {
      const result = await executeSafeSQL(
        'SELECT * FROM User WHERE role = ? ORDER BY created_at DESC',
        [role]
      );

      if (!result.success || !result.data) {
        return [];
      }

      const users: User[] = [];
      for (let i = 0; i < result.data.rows.length; i++) {
        const row = result.data.rows.item(i);
        users.push(this.mapRowToUser(row));
      }

      return users;

    } catch (error) {
      console.error('Error getting users by role:', error);
      return [];
    }
  }

  /**
   * Update user profile
   * @param user_id User ID
   * @param updates Partial user data to update
   * @returns Promise<boolean>
   */
  static async updateUserProfile(
    user_id: number, 
    updates: Partial<Pick<UserRegistrationData, 'demographics' | 'baseline_scores' | 'consent_flags'>>
  ): Promise<boolean> {
    try {
      const setParts: string[] = [];
      const values: any[] = [];

      if (updates.demographics !== undefined) {
        setParts.push('demographics = ?');
        values.push(updates.demographics ? JSON.stringify(updates.demographics) : null);
      }

      if (updates.baseline_scores !== undefined) {
        setParts.push('baseline_scores = ?');
        values.push(updates.baseline_scores ? JSON.stringify(updates.baseline_scores) : null);
      }

      if (updates.consent_flags !== undefined) {
        setParts.push('consent_flags = ?');
        values.push(updates.consent_flags ? JSON.stringify(updates.consent_flags) : null);
      }

      if (setParts.length === 0) {
        return false; // No updates to make
      }

      setParts.push('updated_at = CURRENT_TIMESTAMP');
      values.push(user_id);

      const result = await executeSafeSQL(
        `UPDATE User SET ${setParts.join(', ')} WHERE user_id = ?`,
        values
      );

      return result.success;

    } catch (error) {
      console.error('Error updating user profile:', error);
      return false;
    }
  }

  /**
   * Delete user (for testing purposes only)
   * @param user_id User ID
   * @returns Promise<boolean>
   */
  static async deleteUser(user_id: number): Promise<boolean> {
    try {
      const result = await executeSafeSQL(
        'DELETE FROM User WHERE user_id = ?',
        [user_id]
      );

      return result.success;

    } catch (error) {
      console.error('Error deleting user:', error);
      return false;
    }
  }

  /**
   * Validate registration data
   * @param data Registration data to validate
   * @returns string | null - Error message or null if valid
   */
  private static validateRegistrationData(data: UserRegistrationData): string | null {
    if (!data.role || !['patient', 'caregiver'].includes(data.role)) {
      return 'Invalid or missing user role';
    }

    // Validate demographics if provided
    if (data.demographics) {
      if (data.demographics.age !== undefined && (data.demographics.age < 0 || data.demographics.age > 150)) {
        return 'Invalid age in demographics';
      }
    }

    // Validate baseline scores if provided
    if (data.baseline_scores) {
      const scores = Object.values(data.baseline_scores);
      for (const score of scores) {
        if (typeof score === 'number' && (score < 0 || score > 100)) {
          return 'Baseline scores must be between 0 and 100';
        }
      }
    }

    // Validate consent flags if provided
    if (data.consent_flags) {
      const flags = Object.values(data.consent_flags);
      for (const flag of flags) {
        if (typeof flag !== 'boolean') {
          return 'Consent flags must be boolean values';
        }
      }
    }

    return null; // Valid
  }

  /**
   * Map database row to User object
   * @param row Database row
   * @returns User object
   */
  private static mapRowToUser(row: any): User {
    return {
      user_id: row.user_id,
      role: row.role as UserRole,
      demographics: row.demographics ? JSON.parse(row.demographics) : undefined,
      baseline_scores: row.baseline_scores ? JSON.parse(row.baseline_scores) : undefined,
      consent_flags: row.consent_flags ? JSON.parse(row.consent_flags) : undefined,
      created_at: row.created_at,
      updated_at: row.updated_at
    };
  }
}

/**
 * Convenience functions for common operations
 */

/**
 * Register a new patient
 */
export const registerPatient = async (
  demographics?: Demographics,
  baseline_scores?: BaselineScores,
  consent_flags?: ConsentFlags
): Promise<RegistrationResult> => {
  return UserService.registerUser({
    role: 'patient',
    demographics,
    baseline_scores,
    consent_flags
  });
};

/**
 * Register a new caregiver
 */
export const registerCaregiver = async (
  demographics?: Demographics,
  consent_flags?: ConsentFlags
): Promise<RegistrationResult> => {
  return UserService.registerUser({
    role: 'caregiver',
    demographics,
    consent_flags
  });
};

/**
 * Authenticate patient
 */
export const authenticatePatient = async (user_id: number): Promise<AuthenticationResult> => {
  return UserService.authenticateUser(user_id, 'patient');
};

/**
 * Authenticate caregiver
 */
export const authenticateCaregiver = async (user_id: number): Promise<AuthenticationResult> => {
  return UserService.authenticateUser(user_id, 'caregiver');
};