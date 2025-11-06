// Firebase Sync Service for Sales Data
// This service integrates with the existing SalesManager to sync data to Firebase

import { salesManager, SaleRecord, DailySalesStats } from '../utils/salesStorage';
import { firebaseService, FirebaseSalesData, FirebaseOrderData, FirebaseCancelledBillData, FirebaseAdjustmentData } from './firebaseServiceSimple';
import { businessDateManager } from '../utils/businessDateUtils';
import { restaurantSettingsManager } from '../utils/restaurantSettings';

class SalesFirebaseSync {
  private static instance: SalesFirebaseSync;
  private isInitialized: boolean = false;
  private syncInterval: NodeJS.Timeout | null = null;

  static getInstance(): SalesFirebaseSync {
    if (!SalesFirebaseSync.instance) {
      SalesFirebaseSync.instance = new SalesFirebaseSync();
    }
    return SalesFirebaseSync.instance;
  }

  // Initialize the sync service
  async initialize(): Promise<void> {
    try {
      // Check if Firebase is enabled in settings
      const settings = restaurantSettingsManager.getRestaurantSettings();
      if (!settings.firebaseEnabled) {
        console.log('ℹ️ Firebase sync is disabled in settings');
        return;
      }

      console.log('🔄 Initializing Firebase sync for sales data...');
      
      // Test Firebase connection
      const isConnected = await firebaseService.testConnection();
      if (!isConnected) {
        console.warn('⚠️ Firebase connection failed - sync will be disabled');
        return;
      }

      this.isInitialized = true;
      this.startPeriodicSync();
      
      // Sync existing data
      await this.syncExistingData();
      
      console.log('✅ Firebase sync initialized successfully');
    } catch (error) {
      console.error('❌ Failed to initialize Firebase sync:', error);
    }
  }

  // Start periodic sync (every 30 seconds)
  private startPeriodicSync(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }

    this.syncInterval = setInterval(async () => {
      if (this.isInitialized) {
        await this.syncCurrentSales();
        await this.syncRealtimeStats();
      }
    }, 30000); // 30 seconds

    console.log('🔄 Periodic sync started (every 30 seconds)');
  }

  // Sync existing sales data to Firebase
  private async syncExistingData(): Promise<void> {
    try {
      console.log('🔄 Syncing existing sales data to Firebase...');
      
      // Get current sales
      const currentSales = salesManager.getTodaySalesRecords();
      
      // Sync each sale
      for (const sale of currentSales) {
        await this.syncSaleToFirebase(sale);
      }

      // Sync daily stats
      const dailyStats = salesManager.getDailySalesHistory();
      for (const stats of dailyStats) {
        await this.syncDailyStatsToFirebase(stats);
      }

      console.log('✅ Existing data synced to Firebase');
    } catch (error) {
      console.error('❌ Failed to sync existing data:', error);
    }
  }

  // Sync current sales to Firebase
  async syncCurrentSales(): Promise<void> {
    if (!this.isInitialized) return;

    try {
      const currentSales = salesManager.getTodaySalesRecords();
      
      // Check if currentSales is an array and has items
      if (Array.isArray(currentSales) && currentSales.length > 0) {
        for (const sale of currentSales) {
          await this.syncSaleToFirebase(sale);
        }
        console.log(`✅ Synced ${currentSales.length} sales to Firebase`);
      } else {
        console.log('ℹ️ No sales to sync to Firebase');
      }
      
      // Also sync today's stats to daily sales
      await this.syncTodayStatsToDaily();
    } catch (error) {
      console.error('❌ Failed to sync current sales:', error);
    }
  }

  // Sync a single sale to Firebase
  private async syncSaleToFirebase(sale: SaleRecord): Promise<void> {
    try {
      // Convert SaleRecord to FirebaseOrderData
      const firebaseOrder: FirebaseOrderData = {
        id: sale.id,
        orderNumber: sale.orderId,
        date: sale.businessDate,
        time: new Date(sale.timestamp).toLocaleTimeString('en-IN', { 
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
        }),
        customerName: sale.customer?.name || 'Walk-in Customer',
        customerPhone: sale.customer?.phone || '',
        orderType: sale.orderType || 'dine-in',
        items: sale.items.map(item => ({
          name: item.name,
          quantity: item.quantity,
          price: item.price,
          total: item.price * item.quantity
        })),
        subtotal: sale.items.reduce((sum, item) => sum + (item.price * item.quantity), 0),
        tax: sale.gst || 0,
        discount: sale.discount || 0,
        total: sale.finalAmount,
        paymentMethod: sale.paymentMethod === 'netbanking' ? 'upi' : sale.paymentMethod,
        status: 'completed',
        timestamp: new Date(sale.timestamp).getTime()
      };

      await firebaseService.saveOrder(firebaseOrder);
    } catch (error) {
      console.error('❌ Failed to sync sale to Firebase:', error);
    }
  }

  // Sync daily stats to Firebase
  private async syncDailyStatsToFirebase(stats: DailySalesStats): Promise<void> {
    try {
      const firebaseSalesData: FirebaseSalesData = {
        date: stats.date,
        totalSales: stats.totalSales,
        totalOrders: stats.totalOrders,
        avgOrderValue: stats.avgOrderValue,
        cashSales: stats.paymentBreakdown.cash,
        cardSales: stats.paymentBreakdown.card,
        upiSales: stats.paymentBreakdown.upi,
        deliverySales: 0, // Will be calculated from orders
        dineInSales: 0,   // Will be calculated from orders
        takeawaySales: 0, // Will be calculated from orders
        timestamp: new Date(stats.date).getTime(),
        lastUpdated: Date.now()
      };

      await firebaseService.saveDailySales(stats.date, firebaseSalesData);
    } catch (error) {
      console.error('❌ Failed to sync daily stats to Firebase:', error);
    }
  }

  // Sync real-time stats to Firebase
  async syncRealtimeStats(): Promise<void> {
    if (!this.isInitialized) return;

    try {
      const todayStats = salesManager.getTodayStats();
      const currentSales = salesManager.getTodaySalesRecords();
      const paymentBreakdown = salesManager.getTodayPaymentBreakdown();
      
      // Check if todayStats exists
      if (!todayStats) {
        console.log('ℹ️ No today stats available for sync');
        return;
      }
      
      // Calculate order type breakdown
      const orderTypeBreakdown = this.calculateOrderTypeBreakdown(currentSales);
      
      // Calculate payment breakdown from the array
      const paymentMap = paymentBreakdown.reduce((acc, item) => {
        const method = item.method.toLowerCase();
        if (method === 'cash') acc.cash = item.amount;
        else if (method === 'upi') acc.upi = item.amount;
        else if (method === 'card') acc.card = item.amount;
        else if (method === 'net banking') acc.netbanking = item.amount;
        return acc;
      }, { cash: 0, upi: 0, card: 0, netbanking: 0 });
      
      const realtimeStats: Partial<FirebaseSalesData> = {
        date: businessDateManager.getFormattedBusinessDate(),
        totalSales: todayStats.totalSales || 0,
        totalOrders: todayStats.totalOrders || 0,
        avgOrderValue: todayStats.avgOrderValue || 0,
        cashSales: paymentMap.cash,
        cardSales: paymentMap.card,
        upiSales: paymentMap.upi,
        deliverySales: orderTypeBreakdown.delivery,
        dineInSales: orderTypeBreakdown.dineIn,
        takeawaySales: orderTypeBreakdown.takeaway,
        lastUpdated: Date.now()
      };

      console.log('🔄 Syncing real-time stats to Firebase:', realtimeStats);
      await firebaseService.updateRealtimeStats(realtimeStats);
      
      // Also sync today's data to daily sales
      await this.syncTodayToDailySales(realtimeStats);
    } catch (error) {
      console.error('❌ Failed to sync real-time stats:', error);
    }
  }

  // Sync today's data to daily sales section
  private async syncTodayToDailySales(realtimeStats: Partial<FirebaseSalesData>): Promise<void> {
    try {
      const today = businessDateManager.getFormattedBusinessDate();
      const todayStats = salesManager.getTodayStats();
      const paymentBreakdown = salesManager.getTodayPaymentBreakdown();
      
      // Calculate payment breakdown from the array
      const paymentMap = paymentBreakdown.reduce((acc, item) => {
        const method = item.method.toLowerCase();
        if (method === 'cash') acc.cash = item.amount;
        else if (method === 'upi') acc.upi = item.amount;
        else if (method === 'card') acc.card = item.amount;
        else if (method === 'net banking') acc.netbanking = item.amount;
        return acc;
      }, { cash: 0, upi: 0, card: 0, netbanking: 0 });
      
      const dailySalesData: FirebaseSalesData = {
        date: today,
        totalSales: todayStats.totalSales || 0,
        totalOrders: todayStats.totalOrders || 0,
        avgOrderValue: todayStats.avgOrderValue || 0,
        cashSales: paymentMap.cash,
        cardSales: paymentMap.card,
        upiSales: paymentMap.upi,
        deliverySales: realtimeStats.deliverySales || 0,
        dineInSales: realtimeStats.dineInSales || 0,
        takeawaySales: realtimeStats.takeawaySales || 0,
        timestamp: new Date(today).getTime(),
        lastUpdated: Date.now()
      };

      console.log('🔄 Syncing today to daily sales:', dailySalesData);
      await firebaseService.saveDailySales(today, dailySalesData);
    } catch (error) {
      console.error('❌ Failed to sync today to daily sales:', error);
    }
  }

  // Sync today's stats to daily sales (standalone function)
  async syncTodayStatsToDaily(): Promise<void> {
    if (!this.isInitialized) return;

    try {
      const today = businessDateManager.getFormattedBusinessDate();
      const todayStats = salesManager.getTodayStats();
      const currentSales = salesManager.getTodaySalesRecords();
      const paymentBreakdown = salesManager.getTodayPaymentBreakdown();
      
      // Calculate order type breakdown
      const orderTypeBreakdown = this.calculateOrderTypeBreakdown(currentSales);
      
      // Calculate payment breakdown from the array
      const paymentMap = paymentBreakdown.reduce((acc, item) => {
        const method = item.method.toLowerCase();
        if (method === 'cash') acc.cash = item.amount;
        else if (method === 'upi') acc.upi = item.amount;
        else if (method === 'card') acc.card = item.amount;
        else if (method === 'net banking') acc.netbanking = item.amount;
        return acc;
      }, { cash: 0, upi: 0, card: 0, netbanking: 0 });
      
      const dailySalesData: FirebaseSalesData = {
        date: today,
        totalSales: todayStats.totalSales || 0,
        totalOrders: todayStats.totalOrders || 0,
        avgOrderValue: todayStats.avgOrderValue || 0,
        cashSales: paymentMap.cash,
        cardSales: paymentMap.card,
        upiSales: paymentMap.upi,
        deliverySales: orderTypeBreakdown.delivery,
        dineInSales: orderTypeBreakdown.dineIn,
        takeawaySales: orderTypeBreakdown.takeaway,
        timestamp: new Date(today).getTime(),
        lastUpdated: Date.now()
      };

      console.log('🔄 Syncing today stats to daily sales:', dailySalesData);
      await firebaseService.saveDailySales(today, dailySalesData);
    } catch (error) {
      console.error('❌ Failed to sync today stats to daily sales:', error);
    }
  }

  // Calculate order type breakdown
  private calculateOrderTypeBreakdown(sales: SaleRecord[]): {
    delivery: number;
    dineIn: number;
    takeaway: number;
  } {
    const breakdown = {
      delivery: 0,
      dineIn: 0,
      takeaway: 0
    };

    // Check if sales is an array before using forEach
    if (Array.isArray(sales)) {
      sales.forEach(sale => {
        switch (sale.orderType) {
          case 'delivery':
            breakdown.delivery += sale.finalAmount;
            break;
          case 'dine-in':
            breakdown.dineIn += sale.finalAmount;
            break;
          case 'takeaway':
            breakdown.takeaway += sale.finalAmount;
            break;
          default:
            breakdown.dineIn += sale.finalAmount; // Default to dine-in
        }
      });
    }

    return breakdown;
  }

  // Add a new sale and sync to Firebase
  addSaleAndSync(saleData: Omit<SaleRecord, 'id' | 'businessDate' | 'timestamp'>): void {
    // Add to local storage first
    salesManager.addSale(saleData);
    
    // Sync to Firebase
    if (this.isInitialized) {
      this.syncCurrentSales();
      this.syncRealtimeStats();
    }
  }

  // Cancel a bill and sync to Firebase
  async cancelBillAndSync(originalBillId: string, cancelReason: string, cancelledBy: string = 'admin'): Promise<void> {
    if (!this.isInitialized) return;

    try {
      // Get the original sale record from today's sales
      const todaySales = salesManager.getTodaySalesRecords();
      let originalSale = todaySales.find(sale => sale.orderId === originalBillId);
      let billWasSettled = !!originalSale; // If we have a SaleRecord, it was settled
      
      // If not found in today's sales, try to get from printed bills data
      if (!originalSale) {
        console.log('🔍 Original sale not found in today\'s sales, checking printed bills data...');
        try {
          const printedBillsData = JSON.parse(localStorage.getItem('printedBillsData') || '[]');
          console.log('🔍 All printed bills data:', printedBillsData);
          console.log('🔍 Looking for KOT number:', originalBillId);
          
          // Debug: Show all KOT numbers in the array
          console.log('🔍 All KOT numbers in printedBillsData:', printedBillsData.map((bill: any) => bill.kotNumber));
          
          // Debug: Show detailed info about each bill
          printedBillsData.forEach((bill: any, index: number) => {
            console.log(`🔍 Bill ${index}:`, {
              kotNumber: bill.kotNumber,
              id: bill.id,
              tableId: bill.tableId,
              status: bill.status
            });
          });
          
          const printedBill = printedBillsData.find((bill: any) => bill.kotNumber === originalBillId);
          console.log('🔍 Found printed bill:', printedBill);
          
          if (printedBill) {
            // Convert printed bill to sale record format
            originalSale = {
              id: printedBill.id || originalBillId,
              orderId: printedBill.kotNumber,
              businessDate: printedBill.date || new Date().toISOString().split('T')[0],
              timestamp: new Date(printedBill.timestamp || Date.now()).toISOString(),
              tableId: printedBill.tableId || 'N/A',
              amount: printedBill.originalAmount || 0,
              finalAmount: printedBill.modifiedAmount || printedBill.originalAmount || 0,
              items: printedBill.originalItems || [],
              paymentMethod: printedBill.paymentMethod || 'cash',
              customer: printedBill.customerName ? {
                id: `customer_${Date.now()}`,
                name: printedBill.customerName,
                phone: printedBill.customerPhone || ''
              } : undefined,
              discount: printedBill.discount || 0,
              discountType: 'fixed',
              gst: printedBill.gst || 0,
              orderType: printedBill.orderType || 'dine-in'
            };
            billWasSettled = !!printedBill.isSettled; // Track settlement status separately
            console.log('✅ Found original sale in printed bills data:', originalSale);
          }
        } catch (error) {
          console.error('❌ Error reading printed bills data:', error);
        }
      }
      
      if (!originalSale) {
        console.error('❌ Original sale not found for cancellation:', originalBillId);
        return;
      }

      // Add sale adjustment only if not already added locally and bill was settled
      // If bill was never settled, there's nothing to deduct from sales
      const existingRefundAdj = salesManager
        .getTodaySaleAdjustments()
        .find(adj => adj.originalBillId === originalBillId && adj.adjustmentType === 'refund');

      if (billWasSettled && !existingRefundAdj) {
        console.log('🔍 Bill was settled, adding sales adjustment for cancellation (no existing local adj)');
        salesManager.addSaleAdjustment({
          originalBillId: originalBillId,
          adjustmentType: 'refund',
          originalAmount: originalSale.finalAmount,
          newAmount: 0,
          difference: -originalSale.finalAmount,
          cancelReason: cancelReason.trim(),
          modifications: [
            {
              type: 'removed',
              itemName: 'Bill Cancelled',
              timestamp: new Date().toISOString()
            }
          ]
        });
      } else if (existingRefundAdj) {
        console.log('🔍 Refund adjustment already exists locally, skipping duplicate add');
      } else {
        console.log('🔍 Bill was never settled, skipping sales adjustment (no sales to deduct)');
      }

      // Update order status in Firebase
      await firebaseService.updateOrderStatus(originalBillId, 'cancelled', {
        cancelledAt: Date.now(),
        cancelledBy: cancelledBy,
        cancelReason: cancelReason.trim(),
        refundAmount: originalSale.finalAmount
      });

      // Save cancelled bill data to Firebase
      const cancelledBillData: FirebaseCancelledBillData = {
        originalBillId: originalBillId,
        originalAmount: originalSale.finalAmount,
        cancelledAmount: originalSale.finalAmount,
        cancelReason: cancelReason.trim(),
        cancelledBy: cancelledBy,
        cancelledAt: Date.now(),
        originalOrderData: {
          id: originalSale.id,
          orderNumber: originalSale.orderId,
          date: originalSale.businessDate,
          time: new Date(originalSale.timestamp).toLocaleTimeString('en-IN', { 
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
          }),
          customerName: originalSale.customer?.name || 'Walk-in Customer',
          customerPhone: originalSale.customer?.phone || '',
          orderType: originalSale.orderType || 'dine-in',
          items: originalSale.items.map(item => ({
            name: item.name,
            quantity: item.quantity,
            price: item.price,
            total: item.price * item.quantity
          })),
          subtotal: originalSale.items.reduce((sum, item) => sum + (item.price * item.quantity), 0),
          tax: originalSale.gst || 0,
          discount: originalSale.discount || 0,
          total: originalSale.finalAmount,
          paymentMethod: originalSale.paymentMethod === 'netbanking' ? 'upi' : originalSale.paymentMethod,
          status: 'cancelled',
          timestamp: new Date(originalSale.timestamp).getTime()
        },
        refundMethod: originalSale.paymentMethod === 'netbanking' ? 'upi' : originalSale.paymentMethod
      };

      await firebaseService.saveCancelledBill(cancelledBillData);

      // Save adjustment to Firebase
      const adjustmentData: FirebaseAdjustmentData = {
        originalBillId: originalBillId,
        adjustmentType: 'refund',
        originalAmount: originalSale.finalAmount,
        newAmount: 0,
        difference: -originalSale.finalAmount,
        reason: cancelReason.trim(),
        adjustedBy: cancelledBy,
        adjustedAt: Date.now()
      };

      await firebaseService.saveSaleAdjustment(adjustmentData);

      // Sync updated stats to Firebase
      await this.syncRealtimeStats();
      await this.syncTodayStatsToDaily();

      console.log('✅ Bill cancelled and synced to Firebase:', originalBillId);
    } catch (error) {
      console.error('❌ Failed to cancel bill and sync to Firebase:', error);
    }
  }

  // Sync cancelled bills to Firebase
  async syncCancelledBills(): Promise<void> {
    if (!this.isInitialized) return;

    try {
      const todayAdjustments = salesManager.getTodaySaleAdjustments();
      const cancelledBills = todayAdjustments.filter(adj => adj.adjustmentType === 'refund');
      
      for (const cancelledBill of cancelledBills) {
        // Check if already synced
        const today = businessDateManager.getFormattedBusinessDate();
        const existingCancelledBills = await firebaseService.getCancelledBillsForDate(today);
        const alreadySynced = existingCancelledBills.some(bill => bill.originalBillId === cancelledBill.originalBillId);
        
        if (!alreadySynced) {
          // Get original sale data
          const todaySales = salesManager.getTodaySalesRecords();
          const originalSale = todaySales.find(sale => sale.orderId === cancelledBill.originalBillId);
          
          if (originalSale) {
            const cancelledBillData: FirebaseCancelledBillData = {
              originalBillId: cancelledBill.originalBillId,
              originalAmount: cancelledBill.originalAmount,
              cancelledAmount: Math.abs(cancelledBill.difference),
              cancelReason: cancelledBill.cancelReason || 'No reason provided',
              cancelledBy: 'admin',
              cancelledAt: new Date(cancelledBill.timestamp).getTime(),
              originalOrderData: {
                id: originalSale.id,
                orderNumber: originalSale.orderId,
                date: originalSale.businessDate,
                time: new Date(originalSale.timestamp).toLocaleTimeString('en-IN', { 
                  hour12: false,
                  hour: '2-digit',
                  minute: '2-digit',
                }),
                customerName: originalSale.customer?.name || 'Walk-in Customer',
                customerPhone: originalSale.customer?.phone || '',
                orderType: originalSale.orderType || 'dine-in',
                items: originalSale.items.map(item => ({
                  name: item.name,
                  quantity: item.quantity,
                  price: item.price,
                  total: item.price * item.quantity
                })),
                subtotal: originalSale.items.reduce((sum, item) => sum + (item.price * item.quantity), 0),
                tax: originalSale.gst || 0,
                discount: originalSale.discount || 0,
                total: originalSale.finalAmount,
                paymentMethod: originalSale.paymentMethod === 'netbanking' ? 'upi' : originalSale.paymentMethod,
                status: 'cancelled',
                timestamp: new Date(originalSale.timestamp).getTime()
              },
              refundMethod: originalSale.paymentMethod === 'netbanking' ? 'upi' : originalSale.paymentMethod
            };

            await firebaseService.saveCancelledBill(cancelledBillData);
          }
        }
      }

      console.log(`✅ Synced ${cancelledBills.length} cancelled bills to Firebase`);
    } catch (error) {
      console.error('❌ Failed to sync cancelled bills to Firebase:', error);
    }
  }

  // Enable Firebase sync
  async enable(): Promise<void> {
    try {
      console.log('🔄 Enabling Firebase sync...');
      await this.initialize();
    } catch (error) {
      console.error('❌ Failed to enable Firebase sync:', error);
    }
  }

  // Disable Firebase sync
  disable(): void {
    console.log('🔄 Disabling Firebase sync...');
    this.stopSync();
  }

  // Stop sync without destroying the instance
  stopSync(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
    this.isInitialized = false;
    console.log('✅ Firebase sync stopped');
  }

  // Check if Firebase is enabled in settings
  isEnabled(): boolean {
    const settings = restaurantSettingsManager.getRestaurantSettings();
    return settings.firebaseEnabled;
  }

  // Restart sync (useful when settings change)
  async restart(): Promise<void> {
    console.log('🔄 Restarting Firebase sync...');
    this.stopSync();
    await this.initialize();
  }

  // Clean up
  destroy(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
    this.isInitialized = false;
    firebaseService.cleanup();
  }
}

// Export singleton instance
export const salesFirebaseSync = SalesFirebaseSync.getInstance();
export default salesFirebaseSync;
