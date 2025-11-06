// Firebase Service for Zaika Restaurant
// This service handles all Firebase Realtime Database operations

import { 
  ref, 
  set, 
  get, 
  push, 
  update, 
  remove, 
  onValue, 
  off,
  serverTimestamp,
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
  MONTHLY_ANALYTICS: 'analytics/monthly'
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
        lastUpdated: serverTimestamp()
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
        timestamp: serverTimestamp()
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
        lastUpdated: serverTimestamp()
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

  // Test Firebase connection
  async testConnection(): Promise<boolean> {
    try {
      const testRef = ref(database, 'test');
      await set(testRef, { timestamp: serverTimestamp() });
      await remove(testRef);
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
