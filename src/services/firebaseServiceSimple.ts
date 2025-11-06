// Simplified Firebase Service for Zaika Restaurant
// This service handles all Firebase Realtime Database operations

import { 
  ref, 
  set, 
  get, 
  update, 
  onValue, 
  off,
  DatabaseReference 
} from 'firebase/database';
import { database } from './firebaseConfig';

// Database paths
const DB_PATHS = {
  SALES: 'sales',
  ORDERS: 'orders',
  ANALYTICS: 'analytics',
  DAILY_SALES: 'sales/daily',
  REALTIME_STATS: 'sales/realtime',
  MONTHLY_ANALYTICS: 'analytics/monthly',
  CANCELLED_BILLS: 'cancelled_bills',
  ADJUSTMENTS: 'adjustments'
};

export interface FirebaseSalesData {
  date: string;
  totalSales: number;
  totalOrders: number;
  avgOrderValue: number;
  cashSales: number;
  cardSales: number;
  upiSales: number;
  deliverySales: number;
  dineInSales: number;
  takeawaySales: number;
  timestamp: number;
  lastUpdated: number;
}

export interface FirebaseOrderData {
  id: string;
  orderNumber: string;
  date: string;
  time: string;
  customerName: string;
  customerPhone: string;
  orderType: 'delivery' | 'dine-in' | 'takeaway';
  items: Array<{
    name: string;
    quantity: number;
    price: number;
    total: number;
  }>;
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paymentMethod: 'cash' | 'card' | 'upi';
  status: 'pending' | 'completed' | 'cancelled';
  timestamp: number;
  // Cancellation data (only present if cancelled)
  cancellation?: {
    cancelledAt: number;
    cancelledBy: string;
    cancelReason: string;
    refundAmount: number;
  };
}

export interface FirebaseCancelledBillData {
  originalBillId: string;
  originalAmount: number;
  cancelledAmount: number;
  cancelReason: string;
  cancelledBy: string;
  cancelledAt: number;
  originalOrderData: FirebaseOrderData;
  refundMethod: 'cash' | 'card' | 'upi' | 'credit';
}

export interface FirebaseAdjustmentData {
  originalBillId: string;
  adjustmentType: 'refund' | 'modification' | 'discount';
  originalAmount: number;
  newAmount: number;
  difference: number;
  reason: string;
  adjustedBy: string;
  adjustedAt: number;
}

class FirebaseService {
  private static instance: FirebaseService;
  private listeners: Map<string, DatabaseReference> = new Map();

  static getInstance(): FirebaseService {
    if (!FirebaseService.instance) {
      FirebaseService.instance = new FirebaseService();
    }
    return FirebaseService.instance;
  }

  // Save daily sales data
  async saveDailySales(date: string, salesData: FirebaseSalesData): Promise<void> {
    try {
      const salesRef = ref(database, `${DB_PATHS.DAILY_SALES}/${date}`);
      await set(salesRef, {
        ...salesData,
        lastUpdated: Date.now()
      });
      console.log('✅ Daily sales saved to Firebase:', date);
    } catch (error) {
      console.error('❌ Failed to save daily sales to Firebase:', error);
      throw error;
    }
  }

  // Save individual order
  async saveOrder(orderData: FirebaseOrderData): Promise<void> {
    try {
      const orderRef = ref(database, `${DB_PATHS.ORDERS}/${orderData.id}`);
      await set(orderRef, {
        ...orderData,
        timestamp: Date.now()
      });
      console.log('✅ Order saved to Firebase:', orderData.id);
    } catch (error) {
      console.error('❌ Failed to save order to Firebase:', error);
      throw error;
    }
  }

  // Update real-time stats
  async updateRealtimeStats(stats: Partial<FirebaseSalesData>): Promise<void> {
    try {
      const statsRef = ref(database, DB_PATHS.REALTIME_STATS);
      await update(statsRef, {
        ...stats,
        lastUpdated: Date.now()
      });
      console.log('✅ Real-time stats updated in Firebase');
    } catch (error) {
      console.error('❌ Failed to update real-time stats in Firebase:', error);
      throw error;
    }
  }

  // Get daily sales data
  async getDailySales(date: string): Promise<FirebaseSalesData | null> {
    try {
      const salesRef = ref(database, `${DB_PATHS.DAILY_SALES}/${date}`);
      const snapshot = await get(salesRef);
      return snapshot.exists() ? snapshot.val() : null;
    } catch (error) {
      console.error('❌ Failed to get daily sales from Firebase:', error);
      return null;
    }
  }

  // Get all orders for a date
  async getOrdersForDate(date: string): Promise<FirebaseOrderData[]> {
    try {
      const ordersRef = ref(database, DB_PATHS.ORDERS);
      const snapshot = await get(ordersRef);
      
      if (!snapshot.exists()) return [];
      
      const orders = snapshot.val();
      return Object.values(orders).filter((order: any) => 
        order.date === date
      ) as FirebaseOrderData[];
    } catch (error) {
      console.error('❌ Failed to get orders from Firebase:', error);
      return [];
    }
  }

  // Listen to real-time stats changes
  listenToRealtimeStats(callback: (stats: FirebaseSalesData | null) => void): () => void {
    const statsRef = ref(database, DB_PATHS.REALTIME_STATS);
    
    const unsubscribe = onValue(statsRef, (snapshot) => {
      const data = snapshot.exists() ? snapshot.val() : null;
      callback(data);
    });

    this.listeners.set('realtimeStats', statsRef);
    return unsubscribe;
  }

  // Listen to daily sales changes
  listenToDailySales(date: string, callback: (sales: FirebaseSalesData | null) => void): () => void {
    const salesRef = ref(database, `${DB_PATHS.DAILY_SALES}/${date}`);
    
    const unsubscribe = onValue(salesRef, (snapshot) => {
      const data = snapshot.exists() ? snapshot.val() : null;
      callback(data);
    });

    this.listeners.set(`dailySales_${date}`, salesRef);
    return unsubscribe;
  }

  // Clean up listeners
  cleanup(): void {
    this.listeners.forEach((ref, key) => {
      off(ref);
    });
    this.listeners.clear();
  }

  // Save cancelled bill data
  async saveCancelledBill(cancelledBillData: FirebaseCancelledBillData): Promise<void> {
    try {
      const today = new Date().toISOString().split('T')[0];
      const cancelId = `CANCEL_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      const cancelRef = ref(database, `${DB_PATHS.CANCELLED_BILLS}/${today}/${cancelId}`);
      
      console.log('🔄 Saving cancelled bill to Firebase:', {
        path: `${DB_PATHS.CANCELLED_BILLS}/${today}/${cancelId}`,
        originalBillId: cancelledBillData.originalBillId,
        cancelledAmount: cancelledBillData.cancelledAmount
      });
      
      await set(cancelRef, {
        ...cancelledBillData,
        lastUpdated: Date.now()
      });
      
      console.log('✅ Cancelled bill saved to Firebase:', cancelId);
    } catch (error) {
      console.error('❌ Failed to save cancelled bill to Firebase:', error);
      throw error;
    }
  }

  // Update order status to cancelled
  async updateOrderStatus(orderId: string, status: 'pending' | 'completed' | 'cancelled', cancellationData?: {
    cancelledAt: number;
    cancelledBy: string;
    cancelReason: string;
    refundAmount: number;
  }): Promise<void> {
    try {
      const orderRef = ref(database, `${DB_PATHS.ORDERS}/${orderId}`);
      const updateData: any = {
        status,
        lastUpdated: Date.now()
      };
      
      if (status === 'cancelled' && cancellationData) {
        updateData.cancellation = cancellationData;
      }
      
      console.log('🔄 Updating order status in Firebase:', {
        orderId,
        status,
        path: `${DB_PATHS.ORDERS}/${orderId}`,
        cancellationData
      });
      
      await update(orderRef, updateData);
      console.log(`✅ Order ${orderId} status updated to ${status}`);
    } catch (error) {
      console.error(`❌ Failed to update order ${orderId} status:`, error);
      throw error;
    }
  }

  // Save sale adjustment
  async saveSaleAdjustment(adjustmentData: FirebaseAdjustmentData): Promise<void> {
    try {
      const today = new Date().toISOString().split('T')[0];
      const adjustmentId = `ADJ_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      const adjRef = ref(database, `${DB_PATHS.ADJUSTMENTS}/${adjustmentData.adjustmentType}s/${today}/${adjustmentId}`);
      
      console.log('🔄 Saving sale adjustment to Firebase:', {
        path: `${DB_PATHS.ADJUSTMENTS}/${adjustmentData.adjustmentType}s/${today}/${adjustmentId}`,
        originalBillId: adjustmentData.originalBillId,
        adjustmentType: adjustmentData.adjustmentType,
        difference: adjustmentData.difference
      });
      
      await set(adjRef, {
        ...adjustmentData,
        lastUpdated: Date.now()
      });
      
      console.log('✅ Sale adjustment saved to Firebase:', adjustmentId);
    } catch (error) {
      console.error('❌ Failed to save sale adjustment to Firebase:', error);
      throw error;
    }
  }

  // Get cancelled bills for a date
  async getCancelledBillsForDate(date: string): Promise<FirebaseCancelledBillData[]> {
    try {
      const cancelledRef = ref(database, `${DB_PATHS.CANCELLED_BILLS}/${date}`);
      const snapshot = await get(cancelledRef);
      
      if (!snapshot.exists()) return [];
      
      const cancelledBills = snapshot.val();
      return Object.values(cancelledBills) as FirebaseCancelledBillData[];
    } catch (error) {
      console.error('❌ Failed to get cancelled bills from Firebase:', error);
      return [];
    }
  }

  // Test Firebase connection
  async testConnection(): Promise<boolean> {
    try {
      const testRef = ref(database, 'test');
      await set(testRef, { timestamp: Date.now() });
      await set(testRef, null); // Remove test data
      console.log('✅ Firebase connection test successful');
      return true;
    } catch (error) {
      console.error('❌ Firebase connection test failed:', error);
      return false;
    }
  }
}

// Export singleton instance
export const firebaseService = FirebaseService.getInstance();
export default firebaseService;
