// Simple backup utility for Zaika
// This creates JSON files that can be easily imported
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export interface BackupData {
  orders: any[];
  kots: any[];
  inventory: any[];
  staff: any[];
  customers: any[];
  settings: any;
  analytics: any;
  payments: any[];
  metadata: {
    backupTimestamp: string;
    businessDate: string;
    version: string;
    dataTypes: string[];
  };
}

export class SimpleBackup {
  
  // Create a complete backup of all data
  static createBackup(): BackupData {
    const backup: BackupData = {
      orders: this.getOrdersData(),
      kots: this.getKOTsData(),
      inventory: this.getInventoryData(),
      staff: this.getStaffData(),
      customers: this.getCustomersData(),
      settings: this.getSettingsData(),
      analytics: this.getAnalyticsData(),
      payments: this.getPaymentsData(),
      metadata: {
        backupTimestamp: new Date().toISOString(),
        businessDate: this.getBusinessDate(),
        version: '1.0.0',
        dataTypes: ['orders', 'kots', 'inventory', 'staff', 'customers', 'settings', 'analytics', 'payments']
      }
    };
    
    return backup;
  }
  
  // Get orders data from your project storage
  private static getOrdersData(): any[] {
    try {
      // Try multiple storage locations where orders might be stored
      const orders = 
        this.getData('orders') || 
        this.getData('orderData') || 
        this.getData('restaurantOrders') ||
        this.getData('currentOrders') ||
        this.getData('completedOrders') ||
        [];
      
      console.log('📊 Found orders:', orders.length);
      return orders;
    } catch (error) {
      console.warn('⚠️ Could not get orders data:', error);
      return [];
    }
  }
  
  // Get KOTs data from your project storage
  private static getKOTsData(): any[] {
    try {
      const kots = 
        this.getData('kots') || 
        this.getData('kotData') || 
        this.getData('kitchenOrders') ||
        this.getData('activeKOTs') ||
        this.getData('completedKOTs') ||
        [];
      
      console.log('📊 Found KOTs:', kots.length);
      return kots;
    } catch (error) {
      console.warn('⚠️ Could not get KOTs data:', error);
      return [];
    }
  }
  
  // Get inventory data from your project storage
  private static getInventoryData(): any[] {
    try {
      const inventory = 
        this.getData('inventory') || 
        this.getData('inventoryData') || 
        this.getData('stockItems') ||
        this.getData('menuItems') ||
        this.getData('products') ||
        [];
      
      console.log('📊 Found inventory items:', inventory.length);
      return inventory;
    } catch (error) {
      console.warn('⚠️ Could not get inventory data:', error);
      return [];
    }
  }
  
  // Get staff data from your project storage
  private static getStaffData(): any[] {
    try {
      const staff = 
        this.getData('staff') || 
        this.getData('staffData') || 
        this.getData('employees') ||
        this.getData('workers') ||
        this.getData('team') ||
        [];
      
      console.log('📊 Found staff members:', staff.length);
      return staff;
    } catch (error) {
      console.warn('⚠️ Could not get staff data:', error);
      return [];
    }
  }
  
  // Get customers data from your project storage
  private static getCustomersData(): any[] {
    try {
      const customers = 
        this.getData('customers') || 
        this.getData('customerData') || 
        this.getData('customerList') ||
        this.getData('guests') ||
        this.getData('clients') ||
        [];
      
      console.log('📊 Found customers:', customers.length);
      return customers;
    } catch (error) {
      console.warn('⚠️ Could not get customers data:', error);
      return [];
    }
  }
  
  // Get settings data from your project storage
  private static getSettingsData(): any {
    try {
      const settings = 
        this.getData('settings') || 
        this.getData('appSettings') || 
        this.getData('restaurantSettings') ||
        this.getData('configuration') ||
        this.getData('preferences') ||
        {};
      
      console.log('📊 Found settings:', Object.keys(settings).length, 'keys');
      return settings;
    } catch (error) {
      console.warn('⚠️ Could not get settings data:', error);
      return {};
    }
  }
  
  // Get analytics data from your project storage
  private static getAnalyticsData(): any {
    try {
      const analytics = 
        this.getData('analytics') || 
        this.getData('analyticsData') || 
        this.getData('salesAnalytics') ||
        this.getData('reports') ||
        this.getData('statistics') ||
        {};
      
      console.log('📊 Found analytics data:', Object.keys(analytics).length, 'keys');
      return analytics;
    } catch (error) {
      console.warn('⚠️ Could not get analytics data:', error);
      return {};
    }
  }
  
  // Get payments data from your project storage
  private static getPaymentsData(): any[] {
    try {
      const payments = 
        this.getData('payments') || 
        this.getData('paymentData') || 
        this.getData('transactions') ||
        this.getData('bills') ||
        this.getData('receipts') ||
        [];
      
      console.log('📊 Found payments:', payments.length);
      return payments;
    } catch (error) {
      console.warn('⚠️ Could not get payments data:', error);
      return [];
    }
  }
  
  // Export backup to JSON file
  static async exportBackup(): Promise<void> {
    try {
      console.log('🔄 Creating backup...');
      const backup = this.createBackup();
      
      // Log what we found
      console.log('📋 Backup Summary:');
      console.log(`  - Orders: ${backup.orders.length}`);
      console.log(`  - KOTs: ${backup.kots.length}`);
      console.log(`  - Inventory: ${backup.inventory.length}`);
      console.log(`  - Staff: ${backup.staff.length}`);
      console.log(`  - Customers: ${backup.customers.length}`);
      console.log(`  - Settings: ${Object.keys(backup.settings).length} keys`);
      console.log(`  - Analytics: ${Object.keys(backup.analytics).length} keys`);
      console.log(`  - Payments: ${backup.payments.length}`);
      
      const fileName = `zaika-backup-${new Date().toISOString().split('T')[0]}.json`;
      const dataStr = JSON.stringify(backup, null, 2);
      
      if (Capacitor.isNativePlatform()) {
        // Write file to app-accessible documents directory and open Android share sheet
        const path = fileName; // Use simple filename to avoid directory issues
        console.log('📱 Writing backup to device filesystem:', { path, directory: 'Documents' });
        
        try {
          // Check and request permissions if needed
          const permissions = await Filesystem.checkPermissions();
          console.log('📋 Filesystem permissions:', permissions);
          
          if (permissions.publicStorage !== 'granted') {
            console.log('🔐 Requesting filesystem permissions...');
            const requestResult = await Filesystem.requestPermissions();
            console.log('🔐 Permission request result:', requestResult);
          }
          
          // Write the backup file
          const writeResult = await Filesystem.writeFile({
            path,
            data: dataStr,
            directory: Directory.Documents,
            encoding: Encoding.UTF8,
            recursive: true
          });
          console.log('📝 File write result:', writeResult);
          
          // Get the file URI for sharing
          const uriResult = await Filesystem.getUri({ path, directory: Directory.Documents });
          console.log('🔗 Backup file URI:', uriResult.uri);
          
          // Verify file was created by checking if it exists
          try {
            const statResult = await Filesystem.stat({ path, directory: Directory.Documents });
            console.log('📊 File stats:', statResult);
          } catch (statError) {
            console.error('❌ File verification failed:', statError);
          }
          
          // Share the file
          await Share.share({
            title: 'Zaikaa Backup',
            text: 'JSON backup file created successfully',
            url: uriResult.uri
          });
          console.log('✅ Backup saved and share sheet opened on Android/iOS');
        } catch (nativeError) {
          console.error('❌ Native backup failed:', nativeError);
          throw nativeError;
        }
      } else {
        // Web download via anchor element
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(dataBlob);
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        console.log('✅ Backup downloaded in browser');
      }
    } catch (error) {
      console.error('❌ Failed to export backup:', error);
      throw error;
    }
  }
  
  // Import backup from JSON file
  static importBackup(file: File): Promise<void> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      
      reader.onload = (e) => {
        try {
          const backup: BackupData = JSON.parse(e.target?.result as string);
          
          // Validate backup data
          if (!backup.metadata || !backup.metadata.dataTypes) {
            throw new Error('Invalid backup file format - missing metadata');
          }
          
          console.log('🔄 Importing backup...');
          console.log(`📋 Backup file: ${file.name}`);
          console.log(`📋 Backup version: ${backup.metadata.version || 'Unknown'}`);
          console.log(`📋 Backup date: ${backup.metadata.backupTimestamp || 'Unknown'}`);
          console.log(`📋 Business date: ${backup.metadata.businessDate || 'Unknown'}`);
          console.log(`📋 Data types: ${backup.metadata.dataTypes.join(', ')}`);
          
          // Log what we're about to import
          console.log('📊 Data to import:');
          console.log(`  - Orders: ${backup.orders?.length || 0} items`);
          console.log(`  - KOTs: ${backup.kots?.length || 0} items`);
          console.log(`  - Inventory: ${backup.inventory?.length || 0} items`);
          console.log(`  - Staff: ${backup.staff?.length || 0} items`);
          console.log(`  - Customers: ${backup.customers?.length || 0} items`);
          console.log(`  - Settings: ${Object.keys(backup.settings || {}).length} keys`);
          console.log(`  - Analytics: ${Object.keys(backup.analytics || {}).length} keys`);
          console.log(`  - Payments: ${backup.payments?.length || 0} items`);
          
          // Import each data type
          this.importData('orders', backup.orders);
          this.importData('kots', backup.kots);
          this.importData('inventory', backup.inventory);
          this.importData('staff', backup.staff);
          this.importData('customers', backup.customers);
          this.importData('settings', backup.settings);
          this.importData('analytics', backup.analytics);
          this.importData('payments', backup.payments);
          
          // Update last backup time
          localStorage.setItem('lastBackupTime', new Date().toISOString());
          
          // Trigger a custom event to notify the app that data has been imported
          window.dispatchEvent(new CustomEvent('backupImported', {
            detail: {
              backupFile: file.name,
              dataTypes: backup.metadata.dataTypes,
              timestamp: new Date().toISOString()
            }
          }));
          
          console.log('✅ Backup imported successfully');
          console.log('🔄 Data has been stored in localStorage with multiple key variations');
          console.log('🔄 App should refresh to show imported data');
          
          resolve();
          
        } catch (error) {
          console.error('❌ Failed to import backup:', error);
          reject(error);
        }
      };
      
      reader.onerror = () => {
        reject(new Error('Failed to read backup file'));
      };
      
      reader.readAsText(file);
    });
  }
  
  // Get data from localStorage with better key detection
  private static getData(key: string): any {
    try {
      // Try the exact key first
      let data = localStorage.getItem(key);
      if (data) {
        return JSON.parse(data);
      }
      
      // Try variations of the key
      const variations = [
        key,
        `${key}Data`,
        `${key}List`,
        `restaurant${key.charAt(0).toUpperCase() + key.slice(1)}`,
        `app${key.charAt(0).toUpperCase() + key.slice(1)}`,
        `current${key.charAt(0).toUpperCase() + key.slice(1)}`,
        `active${key.charAt(0).toUpperCase() + key.slice(1)}`,
        `completed${key.charAt(0).toUpperCase() + key.slice(1)}`
      ];
      
      for (const variation of variations) {
        data = localStorage.getItem(variation);
        if (data) {
          console.log(`🔍 Found data with key: ${variation}`);
          return JSON.parse(data);
        }
      }
      
      return null;
    } catch {
      return null;
    }
  }
  
  // Import data to localStorage
  private static importData(key: string, data: any): void {
    try {
      if (data !== null && data !== undefined) {
        // Store with multiple key variations for compatibility
        const dataString = JSON.stringify(data);
        
        // Store with primary key
        localStorage.setItem(key, dataString);
        
        // Store with common variations
        localStorage.setItem(`${key}Data`, dataString);
        localStorage.setItem(`${key}List`, dataString);
        localStorage.setItem(`restaurant${key.charAt(0).toUpperCase() + key.slice(1)}`, dataString);
        localStorage.setItem(`app${key.charAt(0).toUpperCase() + key.slice(1)}`, dataString);
        
        // For specific data types, also store with their expected keys
        if (key === 'orders') {
          localStorage.setItem('orderData', dataString);
          localStorage.setItem('restaurantOrders', dataString);
          localStorage.setItem('currentOrders', dataString);
          localStorage.setItem('completedOrders', dataString);
        } else if (key === 'kots') {
          localStorage.setItem('kotData', dataString);
          localStorage.setItem('kitchenOrders', dataString);
          localStorage.setItem('activeKOTs', dataString);
          localStorage.setItem('completedKOTs', dataString);
        } else if (key === 'inventory') {
          localStorage.setItem('inventoryData', dataString);
          localStorage.setItem('stockItems', dataString);
          localStorage.setItem('menuItems', dataString);
          localStorage.setItem('products', dataString);
        } else if (key === 'staff') {
          localStorage.setItem('staffData', dataString);
          localStorage.setItem('employees', dataString);
          localStorage.setItem('workers', dataString);
          localStorage.setItem('team', dataString);
        } else if (key === 'customers') {
          localStorage.setItem('customerData', dataString);
          localStorage.setItem('customerList', dataString);
          localStorage.setItem('guests', dataString);
          localStorage.setItem('clients', dataString);
        } else if (key === 'settings') {
          localStorage.setItem('appSettings', dataString);
          localStorage.setItem('restaurantSettings', dataString);
          localStorage.setItem('configuration', dataString);
          localStorage.setItem('preferences', dataString);
        } else if (key === 'analytics') {
          localStorage.setItem('analyticsData', dataString);
          localStorage.setItem('salesAnalytics', dataString);
          localStorage.setItem('reports', dataString);
          localStorage.setItem('statistics', dataString);
        } else if (key === 'payments') {
          localStorage.setItem('paymentData', dataString);
          localStorage.setItem('transactions', dataString);
          localStorage.setItem('bills', dataString);
          localStorage.setItem('receipts', dataString);
        }
        
        const itemCount = Array.isArray(data) ? data.length : Object.keys(data).length;
        console.log(`✅ Imported ${key} data (${itemCount} items) to multiple storage keys`);
      }
    } catch (error) {
      console.warn(`⚠️ Failed to import ${key} data:`, error);
    }
  }
  
  // Get business date
  private static getBusinessDate(): string {
    try {
      // Try to get from business date manager
      // Since we can't import here due to circular dependencies, we'll use a different approach
      const businessDateManager = (window as any).businessDateManager;
      if (businessDateManager && businessDateManager.getFormattedBusinessDate) {
        return businessDateManager.getFormattedBusinessDate();
      }
      
      // Fallback to current date
      return new Date().toISOString().split('T')[0];
    } catch (error) {
      console.warn('⚠️ Could not get business date:', error);
      return new Date().toISOString().split('T')[0];
    }
  }
  
  // Get backup info
  static getBackupInfo(): {
    totalOrders: number;
    totalKOTs: number;
    totalInventory: number;
    totalStaff: number;
    totalCustomers: number;
    lastBackup: string | null;
  } {
    const orders = this.getOrdersData();
    const kots = this.getKOTsData();
    const inventory = this.getInventoryData();
    const staff = this.getStaffData();
    const customers = this.getCustomersData();
    
    return {
      totalOrders: orders.length,
      totalKOTs: kots.length,
      totalInventory: inventory.length,
      totalStaff: staff.length,
      totalCustomers: customers.length,
      lastBackup: localStorage.getItem('lastBackupTime')
    };
  }
  
  // Create scheduled backup (every 30 minutes)
  static startScheduledBackup(): void {
    // Clear existing interval
    if ((window as any).backupInterval) {
      clearInterval((window as any).backupInterval);
    }
    
    // Create new interval
    (window as any).backupInterval = setInterval(() => {
      try {
        const backup = this.createBackup();
        const backupKey = `scheduled_backup_${Date.now()}`;
        localStorage.setItem(backupKey, JSON.stringify(backup));
        localStorage.setItem('lastBackupTime', new Date().toISOString());
        
        console.log('🔄 Scheduled backup created');
        
        // Cleanup old scheduled backups (keep last 48)
        this.cleanupOldScheduledBackups();
        
      } catch (error) {
        console.error('❌ Scheduled backup failed:', error);
      }
    }, 30 * 60 * 1000); // 30 minutes
    
    console.log('🔄 Scheduled backup started (every 30 minutes)');
  }
  
  // Stop scheduled backup
  static stopScheduledBackup(): void {
    if ((window as any).backupInterval) {
      clearInterval((window as any).backupInterval);
      (window as any).backupInterval = null;
      console.log('🛑 Scheduled backup stopped');
    }
  }
  
  // Cleanup old scheduled backups
  private static cleanupOldScheduledBackups(): void {
    try {
      const backupKeys = Object.keys(localStorage).filter(key => key.startsWith('scheduled_backup_'));
      
      if (backupKeys.length > 48) {
        // Sort by timestamp (oldest first)
        backupKeys.sort();
        
        // Remove oldest backups
        const toRemove = backupKeys.slice(0, backupKeys.length - 48);
        toRemove.forEach(key => localStorage.removeItem(key));
        
        console.log(`🧹 Cleaned up ${toRemove.length} old scheduled backups`);
      }
    } catch (error) {
      console.warn('⚠️ Failed to cleanup old backups:', error);
    }
  }
  
  // Debug: List all localStorage keys to help find data
  static debugLocalStorage(): void {
    console.log('🔍 Debugging localStorage...');
    const keys = Object.keys(localStorage);
    console.log('📋 All localStorage keys:', keys);
    
    // Check for data in each key
    keys.forEach(key => {
      try {
        const data = localStorage.getItem(key);
        if (data) {
          const parsed = JSON.parse(data);
          if (Array.isArray(parsed)) {
            console.log(`📊 ${key}: Array with ${parsed.length} items`);
          } else if (typeof parsed === 'object' && parsed !== null) {
            console.log(`📊 ${key}: Object with ${Object.keys(parsed).length} keys`);
          } else {
            console.log(`📊 ${key}: ${typeof parsed} value`);
          }
        }
      } catch (error) {
        console.log(`📊 ${key}: Non-JSON data`);
      }
    });
  }

  // Create a test backup with sample data
  static createTestBackup(): void {
    console.log('🧪 Creating test backup with sample data...');
    
    const testBackup: BackupData = {
      orders: [
        {
          id: 'test-order-1',
          items: [{ name: 'Test Item 1', price: 100, quantity: 1 }],
          total: 100,
          timestamp: new Date().toISOString(),
          status: 'completed'
        },
        {
          id: 'test-order-2',
          items: [{ name: 'Test Item 2', price: 150, quantity: 2 }],
          total: 300,
          timestamp: new Date().toISOString(),
          status: 'pending'
        }
      ],
      kots: [
        {
          id: 'test-kot-1',
          orderId: 'test-order-1',
          items: [{ name: 'Test Item 1', quantity: 1 }],
          timestamp: new Date().toISOString(),
          status: 'completed'
        }
      ],
      inventory: [
        {
          id: 'test-item-1',
          name: 'Test Inventory Item',
          quantity: 50,
          price: 25.00,
          category: 'Test Category'
        }
      ],
      staff: [
        {
          id: 'test-staff-1',
          name: 'Test Staff Member',
          role: 'waiter',
          pin: '1234',
          active: true
        }
      ],
      customers: [
        {
          id: 'test-customer-1',
          name: 'Test Customer',
          phone: '1234567890',
          email: 'test@example.com'
        }
      ],
      settings: {
        restaurantName: 'Test Restaurant',
        currency: 'INR',
        taxRate: 0.18,
        serviceCharge: 0.10
      },
      analytics: {
        totalSales: 1000,
        totalOrders: 10,
        averageOrderValue: 100
      },
      payments: [
        {
          id: 'test-payment-1',
          orderId: 'test-order-1',
          amount: 100,
          method: 'cash',
          timestamp: new Date().toISOString()
        }
      ],
      metadata: {
        backupTimestamp: new Date().toISOString(),
        businessDate: new Date().toISOString().split('T')[0],
        version: '1.0.0',
        dataTypes: ['orders', 'kots', 'inventory', 'staff', 'customers', 'settings', 'analytics', 'payments']
      }
    };
    
    // Export the test backup
    const dataStr = JSON.stringify(testBackup, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    
    const link = document.createElement('a');
    link.href = URL.createObjectURL(dataBlob);
    link.download = `test-backup-${new Date().toISOString().split('T')[0]}.json`;
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    console.log('✅ Test backup created and downloaded');
  }
}

export default SimpleBackup;
