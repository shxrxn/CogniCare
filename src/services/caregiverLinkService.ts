/**
 * Caregiver-Patient linking service for CogniCare application
 * Handles consent-based relationships between caregivers and patients
 */

import { 
  executeTransaction, 
  executeSafeSQL
} from '../database';
import { 
  CaregiverPatientLink, 
  User 
} from '../types';
import { UserService } from './userService';

/**
 * Link request data interface
 */
export interface LinkRequestData {
  caregiver_id: number;
  patient_id: number;
  consent_verified?: boolean;
}

/**
 * Link operation result
 */
export interface LinkResult {
  success: boolean;
  link_id?: number;
  link?: CaregiverPatientLink;
  error?: string;
}

/**
 * Patient access data for caregivers
 */
export interface PatientAccessData {
  patient: User;
  link: CaregiverPatientLink;
  has_consent: boolean;
}

/**
 * Caregiver linking service class
 */
export class CaregiverLinkService {

  /**
   * Create a caregiver-patient link with consent verification
   * @param linkData Link request data
   * @returns Promise<LinkResult>
   */
  static async createLink(linkData: LinkRequestData): Promise<LinkResult> {
    try {
      // Validate the link request
      const validationError = await this.validateLinkRequest(linkData);
      if (validationError) {
        return { success: false, error: validationError };
      }

      // Check if link already exists
      const existingLink = await this.getLinkByIds(linkData.caregiver_id, linkData.patient_id);
      if (existingLink) {
        return { success: false, error: 'Link already exists between caregiver and patient' };
      }

      // Create the link
      const result = await executeTransaction(async (tx) => {
        return new Promise<number>((resolve, reject) => {
          tx.executeSql(
            `INSERT INTO Caregiver_Patient_Link (caregiver_id, patient_id, consent_verified) 
             VALUES (?, ?, ?)`,
            [linkData.caregiver_id, linkData.patient_id, linkData.consent_verified || false],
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
          error: `Link creation failed: ${result.error?.message || 'Unknown error'}` 
        };
      }

      // Retrieve the created link
      const link = await this.getLinkById(result.data);
      if (!link) {
        return { success: false, error: 'Link created but could not be retrieved' };
      }

      return { 
        success: true, 
        link_id: result.data, 
        link 
      };

    } catch (error) {
      return { 
        success: false, 
        error: `Link creation error: ${error instanceof Error ? error.message : String(error)}` 
      };
    }
  }

  /**
   * Update consent status for an existing link
   * @param link_id Link ID
   * @param consent_verified New consent status
   * @returns Promise<boolean>
   */
  static async updateConsent(link_id: number, consent_verified: boolean): Promise<boolean> {
    try {
      const result = await executeSafeSQL(
        'UPDATE Caregiver_Patient_Link SET consent_verified = ? WHERE link_id = ?',
        [consent_verified, link_id]
      );

      return result.success;

    } catch (error) {
      console.error('Error updating consent:', error);
      return false;
    }
  }

  /**
   * Get all patients linked to a caregiver
   * @param caregiver_id Caregiver ID
   * @param consent_only Only return patients with verified consent
   * @returns Promise<PatientAccessData[]>
   */
  static async getCaregiverPatients(
    caregiver_id: number, 
    consent_only: boolean = true
  ): Promise<PatientAccessData[]> {
    try {
      let query = `
        SELECT cpl.*, u.* 
        FROM Caregiver_Patient_Link cpl
        JOIN User u ON cpl.patient_id = u.user_id
        WHERE cpl.caregiver_id = ?
      `;
      
      if (consent_only) {
        query += ' AND cpl.consent_verified = 1';
      }
      
      query += ' ORDER BY cpl.linked_at DESC';

      const result = await executeSafeSQL(query, [caregiver_id]);

      if (!result.success || !result.data) {
        return [];
      }

      const patientAccessData: PatientAccessData[] = [];
      for (let i = 0; i < result.data.rows.length; i++) {
        const row = result.data.rows.item(i);
        
        const patient: User = {
          user_id: row.patient_id,
          role: row.role,
          demographics: row.demographics ? JSON.parse(row.demographics) : undefined,
          baseline_scores: row.baseline_scores ? JSON.parse(row.baseline_scores) : undefined,
          consent_flags: row.consent_flags ? JSON.parse(row.consent_flags) : undefined,
          created_at: row.created_at,
          updated_at: row.updated_at
        };

        const link: CaregiverPatientLink = {
          link_id: row.link_id,
          caregiver_id: row.caregiver_id,
          patient_id: row.patient_id,
          consent_verified: Boolean(row.consent_verified),
          linked_at: row.linked_at
        };

        patientAccessData.push({
          patient,
          link,
          has_consent: Boolean(row.consent_verified)
        });
      }

      return patientAccessData;

    } catch (error) {
      console.error('Error getting caregiver patients:', error);
      return [];
    }
  }

  /**
   * Get all caregivers linked to a patient
   * @param patient_id Patient ID
   * @returns Promise<User[]>
   */
  static async getPatientCaregivers(patient_id: number): Promise<User[]> {
    try {
      const result = await executeSafeSQL(
        `SELECT u.* 
         FROM Caregiver_Patient_Link cpl
         JOIN User u ON cpl.caregiver_id = u.user_id
         WHERE cpl.patient_id = ? AND cpl.consent_verified = 1
         ORDER BY cpl.linked_at DESC`,
        [patient_id]
      );

      if (!result.success || !result.data) {
        return [];
      }

      const caregivers: User[] = [];
      for (let i = 0; i < result.data.rows.length; i++) {
        const row = result.data.rows.item(i);
        caregivers.push({
          user_id: row.user_id,
          role: row.role,
          demographics: row.demographics ? JSON.parse(row.demographics) : undefined,
          baseline_scores: row.baseline_scores ? JSON.parse(row.baseline_scores) : undefined,
          consent_flags: row.consent_flags ? JSON.parse(row.consent_flags) : undefined,
          created_at: row.created_at,
          updated_at: row.updated_at
        });
      }

      return caregivers;

    } catch (error) {
      console.error('Error getting patient caregivers:', error);
      return [];
    }
  }

  /**
   * Check if caregiver has access to patient data
   * @param caregiver_id Caregiver ID
   * @param patient_id Patient ID
   * @returns Promise<boolean>
   */
  static async hasPatientAccess(caregiver_id: number, patient_id: number): Promise<boolean> {
    try {
      const result = await executeSafeSQL(
        `SELECT COUNT(*) as count 
         FROM Caregiver_Patient_Link 
         WHERE caregiver_id = ? AND patient_id = ? AND consent_verified = 1`,
        [caregiver_id, patient_id]
      );

      if (!result.success || !result.data) {
        return false;
      }

      const count = result.data.rows.item(0).count;
      return count > 0;

    } catch (error) {
      console.error('Error checking patient access:', error);
      return false;
    }
  }

  /**
   * Remove a caregiver-patient link
   * @param link_id Link ID
   * @returns Promise<boolean>
   */
  static async removeLink(link_id: number): Promise<boolean> {
    try {
      const result = await executeSafeSQL(
        'DELETE FROM Caregiver_Patient_Link WHERE link_id = ?',
        [link_id]
      );

      return result.success;

    } catch (error) {
      console.error('Error removing link:', error);
      return false;
    }
  }

  /**
   * Get link by caregiver and patient IDs
   * @param caregiver_id Caregiver ID
   * @param patient_id Patient ID
   * @returns Promise<CaregiverPatientLink | null>
   */
  static async getLinkByIds(caregiver_id: number, patient_id: number): Promise<CaregiverPatientLink | null> {
    try {
      const result = await executeSafeSQL(
        'SELECT * FROM Caregiver_Patient_Link WHERE caregiver_id = ? AND patient_id = ?',
        [caregiver_id, patient_id]
      );

      if (!result.success || !result.data || result.data.rows.length === 0) {
        return null;
      }

      const row = result.data.rows.item(0);
      return this.mapRowToLink(row);

    } catch (error) {
      console.error('Error getting link by IDs:', error);
      return null;
    }
  }

  /**
   * Get link by ID
   * @param link_id Link ID
   * @returns Promise<CaregiverPatientLink | null>
   */
  static async getLinkById(link_id: number): Promise<CaregiverPatientLink | null> {
    try {
      const result = await executeSafeSQL(
        'SELECT * FROM Caregiver_Patient_Link WHERE link_id = ?',
        [link_id]
      );

      if (!result.success || !result.data || result.data.rows.length === 0) {
        return null;
      }

      const row = result.data.rows.item(0);
      return this.mapRowToLink(row);

    } catch (error) {
      console.error('Error getting link by ID:', error);
      return null;
    }
  }

  /**
   * Validate link request data
   * @param linkData Link request data
   * @returns Promise<string | null> - Error message or null if valid
   */
  private static async validateLinkRequest(linkData: LinkRequestData): Promise<string | null> {
    // Check if caregiver exists and has correct role
    const caregiver = await UserService.getUserById(linkData.caregiver_id);
    if (!caregiver) {
      return 'Caregiver not found';
    }
    if (caregiver.role !== 'caregiver') {
      return 'User is not a caregiver';
    }

    // Check if patient exists and has correct role
    const patient = await UserService.getUserById(linkData.patient_id);
    if (!patient) {
      return 'Patient not found';
    }
    if (patient.role !== 'patient') {
      return 'User is not a patient';
    }

    // Cannot link to self (though roles should prevent this)
    if (linkData.caregiver_id === linkData.patient_id) {
      return 'Cannot link caregiver to themselves';
    }

    return null; // Valid
  }

  /**
   * Map database row to CaregiverPatientLink object
   * @param row Database row
   * @returns CaregiverPatientLink object
   */
  private static mapRowToLink(row: any): CaregiverPatientLink {
    return {
      link_id: row.link_id,
      caregiver_id: row.caregiver_id,
      patient_id: row.patient_id,
      consent_verified: Boolean(row.consent_verified),
      linked_at: row.linked_at
    };
  }
}

/**
 * Convenience functions for common operations
 */

/**
 * Request patient consent for caregiver access
 */
export const requestPatientConsent = async (
  caregiver_id: number, 
  patient_id: number
): Promise<LinkResult> => {
  return CaregiverLinkService.createLink({
    caregiver_id,
    patient_id,
    consent_verified: false // Requires explicit consent
  });
};

/**
 * Grant caregiver access with verified consent
 */
export const grantCaregiverAccess = async (
  caregiver_id: number, 
  patient_id: number
): Promise<LinkResult> => {
  return CaregiverLinkService.createLink({
    caregiver_id,
    patient_id,
    consent_verified: true
  });
};

/**
 * Verify patient consent for existing link
 */
export const verifyPatientConsent = async (link_id: number): Promise<boolean> => {
  return CaregiverLinkService.updateConsent(link_id, true);
};

/**
 * Revoke patient consent for existing link
 */
export const revokePatientConsent = async (link_id: number): Promise<boolean> => {
  return CaregiverLinkService.updateConsent(link_id, false);
};