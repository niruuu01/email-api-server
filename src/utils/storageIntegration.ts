import { dataStorageManager, DataType } from './dataStorageManager';

// Storage integration manager to connect existing systems with new backup system
class StorageIntegrationManager {
  private isInitialized: boolean = false;
  private syncInterval: NodeJS.Timeout | null = null;

  // Initialize the integration system
  async initialize(): Promise<void> {
    try {
      // Check if data storage manager is initialized
      const status = dataStorageManager.getBackupStatus();
      if (!status.isInitialized) {
        console.log('⚠️ Data Storage Manager not initialized, skipping integration');
        return;
      }

      this.isInitialized = true;
      this.startSyncProcess();
      
      console.log('✅ Storage Integration Manager initialized successfully');
    } catch (error) {
      console.error('❌ Failed to initialize Storage Integration Manager:', error);
    }
  }

  // Start the sync process
  private startSyncProcess(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }

    // Sync every 5 minutes to ensure data consistency
    this.syncInterval = setInterval(async () => {
      try {
        await this.syncAllData();
      } catch (error) {
        console.error('❌ Data sync failed:', error);
      }
    }, 5 * 60 * 1000);

    console.log('🔄 Storage sync process started (every 5 minutes)');
  }

  // Sync all data between localStorage and file system
  async syncAllData(): Promise<void> {
    if (!this.isInitialized) return;

    try {
      console.log('🔄 Starting data synchronization...');
      
      // Sync each data type
      await this.syncDataType(DataType.ORDERS);
      await this.syncDataType(DataType.KOTS);
      await this.syncDataType(DataType.INVENTORY);
      await this.syncDataType(DataType.STAFF);
      await this.syncDataType(DataType.CUSTOMERS);
      await this.syncDataType(DataType.SETTINGS);
      await this.syncDataType(DataType.ANALYTICS);
      await this.syncDataType(DataType.PAYMENTS);
      
      console.log('✅ Data synchronization completed');
    } catch (error) {
      console.error('❌ Data synchronization failed:', error);
    }
  }

  // Sync a specific data type
  private async syncDataType(type: DataType): Promise<void> {
    try {
      // Get data from localStorage
      const localData = localStorage.getItem(type);
      if (!localData) return;

      // Parse the data
      const parsedData = JSON.parse(localData);
      
      // Save to file system via data storage manager
      await dataStorageManager.saveData(type, parsedData);
      
      console.log(`✅ Synced ${type} data`);
    } catch (error) {
      console.error(`❌ Failed to sync ${type} data:`, error);
    }
  }

  // Load data from file system to localStorage
  async loadDataToLocalStorage(type: DataType): Promise<any> {
    try {
      if (!this.isInitialized) {
        // Fallback to localStorage only
        const localData = localStorage.getItem(type);
        return localData ? JSON.parse(localData) : null;
      }

      // Try to load from file system first
      const fileData = await dataStorageManager.loadData(type);
      if (fileData) {
        // Update localStorage with file data
        localStorage.setItem(type, JSON.stringify(fileData));
        return fileData;
      }

      // Fallback to localStorage
      const localData = localStorage.getItem(type);
      return localData ? JSON.parse(localData) : null;
    } catch (error) {
      console.error(`❌ Failed to load ${type} data:`, error);
      
      // Fallback to localStorage
      const localData = localStorage.getItem(type);
      return localData ? JSON.parse(localData) : null;
    }
  }

  // Save data to both localStorage and file system
  async saveData(type: DataType, data: any): Promise<void> {
    try {
      // Save to localStorage first (fast access)
      localStorage.setItem(type, JSON.stringify(data));
      
      // Save to file system if integration is initialized
      if (this.isInitialized) {
        await dataStorageManager.saveData(type, data);
      }
    } catch (error) {
      console.error(`❌ Failed to save ${type} data:`, error);
      throw error;
    }
  }

  // Get data with automatic fallback
  async getData(type: DataType): Promise<any> {
    try {
      // Try localStorage first
      const localData = localStorage.getItem(type);
      if (localData) {
        return JSON.parse(localData);
      }

      // If not in localStorage and integration is initialized, try file system
      if (this.isInitialized) {
        const fileData = await dataStorageManager.loadData(type);
        if (fileData) {
          // Update localStorage for future use
          localStorage.setItem(type, JSON.stringify(fileData));
          return fileData;
        }
      }

      return null;
    } catch (error) {
      console.error(`❌ Failed to get ${type} data:`, error);
      return null;
    }
  }

  // Check if integration is ready
  isReady(): boolean {
    return this.isInitialized && dataStorageManager.getBackupStatus().isInitialized;
  }

  // Get integration status
  getStatus(): {
    isInitialized: boolean;
    dataStorageReady: boolean;
    lastSyncTime: number;
  } {
    return {
      isInitialized: this.isInitialized,
      dataStorageReady: dataStorageManager.getBackupStatus().isInitialized,
      lastSyncTime: Date.now() // This would be tracked in a real implementation
    };
  }

  // Stop the integration manager
  stop(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
    this.isInitialized = false;
    console.log('🛑 Storage Integration Manager stopped');
  }
}

// Create singleton instance
export const storageIntegration = new StorageIntegrationManager();

// Export for use in other files
export default storageIntegration;
