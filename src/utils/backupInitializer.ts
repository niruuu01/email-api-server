// Backup System Initializer
// This file handles the proper initialization of the backup system

import { dataStorageManager } from './dataStorageManager';
import { businessDateManager } from './businessDateUtils';
import SimpleBackup from './simpleBackup';

export class BackupInitializer {
  private static isInitialized = false;
  private static initializationPromise: Promise<void> | null = null;

  // Initialize the backup system
  static async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    if (this.initializationPromise) {
      return this.initializationPromise;
    }

    this.initializationPromise = this.performInitialization();
    return this.initializationPromise;
  }

  // Perform the actual initialization
  private static async performInitialization(): Promise<void> {
    try {
      console.log('🔄 Initializing backup system...');

      // Step 1: Initialize business date manager
      console.log('📅 Initializing business date manager...');
      // Business date manager is already initialized as a singleton
      // Expose it to window for SimpleBackup to access
      (window as any).businessDateManager = businessDateManager;
      
      // Step 2: Initialize data storage manager with a default directory
      console.log('💾 Initializing data storage manager...');
      const defaultDirectory = 'zaika-data';
      await dataStorageManager.initialize(defaultDirectory);
      
      // Step 3: Test backup system
      console.log('🧪 Testing backup system...');
      await this.testBackupSystem();
      
      // Step 4: Mark as initialized
      this.isInitialized = true;
      
      console.log('✅ Backup system initialized successfully');
      
    } catch (error) {
      console.error('❌ Failed to initialize backup system:', error);
      this.initializationPromise = null;
      throw error;
    }
  }

  // Test the backup system
  private static async testBackupSystem(): Promise<void> {
    try {
      // Test SimpleBackup
      const backupInfo = SimpleBackup.getBackupInfo();
      console.log('📊 Backup info:', backupInfo);
      
      // Test data storage manager
      const status = dataStorageManager.getBackupStatus();
      console.log('📊 Storage status:', status);
      
      // Test business date manager
      const businessDate = businessDateManager.getFormattedBusinessDate();
      console.log('📅 Business date:', businessDate);
      
    } catch (error) {
      console.warn('⚠️ Backup system test failed:', error);
      // Don't throw here, just log the warning
    }
  }

  // Check if system is initialized
  static isSystemInitialized(): boolean {
    return this.isInitialized;
  }

  // Force re-initialization
  static async reinitialize(): Promise<void> {
    this.isInitialized = false;
    this.initializationPromise = null;
    await this.initialize();
  }

  // Get initialization status
  static getInitializationStatus(): {
    isInitialized: boolean;
    hasPromise: boolean;
  } {
    return {
      isInitialized: this.isInitialized,
      hasPromise: this.initializationPromise !== null
    };
  }
}

// Auto-initialize when this module is imported
// This ensures the backup system is ready when the app starts
BackupInitializer.initialize().catch(error => {
  console.error('❌ Auto-initialization of backup system failed:', error);
});

export default BackupInitializer;
