import { businessDateManager } from './businessDateUtils';

// Data types for organized storage
export enum DataType {
  ORDERS = 'orders',
  KOTS = 'kots',
  INVENTORY = 'inventory',
  STAFF = 'staff',
  CUSTOMERS = 'customers',
  SETTINGS = 'settings',
  ANALYTICS = 'analytics',
  PAYMENTS = 'payments'
}

// Backup types
export enum BackupType {
  HOURLY = 'hourly',
  DAILY = 'daily',
  MANUAL = 'manual',
  CRITICAL = 'critical'
}

// Backup file information
export interface BackupFile {
  id: string;
  filename: string;
  type: BackupType;
  timestamp: string;
  size: number;
  dataTypes: DataType[];
  businessDate: string;
  isCompressed: boolean;
}

// Data storage configuration
export interface DataStorageConfig {
  dataDirectory: string;
  autoBackupEnabled: boolean;
  hourlyBackupInterval: number; // minutes
  maxHourlyBackups: number;
  maxDailyBackups: number;
  compressOldBackups: boolean;
  criticalDataBackup: boolean;
}

// Default configuration
const DEFAULT_CONFIG: DataStorageConfig = {
  dataDirectory: '',
  autoBackupEnabled: true,
  hourlyBackupInterval: 30, // 30 minutes
  maxHourlyBackups: 48, // 24 hours worth
  maxDailyBackups: 30, // 30 days worth
  compressOldBackups: true,
  criticalDataBackup: true
};

class DataStorageManager {
  private config: DataStorageConfig;
  private isInitialized: boolean = false;
  private backupHistory: BackupFile[] = [];
  private lastBackupTime: number = 0;
  private backupInterval: NodeJS.Timeout | null = null;
  private criticalDataQueue: Array<{ type: DataType; data: any }> = [];

  constructor() {
    this.config = { ...DEFAULT_CONFIG };
    this.loadConfig();
  }

  // Initialize the data storage system
  async initialize(dataDirectory: string): Promise<void> {
    try {
      this.config.dataDirectory = dataDirectory;
      this.isInitialized = true;
      
      console.log('✅ Data Storage Manager initialized successfully');
      this.saveConfig();
      
      // Start auto backup
      this.startAutoBackup();
    } catch (error) {
      console.error('❌ Failed to initialize Data Storage Manager:', error);
      throw error;
    }
  }

  // Save data to localStorage and create backup
  async saveData(type: DataType, data: any): Promise<void> {
    try {
      // Save to localStorage first (fast access)
      localStorage.setItem(type, JSON.stringify(data));
      
      // Queue for critical data backup if enabled
      if (this.config.criticalDataBackup && this.isCriticalDataType(type)) {
        this.queueCriticalDataBackup(type, data);
      }
      
      // Trigger backup if it's been a while
      if (Date.now() - this.lastBackupTime > this.config.hourlyBackupInterval * 60 * 1000) {
        await this.createBackup(BackupType.HOURLY);
      }
    } catch (error) {
      console.error(`❌ Failed to save data for ${type}:`, error);
      throw error;
    }
  }

  // Load data from localStorage
  async loadData(type: DataType): Promise<any> {
    try {
      const localData = localStorage.getItem(type);
      if (localData) {
        return JSON.parse(localData);
      }
      return null;
    } catch (error) {
      console.error(`❌ Failed to load data for ${type}:`, error);
      return null;
    }
  }

  // Check if data type is critical
  private isCriticalDataType(type: DataType): boolean {
    const criticalTypes = [DataType.ORDERS, DataType.PAYMENTS, DataType.KOTS];
    return criticalTypes.includes(type);
  }

  // Queue critical data for immediate backup
  private queueCriticalDataBackup(type: DataType, data: any): void {
    this.criticalDataQueue.push({ type, data });
    
    // Process critical data queue immediately
    setTimeout(() => this.processCriticalDataQueue(), 1000);
  }

  // Process critical data backup queue
  private async processCriticalDataQueue(): Promise<void> {
    if (this.criticalDataQueue.length === 0) return;

    try {
      const criticalData = { ...this.criticalDataQueue[0] };
      this.criticalDataQueue.shift();

      await this.createCriticalDataBackup(criticalData.type, criticalData.data);
    } catch (error) {
      console.error('❌ Failed to process critical data backup:', error);
    }
  }

  // Create a backup
  async createBackup(type: BackupType = BackupType.HOURLY): Promise<string> {
    try {
      if (!this.isInitialized) {
        throw new Error('Data Storage Manager not initialized');
      }

      const timestamp = new Date();
      const businessDate = businessDateManager.getFormattedBusinessDate();
      const filename = this.generateBackupFilename(type, timestamp);
      
      // Collect all data
      const backupData = await this.collectBackupData();
      
      // Save backup to localStorage (simple approach)
      const backupKey = `backup_${type}_${timestamp.getTime()}`;
      localStorage.setItem(backupKey, JSON.stringify(backupData));
      
      // Update backup history
      const backupFile: BackupFile = {
        id: this.generateBackupId(),
        filename,
        type,
        timestamp: timestamp.toISOString(),
        size: JSON.stringify(backupData).length,
        dataTypes: Object.keys(backupData) as DataType[],
        businessDate,
        isCompressed: false
      };
      
      this.backupHistory.push(backupFile);
      this.lastBackupTime = Date.now();
      
      // Cleanup old backups
      await this.cleanupOldBackups();
      
      console.log(`✅ ${type} backup created: ${filename}`);
      return backupKey;
    } catch (error) {
      console.error(`❌ Failed to create ${type} backup:`, error);
      throw error;
    }
  }

  // Create critical data backup
  private async createCriticalDataBackup(type: DataType, data: any): Promise<void> {
    try {
      const timestamp = new Date();
      const filename = `critical_${type}_${timestamp.getTime()}.json`;
      
      const backupData = { [type]: data, timestamp: timestamp.toISOString() };
      const backupKey = `critical_backup_${type}_${timestamp.getTime()}`;
      
      localStorage.setItem(backupKey, JSON.stringify(backupData));
      
      console.log(`✅ Critical data backup created for ${type}: ${filename}`);
    } catch (error) {
      console.error(`❌ Failed to create critical data backup for ${type}:`, error);
    }
  }

  // Collect all data for backup
  private async collectBackupData(): Promise<Record<string, any>> {
    const data: Record<string, any> = {};
    
    // Collect data from localStorage
    for (const type of Object.values(DataType)) {
      try {
        const localData = localStorage.getItem(type);
        if (localData) {
          data[type] = JSON.parse(localData);
        }
      } catch (error) {
        console.warn(`⚠️ Could not collect data for ${type}:`, error);
      }
    }
    
    // Add metadata
    data.metadata = {
      backupTimestamp: new Date().toISOString(),
      businessDate: businessDateManager.getFormattedBusinessDate(),
      version: '1.0.0',
      dataTypes: Object.keys(data).filter(key => key !== 'metadata')
    };
    
    return data;
  }

  // Generate backup filename
  private generateBackupFilename(type: BackupType, timestamp: Date): string {
    const date = timestamp.toISOString().split('T')[0];
    const time = timestamp.toTimeString().split(' ')[0].replace(/:/g, '-');
    
    switch (type) {
      case BackupType.HOURLY:
        return `backup_${date}_${time}.json`;
      case BackupType.DAILY:
        return `daily_summary_${date}.json`;
      case BackupType.MANUAL:
        return `manual_backup_${date}_${time}.json`;
      case BackupType.CRITICAL:
        return `critical_backup_${date}_${time}.json`;
      default:
        return `backup_${date}_${time}.json`;
    }
  }

  // Generate unique backup ID
  private generateBackupId(): string {
    return `backup_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Start automatic backup system
  private startAutoBackup(): void {
    if (this.backupInterval) {
      clearInterval(this.backupInterval);
    }

    this.backupInterval = setInterval(async () => {
      try {
        await this.createBackup(BackupType.HOURLY);
      } catch (error) {
        console.error('❌ Auto backup failed:', error);
      }
    }, this.config.hourlyBackupInterval * 60 * 1000);

    console.log(`🔄 Auto backup started (every ${this.config.hourlyBackupInterval} minutes)`);
  }

  // Cleanup old backups
  private async cleanupOldBackups(): Promise<void> {
    try {
      // Sort backups by timestamp
      this.backupHistory.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      
      // Remove excess hourly backups
      const hourlyBackups = this.backupHistory.filter(b => b.type === BackupType.HOURLY);
      if (hourlyBackups.length > this.config.maxHourlyBackups) {
        const toRemove = hourlyBackups.slice(this.config.maxHourlyBackups);
        await this.removeBackupFiles(toRemove);
        this.backupHistory = this.backupHistory.filter(b => !toRemove.includes(b));
      }
      
      // Remove excess daily backups
      const dailyBackups = this.backupHistory.filter(b => b.type === BackupType.DAILY);
      if (dailyBackups.length > this.config.maxDailyBackups) {
        const toRemove = dailyBackups.slice(this.config.maxDailyBackups);
        await this.removeBackupFiles(toRemove);
        this.backupHistory = this.backupHistory.filter(b => !toRemove.includes(b));
      }
    } catch (error) {
      console.error('❌ Failed to cleanup old backups:', error);
    }
  }

  // Remove backup files from localStorage
  private async removeBackupFiles(backups: BackupFile[]): Promise<void> {
    try {
      for (const backup of backups) {
        const backupKey = `backup_${backup.type}_${new Date(backup.timestamp).getTime()}`;
        localStorage.removeItem(backupKey);
      }
    } catch (error) {
      console.error('❌ Failed to remove backup files:', error);
    }
  }

  // Load backup history from localStorage
  private async loadBackupHistory(): Promise<void> {
    try {
      this.backupHistory = [];
      
      // Load backup history from localStorage
      const backupKeys = Object.keys(localStorage).filter(key => key.startsWith('backup_'));
      
      for (const key of backupKeys) {
        try {
          const backupData = localStorage.getItem(key);
          if (backupData) {
            const parsed = JSON.parse(backupData);
            const timestamp = parsed.metadata?.backupTimestamp || new Date().toISOString();
            
            const backupFile: BackupFile = {
              id: this.generateBackupId(),
              filename: key,
              type: BackupType.HOURLY, // Default type
              timestamp,
              size: backupData.length,
              dataTypes: parsed.metadata?.dataTypes || [],
              businessDate: parsed.metadata?.businessDate || '',
              isCompressed: false
            };
            
            this.backupHistory.push(backupFile);
          }
        } catch (error) {
          console.warn(`⚠️ Could not load backup ${key}:`, error);
        }
      }
      
      // Sort by timestamp
      this.backupHistory.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      
      console.log(`📊 Loaded ${this.backupHistory.length} backup files`);
    } catch (error) {
      console.error('❌ Failed to load backup history:', error);
    }
  }

  // Restore data from latest backup
  async restoreDataFromLatestBackup(type: DataType): Promise<any> {
    try {
      // Find the most recent backup that contains this data type
      const backup = this.backupHistory.find(b => 
        b.dataTypes.includes(type) || b.dataTypes.length === 0
      );
      
      if (!backup) {
        return null;
      }
      
      // Load backup from localStorage
      const backupData = localStorage.getItem(backup.filename);
      if (backupData) {
        const parsed = JSON.parse(backupData);
        return parsed[type] || null;
      }
      
      return null;
    } catch (error) {
      console.error(`❌ Failed to restore data for ${type}:`, error);
      return null;
    }
  }

  // Get backup history
  getBackupHistory(): BackupFile[] {
    return [...this.backupHistory];
  }

  // Get backup status
  getBackupStatus(): {
    isInitialized: boolean;
    lastBackupTime: number;
    nextBackupTime: number;
    totalBackups: number;
    dataDirectory: string;
  } {
    return {
      isInitialized: this.isInitialized,
      lastBackupTime: this.lastBackupTime,
      nextBackupTime: this.lastBackupTime + (this.config.hourlyBackupInterval * 60 * 1000),
      totalBackups: this.backupHistory.length,
      dataDirectory: this.config.dataDirectory
    };
  }

  // Update configuration
  updateConfig(newConfig: Partial<DataStorageConfig>): void {
    this.config = { ...this.config, ...newConfig };
    this.saveConfig();
    
    // Restart auto backup if interval changed
    if (newConfig.hourlyBackupInterval) {
      this.startAutoBackup();
    }
  }

  // Get current configuration
  getConfig(): DataStorageConfig {
    return { ...this.config };
  }

  // Save configuration to localStorage
  private saveConfig(): void {
    try {
      localStorage.setItem('dataStorageConfig', JSON.stringify(this.config));
    } catch (error) {
      console.error('❌ Failed to save data storage config:', error);
    }
  }

  // Load configuration from localStorage
  private loadConfig(): void {
    try {
      const savedConfig = localStorage.getItem('dataStorageConfig');
      if (savedConfig) {
        this.config = { ...DEFAULT_CONFIG, ...JSON.parse(savedConfig) };
      }
    } catch (error) {
      console.error('❌ Failed to load data storage config:', error);
    }
  }

  // Stop the data storage manager
  stop(): void {
    if (this.backupInterval) {
      clearInterval(this.backupInterval);
      this.backupInterval = null;
    }
    this.isInitialized = false;
    console.log('🛑 Data Storage Manager stopped');
  }

  // Create manual backup
  async createManualBackup(): Promise<string> {
    return await this.createBackup(BackupType.MANUAL);
  }

  // Create daily summary backup
  async createDailySummary(): Promise<string> {
    return await this.createBackup(BackupType.DAILY);
  }

}

// Create singleton instance
export const dataStorageManager = new DataStorageManager();

// Export types for use in other files
export type { DataStorageConfig, BackupFile };
