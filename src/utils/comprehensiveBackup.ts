// Comprehensive Backup System for Zaika
// This system captures ALL dashboard data from the actual storage systems

import { salesManager } from './salesStorage';
import { kotStorage } from './kotStorage';
import { getAllInventoryItems, getAllWasteRecords, getAllTransactions } from './inventoryStorage';
import { getAllNotifications } from './notificationStorage';
import { multiPlatformOrderManager } from './multiPlatformOrders';
import { dueSettlementManager } from './dueSettlementStorage';
import { businessDateManager } from './businessDateUtils';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

// Import all storage utilities
import { getAllStaffPins } from './staffPinStorage';
import { customerManager } from './customerStorage';
import { restaurantSettingsManager } from './restaurantSettings';

export interface ComprehensiveBackupData {
  // Dashboard KPI Data
  dashboardStats: {
    todaySales: number;
    totalOrders: number;
    avgOrderValue: number;
    activeTables: number;
    tableOccupancy: number;
    lowStockAlerts: any[];
    notifications: any[];
  };
  
  // Sales Data (from salesManager)
  salesData: {
    currentSales: any[];
    dailySalesHistory: any[];
    monthlySalesHistory: any[];
    saleAdjustments: any[];
    todayStats: any;
    yesterdayStats: any;
    comprehensiveWeekData: any;
  };
  
  // KOT Data (from kotStorage)
  kotData: {
    allKOTs: any[];
    activeKOTs: any[];
    completedKOTs: any[];
    tableOccupancy: any;
  };
  
  // Inventory Data
  inventoryData: {
    items: any[];
    wasteRecords: any[];
    transactions: any[];
    lowStockAlerts: any[];
    stats: any;
  };
  
  // Notification Data
  notificationData: {
    allNotifications: any[];
    unreadCount: number;
    filteredNotifications: any;
  };
  
  // Multi-Platform Orders
  multiPlatformData: {
    orders: any[];
    notifications: any[];
    stats: any;
  };
  
  // Staff & Customer Data
  staffData: {
    staffMembers: any[];
    attendance: any[];
    workingHours: any[];
    salaryRecords: any[];
  };
  
  customerData: {
    customers: any[];
  };
  
  // Menu & Recipe Data
  menuData: {
    menuItems: any;
    menuBackup: any;
  };
  
  recipeData: {
    recipes: any[];
  };
  
  // Printed Bills Data
  printedBillsData: {
    bills: any[];
    printedBills: any[];
  };
  
  // Staff Management Data
  staffManagementData: {
    staffPins: any[];
    advances: any[];
  };
  
  // Settings & Configuration
  settingsData: {
    restaurantSettings: any;
    businessDateSettings: any;
    dueSettlements: any[];
  };
  
  // Optional: Additional localStorage data and due payments
  allLocalStorageData?: any;
  duePaymentsData?: {
    settlements: any[];
    paymentHistory: any[];
  };
  
  // Backup Metadata
  metadata: {
    backupTimestamp: string;
    businessDate: string;
    version: string;
    dataTypes: string[];
    totalDataSize: number;
    dashboardState: any;
  };
}

export class ComprehensiveBackup {
  
  // Create a complete backup of ALL dashboard data
  static createComprehensiveBackup(): ComprehensiveBackupData {
    console.log('🔄 Creating comprehensive backup of ALL dashboard data...');
    
    try {
      // Get dashboard stats (the actual data shown on dashboard)
      const dashboardStats = this.getDashboardStats();
      
      // Get sales data from salesManager
      const salesData = this.getSalesData();
      
      // Get KOT data from kotStorage
      const kotData = this.getKOTData();
      
      // Get inventory data
      const inventoryData = this.getInventoryData();
      
      // Get notification data
      const notificationData = this.getNotificationData();
      
      // Get multi-platform data
      const multiPlatformData = this.getMultiPlatformData();
      
      // Get staff data
      const staffData = this.getStaffData();
      
      // Get customer data
      const customerData = this.getCustomerData();
      
      // Get settings data
      const settingsData = this.getSettingsData();
      
      // Get menu data
      const menuData = this.getMenuData();
      
      // Get recipe data
      const recipeData = this.getRecipeData();
      
      // Get printed bills data
      const printedBillsData = this.getPrintedBillsData();
      
      // Get staff management data
      const staffManagementData = this.getStaffManagementData();
      
      // Collect optional data
      const duePaymentsData = this.getDuePaymentsData();
      const allLocalStorageData = this.getAllLocalStorageData();
      
      const backup: ComprehensiveBackupData = {
        dashboardStats,
        salesData,
        kotData,
        inventoryData,
        notificationData,
        multiPlatformData,
        staffData,
        customerData,
        menuData,
        recipeData,
        printedBillsData,
        staffManagementData,
        settingsData,
        // Include optional containers
        duePaymentsData,
        allLocalStorageData,
        metadata: {
          backupTimestamp: new Date().toISOString(),
          businessDate: businessDateManager.getFormattedBusinessDate(),
          version: '2.1.0',
          dataTypes: [
            'dashboardStats', 'salesData', 'kotData', 'inventoryData', 
            'notificationData', 'multiPlatformData', 'staffData', 
            'customerData', 'menuData', 'recipeData', 'printedBillsData',
            'staffManagementData', 'settingsData', 'duePaymentsData', 'allLocalStorageData'
          ],
          totalDataSize: 0, // Will be calculated
          dashboardState: this.captureDashboardState()
        }
      };
      
      // Calculate total data size
      backup.metadata.totalDataSize = JSON.stringify(backup).length;
      
      console.log('✅ Comprehensive backup created successfully');
      console.log('📊 Backup contains:', backup.metadata.dataTypes.length, 'data types');
      console.log('📊 Total data size:', backup.metadata.totalDataSize, 'bytes');
      
      return backup;
      
    } catch (error) {
      console.error('❌ Failed to create comprehensive backup:', error);
      throw error;
    }
  }
  
  // Get dashboard statistics (the actual data shown on dashboard)
  private static getDashboardStats(): any {
    try {
      const todayStats = salesManager.getTodayStats();
      const yesterdayStats = salesManager.getYesterdayStats();
      const kotStats = kotStorage.getAllKOTs();
      
      // Calculate occupied tables
      const activeKOTs = kotStats.filter(kot => kot.status === 'active');
      const occupiedTables = new Set(activeKOTs.map(kot => kot.tableId)).size;
      const tableOccupancy = Math.round((occupiedTables / 8) * 100);
      
      // Get low stock alerts
      const lowStockAlerts = this.getLowStockAlerts();
      
      // Get notifications
      const notifications = getAllNotifications();
      
      return {
        todaySales: todayStats.totalSales,
        totalOrders: todayStats.totalOrders,
        avgOrderValue: todayStats.avgOrderValue,
        activeTables: occupiedTables,
        tableOccupancy,
        lowStockAlerts,
        notifications: notifications.slice(0, 10), // Last 10 notifications
        yesterdayStats,
        growthPercentages: {
          sales: yesterdayStats.totalSales > 0 
            ? Math.round(((todayStats.totalSales - yesterdayStats.totalSales) / yesterdayStats.totalSales) * 100)
            : 0,
          orders: yesterdayStats.totalOrders > 0 
            ? Math.round(((todayStats.totalOrders - yesterdayStats.totalOrders) / yesterdayStats.totalOrders) * 100)
            : 0,
          avgOrder: yesterdayStats.avgOrderValue > 0 
            ? Math.round(((todayStats.avgOrderValue - yesterdayStats.avgOrderValue) / yesterdayStats.avgOrderValue) * 100)
            : 0
        }
      };
    } catch (error) {
      console.warn('⚠️ Could not get dashboard stats:', error);
      return {
        todaySales: 0,
        totalOrders: 0,
        avgOrderValue: 0,
        activeTables: 0,
        tableOccupancy: 0,
        lowStockAlerts: [],
        notifications: []
      };
    }
  }
  
  // Get sales data from salesManager
  private static getSalesData(): any {
    try {
      return {
        currentSales: JSON.parse(localStorage.getItem('wok_ka_tadka_current_sales') || '[]'),
        dailySalesHistory: salesManager.getDailySalesHistory(),
        monthlySalesHistory: salesManager.getMonthlySalesHistory(),
        saleAdjustments: salesManager.getTodaySaleAdjustments(),
        todayStats: salesManager.getTodayStats(),
        yesterdayStats: salesManager.getYesterdayStats(),
        comprehensiveWeekData: salesManager.getComprehensiveWeekData()
      };
    } catch (error) {
      console.warn('⚠️ Could not get sales data:', error);
      return {
        currentSales: [],
        dailySalesHistory: [],
        monthlySalesHistory: [],
        saleAdjustments: [],
        todayStats: { totalSales: 0, totalOrders: 0, avgOrderValue: 0 },
        yesterdayStats: { totalSales: 0, totalOrders: 0, avgOrderValue: 0 }
      };
    }
  }
  
  // Get KOT data from kotStorage
  private static getKOTData(): any {
    try {
      const allKOTs = kotStorage.getAllKOTs();
      return {
        allKOTs,
        activeKOTs: allKOTs.filter(kot => kot.status === 'active'),
        completedKOTs: allKOTs.filter(kot => kot.status === 'completed'),
        cancelledKOTs: allKOTs.filter(kot => kot.status === 'cancelled'),
        tableOccupancy: this.calculateTableOccupancy(allKOTs)
      };
    } catch (error) {
      console.warn('⚠️ Could not get KOT data:', error);
      return {
        allKOTs: [],
        activeKOTs: [],
        completedKOTs: [],
        cancelledKOTs: [],
        tableOccupancy: {}
      };
    }
  }
  
  // Get inventory data
  private static getInventoryData(): any {
    try {
      // Get inventory items using the correct storage key
      const items = JSON.parse(localStorage.getItem('wok_ka_tadka_inventory') || '[]');
      const wasteRecords = JSON.parse(localStorage.getItem('wok_ka_tadka_inventory_waste') || '[]');
      const transactions = JSON.parse(localStorage.getItem('wok_ka_tadka_inventory_transactions') || '[]');
      
      return {
        items,
        wasteRecords,
        transactions,
        lowStockAlerts: this.getLowStockAlerts(),
        stats: this.getInventoryStats()
      };
    } catch (error) {
      console.warn('⚠️ Could not get inventory data:', error);
      return {
        items: [],
        wasteRecords: [],
        transactions: [],
        lowStockAlerts: [],
        stats: {}
      };
    }
  }
  
  // Get notification data
  private static getNotificationData(): any {
    try {
      const allNotifications = getAllNotifications();
      return {
        allNotifications,
        unreadCount: allNotifications.filter(n => n.status === 'pending').length,
        filteredNotifications: {
          all: allNotifications.length,
          pending: allNotifications.filter(n => n.status === 'pending').length,
          approved: allNotifications.filter(n => n.status === 'approved').length,
          rejected: allNotifications.filter(n => n.status === 'rejected').length
        }
      };
    } catch (error) {
      console.warn('⚠️ Could not get notification data:', error);
      return {
        allNotifications: [],
        unreadCount: 0,
        filteredNotifications: { all: 0, pending: 0, approved: 0, rejected: 0 }
      };
    }
  }
  
  // Get multi-platform data
  private static getMultiPlatformData(): any {
    try {
      // Get data using the correct storage keys
      const orders = JSON.parse(localStorage.getItem('multiPlatformOrders') || '[]');
      const notifications = JSON.parse(localStorage.getItem('orderNotifications') || '[]');
      const configs = JSON.parse(localStorage.getItem('platformConfigs') || '[]');
      
      return {
        orders,
        notifications,
        configs,
        stats: {} // Will be calculated if needed
      };
    } catch (error) {
      console.warn('⚠️ Could not get multi-platform data:', error);
      return {
        orders: [],
        notifications: [],
        configs: [],
        stats: {}
      };
    }
  }
  
  // Get staff data
  private static getStaffData(): any {
    try {
      return {
        staffMembers: JSON.parse(localStorage.getItem('staffData') || '[]'),
        attendance: JSON.parse(localStorage.getItem('restaurant_attendance') || '[]'),
        workingHours: JSON.parse(localStorage.getItem('restaurant_working_hours') || '[]'),
        salaryRecords: JSON.parse(localStorage.getItem('restaurant_salary_records') || '[]')
      };
    } catch (error) {
      console.warn('⚠️ Could not get staff data:', error);
      return {
        staffMembers: [],
        attendance: [],
        workingHours: [],
        salaryRecords: []
      };
    }
  }
  
  // Get customer data
  private static getCustomerData(): any {
    try {
      return {
        customers: customerManager.getAllCustomers()
      };
    } catch (error) {
      console.warn('⚠️ Could not get customer data:', error);
      return {
        customers: []
      };
    }
  }
  
  // Get settings data
  private static getSettingsData(): any {
    try {
      return {
        restaurantSettings: restaurantSettingsManager.getRestaurantSettings(),
        businessDateSettings: businessDateManager.getBusinessDaySettings(),
        dueSettlements: JSON.parse(localStorage.getItem('wok_ka_tadka_due_settlements') || '[]')
      };
    } catch (error) {
      console.warn('⚠️ Could not get settings data:', error);
      return {
        restaurantSettings: {},
        businessDateSettings: {},
        dueSettlements: []
      };
    }
  }
  
  // Get menu data
  private static getMenuData(): any {
    try {
      const menuItems = JSON.parse(localStorage.getItem('wokKaTadkaMenuData') || '{}');
      const menuBackup = JSON.parse(localStorage.getItem('wokKaTadkaMenuData_backup') || '{}');
      
      return {
        menuItems,
        menuBackup
      };
    } catch (error) {
      console.warn('⚠️ Could not get menu data:', error);
      return {
        menuItems: {},
        menuBackup: {}
      };
    }
  }
  
  // Get recipe data
  private static getRecipeData(): any {
    try {
      const recipes = JSON.parse(localStorage.getItem('wok_ka_tadka_recipes') || '[]');
      
      return {
        recipes
      };
    } catch (error) {
      console.warn('⚠️ Could not get recipe data:', error);
      return {
        recipes: []
      };
    }
  }
  
  // Get printed bills data
  private static getPrintedBillsData(): any {
    try {
      const bills = JSON.parse(localStorage.getItem('printedBillsData') || '[]');
      const printedBills = JSON.parse(localStorage.getItem('printedBills') || '[]');
      
      return {
        bills,
        printedBills
      };
    } catch (error) {
      console.warn('⚠️ Could not get printed bills data:', error);
      return {
        bills: [],
        printedBills: []
      };
    }
  }
  
  // Get staff management data
  private static getStaffManagementData(): any {
    try {
      const staffPins = getAllStaffPins();
      const advances = JSON.parse(localStorage.getItem('advancesData') || '[]');
      
      return {
        staffPins,
        advances
      };
    } catch (error) {
      console.warn('⚠️ Could not get staff management data:', error);
      return {
        staffPins: [],
        advances: []
      };
    }
  }
  
  // Get due payments data (settlements and payment history)
  private static getDuePaymentsData(): any {
    try {
      const settlements = dueSettlementManager.getAllDueSettlements
        ? dueSettlementManager.getAllDueSettlements()
        : JSON.parse(localStorage.getItem('wok_ka_tadka_due_settlements') || '[]');

      const paymentHistory = JSON.parse(localStorage.getItem('due_payment_history') || '[]');

      return { settlements, paymentHistory };
    } catch (error) {
      console.warn('⚠️ Could not get due payments data:', error);
      return { settlements: [], paymentHistory: [] };
    }
  }

  // Collect additional localStorage data not covered by specific getters
  private static getAllLocalStorageData(): any {
    try {
      const excludedKeys = new Set<string>([
        'wok_ka_tadka_current_sales',
        'wok_ka_tadka_daily_sales',
        'wok_ka_tadka_monthly_sales',
        'wok_ka_tadka_sale_adjustments',
        'restaurant_kots',
        'wok_ka_tadka_inventory',
        'wok_ka_tadka_inventory_waste',
        'wok_ka_tadka_inventory_transactions',
        'wok_ka_tadka_notifications',
        'multiPlatformOrders',
        'orderNotifications',
        'platformConfigs',
        'staffData',
        'restaurant_attendance',
        'restaurant_working_hours',
        'restaurant_salary_records',
        'restaurant_customers',
        'wokKaTadkaMenuData',
        'wokKaTadkaMenuData_backup',
        'wok_ka_tadka_recipes',
        'printedBillsData',
        'printedBills',
        'wok_ka_tadka_staff_pins',
        'advancesData',
        'restaurant_settings',
        'businessDaySettings',
        'wok_ka_tadka_due_settlements',
        'due_payment_history',
        'lastComprehensiveBackupTime'
      ]);

      const data: any = {};

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || excludedKeys.has(key)) continue;

        const value = localStorage.getItem(key);
        if (value === null) continue;

        try {
          data[key] = JSON.parse(value);
        } catch {
          data[key] = value;
        }
      }

      return data;
    } catch (error) {
      console.warn('⚠️ Could not collect additional localStorage data:', error);
      return {};
    }
  }

  // Get low stock alerts
  private static getLowStockAlerts(): any[] {
    try {
      // Import the function dynamically to avoid circular dependencies
      const { checkLowStockAlerts } = require('./inventoryOrderIntegration');
      return checkLowStockAlerts();
    } catch (error) {
      console.warn('⚠️ Could not get low stock alerts:', error);
      return [];
    }
  }
  
  // Get inventory stats
  private static getInventoryStats(): any {
    try {
      const { getInventoryStats } = require('./inventoryStorage');
      return getInventoryStats();
    } catch (error) {
      console.warn('⚠️ Could not get inventory stats:', error);
      return {};
    }
  }
  
  // Calculate table occupancy
  private static calculateTableOccupancy(kots: any[]): any {
    const activeKOTs = kots.filter(kot => kot.status === 'active');
    const occupiedTables = new Set(activeKOTs.map(kot => kot.tableId));
    
    return {
      occupiedTables: Array.from(occupiedTables),
      occupiedCount: occupiedTables.size,
      totalTables: 8,
      occupancyPercentage: Math.round((occupiedTables.size / 8) * 100)
    };
  }
  
  // Capture current dashboard state
  private static captureDashboardState(): any {
    return {
      timestamp: new Date().toISOString(),
      businessDate: businessDateManager.getFormattedBusinessDate(),
      isBusinessDayActive: businessDateManager.isBusinessDayActive(),
      currentTime: new Date().toISOString()
    };
  }
  
  // Export comprehensive backup to file
  static async exportComprehensiveBackup(): Promise<void> {
    try {
      console.log('🔄 Exporting comprehensive backup...');
      const backup = this.createComprehensiveBackup();
      
      // Log backup summary
      console.log('📋 Comprehensive Backup Summary:');
      console.log(`  - Dashboard Stats: ${Object.keys(backup.dashboardStats).length} metrics`);
      console.log(`  - Sales Records: ${backup.salesData.currentSales.length} sales`);
      console.log(`  - KOTs: ${backup.kotData.allKOTs.length} total, ${backup.kotData.activeKOTs.length} active`);
      console.log(`  - Inventory Items: ${backup.inventoryData.items.length} items`);
      console.log(`  - Notifications: ${backup.notificationData.allNotifications.length} notifications`);
      console.log(`  - Staff Members: ${backup.staffData.staffMembers.length} staff`);
      console.log(`  - Customers: ${backup.customerData.customers.length} customers`);
      console.log(`  - Multi-platform Orders: ${backup.multiPlatformData.orders.length} orders`);
      const menuItemsCount = backup.menuData.menuItems && typeof backup.menuData.menuItems === 'object' 
        ? Object.values(backup.menuData.menuItems).reduce((sum: number, items: any) => sum + (Array.isArray(items) ? items.length : 0), 0)
        : 0;
      console.log(`  - Menu Items: ${menuItemsCount} items`);
      console.log(`  - Recipes: ${backup.recipeData.recipes.length} recipes`);
      console.log(`  - Printed Bills: ${backup.printedBillsData.bills.length} bills`);
      console.log(`  - Staff Pins: ${backup.staffManagementData.staffPins.length} pins`);
      console.log(`  - Advances: ${backup.staffManagementData.advances.length} advances`);
      
      const fileName = `zaika-comprehensive-backup-${new Date().toISOString().split('T')[0]}.json`;
      const dataStr = JSON.stringify(backup, null, 2);
      
      if (Capacitor.isNativePlatform()) {
        const path = fileName; // Use simple filename to avoid directory issues
        console.log('📱 Writing comprehensive backup to device filesystem:', { path, directory: 'Documents' });
        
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
          console.log('🔗 Comprehensive backup file URI:', uriResult.uri);
          
          // Verify file was created by checking if it exists
          try {
            const statResult = await Filesystem.stat({ path, directory: Directory.Documents });
            console.log('📊 File stats:', statResult);
          } catch (statError) {
            console.error('❌ File verification failed:', statError);
          }
          
          // Share the file
          await Share.share({
            title: 'Zaikaa Comprehensive Backup',
            text: 'Full dashboard backup created successfully',
            url: uriResult.uri
          });
          console.log('✅ Comprehensive backup saved and share sheet opened on Android/iOS');
        } catch (nativeError) {
          console.error('❌ Native comprehensive backup failed:', nativeError);
          throw nativeError;
        }
      } else {
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(dataBlob);
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        console.log('✅ Comprehensive backup downloaded in browser');
      }
    } catch (error) {
      console.error('❌ Failed to export comprehensive backup:', error);
      throw error;
    }
  }
  
  // Import comprehensive backup
  static importComprehensiveBackup(file: File): Promise<void> {
    return new Promise((resolve, reject) => {
      console.log('🔄 Starting comprehensive backup import process...');
      console.log('📁 File details:', {
        name: file.name,
        size: file.size,
        type: file.type,
        lastModified: new Date(file.lastModified).toISOString()
      });
      
      const reader = new FileReader();
      
      reader.onload = (e) => {
        try {
          console.log('📖 File read successfully, parsing JSON...');
          const fileContent = e.target?.result as string;
          console.log('📄 File content length:', fileContent.length);
          
          const backup: ComprehensiveBackupData = JSON.parse(fileContent);
          console.log('✅ JSON parsed successfully');
          console.log('📊 Backup structure:', {
            hasMetadata: !!backup.metadata,
            hasSalesData: !!backup.salesData,
            hasKotData: !!backup.kotData,
            hasInventoryData: !!backup.inventoryData,
            hasMenuData: !!backup.menuData,
            hasRecipeData: !!backup.recipeData,
            hasPrintedBillsData: !!backup.printedBillsData,
            hasStaffData: !!backup.staffData,
            hasCustomerData: !!backup.customerData,
            hasSettingsData: !!backup.settingsData,
            hasAllLocalStorageData: !!(backup as any).allLocalStorageData,
            hasDuePaymentsData: !!backup.duePaymentsData
          });
          
          // Validate backup data
          if (!backup.metadata || !backup.metadata.dataTypes) {
            throw new Error('Invalid comprehensive backup file format - missing metadata or dataTypes');
          }
          
          console.log('🔄 Importing comprehensive backup...');
          console.log(`📋 Backup version: ${backup.metadata.version}`);
          console.log(`📋 Backup date: ${backup.metadata.backupTimestamp}`);
          console.log(`📋 Business date: ${backup.metadata.businessDate}`);
          console.log(`📋 Data types: ${backup.metadata.dataTypes.join(', ')}`);
          
          // Import each data type with error handling
          console.log('🔄 Starting data import process...');
          
          try {
            console.log('📊 Importing sales data...');
            this.importSalesData(backup.salesData);
          } catch (error) {
            console.error('❌ Failed to import sales data:', error);
          }
          
          try {
            console.log('🍽️ Importing KOT data...');
            this.importKOTData(backup.kotData);
          } catch (error) {
            console.error('❌ Failed to import KOT data:', error);
          }
          
          try {
            console.log('📦 Importing inventory data...');
            this.importInventoryData(backup.inventoryData);
          } catch (error) {
            console.error('❌ Failed to import inventory data:', error);
          }
          
          try {
            console.log('🔔 Importing notification data...');
            this.importNotificationData(backup.notificationData);
          } catch (error) {
            console.error('❌ Failed to import notification data:', error);
          }
          
          try {
            console.log('🌐 Importing multi-platform data...');
            this.importMultiPlatformData(backup.multiPlatformData);
          } catch (error) {
            console.error('❌ Failed to import multi-platform data:', error);
          }
          
          try {
            console.log('👥 Importing staff data...');
            this.importStaffData(backup.staffData);
          } catch (error) {
            console.error('❌ Failed to import staff data:', error);
          }
          
          try {
            console.log('👤 Importing customer data...');
            this.importCustomerData(backup.customerData);
          } catch (error) {
            console.error('❌ Failed to import customer data:', error);
          }
          
          try {
            console.log('🍴 Importing menu data...');
            this.importMenuData(backup.menuData);
          } catch (error) {
            console.error('❌ Failed to import menu data:', error);
          }
          
          try {
            console.log('👨‍🍳 Importing recipe data...');
            this.importRecipeData(backup.recipeData);
          } catch (error) {
            console.error('❌ Failed to import recipe data:', error);
          }
          
          try {
            console.log('🧾 Importing printed bills data...');
            this.importPrintedBillsData(backup.printedBillsData);
          } catch (error) {
            console.error('❌ Failed to import printed bills data:', error);
          }
          
          try {
            console.log('👨‍💼 Importing staff management data...');
            if (backup.staffManagementData) {
              this.importStaffManagementData(backup.staffManagementData);
            } else {
              console.log('⚠️ No staff management data found in backup');
            }
          } catch (error) {
            console.error('❌ Failed to import staff management data:', error);
          }
          
          try {
            console.log('⚙️ Importing settings data...');
            this.importSettingsData(backup.settingsData);
          } catch (error) {
            console.error('❌ Failed to import settings data:', error);
          }
          
          try {
            console.log('📊 Importing dashboard stats...');
            this.importDashboardStats(backup.dashboardStats);
          } catch (error) {
            console.error('❌ Failed to import dashboard stats:', error);
          }
          
          // Import additional data from allLocalStorageData if present
          if (backup.allLocalStorageData) {
            try {
              console.log('💾 Importing additional localStorage data...');
              this.importAdditionalLocalStorageData(backup.allLocalStorageData);
            } catch (error) {
              console.error('❌ Failed to import additional localStorage data:', error);
            }
          }
          
          // Import due payments data if present
          if (backup.duePaymentsData) {
            try {
              console.log('💰 Importing due payments data...');
              this.importDuePaymentsData(backup.duePaymentsData);
            } catch (error) {
              console.error('❌ Failed to import due payments data:', error);
            }
          }
          
          // Create sale records from completed KOTs if no sales data exists
          this.createSalesFromCompletedKOTs(backup.kotData, backup);
          
          // Log import summary
          this.logImportSummary(backup);
          
          // Verify data was actually stored
          this.verifyDataStorage(backup);
          
          // Force reload all managers to recognize the imported data
          this.forceReloadAllManagers();
          
          // Update last backup time
          localStorage.setItem('lastComprehensiveBackupTime', new Date().toISOString());
          
          // Trigger custom event
          window.dispatchEvent(new CustomEvent('comprehensiveBackupImported', {
            detail: {
              backupFile: file.name,
              dataTypes: backup.metadata.dataTypes,
              timestamp: new Date().toISOString(),
              dashboardStats: backup.dashboardStats
            }
          }));
          
          // Force page refresh to ensure all components reload with new data
          setTimeout(() => {
            console.log('🔄 Refreshing page to show restored data...');
            window.location.reload();
          }, 1000);
          
          console.log('✅ Comprehensive backup imported successfully');
          console.log('🔄 All dashboard data has been restored');
          
          resolve();
          
        } catch (error) {
          console.error('❌ Failed to import comprehensive backup:', error);
          reject(error);
        }
      };
      
      reader.onerror = (error) => {
        console.error('❌ FileReader error:', error);
        reject(new Error('Failed to read comprehensive backup file'));
      };
      
      reader.onabort = () => {
        console.error('❌ File reading was aborted');
        reject(new Error('File reading was aborted'));
      };
      
      console.log('📖 Starting to read file...');
      reader.readAsText(file);
    });
  }
  
  // Import sales data
  private static importSalesData(salesData: any): void {
    try {
      // Import current sales data
      if (salesData.currentSales && Array.isArray(salesData.currentSales)) {
        localStorage.setItem('wok_ka_tadka_current_sales', JSON.stringify(salesData.currentSales));
        console.log(`✅ Imported ${salesData.currentSales.length} current sales records`);
      }
      
      // Import daily sales history
      if (salesData.dailySalesHistory && Array.isArray(salesData.dailySalesHistory)) {
        localStorage.setItem('wok_ka_tadka_daily_sales', JSON.stringify(salesData.dailySalesHistory));
        console.log(`✅ Imported ${salesData.dailySalesHistory.length} daily sales records`);
      }
      
      // Import monthly sales history
      if (salesData.monthlySalesHistory && Array.isArray(salesData.monthlySalesHistory)) {
        localStorage.setItem('wok_ka_tadka_monthly_sales', JSON.stringify(salesData.monthlySalesHistory));
        console.log(`✅ Imported ${salesData.monthlySalesHistory.length} monthly sales records`);
      }
      
      // Import sale adjustments
      if (salesData.saleAdjustments && Array.isArray(salesData.saleAdjustments)) {
        localStorage.setItem('wok_ka_tadka_sale_adjustments', JSON.stringify(salesData.saleAdjustments));
        console.log(`✅ Imported ${salesData.saleAdjustments.length} sale adjustments`);
      }
      
      // Force salesManager to reload data by creating a new instance
      // This will trigger the constructor which calls loadFromStorage()
      try {
        const SalesManagerClass = (salesManager as any).constructor;
        (SalesManagerClass as any).instance = null;
        (SalesManagerClass as any).getInstance();
        console.log('✅ SalesManager reloaded successfully');
      } catch (error) {
        console.warn('⚠️ Could not reload salesManager:', error);
      }
      
      console.log('✅ Sales data imported and salesManager reloaded');
    } catch (error) {
      console.warn('⚠️ Failed to import sales data:', error);
    }
  }
  
  // Import KOT data
  private static importKOTData(kotData: any): void {
    try {
      localStorage.setItem('restaurant_kots', JSON.stringify(kotData.allKOTs));
      console.log('✅ KOT data imported');
    } catch (error) {
      console.warn('⚠️ Failed to import KOT data:', error);
    }
  }
  
  // Import inventory data
  private static importInventoryData(inventoryData: any): void {
    try {
      localStorage.setItem('wok_ka_tadka_inventory', JSON.stringify(inventoryData.items));
      localStorage.setItem('wok_ka_tadka_inventory_waste', JSON.stringify(inventoryData.wasteRecords));
      localStorage.setItem('wok_ka_tadka_inventory_transactions', JSON.stringify(inventoryData.transactions));
      console.log('✅ Inventory data imported');
    } catch (error) {
      console.warn('⚠️ Failed to import inventory data:', error);
    }
  }
  
  // Import notification data
  private static importNotificationData(notificationData: any): void {
    try {
      localStorage.setItem('wok_ka_tadka_notifications', JSON.stringify(notificationData.allNotifications));
      console.log('✅ Notification data imported');
    } catch (error) {
      console.warn('⚠️ Failed to import notification data:', error);
    }
  }
  
  // Import multi-platform data
  private static importMultiPlatformData(multiPlatformData: any): void {
    try {
      localStorage.setItem('multiPlatformOrders', JSON.stringify(multiPlatformData.orders));
      localStorage.setItem('orderNotifications', JSON.stringify(multiPlatformData.notifications));
      if (multiPlatformData.configs) {
        localStorage.setItem('platformConfigs', JSON.stringify(multiPlatformData.configs));
      }
      console.log('✅ Multi-platform data imported');
    } catch (error) {
      console.warn('⚠️ Failed to import multi-platform data:', error);
    }
  }
  
  // Import staff data
  private static importStaffData(staffData: any): void {
    try {
      localStorage.setItem('staffData', JSON.stringify(staffData.staffMembers));
      localStorage.setItem('restaurant_attendance', JSON.stringify(staffData.attendance));
      localStorage.setItem('restaurant_working_hours', JSON.stringify(staffData.workingHours));
      localStorage.setItem('restaurant_salary_records', JSON.stringify(staffData.salaryRecords));
      console.log('✅ Staff data imported');
    } catch (error) {
      console.warn('⚠️ Failed to import staff data:', error);
    }
  }
  
  // Import customer data
  private static importCustomerData(customerData: any): void {
    try {
      localStorage.setItem('restaurant_customers', JSON.stringify(customerData.customers));
      console.log('✅ Customer data imported');
    } catch (error) {
      console.warn('⚠️ Failed to import customer data:', error);
    }
  }
  
  // Import menu data
  private static importMenuData(menuData: any): void {
    try {
      if (menuData.menuItems && typeof menuData.menuItems === 'object') {
        localStorage.setItem('wokKaTadkaMenuData', JSON.stringify(menuData.menuItems));
        const totalItems = Object.values(menuData.menuItems).reduce((sum: number, items: any) => sum + (Array.isArray(items) ? items.length : 0), 0);
        console.log(`✅ Imported menu data with ${totalItems} items across ${Object.keys(menuData.menuItems).length} categories`);
      }
      
      if (menuData.menuBackup && typeof menuData.menuBackup === 'object') {
        localStorage.setItem('wokKaTadkaMenuData_backup', JSON.stringify(menuData.menuBackup));
        const totalBackupItems = Object.values(menuData.menuBackup).reduce((sum: number, items: any) => sum + (Array.isArray(items) ? items.length : 0), 0);
        console.log(`✅ Imported menu backup data with ${totalBackupItems} items across ${Object.keys(menuData.menuBackup).length} categories`);
      }
      
      console.log('✅ Menu data imported');
    } catch (error) {
      console.warn('⚠️ Failed to import menu data:', error);
    }
  }
  
  // Import recipe data
  private static importRecipeData(recipeData: any): void {
    try {
      if (recipeData.recipes && Array.isArray(recipeData.recipes)) {
        localStorage.setItem('wok_ka_tadka_recipes', JSON.stringify(recipeData.recipes));
        console.log(`✅ Imported ${recipeData.recipes.length} recipes`);
      }
      
      console.log('✅ Recipe data imported');
    } catch (error) {
      console.warn('⚠️ Failed to import recipe data:', error);
    }
  }
  
  // Import printed bills data
  private static importPrintedBillsData(printedBillsData: any): void {
    try {
      if (printedBillsData.bills && Array.isArray(printedBillsData.bills)) {
        localStorage.setItem('printedBillsData', JSON.stringify(printedBillsData.bills));
        console.log(`✅ Imported ${printedBillsData.bills.length} printed bills`);
      }
      
      if (printedBillsData.printedBills && Array.isArray(printedBillsData.printedBills)) {
        localStorage.setItem('printedBills', JSON.stringify(printedBillsData.printedBills));
        console.log(`✅ Imported ${printedBillsData.printedBills.length} printed bill references`);
      }
      
      console.log('✅ Printed bills data imported');
    } catch (error) {
      console.warn('⚠️ Failed to import printed bills data:', error);
    }
  }
  
  // Import staff management data
  private static importStaffManagementData(staffManagementData: any): void {
    try {
      if (staffManagementData.staffPins && Array.isArray(staffManagementData.staffPins)) {
        // Import staff pins using the storage utility
        const { saveStaffPin } = require('./staffPinStorage');
        staffManagementData.staffPins.forEach((pin: any) => {
          try {
            saveStaffPin(pin.pin, pin.name, pin.role);
          } catch (error) {
            console.warn(`⚠️ Could not import staff pin for ${pin.name}:`, error);
          }
        });
        console.log(`✅ Imported ${staffManagementData.staffPins.length} staff pins`);
      }
      
      if (staffManagementData.advances && Array.isArray(staffManagementData.advances)) {
        localStorage.setItem('advancesData', JSON.stringify(staffManagementData.advances));
        console.log(`✅ Imported ${staffManagementData.advances.length} advances`);
      }
      
      console.log('✅ Staff management data imported');
    } catch (error) {
      console.warn('⚠️ Failed to import staff management data:', error);
    }
  }
  
  // Import settings data
  private static importSettingsData(settingsData: any): void {
    try {
      localStorage.setItem('restaurant_settings', JSON.stringify(settingsData.restaurantSettings));
      localStorage.setItem('businessDaySettings', JSON.stringify(settingsData.businessDateSettings));
      localStorage.setItem('wok_ka_tadka_due_settlements', JSON.stringify(settingsData.dueSettlements));
      console.log('✅ Settings data imported');
    } catch (error) {
      console.warn('⚠️ Failed to import settings data:', error);
    }
  }
  
  // Import additional localStorage data
  private static importAdditionalLocalStorageData(allLocalStorageData: any): void {
    try {
      console.log('🔄 Importing additional localStorage data...');
      
      // Import all the additional data that might be in the backup
      Object.entries(allLocalStorageData).forEach(([key, value]) => {
        try {
          if (value !== null && value !== undefined) {
            localStorage.setItem(key, JSON.stringify(value));
            console.log(`✅ Imported ${key}:`, Array.isArray(value) ? `${value.length} items` : 'data');
          }
        } catch (error) {
          console.warn(`⚠️ Failed to import ${key}:`, error);
        }
      });
      
      console.log('✅ Additional localStorage data imported');
    } catch (error) {
      console.warn('⚠️ Failed to import additional localStorage data:', error);
    }
  }
  
  // Import due payments data
  private static importDuePaymentsData(duePaymentsData: any): void {
    try {
      if (duePaymentsData.settlements && Array.isArray(duePaymentsData.settlements)) {
        localStorage.setItem('wok_ka_tadka_due_settlements', JSON.stringify(duePaymentsData.settlements));
        console.log(`✅ Imported ${duePaymentsData.settlements.length} due settlements`);
      }
      
      if (duePaymentsData.paymentHistory && Array.isArray(duePaymentsData.paymentHistory)) {
        localStorage.setItem('due_payment_history', JSON.stringify(duePaymentsData.paymentHistory));
        console.log(`✅ Imported ${duePaymentsData.paymentHistory.length} payment history records`);
      }
      
      console.log('✅ Due payments data imported');
    } catch (error) {
      console.warn('⚠️ Failed to import due payments data:', error);
    }
  }
  
  // Import dashboard stats
  private static importDashboardStats(dashboardStats: any): void {
    try {
      if (dashboardStats) {
        // Store dashboard stats in localStorage for direct access
        localStorage.setItem('backup_dashboard_stats', JSON.stringify(dashboardStats));
        console.log(`✅ Imported dashboard stats: Sales=₹${dashboardStats.todaySales}, Orders=${dashboardStats.totalOrders}`);
      }
    } catch (error) {
      console.warn('⚠️ Failed to import dashboard stats:', error);
    }
  }
  
  // Log import summary
  private static logImportSummary(backup: any): void {
    try {
      console.log('📋 === BACKUP IMPORT SUMMARY ===');
      console.log(`📅 Backup Date: ${backup.metadata.backupTimestamp}`);
      console.log(`📊 Backup Version: ${backup.metadata.version}`);
      console.log(`📈 Data Types: ${backup.metadata.dataTypes.join(', ')}`);
      console.log('');
      
      // Sales Data
      if (backup.salesData) {
        console.log('💰 Sales Data:');
        console.log(`  - Current Sales: ${backup.salesData.currentSales?.length || 0} records`);
        console.log(`  - Daily Sales: ${backup.salesData.dailySalesHistory?.length || 0} records`);
        console.log(`  - Monthly Sales: ${backup.salesData.monthlySalesHistory?.length || 0} records`);
      }
      
      // KOT Data
      if (backup.kotData) {
        console.log('🍽️ KOT Data:');
        console.log(`  - Total KOTs: ${backup.kotData.allKOTs?.length || 0}`);
        console.log(`  - Active KOTs: ${backup.kotData.activeKOTs?.length || 0}`);
        console.log(`  - Completed KOTs: ${backup.kotData.completedKOTs?.length || 0}`);
      }
      
      // Inventory Data
      if (backup.inventoryData) {
        console.log('📦 Inventory Data:');
        console.log(`  - Items: ${backup.inventoryData.items?.length || 0}`);
        console.log(`  - Transactions: ${backup.inventoryData.transactions?.length || 0}`);
        console.log(`  - Waste Records: ${backup.inventoryData.wasteRecords?.length || 0}`);
      }
      
      // Menu Data
      if (backup.menuData) {
        console.log('🍴 Menu Data:');
        const menuItems = backup.menuData.menuItems;
        if (menuItems && typeof menuItems === 'object') {
          const totalItems = Object.values(menuItems).reduce((sum: number, items: any) => sum + (Array.isArray(items) ? items.length : 0), 0);
          console.log(`  - Total Menu Items: ${totalItems}`);
          console.log(`  - Categories: ${Object.keys(menuItems).length}`);
        }
      }
      
      // Recipe Data
      if (backup.recipeData) {
        console.log('👨‍🍳 Recipe Data:');
        console.log(`  - Recipes: ${backup.recipeData.recipes?.length || 0}`);
      }
      
      // Printed Bills Data
      if (backup.printedBillsData) {
        console.log('🧾 Printed Bills Data:');
        console.log(`  - Bills: ${backup.printedBillsData.bills?.length || 0}`);
      }
      
      // Staff Data
      if (backup.staffData) {
        console.log('👥 Staff Data:');
        console.log(`  - Staff Members: ${backup.staffData.staffMembers?.length || 0}`);
        console.log(`  - Attendance: ${backup.staffData.attendance?.length || 0}`);
      }
      
      // Customer Data
      if (backup.customerData) {
        console.log('👤 Customer Data:');
        console.log(`  - Customers: ${backup.customerData.customers?.length || 0}`);
      }
      
      // Additional localStorage Data
      if (backup.allLocalStorageData) {
        console.log('💾 Additional localStorage Data:');
        const additionalKeys = Object.keys(backup.allLocalStorageData);
        console.log(`  - Additional Keys: ${additionalKeys.length}`);
        additionalKeys.forEach(key => {
          const value = backup.allLocalStorageData[key];
          if (Array.isArray(value)) {
            console.log(`    - ${key}: ${value.length} items`);
          } else if (typeof value === 'object' && value !== null) {
            console.log(`    - ${key}: object data`);
          } else {
            console.log(`    - ${key}: ${typeof value}`);
          }
        });
      }
      
      console.log('📋 === END IMPORT SUMMARY ===');
      console.log('');
      
    } catch (error) {
      console.warn('⚠️ Failed to log import summary:', error);
    }
  }
  
  // Verify data was actually stored in localStorage
  private static verifyDataStorage(backup: any): void {
    try {
      console.log('🔍 === VERIFYING DATA STORAGE ===');
      
      // Check sales data
      const currentSales = localStorage.getItem('wok_ka_tadka_current_sales');
      console.log(`💰 Current Sales in localStorage: ${currentSales ? JSON.parse(currentSales).length : 0} records`);
      
      // Check KOT data
      const kots = localStorage.getItem('restaurant_kots');
      console.log(`🍽️ KOTs in localStorage: ${kots ? JSON.parse(kots).length : 0} records`);
      
      // Check inventory data
      const inventory = localStorage.getItem('wok_ka_tadka_inventory');
      console.log(`📦 Inventory in localStorage: ${inventory ? JSON.parse(inventory).length : 0} items`);
      
      // Check menu data
      const menuData = localStorage.getItem('wokKaTadkaMenuData');
      console.log(`🍴 Menu data in localStorage: ${menuData ? 'Present' : 'Missing'}`);
      
      // Check recipe data
      const recipes = localStorage.getItem('wok_ka_tadka_recipes');
      console.log(`👨‍🍳 Recipes in localStorage: ${recipes ? JSON.parse(recipes).length : 0} recipes`);
      
      // Check printed bills data
      const printedBills = localStorage.getItem('printedBillsData');
      console.log(`🧾 Printed Bills in localStorage: ${printedBills ? JSON.parse(printedBills).length : 0} bills`);
      
      // Check staff data
      const staffData = localStorage.getItem('staffData');
      console.log(`👥 Staff data in localStorage: ${staffData ? JSON.parse(staffData).length : 0} staff members`);
      
      // Check customer data
      const customers = localStorage.getItem('restaurant_customers');
      console.log(`👤 Customers in localStorage: ${customers ? JSON.parse(customers).length : 0} customers`);
      
      console.log('🔍 === END VERIFICATION ===');
      console.log('');
      
    } catch (error) {
      console.warn('⚠️ Failed to verify data storage:', error);
    }
  }
  
  // Force reload all managers to recognize imported data
  private static forceReloadAllManagers(): void {
    try {
      console.log('🔄 Forcing reload of all managers...');
      
      // Reload salesManager
      try {
        const SalesManagerClass = (salesManager as any).constructor;
        (SalesManagerClass as any).instance = null;
        (SalesManagerClass as any).getInstance();
        console.log('✅ SalesManager reloaded successfully');
      } catch (error) {
        console.warn('⚠️ Could not reload salesManager:', error);
      }
      
      // Reload multiPlatformOrderManager
      try {
        const MultiPlatformClass = (multiPlatformOrderManager as any).constructor;
        (MultiPlatformClass as any).instance = null;
        (MultiPlatformClass as any).getInstance();
        console.log('✅ MultiPlatformOrderManager reloaded');
      } catch (error) {
        console.warn('⚠️ Could not reload multiPlatformOrderManager:', error);
      }
      
      // Reload customerManager
      try {
        const CustomerManagerClass = (customerManager as any).constructor;
        (CustomerManagerClass as any).instance = null;
        (CustomerManagerClass as any).getInstance();
        console.log('✅ CustomerManager reloaded');
      } catch (error) {
        console.warn('⚠️ Could not reload customerManager:', error);
      }
      
      // Reload dueSettlementManager
      try {
        const DueSettlementManagerClass = (dueSettlementManager as any).constructor;
        (DueSettlementManagerClass as any).instance = null;
        (DueSettlementManagerClass as any).getInstance();
        console.log('✅ DueSettlementManager reloaded');
      } catch (error) {
        console.warn('⚠️ Could not reload dueSettlementManager:', error);
      }
      
      // Touch businessDateManager to ensure components pick up restored data
      try {
        businessDateManager.getBusinessDate();
        console.log('✅ BusinessDateManager touched for update');
      } catch (error) {
        console.warn('⚠️ Could not touch businessDateManager:', error);
      }
      
      // Trigger custom events to notify all pages that data has been restored
      this.triggerDataRestoreEvents();
      console.log('✅ All managers reloaded successfully');
      
    } catch (error) {
      console.warn('⚠️ Error during manager reload:', error);
    }
  }
  
  // Trigger custom events to notify all pages that data has been restored
  private static triggerDataRestoreEvents(): void {
    try {
      console.log('🔄 Triggering data restore events...');
      
      // Trigger events for each data type
      window.dispatchEvent(new CustomEvent('menuDataRestored', {
        detail: { timestamp: new Date().toISOString() }
      }));
      
      // Also trigger a storage event to notify components listening to localStorage changes
      window.dispatchEvent(new StorageEvent('storage', {
        key: 'wokKaTadkaMenuData',
        newValue: localStorage.getItem('wokKaTadkaMenuData'),
        oldValue: null,
        storageArea: localStorage,
        url: window.location.href
      }));
      
      window.dispatchEvent(new CustomEvent('inventoryDataRestored', {
        detail: { timestamp: new Date().toISOString() }
      }));
      
      window.dispatchEvent(new CustomEvent('recipeDataRestored', {
        detail: { timestamp: new Date().toISOString() }
      }));
      
      window.dispatchEvent(new CustomEvent('printedBillsDataRestored', {
        detail: { timestamp: new Date().toISOString() }
      }));
      
      window.dispatchEvent(new CustomEvent('staffDataRestored', {
        detail: { timestamp: new Date().toISOString() }
      }));
      
      window.dispatchEvent(new CustomEvent('salesDataRestored', {
        detail: { timestamp: new Date().toISOString() }
      }));
      
      window.dispatchEvent(new CustomEvent('kotDataRestored', {
        detail: { timestamp: new Date().toISOString() }
      }));
      
      window.dispatchEvent(new CustomEvent('notificationDataRestored', {
        detail: { timestamp: new Date().toISOString() }
      }));
      
      window.dispatchEvent(new CustomEvent('multiPlatformDataRestored', {
        detail: { timestamp: new Date().toISOString() }
      }));
      
      window.dispatchEvent(new CustomEvent('customerDataRestored', {
        detail: { timestamp: new Date().toISOString() }
      }));
      
      window.dispatchEvent(new CustomEvent('settingsDataRestored', {
        detail: { timestamp: new Date().toISOString() }
      }));
      
      // General data restored event
      window.dispatchEvent(new CustomEvent('allDataRestored', {
        detail: { 
          timestamp: new Date().toISOString(),
          message: 'All data has been restored from backup'
        }
      }));
      
      console.log('✅ Data restore events triggered');
      
    } catch (error) {
      console.warn('⚠️ Error triggering data restore events:', error);
    }
  }
  
  // Create sale records from completed KOTs
  private static createSalesFromCompletedKOTs(kotData: any, backup: any): void {
    try {
      if (!kotData.completedKOTs || !Array.isArray(kotData.completedKOTs)) {
        console.log('⚠️ No completed KOTs found to create sales from');
        return;
      }
      
      // Check if we already have sales data
      const existingSales = localStorage.getItem('wok_ka_tadka_current_sales');
      if (existingSales && JSON.parse(existingSales).length > 0) {
        console.log('✅ Sales data already exists, skipping KOT-to-sales conversion');
        return;
      }
      
      // Check if backup has dashboardStats with valid sales data - use exact backup values
      if (backup.dashboardStats && backup.dashboardStats.todaySales > 0) {
        console.log(`✅ Using exact dashboardStats values from backup: Sales=₹${backup.dashboardStats.todaySales}, Orders=${backup.dashboardStats.totalOrders}`);
        
        // Create a single sales record representing the exact backup dashboard stats
        // Use the original business date from the backup, not today's date
        const businessDate = backup.metadata.businessDate || businessDateManager.getFormattedBusinessDate();
        const salesRecord = {
          id: `sale_backup_stats_${Date.now()}`,
          orderId: 'BACKUP_STATS',
          tableId: 'N/A',
          amount: backup.dashboardStats.todaySales,
          items: [{
            name: 'Backup Sales Summary',
            quantity: 1,
            price: backup.dashboardStats.todaySales
          }],
          paymentMethod: 'cash' as const,
          businessDate: businessDate,
          timestamp: backup.metadata.backupTimestamp || new Date().toISOString(),
          discount: 0,
          discountType: 'fixed',
          gst: 0,
          finalAmount: backup.dashboardStats.todaySales,
          orderType: 'dine-in',
          isBackupSummary: true // Flag to identify this as a backup summary record
        };
        
        // Store the sales record
        localStorage.setItem('wok_ka_tadka_current_sales', JSON.stringify([salesRecord]));
        console.log(`✅ Created backup summary sales record: ₹${backup.dashboardStats.todaySales}`);
        
        // Force salesManager to reload data
        try {
          const SalesManagerClass = (salesManager as any).constructor;
          (SalesManagerClass as any).instance = null;
          const newSalesManager = (SalesManagerClass as any).getInstance();
          console.log('✅ SalesManager reloaded after creating backup summary sales');
        } catch (error) {
          console.warn('⚠️ Could not reload salesManager:', error);
        }
        
        // Dispatch event to update dashboard
        window.dispatchEvent(new CustomEvent('salesDataChanged'));
        return;
      }
      
      console.log(`🔄 Creating sales records from ${kotData.completedKOTs.length} completed KOTs...`);
      
      // Get due settlement KOT numbers to exclude from sales
      const dueSettlementKotNumbers = new Set();
      if (backup.settingsData && backup.settingsData.dueSettlements) {
        backup.settingsData.dueSettlements.forEach((due: any) => {
          if (due.kotNumber) {
            dueSettlementKotNumbers.add(due.kotNumber);
          }
        });
        console.log(`🔍 Found ${dueSettlementKotNumbers.size} due settlement KOTs to exclude from sales`);
      }
      
      const salesRecords = [];
      // Use the original business date from the backup, not today's date
      const businessDate = backup.metadata.businessDate || businessDateManager.getFormattedBusinessDate();
      
      for (const kot of kotData.completedKOTs) {
        // Skip KOTs that are due payments
        if (dueSettlementKotNumbers.has(kot.kotNumber)) {
          console.log(`⏭️ Skipping due payment KOT ${kot.kotNumber} from sales calculation`);
          continue;
        }
        // Create a sale record from the completed KOT
        const saleRecord = {
          id: `sale_${kot.kotNumber}_${Date.now()}`,
          orderId: kot.kotNumber,
          tableId: kot.tableId,
          amount: kot.totalAmount,
          items: kot.items.map((item: any) => ({
            name: item.name,
            quantity: item.quantity,
            price: item.price
          })),
          paymentMethod: 'cash' as const, // Default to cash since we don't have payment info
          businessDate: businessDate,
          timestamp: kot.updatedAt || kot.createdAt || backup.metadata.backupTimestamp,
          discount: kot.discount || 0,
          discountType: kot.discountType || 'fixed',
          gst: 0, // Will be calculated if needed
          finalAmount: kot.totalAmount,
          orderType: kot.orderType || 'dine-in'
        };
        
        salesRecords.push(saleRecord);
        console.log(`✅ Created sale record for KOT ${kot.kotNumber}: ₹${kot.totalAmount}`);
      }
      
      if (salesRecords.length > 0) {
        // Store the sales records
        localStorage.setItem('wok_ka_tadka_current_sales', JSON.stringify(salesRecords));
        console.log(`✅ Created ${salesRecords.length} sales records from completed KOTs`);
        
        // Force salesManager to reload data
        try {
          // Clear the singleton instance to force reload
          const SalesManagerClass = (salesManager as any).constructor;
          (SalesManagerClass as any).instance = null;
          const newSalesManager = (SalesManagerClass as any).getInstance();
          console.log('✅ SalesManager reloaded after creating sales from KOTs');
        } catch (error) {
          console.warn('⚠️ Could not reload salesManager:', error);
        }
        
        // Dispatch event to update dashboard
        window.dispatchEvent(new CustomEvent('salesDataChanged'));
      }
      
    } catch (error) {
      console.warn('⚠️ Failed to create sales from completed KOTs:', error);
    }
  }
  
  // Test function to verify restore process (can be called from console)
  static testRestoreProcess(): void {
    console.log('🧪 Testing restore process...');
    
    // Check if we can access localStorage
    try {
      const testKey = 'test_restore_' + Date.now();
      localStorage.setItem(testKey, 'test');
      localStorage.removeItem(testKey);
      console.log('✅ localStorage access: OK');
    } catch (error) {
      console.error('❌ localStorage access: FAILED', error);
      return;
    }
    
    // Check current data in localStorage
    console.log('📊 Current localStorage data:');
    const keys = [
      'wok_ka_tadka_current_sales',
      'restaurant_kots',
      'wok_ka_tadka_inventory',
      'wokKaTadkaMenuData',
      'wok_ka_tadka_recipes',
      'printedBillsData',
      'staffData',
      'restaurant_customers'
    ];
    
    keys.forEach(key => {
      const data = localStorage.getItem(key);
      if (data) {
        try {
          const parsed = JSON.parse(data);
          console.log(`  - ${key}: ${Array.isArray(parsed) ? parsed.length : 'object'} items`);
        } catch (e) {
          console.log(`  - ${key}: invalid JSON`);
        }
      } else {
        console.log(`  - ${key}: not found`);
      }
    });
    
    console.log('🧪 Test completed. Use this to verify data before/after restore.');
  }
  
  // Get comprehensive backup info
  static getComprehensiveBackupInfo(): any {
    try {
      const dashboardStats = this.getDashboardStats();
      const salesData = this.getSalesData();
      const kotData = this.getKOTData();
      const inventoryData = this.getInventoryData();
      const notificationData = this.getNotificationData();
      const staffData = this.getStaffData();
      const customerData = this.getCustomerData();
      const menuData = this.getMenuData();
      const recipeData = this.getRecipeData();
      const printedBillsData = this.getPrintedBillsData();
      const staffManagementData = this.getStaffManagementData();
      
      return {
        dashboardStats,
        totalSales: salesData.currentSales.length,
        totalKOTs: kotData.allKOTs.length,
        activeKOTs: kotData.activeKOTs.length,
        totalInventory: inventoryData.items.length,
        lowStockAlerts: inventoryData.lowStockAlerts.length,
        totalNotifications: notificationData.allNotifications.length,
        unreadNotifications: notificationData.unreadCount,
        totalStaff: staffData.staffMembers.length,
        totalCustomers: customerData.customers.length,
        totalMenuItems: menuData.menuItems && typeof menuData.menuItems === 'object' 
          ? Object.values(menuData.menuItems).reduce((sum: number, items: any) => sum + (Array.isArray(items) ? items.length : 0), 0)
          : 0,
        totalRecipes: recipeData.recipes.length,
        totalPrintedBills: printedBillsData.bills.length,
        totalStaffPins: staffManagementData.staffPins.length,
        totalAdvances: staffManagementData.advances.length,
        lastBackup: localStorage.getItem('lastComprehensiveBackupTime')
      };
    } catch (error) {
      console.warn('⚠️ Could not get comprehensive backup info:', error);
      return {
        dashboardStats: {},
        totalSales: 0,
        totalKOTs: 0,
        activeKOTs: 0,
        totalInventory: 0,
        lowStockAlerts: 0,
        totalNotifications: 0,
        unreadNotifications: 0,
        totalStaff: 0,
        totalCustomers: 0,
        totalMenuItems: 0,
        totalRecipes: 0,
        totalPrintedBills: 0,
        totalStaffPins: 0,
        totalAdvances: 0,
        lastBackup: null
      };
    }
  }
}

export default ComprehensiveBackup;
