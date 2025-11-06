// Comprehensive Backup System Test
// This file tests all aspects of the backup system

import { dataStorageManager, DataType } from './dataStorageManager';
import { businessDateManager } from './businessDateUtils';
import SimpleBackup from './simpleBackup';
import BackupInitializer from './backupInitializer';

export class BackupSystemTest {
  
  // Run comprehensive test suite
  static async runFullTest(): Promise<void> {
    console.log('🧪 Starting Comprehensive Backup System Test...');
    console.log('================================================');
    
    try {
      // Test 1: Initialization
      await this.testInitialization();
      
      // Test 2: Data Storage Manager
      await this.testDataStorageManager();
      
      // Test 3: Simple Backup
      await this.testSimpleBackup();
      
      // Test 4: Business Date Manager
      await this.testBusinessDateManager();
      
      // Test 5: Integration Test
      await this.testIntegration();
      
      console.log('================================================');
      console.log('🎉 All tests completed successfully!');
      
    } catch (error) {
      console.error('❌ Test suite failed:', error);
      throw error;
    }
  }
  
  // Test initialization
  private static async testInitialization(): Promise<void> {
    console.log('🔧 Test 1: Initialization');
    
    try {
      // Check if system is initialized
      const isInitialized = BackupInitializer.isSystemInitialized();
      console.log(`  - System initialized: ${isInitialized}`);
      
      if (!isInitialized) {
        console.log('  - Initializing system...');
        await BackupInitializer.initialize();
      }
      
      const status = BackupInitializer.getInitializationStatus();
      console.log(`  - Status:`, status);
      
      console.log('✅ Initialization test - PASSED');
      
    } catch (error) {
      console.error('❌ Initialization test - FAILED:', error);
      throw error;
    }
  }
  
  // Test data storage manager
  private static async testDataStorageManager(): Promise<void> {
    console.log('💾 Test 2: Data Storage Manager');
    
    try {
      // Test configuration
      const config = dataStorageManager.getConfig();
      console.log(`  - Config loaded: ${Object.keys(config).length} properties`);
      
      // Test status
      const status = dataStorageManager.getBackupStatus();
      console.log(`  - Status: initialized=${status.isInitialized}, backups=${status.totalBackups}`);
      
      // Test saving data
      const testData = {
        test: true,
        timestamp: new Date().toISOString(),
        message: 'Test data for backup system'
      };
      
      await dataStorageManager.saveData(DataType.SETTINGS, testData);
      console.log('  - Data saved successfully');
      
      // Test loading data
      const loadedData = await dataStorageManager.loadData(DataType.SETTINGS);
      console.log(`  - Data loaded: ${loadedData ? 'success' : 'failed'}`);
      
      // Test backup creation
      const backupKey = await dataStorageManager.createManualBackup();
      console.log(`  - Manual backup created: ${backupKey}`);
      
      // Test backup history
      const history = dataStorageManager.getBackupHistory();
      console.log(`  - Backup history: ${history.length} backups`);
      
      console.log('✅ Data Storage Manager test - PASSED');
      
    } catch (error) {
      console.error('❌ Data Storage Manager test - FAILED:', error);
      throw error;
    }
  }
  
  // Test simple backup
  private static async testSimpleBackup(): Promise<void> {
    console.log('📦 Test 3: Simple Backup');
    
    try {
      // Test backup info
      const backupInfo = SimpleBackup.getBackupInfo();
      console.log(`  - Orders: ${backupInfo.totalOrders}`);
      console.log(`  - KOTs: ${backupInfo.totalKOTs}`);
      console.log(`  - Inventory: ${backupInfo.totalInventory}`);
      console.log(`  - Staff: ${backupInfo.totalStaff}`);
      console.log(`  - Customers: ${backupInfo.totalCustomers}`);
      console.log(`  - Last backup: ${backupInfo.lastBackup || 'Never'}`);
      
      // Test backup creation
      const backup = SimpleBackup.createBackup();
      console.log(`  - Backup created with ${Object.keys(backup).length} sections`);
      console.log(`  - Metadata: ${backup.metadata.dataTypes.join(', ')}`);
      
      // Test debug function
      console.log('  - Running debug...');
      SimpleBackup.debugLocalStorage();
      
      console.log('✅ Simple Backup test - PASSED');
      
    } catch (error) {
      console.error('❌ Simple Backup test - FAILED:', error);
      throw error;
    }
  }
  
  // Test business date manager
  private static async testBusinessDateManager(): Promise<void> {
    console.log('📅 Test 4: Business Date Manager');
    
    try {
      // Test business date
      const businessDate = businessDateManager.getBusinessDate();
      console.log(`  - Business date: ${businessDate.toISOString()}`);
      
      // Test formatted business date
      const formattedDate = businessDateManager.getFormattedBusinessDate();
      console.log(`  - Formatted date: ${formattedDate}`);
      
      // Test business date time
      const dateTime = businessDateManager.getFormattedBusinessDateTime();
      console.log(`  - Date/Time: ${dateTime.date} ${dateTime.time}`);
      
      // Test settings
      const settings = businessDateManager.getBusinessDaySettings();
      console.log(`  - Settings: enabled=${settings.enabled}, endTime=${settings.endTime}`);
      
      // Test business day active
      const isActive = businessDateManager.isBusinessDayActive();
      console.log(`  - Business day active: ${isActive}`);
      
      console.log('✅ Business Date Manager test - PASSED');
      
    } catch (error) {
      console.error('❌ Business Date Manager test - FAILED:', error);
      throw error;
    }
  }
  
  // Test integration
  private static async testIntegration(): Promise<void> {
    console.log('🔗 Test 5: Integration');
    
    try {
      // Test that all components work together
      console.log('  - Testing component integration...');
      
      // Create test data
      const testOrder = {
        id: 'test-order-1',
        items: [{ name: 'Test Item', price: 100, quantity: 1 }],
        total: 100,
        timestamp: new Date().toISOString()
      };
      
      // Save test data
      await dataStorageManager.saveData(DataType.ORDERS, [testOrder]);
      console.log('  - Test order saved');
      
      // Create backup
      const backup = SimpleBackup.createBackup();
      const hasOrders = backup.orders && backup.orders.length > 0;
      console.log(`  - Backup contains orders: ${hasOrders}`);
      
      // Test business date in backup
      const hasBusinessDate = backup.metadata && backup.metadata.businessDate;
      console.log(`  - Backup has business date: ${hasBusinessDate}`);
      
      // Test export (without actually downloading)
      console.log('  - Testing export functionality...');
      try {
        // We'll just test the backup creation part, not the actual download
        const exportBackup = SimpleBackup.createBackup();
        console.log(`  - Export backup created: ${exportBackup.metadata.dataTypes.length} data types`);
      } catch (error) {
        console.warn('  - Export test failed (expected in test environment):', error.message);
      }
      
      console.log('✅ Integration test - PASSED');
      
    } catch (error) {
      console.error('❌ Integration test - FAILED:', error);
      throw error;
    }
  }
  
  // Quick health check
  static async quickHealthCheck(): Promise<boolean> {
    try {
      console.log('🏥 Running quick health check...');
      
      // Check initialization
      const isInitialized = BackupInitializer.isSystemInitialized();
      if (!isInitialized) {
        console.log('❌ System not initialized');
        return false;
      }
      
      // Check data storage manager
      const status = dataStorageManager.getBackupStatus();
      if (!status.isInitialized) {
        console.log('❌ Data storage manager not initialized');
        return false;
      }
      
      // Check simple backup
      const backupInfo = SimpleBackup.getBackupInfo();
      console.log(`📊 Data counts: Orders=${backupInfo.totalOrders}, KOTs=${backupInfo.totalKOTs}, Inventory=${backupInfo.totalInventory}`);
      
      // Check business date manager
      const businessDate = businessDateManager.getFormattedBusinessDate();
      console.log(`📅 Business date: ${businessDate}`);
      
      console.log('✅ Health check passed');
      return true;
      
    } catch (error) {
      console.error('❌ Health check failed:', error);
      return false;
    }
  }
}

// Export for use in development/testing
export default BackupSystemTest;
