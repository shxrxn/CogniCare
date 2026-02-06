/**
 * Device Metadata Collection Utility for CogniCare
 * Collects device information for trial logging and quality control
 */

import { Platform, Dimensions } from 'react-native';

/**
 * Basic device metadata interface
 */
export interface DeviceMetadata {
  platform: string;
  device_model: string;
  screen_dimensions: {
    width: number;
    height: number;
  };
  timestamp: string;
  orientation?: 'portrait' | 'landscape';
  pixel_density?: number;
}

/**
 * Extended device metadata interface
 */
export interface ExtendedDeviceMetadata extends DeviceMetadata {
  orientation: 'portrait' | 'landscape';
  pixel_density: number;
  os_version?: string;
  app_version?: string;
  memory_usage?: number;
  battery_level?: number;
}

/**
 * Device capabilities interface
 */
export interface DeviceCapabilities {
  hasAudio: boolean;
  hasMicrophone: boolean;
  hasAccelerometer: boolean;
  hasGyroscope: boolean;
  hasTouchScreen: boolean;
  supportsVibration: boolean;
  maxTouchPoints: number;
}

/**
 * Device validation result
 */
export interface DeviceValidation {
  suitable: boolean;
  warnings: string[];
  recommendations: string[];
}

/**
 * Device metadata collector class
 */
export class DeviceMetadataCollector {
  /**
   * Collect basic device metadata
   */
  public async collectBasicMetadata(): Promise<DeviceMetadata> {
    try {
      const dimensions = Dimensions.get('window');
      
      return {
        platform: Platform.OS,
        device_model: this.getDeviceModel(),
        screen_dimensions: {
          width: dimensions.width,
          height: dimensions.height
        },
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      console.error('Failed to collect basic device metadata:', error);
      
      // Return fallback metadata
      return {
        platform: 'unknown',
        device_model: 'unknown',
        screen_dimensions: { width: 375, height: 812 },
        timestamp: new Date().toISOString()
      };
    }
  }

  /**
   * Collect extended device metadata
   */
  public async collectExtendedMetadata(): Promise<ExtendedDeviceMetadata> {
    try {
      const basicMetadata = await this.collectBasicMetadata();
      const dimensions = Dimensions.get('window');
      
      return {
        ...basicMetadata,
        orientation: dimensions.width > dimensions.height ? 'landscape' : 'portrait',
        pixel_density: this.getPixelDensity(),
        os_version: Platform.Version.toString(),
        app_version: '1.0.0', // This would come from app config
        memory_usage: await this.getMemoryUsage(),
        battery_level: await this.getBatteryLevel()
      };
    } catch (error) {
      console.error('Failed to collect extended device metadata:', error);
      
      // Return fallback extended metadata
      const basicMetadata = await this.collectBasicMetadata();
      return {
        ...basicMetadata,
        orientation: 'portrait',
        pixel_density: 2.0
      };
    }
  }

  /**
   * Get device capabilities
   */
  public async getDeviceCapabilities(): Promise<DeviceCapabilities> {
    try {
      return {
        hasAudio: true, // Assume true for React Native
        hasMicrophone: true, // Would need permission check
        hasAccelerometer: Platform.OS !== 'web',
        hasGyroscope: Platform.OS !== 'web',
        hasTouchScreen: true,
        supportsVibration: Platform.OS !== 'web',
        maxTouchPoints: Platform.OS === 'ios' ? 10 : 5 // Typical values
      };
    } catch (error) {
      console.error('Failed to get device capabilities:', error);
      
      // Return conservative fallback
      return {
        hasAudio: false,
        hasMicrophone: false,
        hasAccelerometer: false,
        hasGyroscope: false,
        hasTouchScreen: true,
        supportsVibration: false,
        maxTouchPoints: 1
      };
    }
  }

  /**
   * Validate device suitability for cognitive tasks
   */
  public async validateDeviceForTasks(): Promise<DeviceValidation> {
    try {
      const metadata = await this.collectExtendedMetadata();
      const capabilities = await this.getDeviceCapabilities();
      
      const warnings: string[] = [];
      const recommendations: string[] = [];
      let suitable = true;

      // Check screen size
      if (metadata.screen_dimensions.width < 320 || metadata.screen_dimensions.height < 480) {
        warnings.push('Screen size may be too small for optimal task performance');
        recommendations.push('Consider using a device with a larger screen');
        suitable = false;
      }

      // Check audio capabilities
      if (!capabilities.hasAudio) {
        warnings.push('Audio capabilities not detected');
        recommendations.push('Ensure device audio is working for rhythm tasks');
      }

      // Check touch capabilities
      if (!capabilities.hasTouchScreen) {
        warnings.push('Touch screen not detected');
        suitable = false;
      }

      // Check pixel density for clarity
      if (metadata.pixel_density < 1.5) {
        warnings.push('Low pixel density may affect visual task clarity');
        recommendations.push('Consider using a higher resolution device');
      }

      return {
        suitable,
        warnings,
        recommendations
      };
    } catch (error) {
      console.error('Failed to validate device:', error);
      
      return {
        suitable: false,
        warnings: ['Device validation failed'],
        recommendations: ['Please check device compatibility']
      };
    }
  }

  /**
   * Get device model string
   */
  private getDeviceModel(): string {
    try {
      if (Platform.OS === 'ios') {
        // On iOS, we'd use react-native-device-info
        return 'iOS Device';
      } else if (Platform.OS === 'android') {
        // On Android, we'd use react-native-device-info
        return 'Android Device';
      } else {
        return 'Web Browser';
      }
    } catch (error) {
      return 'Unknown Device';
    }
  }

  /**
   * Get pixel density
   */
  private getPixelDensity(): number {
    try {
      // This would typically use PixelRatio from react-native
      return 2.0; // Default assumption
    } catch (error) {
      return 1.0;
    }
  }

  /**
   * Get memory usage (mock implementation)
   */
  private async getMemoryUsage(): Promise<number> {
    try {
      // This would require native modules to get actual memory usage
      return 0; // Placeholder
    } catch (error) {
      return 0;
    }
  }

  /**
   * Get battery level (mock implementation)
   */
  private async getBatteryLevel(): Promise<number> {
    try {
      // This would require react-native-battery or similar
      return 1.0; // Placeholder (100%)
    } catch (error) {
      return 1.0;
    }
  }
}

// Singleton instance
export const deviceMetadataCollector = new DeviceMetadataCollector();

// Convenience functions
export async function collectBasicDeviceMetadata(): Promise<DeviceMetadata> {
  return deviceMetadataCollector.collectBasicMetadata();
}

export async function collectDeviceMetadata(extended: boolean = false): Promise<DeviceMetadata | ExtendedDeviceMetadata> {
  if (extended) {
    return deviceMetadataCollector.collectExtendedMetadata();
  }
  return deviceMetadataCollector.collectBasicMetadata();
}

export async function validateDeviceForTasks(): Promise<DeviceValidation> {
  return deviceMetadataCollector.validateDeviceForTasks();
}