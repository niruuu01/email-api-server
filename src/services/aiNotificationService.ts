import { getAllInventoryItems } from '@/utils/inventoryStorage';
import { salesManager } from '@/utils/salesStorage';
import { openRouterAI, type AIInsight } from '@/services/openRouterAI';

export interface AINotification {
  id: string;
  title: string;
  message: string;
  type: 'sales_milestone' | 'menu_performance' | 'inventory_alert' | 'cross_platform' | 'ai_insight';
  priority: 'low' | 'medium' | 'high';
  timestamp: Date;
  isRead: boolean;
  actionable: boolean;
  relatedData?: any;
  estimatedImpact?: number;
}

class AINotificationService {
  private static instance: AINotificationService;
  private notifications: AINotification[] = [];
  private listeners: ((notifications: AINotification[]) => void)[] = [];

  static getInstance(): AINotificationService {
    if (!AINotificationService.instance) {
      AINotificationService.instance = new AINotificationService();
    }
    return AINotificationService.instance;
  }

  // Subscribe to notification updates
  subscribe(listener: (notifications: AINotification[]) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  // Notify all listeners
  private notifyListeners(): void {
    this.listeners.forEach(listener => listener([...this.notifications]));
  }

  // Generate AI-powered notifications
  async generateAINotifications(): Promise<AINotification[]> {
    const newNotifications: AINotification[] = [];
    
    try {
      const inventoryItems = getAllInventoryItems();
      const salesData = salesManager.getCurrentSalesData();
      const menuData = localStorage.getItem('wokKaTadkaMenuData');
      const parsedMenuData = menuData ? JSON.parse(menuData) : {};

      // Sales milestone notifications
      const salesNotifications = await this.generateSalesNotifications(salesData);
      newNotifications.push(...salesNotifications);

      // Menu performance notifications
      const menuNotifications = await this.generateMenuNotifications(parsedMenuData, inventoryItems);
      newNotifications.push(...menuNotifications);

      // Inventory alert notifications
      const inventoryNotifications = await this.generateInventoryNotifications(inventoryItems, salesData);
      newNotifications.push(...inventoryNotifications);

      // Cross-platform notifications
      const crossPlatformNotifications = await this.generateCrossPlatformNotifications(inventoryItems, parsedMenuData, salesData);
      newNotifications.push(...crossPlatformNotifications);

      // Add new notifications to the list
      this.notifications = [...this.notifications, ...newNotifications];
      this.notifyListeners();

      return newNotifications;
    } catch (error) {
      console.error('Error generating AI notifications:', error);
      return [];
    }
  }

  private async generateSalesNotifications(salesData: any): Promise<AINotification[]> {
    const notifications: AINotification[] = [];
    
    try {
      const todaySales = salesData?.today?.totalSales || 0;
      const yesterdaySales = salesData?.yesterday?.totalSales || 0;
      const salesGrowth = yesterdaySales > 0 ? ((todaySales - yesterdaySales) / yesterdaySales) * 100 : 0;
      const topItems = salesData?.today?.topItems || [];

      // Sales growth milestone
      if (salesGrowth > 25) {
        notifications.push({
          id: `sales-growth-${Date.now()}`,
          title: '🚀 Excellent Sales Growth!',
          message: `Sales are up ${salesGrowth.toFixed(1)}% from yesterday (₹${todaySales} vs ₹${yesterdaySales}). Outstanding performance!`,
          type: 'sales_milestone',
          priority: 'high',
          timestamp: new Date(),
          isRead: false,
          actionable: true,
          relatedData: { salesGrowth, todaySales, yesterdaySales },
          estimatedImpact: todaySales - yesterdaySales
        });
      } else if (salesGrowth < -15) {
        notifications.push({
          id: `sales-decline-${Date.now()}`,
          title: '⚠️ Sales Decline Alert',
          message: `Sales are down ${Math.abs(salesGrowth).toFixed(1)}% from yesterday (₹${todaySales} vs ₹${yesterdaySales}). Consider promotions or check popular items.`,
          type: 'sales_milestone',
          priority: 'high',
          timestamp: new Date(),
          isRead: false,
          actionable: true,
          relatedData: { salesGrowth, todaySales, yesterdaySales },
          estimatedImpact: yesterdaySales - todaySales
        });
      }

      // Top performer notification
      if (topItems.length > 0) {
        const topItem = topItems[0];
        notifications.push({
          id: `top-performer-${Date.now()}`,
          title: '🏆 Top Performer Alert',
          message: `${topItem.name} is your #1 bestseller today with ${topItem.quantity} orders. Consider promoting it further!`,
          type: 'sales_milestone',
          priority: 'medium',
          timestamp: new Date(),
          isRead: false,
          actionable: true,
          relatedData: { topItem },
          estimatedImpact: topItem.revenue || 0
        });
      }

    } catch (error) {
      console.error('Error generating sales notifications:', error);
    }

    return notifications;
  }

  private async generateMenuNotifications(menuData: any, inventoryItems: any[]): Promise<AINotification[]> {
    const notifications: AINotification[] = [];
    
    try {
      const totalItems = Object.values(menuData).flat().length;
      const categories = Object.keys(menuData);

      // Menu diversity notification
      if (categories.length < 5) {
        notifications.push({
          id: `menu-diversity-${Date.now()}`,
          title: '📋 Menu Diversity Opportunity',
          message: `You have ${categories.length} menu categories. Consider adding more variety like appetizers, desserts, or beverages to increase customer options.`,
          type: 'menu_performance',
          priority: 'medium',
          timestamp: new Date(),
          isRead: false,
          actionable: true,
          relatedData: { categories, totalItems },
          estimatedImpact: 500 // Estimated revenue increase
        });
      }

      // Time-based menu recommendations
      const currentHour = new Date().getHours();
      if (currentHour >= 11 && currentHour <= 15) {
        notifications.push({
          id: `lunch-menu-${Date.now()}`,
          title: '🍽️ Lunch Menu Optimization',
          message: 'Lunch hours approaching! Ensure quick-serve items like biryani, dal rice, and roti combos are available and well-stocked.',
          type: 'menu_performance',
          priority: 'high',
          timestamp: new Date(),
          isRead: false,
          actionable: true,
          relatedData: { currentHour, mealType: 'lunch' },
          estimatedImpact: 1000 // Estimated lunch revenue
        });
      }

    } catch (error) {
      console.error('Error generating menu notifications:', error);
    }

    return notifications;
  }

  private async generateInventoryNotifications(inventoryItems: any[], salesData: any): Promise<AINotification[]> {
    const notifications: AINotification[] = [];
    
    try {
      const lowStockItems = inventoryItems.filter(item => item.currentStock <= item.minStockLevel);
      const criticalItems = inventoryItems.filter(item => item.currentStock <= item.minStockLevel * 0.5);
      const expiringItems = inventoryItems.filter(item => {
        if (!item.expiryDate) return false;
        const daysUntilExpiry = Math.ceil((new Date(item.expiryDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
        return daysUntilExpiry <= 2 && daysUntilExpiry > 0;
      });

      // Critical stock alerts
      if (criticalItems.length > 0) {
        notifications.push({
          id: `critical-stock-${Date.now()}`,
          title: '🚨 Critical Stock Alert',
          message: `${criticalItems.length} items are critically low on stock. Immediate restocking required to avoid menu disruptions.`,
          type: 'inventory_alert',
          priority: 'high',
          timestamp: new Date(),
          isRead: false,
          actionable: true,
          relatedData: { criticalItems },
          estimatedImpact: criticalItems.reduce((sum, item) => sum + (item.currentStock * item.costPerUnit), 0)
        });
      }

      // Expiring items alert
      if (expiringItems.length > 0) {
        notifications.push({
          id: `expiring-items-${Date.now()}`,
          title: '⏰ Expiring Items Alert',
          message: `${expiringItems.length} items expire within 2 days. Create special dishes or promotions to use them quickly.`,
          type: 'inventory_alert',
          priority: 'high',
          timestamp: new Date(),
          isRead: false,
          actionable: true,
          relatedData: { expiringItems },
          estimatedImpact: expiringItems.reduce((sum, item) => sum + (item.currentStock * item.costPerUnit * 0.8), 0)
        });
      }

    } catch (error) {
      console.error('Error generating inventory notifications:', error);
    }

    return notifications;
  }

  private async generateCrossPlatformNotifications(inventoryItems: any[], menuData: any, salesData: any): Promise<AINotification[]> {
    const notifications: AINotification[] = [];
    
    try {
      const topSellingItems = salesData?.today?.topItems || [];
      const lowStockItems = inventoryItems.filter(item => item.currentStock <= item.minStockLevel);

      // Cross-platform correlation alerts
      topSellingItems.forEach((topItem: any, index: number) => {
        const relatedInventory = lowStockItems.find(inv => 
          inv.name.toLowerCase().includes(topItem.name.toLowerCase()) ||
          topItem.name.toLowerCase().includes(inv.name.toLowerCase())
        );
        
        if (relatedInventory) {
          notifications.push({
            id: `cross-platform-${Date.now()}-${index}`,
            title: '🔗 Cross-Platform Alert',
            message: `${topItem.name} is your #${index + 1} bestseller but ${relatedInventory.name} is low on stock. This could impact sales performance!`,
            type: 'cross_platform',
            priority: 'high',
            timestamp: new Date(),
            isRead: false,
            actionable: true,
            relatedData: { topItem, relatedInventory },
            estimatedImpact: topItem.revenue || 0
          });
        }
      });

    } catch (error) {
      console.error('Error generating cross-platform notifications:', error);
    }

    return notifications;
  }

  // Get all notifications
  getNotifications(): AINotification[] {
    return [...this.notifications];
  }

  // Mark notification as read
  markAsRead(notificationId: string): void {
    const notification = this.notifications.find(n => n.id === notificationId);
    if (notification) {
      notification.isRead = true;
      this.notifyListeners();
    }
  }

  // Mark all notifications as read
  markAllAsRead(): void {
    this.notifications.forEach(notification => {
      notification.isRead = true;
    });
    this.notifyListeners();
  }

  // Clear old notifications (older than 24 hours)
  clearOldNotifications(): void {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    this.notifications = this.notifications.filter(notification => 
      notification.timestamp > oneDayAgo
    );
    this.notifyListeners();
  }

  // Get unread count
  getUnreadCount(): number {
    return this.notifications.filter(n => !n.isRead).length;
  }
}

export const aiNotificationService = AINotificationService.getInstance();
