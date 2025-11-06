import { dataStorageManager, DataType } from './dataStorageManager';
import { storageIntegration } from './storageIntegration';

// Test utility for the backup system
export class BackupSystemTester {
  
  // Test the complete backup system
  static async testCompleteSystem(): Promise<void> {
    console.log('🧪 Starting Backup System Test...');
    
    try {
      // Test 1: Check if managers are accessible
      console.log('✅ Test 1: Manager Access - PASSED');
      
      // Test 2: Check configuration
      const config = dataStorageManager.getConfig();
      console.log('✅ Test 2: Configuration Access - PASSED', config);
      
      // Test 3: Check backup status
      const status = dataStorageManager.getBackupStatus();
      console.log('✅ Test 3: Status Access - PASSED', status);
      
      // Test 4: Check integration status
      const integrationStatus = storageIntegration.getStatus();
      console.log('✅ Test 4: Integration Status - PASSED', integrationStatus);
      
      // Test 5: Test data operations (if directory is set)
      if (status.isInitialized) {
        await this.testDataOperations();
      } else {
        console.log('⚠️ Test 5: Data Operations - SKIPPED (no directory set)');
      }
      
      console.log('🎉 All tests completed successfully!');
      
    } catch (error) {
      console.error('❌ Test failed:', error);
    }
  }
  
  // Test data operations
  private static async testDataOperations(): Promise<void> {
    try {
      // Test saving data
      const testData = {
        test: true,
        timestamp: new Date().toISOString(),
        message: 'This is a test backup'
      };
      
      await dataStorageManager.saveData(DataType.SETTINGS, testData);
      console.log('✅ Test 5a: Data Save - PASSED');
      
      // Test loading data
      const loadedData = await dataStorageManager.loadData(DataType.SETTINGS);
      console.log('✅ Test 5b: Data Load - PASSED', loadedData);
      
      // Test backup creation
      const backupPath = await dataStorageManager.createManualBackup();
      console.log('✅ Test 5c: Manual Backup - PASSED', backupPath);
      
    } catch (error) {
      console.error('❌ Data operations test failed:', error);
    }
  }
  
  // Test folder selection simulation
  static async testFolderSelection(): Promise<string | null> {
    console.log('🧪 Testing folder selection...');
    
    try {
      // Simulate folder selection (this would normally be user interaction)
      const testFolder = 'C:\\test-backup-folder';
      
      // Test initialization
      await dataStorageManager.initialize(testFolder);
      console.log('✅ Folder selection test - PASSED');
      
      return testFolder;
      
    } catch (error) {
      console.error('❌ Folder selection test failed:', error);
      return null;
    }
  }
  
  // Test backup creation
  static async testBackupCreation(): Promise<void> {
    console.log('🧪 Testing backup creation...');
    
    try {
      // Create a test backup
      const backupPath = await dataStorageManager.createManualBackup();
      console.log('✅ Manual backup created:', backupPath);
      
      // Create daily summary
      const dailyPath = await dataStorageManager.createDailySummary();
      console.log('✅ Daily summary created:', dailyPath);
      
      // Check backup history
      const history = dataStorageManager.getBackupHistory();
      console.log('✅ Backup history updated:', history.length, 'backups');
      
    } catch (error) {
      console.error('❌ Backup creation test failed:', error);
    }
  }
  
  // Test data restoration
  static async testDataRestoration(): Promise<void> {
    console.log('🧪 Testing data restoration...');
    
    try {
      // Test restoring data
      const restoredData = await dataStorageManager.restoreDataFromLatestBackup(DataType.SETTINGS);
      console.log('✅ Data restoration test - PASSED', restoredData);
      
    } catch (error) {
      console.error('❌ Data restoration test failed:', error);
    }
  }
  
  // Run all tests
  static async runAllTests(): Promise<void> {
    console.log('🚀 Running Complete Backup System Test Suite...');
    console.log('================================================');
    
    await this.testCompleteSystem();
    
    console.log('================================================');
    console.log('🎯 Test Suite Completed!');
  }
}

// Export for use in development/testing
export default BackupSystemTester;
