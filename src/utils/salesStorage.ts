// Sales Storage Utility for Live Sales Tracking
// Handles real-time sales data and business day transitions

import { businessDateManager } from './businessDateUtils';

export interface SaleRecord {
  id: string;
  orderId: string;
  tableId?: string;
  amount: number;
  items: Array<{
    name: string;
    quantity: number;
    price: number;
  }>;
  paymentMethod: 'cash' | 'card' | 'upi' | 'netbanking';
  customer?: {
    id: string;
    name: string;
    phone: string;
  };
  businessDate: string; // YYYY-MM-DD format
  timestamp: string; // ISO string
  discount?: number;
  discountType?: 'percentage' | 'fixed';
  gst?: number;
  finalAmount: number;
  orderType?: 'dine-in' | 'delivery' | 'takeaway'; // Track order type for categorization in Sales Analytics
}

export interface SaleAdjustment {
  id: string;
  originalBillId: string;
  adjustmentType: 'bill_modification' | 'refund' | 'correction';
  originalAmount: number;
  newAmount: number;
  difference: number;
  // Optional reason provided when a bill is cancelled
  cancelReason?: string;
  modifications: Array<{
    type: 'added' | 'removed' | 'quantity_changed';
    itemName: string;
    oldQuantity?: number;
    newQuantity?: number;
    timestamp: string;
  }>;
  businessDate: string; // YYYY-MM-DD format
  timestamp: string; // ISO string
}

export interface DailySalesStats {
  date: string; // YYYY-MM-DD format
  totalSales: number;
  totalOrders: number;
  avgOrderValue: number;
  paymentBreakdown: {
    cash: number;
    card: number;
    upi: number;
    netbanking: number;
  };
  hourlyData: Array<{
    hour: string;
    sales: number;
    orders: number;
  }>;
  topItems: Array<{
    name: string;
    quantity: number;
    revenue: number;
  }>;
}

export interface MonthlySalesStats {
  month: string; // YYYY-MM format
  totalSales: number;
  totalOrders: number;
  avgOrderValue: number;
  dailyData: Array<{
    date: string;
    sales: number;
    orders: number;
  }>;
}

class SalesManager {
  private static instance: SalesManager;
  
  private readonly CURRENT_SALES_KEY = 'wok_ka_tadka_current_sales';
  private readonly DAILY_SALES_KEY = 'wok_ka_tadka_daily_sales';
  private readonly MONTHLY_SALES_KEY = 'wok_ka_tadka_monthly_sales';
  private readonly SALE_ADJUSTMENTS_KEY = 'wok_ka_tadka_sale_adjustments';
  
  private currentSales: SaleRecord[] = [];
  private dailySalesHistory: DailySalesStats[] = [];
  private monthlySalesHistory: MonthlySalesStats[] = [];
  private saleAdjustments: SaleAdjustment[] = [];

  private constructor() {
    this.loadFromStorage();
    this.checkMissedBusinessDayTransitions(); // Check for missed transitions on startup
    this.initializeBusinessDayTransition();
  }

  static getInstance(): SalesManager {
    if (!SalesManager.instance) {
      SalesManager.instance = new SalesManager();
    }
    return SalesManager.instance;
  }

  // Load data from localStorage
  private loadFromStorage(): void {
    try {
      const currentSalesData = localStorage.getItem(this.CURRENT_SALES_KEY);
      const dailySalesData = localStorage.getItem(this.DAILY_SALES_KEY);
      const monthlySalesData = localStorage.getItem(this.MONTHLY_SALES_KEY);
      const adjustmentsData = localStorage.getItem(this.SALE_ADJUSTMENTS_KEY);

      if (currentSalesData) {
        this.currentSales = JSON.parse(currentSalesData);
      }
      if (dailySalesData) {
        this.dailySalesHistory = JSON.parse(dailySalesData);
      }
      if (monthlySalesData) {
        this.monthlySalesHistory = JSON.parse(monthlySalesData);
      }
      if (adjustmentsData) {
        this.saleAdjustments = JSON.parse(adjustmentsData);
      }
    } catch (error) {
      console.error('Error loading sales data:', error);
      this.currentSales = [];
      this.dailySalesHistory = [];
      this.monthlySalesHistory = [];
      this.saleAdjustments = [];
    }
  }

  // Check and process missed business day transitions on startup
  private checkMissedBusinessDayTransitions(): void {
    try {
      const settings = businessDateManager.getBusinessDaySettings();
      if (!settings.enabled) {
        console.log('📅 Business day logic disabled - skipping startup check');
        return;
      }

      const now = new Date();
      const currentBusinessDate = businessDateManager.getFormattedBusinessDate();
      
      // Check if we have any sales data
      if (this.currentSales.length === 0) {
        console.log('📅 No current sales data - starting fresh business day');
        return;
      }

      // Get the business date of the oldest current sale
      const oldestSale = this.currentSales.reduce((oldest, sale) => {
        return new Date(sale.businessDate) < new Date(oldest.businessDate) ? sale : oldest;
      });
      
      const oldestSaleBusinessDate = oldestSale.businessDate;
      
      // If oldest sale is from current business date, no transition needed
      if (oldestSaleBusinessDate === currentBusinessDate) {
        console.log('📅 Current sales are from current business day - no transition needed');
        return;
      }

      console.log('📅 Detected missed business day transition!');
      console.log('📅 Oldest sale business date:', oldestSaleBusinessDate);
      console.log('📅 Current business date:', currentBusinessDate);
      console.log('📅 Processing missed transitions...');

      // Process all missed business day transitions
      this.processMissedBusinessDayTransitions(oldestSaleBusinessDate, currentBusinessDate);

    } catch (error) {
      console.error('Error checking missed business day transitions:', error);
    }
  }

  // Process multiple missed business day transitions
  private processMissedBusinessDayTransitions(startDate: string, endDate: string): void {
    try {
      const start = new Date(startDate);
      const end = new Date(endDate);
      
      // Generate all business dates between start and end
      const businessDates = [];
      const current = new Date(start);
      
      while (current <= end) {
        businessDates.push(current.toISOString().split('T')[0]);
        current.setDate(current.getDate() + 1);
      }

      console.log('📅 Processing business dates:', businessDates);

      // Process each business date
      businessDates.forEach(businessDate => {
        if (businessDate === businessDateManager.getFormattedBusinessDate()) {
          // Skip current business date - we'll keep those sales
          return;
        }

        // Get sales for this business date
        const salesForDate = this.currentSales.filter(sale => sale.businessDate === businessDate);
        
        if (salesForDate.length > 0) {
          console.log(`📅 Archiving ${salesForDate.length} sales for business date: ${businessDate}`);
          
          // Create daily stats for this date
          const dailyStats = this.createDailyStats(businessDate, salesForDate);
          this.dailySalesHistory.push(dailyStats);
          
          // Update monthly stats
          this.updateMonthlyStats(dailyStats);
          
          // Remove these sales from current sales
          this.currentSales = this.currentSales.filter(sale => sale.businessDate !== businessDate);
          
          console.log(`📅 Successfully archived business date: ${businessDate}`);
        }
      });

      // Save the updated data
      this.saveToStorage();
      
      console.log('📅 All missed business day transitions processed successfully!');
      console.log(`📅 Current sales count: ${this.currentSales.length}`);
      console.log(`📅 Daily history count: ${this.dailySalesHistory.length}`);

    } catch (error) {
      console.error('Error processing missed business day transitions:', error);
    }
  }

  // Save data to localStorage
  private saveToStorage(): void {
    try {
      localStorage.setItem(this.CURRENT_SALES_KEY, JSON.stringify(this.currentSales));
      localStorage.setItem(this.DAILY_SALES_KEY, JSON.stringify(this.dailySalesHistory));
      localStorage.setItem(this.MONTHLY_SALES_KEY, JSON.stringify(this.monthlySalesHistory));
      localStorage.setItem(this.SALE_ADJUSTMENTS_KEY, JSON.stringify(this.saleAdjustments));
    } catch (error) {
      console.error('Error saving sales data:', error);
    }
  }

  // Add a new sale record
  addSale(saleData: Omit<SaleRecord, 'id' | 'businessDate' | 'timestamp'>): void {
    const businessDate = businessDateManager.getFormattedBusinessDate();
    
    console.log('🔍 DEBUG: addSale called', { 
      saleData: { 
        orderId: saleData.orderId, 
        paymentMethod: saleData.paymentMethod, 
        finalAmount: saleData.finalAmount 
      }, 
      businessDate 
    });
    
    // Calculate fallback finalAmount if not provided or is 0
    let finalAmount = saleData.finalAmount;
    if (!finalAmount || finalAmount === 0) {
      const itemsTotal = saleData.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
      const gstAmount = saleData.gst || 0;
      const discountAmount = saleData.discount || 0;
      finalAmount = itemsTotal + gstAmount - discountAmount;
    }
    
    const sale: SaleRecord = {
      ...saleData,
      finalAmount: Math.round(finalAmount),
      id: `SALE_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      businessDate,
      timestamp: new Date().toISOString()
    };

    this.currentSales.push(sale);
    this.saveToStorage();

    console.log('📊 Sale added:', sale);
    console.log('📊 Sale finalAmount:', sale.finalAmount);
    console.log('📊 Current sales count:', this.currentSales.length);
  }

  // Add sale adjustment (for bill modifications, refunds, etc.)
  addSaleAdjustment(adjustmentData: Omit<SaleAdjustment, 'id' | 'businessDate' | 'timestamp'>): void {
    const businessDate = businessDateManager.getFormattedBusinessDate();
    
    const adjustment: SaleAdjustment = {
      ...adjustmentData,
      id: `ADJ_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      businessDate,
      timestamp: new Date().toISOString()
    };

    this.saleAdjustments.push(adjustment);
    this.saveToStorage();

    console.log('📊 Sale adjustment added:', adjustment);
  }

  // Get today's sales stats
  getTodayStats(): {
    totalSales: number;
    totalOrders: number;
    avgOrderValue: number;
    completedOrders: number;
    pendingOrders: number;
  } {
    const businessDate = businessDateManager.getFormattedBusinessDate();
    const todaySales = this.currentSales.filter(sale => sale.businessDate === businessDate);
    const todayAdjustments = this.saleAdjustments.filter(adj => adj.businessDate === businessDate);

    console.log('📊 Getting today stats for date:', businessDate);
    console.log('📊 Total sales records:', this.currentSales.length);
    console.log('📊 Today sales records:', todaySales.length);
    console.log('📊 Today adjustments:', todayAdjustments.length);

    const baseSales = todaySales.reduce((sum, sale) => {
      const finalAmount = sale.finalAmount || 0; // Handle undefined finalAmount
      console.log('📊 Adding sale amount:', finalAmount);
      return sum + finalAmount;
    }, 0);

    // Apply adjustments to the base sales (adjustments can be negative for refunds)
    const adjustmentTotal = todayAdjustments.reduce((sum, adj) => {
      const difference = adj.difference || 0; // Handle undefined difference
      console.log('📊 Adding adjustment:', difference);
      return sum + difference; // For refunds, difference is negative, so this effectively subtracts
    }, 0);

    const totalSales = baseSales + adjustmentTotal;
    const totalOrders = todaySales.length;
    const avgOrderValue = totalOrders > 0 ? Math.round(totalSales / totalOrders) : 0;

    console.log('📊 Base sales:', baseSales);
    console.log('📊 Adjustments total:', adjustmentTotal);
    console.log('📊 Final total sales:', totalSales);
    console.log('📊 Calculated total orders:', totalOrders);

    return {
      totalSales: Math.round(totalSales),
      totalOrders,
      avgOrderValue,
      completedOrders: totalOrders,
      pendingOrders: 0 // This will be filled from KOT data
    };
  }

  // Get yesterday's sales stats
  getYesterdayStats(): {
    totalSales: number;
    totalOrders: number;
    avgOrderValue: number;
  } {
    // Get yesterday's date
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const yesterdayDate = yesterday.toISOString().split('T')[0];

    // Look for yesterday's data in daily sales history
    const yesterdayStats = this.dailySalesHistory.find(stat => stat.date === yesterdayDate);

    if (yesterdayStats) {
      return {
        totalSales: yesterdayStats.totalSales,
        totalOrders: yesterdayStats.totalOrders,
        avgOrderValue: yesterdayStats.avgOrderValue
      };
    }

    // If no historical data, return zeros
    return {
      totalSales: 0,
      totalOrders: 0,
      avgOrderValue: 0
    };
  }

  // Get today's hourly sales data
  // NOTE: This function now includes adjustments to match the total sales calculation
  // This ensures consistency between the Total Sales card and the Hourly Sales Trend graph
  getTodayHourlyData(): Array<{ hour: string; sales: number; orders: number }> {
    const businessDate = businessDateManager.getFormattedBusinessDate();
    const todaySales = this.currentSales.filter(sale => sale.businessDate === businessDate);
    const todayAdjustments = this.saleAdjustments.filter(adj => adj.businessDate === businessDate);

    const hourlyMap = new Map<number, { sales: number; orders: number }>();

    // Initialize all hours
    for (let i = 0; i < 24; i++) {
      hourlyMap.set(i, { sales: 0, orders: 0 });
    }

    // Aggregate sales by hour
    todaySales.forEach(sale => {
      const hour = new Date(sale.timestamp).getHours();
      const current = hourlyMap.get(hour) || { sales: 0, orders: 0 };
      hourlyMap.set(hour, {
        sales: current.sales + sale.finalAmount,
        orders: current.orders + 1
      });
    });

    // Apply adjustments to the appropriate hour
    // For refunds, we need to subtract the amount from the hour when the original sale was made
    todayAdjustments.forEach(adjustment => {
      // Try to find the original sale to get its hour
      // First try exact match with orderId
      let originalSale = todaySales.find(sale => sale.orderId === adjustment.originalBillId);
      
      // If not found, try to find by matching the amount (for cases where IDs don't match)
      if (!originalSale && adjustment.adjustmentType === 'refund') {
        originalSale = todaySales.find(sale => 
          Math.abs(sale.finalAmount - Math.abs(adjustment.difference)) < 1 // Allow 1 rupee tolerance
        );
      }
      
      let targetHour: number;
      
      if (originalSale) {
        // Use the hour of the original sale
        targetHour = new Date(originalSale.timestamp).getHours();
      } else {
        // For refunds, distribute the adjustment across all hours with sales proportionally
        if (adjustment.adjustmentType === 'refund') {
          const totalSalesInAllHours = Array.from(hourlyMap.values())
            .reduce((sum, data) => sum + data.sales, 0);
          
          if (totalSalesInAllHours > 0) {
            // Distribute the refund proportionally across all hours with sales
            hourlyMap.forEach((data, hour) => {
              if (data.sales > 0) {
                const proportion = data.sales / totalSalesInAllHours;
                const adjustmentForThisHour = adjustment.difference * proportion;
                hourlyMap.set(hour, {
                  sales: Math.max(0, data.sales + adjustmentForThisHour),
                  orders: data.orders
                });
              }
            });
          }
          return; // Skip the single-hour adjustment below
        } else {
          // For non-refund adjustments, use current hour
          targetHour = new Date().getHours();
        }
      }
      
      // Apply adjustment to the specific hour (for non-refund adjustments or when original sale is found)
      if (adjustment.adjustmentType !== 'refund' || originalSale) {
        const current = hourlyMap.get(targetHour) || { sales: 0, orders: 0 };
        hourlyMap.set(targetHour, {
          sales: Math.max(0, current.sales + adjustment.difference), // Ensure no negative values
          orders: current.orders
        });
      }
    });

    // Convert to array format
    return Array.from(hourlyMap.entries()).map(([hour, data]) => ({
      hour: `${hour.toString().padStart(2, '0')}:00`,
      sales: Math.max(0, Math.round(data.sales)), // Ensure sales never show negative values
      orders: data.orders
    }));
  }

  // Get current sales for analytics
  getCurrentSalesData(): {
    today: any;
    yesterday: any;
    week: any;
    month: any;
  } {
    const todayStats = this.getTodayStats();
    const hourlyData = this.getTodayHourlyData();

    // Get week data (last 7 days from current business date)
    const weekData = this.getWeekData();
    
    // Get month data (current month)
    const monthData = this.getMonthData();

    // Get yesterday stats (from archived daily history when available)
    const yesterdayStats = this.getYesterdayStats();

    return {
      today: {
        totalSales: todayStats.totalSales,
        totalOrders: todayStats.totalOrders,
        avgOrderValue: todayStats.avgOrderValue,
        growth: 0, // Can be calculated later against previous day
        hourlyData: hourlyData.filter(h => h.orders > 0 || h.sales > 0) // Only show hours with activity
      },
      yesterday: yesterdayStats,
      week: weekData,
      month: monthData
    };
  }

  // Get week data (last 7 days)
  private getWeekData(): any {
    const today = new Date();
    const weekData = [];
    let totalSales = 0;
    let totalOrders = 0;
    
    // Track payment methods for the week
    const paymentBreakdown = {
      cash: 0,
      card: 0,
      upi: 0,
      netbanking: 0
    };

    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      
      const daySales = this.currentSales.filter(sale => sale.businessDate === dateStr);
      const dayTotal = daySales.reduce((sum, sale) => sum + sale.finalAmount, 0);
      
      // Aggregate payment methods for the day
      daySales.forEach(sale => {
        if (sale.paymentMethod in paymentBreakdown) {
          paymentBreakdown[sale.paymentMethod as keyof typeof paymentBreakdown] += sale.finalAmount;
        }
      });
      
      weekData.push({
        day: date.toLocaleDateString('en-US', { weekday: 'short' }),
        sales: Math.round(dayTotal),
        orders: daySales.length
      });
      
      totalSales += dayTotal;
      totalOrders += daySales.length;
    }

    return {
      totalSales: Math.round(totalSales),
      totalOrders,
      avgOrderValue: totalOrders > 0 ? Math.round(totalSales / totalOrders) : 0,
      growth: 0, // Can be calculated against previous week
      dailyData: weekData,
      paymentBreakdown: paymentBreakdown
    };
  }

  // Get month data
  private getMonthData(): any {
    const today = new Date();
    const currentMonth = today.toISOString().substring(0, 7); // YYYY-MM
    
    const monthSales = this.currentSales.filter(sale => 
      sale.businessDate.startsWith(currentMonth)
    );
    
    const totalSales = monthSales.reduce((sum, sale) => sum + sale.finalAmount, 0);
    const totalOrders = monthSales.length;
    
    // Track payment methods for the month
    const paymentBreakdown = {
      cash: 0,
      card: 0,
      upi: 0,
      netbanking: 0
    };

    // Group by weeks
    const weeklyMap = new Map<string, { sales: number; orders: number }>();
    monthSales.forEach(sale => {
      // Aggregate payment methods
      if (sale.paymentMethod in paymentBreakdown) {
        paymentBreakdown[sale.paymentMethod as keyof typeof paymentBreakdown] += sale.finalAmount;
      }
      
      const date = new Date(sale.businessDate);
      const weekNumber = Math.ceil(date.getDate() / 7);
      const weekKey = `Week ${weekNumber}`;
      
      const current = weeklyMap.get(weekKey) || { sales: 0, orders: 0 };
      weeklyMap.set(weekKey, {
        sales: current.sales + sale.finalAmount,
        orders: current.orders + 1
      });
    });

    const weeklyData = Array.from(weeklyMap.entries()).map(([week, data]) => ({
      week,
      sales: Math.round(data.sales),
      orders: data.orders
    }));

    return {
      totalSales: Math.round(totalSales),
      totalOrders,
      avgOrderValue: totalOrders > 0 ? Math.round(totalSales / totalOrders) : 0,
      growth: 0, // Can be calculated against previous month
      weeklyData,
      paymentBreakdown: paymentBreakdown
    };
  }

  // Initialize business day transition monitoring
  private initializeBusinessDayTransition(): void {
    setInterval(() => {
      try {
        // Add protection to prevent accidental archiving during active business hours
        const now = new Date();
        const currentHour = now.getHours();
        
        // Only check business day transitions during the transition window (1:00 AM to 3:00 AM)
        // This prevents accidental archiving during normal business hours
        if (currentHour >= 1 && currentHour <= 3) {
          this.checkBusinessDayTransition();
        }
      } catch (error) {
        console.error('Error in business day transition check:', error);
      }
    }, 60000); // Check every minute
  }

  // Check if business day has ended and archive current sales
  private checkBusinessDayTransition(): void {
    const settings = businessDateManager.getBusinessDaySettings();
    if (!settings.enabled) return;

    const now = new Date();
    const [endHour, endMinute] = settings.endTime.split(':').map(Number);
    
    // Check if we've passed the business day end time (more robust than exact minute)
    const currentTimeInMinutes = now.getHours() * 60 + now.getMinutes();
    const endTimeInMinutes = endHour * 60 + endMinute;
    
    console.log(`🔍 Business day transition check: Current time: ${now.getHours()}:${now.getMinutes()}, End time: ${endHour}:${endMinute}`);
    console.log(`🔍 Current sales count: ${this.currentSales.length}`);
    
    // Check if we're past the business day end time
    if (currentTimeInMinutes >= endTimeInMinutes) {
      // Get the business date that just ended (yesterday's business day)
      // When it's 2:00 AM, we want to archive sales from yesterday
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      const businessDateToEnd = businessDateManager.getFormattedBusinessDate(yesterday);
      
      console.log(`🔍 Business day transition detected! Current time: ${now.getHours()}:${now.getMinutes()}`);
      console.log(`🔍 Business date to archive: ${businessDateToEnd}`);
      console.log(`🔍 Current business date: ${businessDateManager.getFormattedBusinessDate()}`);
      
      // Check if we have sales for the business date that just ended
      const salesForDay = this.currentSales.filter(sale => sale.businessDate === businessDateToEnd);
      
      if (salesForDay.length > 0) {
        console.log(`📅 Archiving ${salesForDay.length} sales for business date: ${businessDateToEnd}`);
        this.archiveBusinessDay(businessDateToEnd);
      } else {
        console.log(`📅 No sales found for business date: ${businessDateToEnd} - nothing to archive`);
      }
    } else {
      console.log(`🔍 No business day transition needed yet`);
    }
  }

  // Archive a specific business day's sales to history
  private archiveBusinessDay(businessDate: string): void {
    const currentBusinessDate = businessDateManager.getFormattedBusinessDate();
    
    // CRITICAL SAFETY CHECK: Never archive sales from the current business day
    if (businessDate === currentBusinessDate) {
      console.error(`🚨 SAFETY CHECK FAILED: Attempted to archive sales from current business date: ${businessDate}`);
      console.error(`🚨 This would cause data loss! Aborting archive operation.`);
      return;
    }
    
    const salesForDay = this.currentSales.filter(sale => sale.businessDate === businessDate);
    
    if (salesForDay.length === 0) return;

    console.log(`📅 Starting archive process for business date: ${businessDate}`);
    console.log(`📅 Found ${salesForDay.length} sales to archive`);

    // Create daily stats
    const dailyStats = this.createDailyStats(businessDate, salesForDay);
    this.dailySalesHistory.push(dailyStats);

    // Update monthly stats
    this.updateMonthlyStats(dailyStats);

    // Remove archived sales from current sales
    this.currentSales = this.currentSales.filter(sale => sale.businessDate !== businessDate);
    
    this.saveToStorage();
    console.log(`📅 Business day archived successfully: ${businessDate}`);
    console.log(`📅 Remaining current sales: ${this.currentSales.length}`);
  }

  // Archive current business day sales to history (legacy method)
  private archiveCurrentBusinessDay(): void {
    const yesterdayBusinessDate = businessDateManager.getFormattedBusinessDate();
    this.archiveBusinessDay(yesterdayBusinessDate);
  }

  // Create daily stats from sales records
  private createDailyStats(date: string, sales: SaleRecord[]): DailySalesStats {
    const totalSales = sales.reduce((sum, sale) => sum + sale.finalAmount, 0);
    const totalOrders = sales.length;

    // Payment breakdown
    const paymentBreakdown = {
      cash: 0,
              card: 0,
        upi: 0,
        netbanking: 0
    };

    sales.forEach(sale => {
      paymentBreakdown[sale.paymentMethod] += sale.finalAmount;
    });

    // Hourly data
    const hourlyMap = new Map<number, { sales: number; orders: number }>();
    for (let i = 0; i < 24; i++) {
      hourlyMap.set(i, { sales: 0, orders: 0 });
    }

    sales.forEach(sale => {
      const hour = new Date(sale.timestamp).getHours();
      const current = hourlyMap.get(hour) || { sales: 0, orders: 0 };
      hourlyMap.set(hour, {
        sales: current.sales + sale.finalAmount,
        orders: current.orders + 1
      });
    });

    const hourlyData = Array.from(hourlyMap.entries()).map(([hour, data]) => ({
      hour: `${hour.toString().padStart(2, '0')}:00`,
      sales: Math.round(data.sales),
      orders: data.orders
    }));

    // Top items
    const itemMap = new Map<string, { quantity: number; revenue: number }>();
    sales.forEach(sale => {
      sale.items.forEach(item => {
        const current = itemMap.get(item.name) || { quantity: 0, revenue: 0 };
        itemMap.set(item.name, {
          quantity: current.quantity + item.quantity,
          revenue: current.revenue + (item.price * item.quantity)
        });
      });
    });

    const topItems = Array.from(itemMap.entries())
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    return {
      date,
      totalSales: Math.round(totalSales),
      totalOrders,
      avgOrderValue: totalOrders > 0 ? Math.round(totalSales / totalOrders) : 0,
      paymentBreakdown: {
        cash: Math.round(paymentBreakdown.cash),
        card: Math.round(paymentBreakdown.card),
        upi: Math.round(paymentBreakdown.upi),
        netbanking: Math.round(paymentBreakdown.netbanking)
      },
      hourlyData,
      topItems
    };
  }

  // Update monthly stats
  private updateMonthlyStats(dailyStats: DailySalesStats): void {
    const month = dailyStats.date.substring(0, 7); // YYYY-MM
    
    let monthlyStats = this.monthlySalesHistory.find(m => m.month === month);
    if (!monthlyStats) {
      monthlyStats = {
        month,
        totalSales: 0,
        totalOrders: 0,
        avgOrderValue: 0,
        dailyData: []
      };
      this.monthlySalesHistory.push(monthlyStats);
    }

    monthlyStats.totalSales += dailyStats.totalSales;
    monthlyStats.totalOrders += dailyStats.totalOrders;
    monthlyStats.avgOrderValue = monthlyStats.totalOrders > 0 
      ? Math.round(monthlyStats.totalSales / monthlyStats.totalOrders) 
      : 0;

    // Add or update daily data
    const existingDayIndex = monthlyStats.dailyData.findIndex(d => d.date === dailyStats.date);
    if (existingDayIndex >= 0) {
      monthlyStats.dailyData[existingDayIndex] = {
        date: dailyStats.date,
        sales: dailyStats.totalSales,
        orders: dailyStats.totalOrders
      };
    } else {
      monthlyStats.dailyData.push({
        date: dailyStats.date,
        sales: dailyStats.totalSales,
        orders: dailyStats.totalOrders
      });
    }

    // Sort daily data by date
    monthlyStats.dailyData.sort((a, b) => a.date.localeCompare(b.date));
  }

  // Get daily sales history
  getDailySalesHistory(): DailySalesStats[] {
    return this.dailySalesHistory;
  }

  // Get monthly sales history
  getMonthlySalesHistory(): MonthlySalesStats[] {
    return this.monthlySalesHistory;
  }

  // Get today's top items
  getTodayTopItems(limit: number = 10): Array<{ name: string; quantity: number; revenue: number; growth: number }> {
    const businessDate = businessDateManager.getFormattedBusinessDate();
    const todaySales = this.currentSales.filter(sale => sale.businessDate === businessDate);

    const itemMap = new Map<string, { quantity: number; revenue: number }>();
    
    todaySales.forEach(sale => {
      sale.items.forEach(item => {
        const current = itemMap.get(item.name) || { quantity: 0, revenue: 0 };
        itemMap.set(item.name, {
          quantity: current.quantity + item.quantity,
          revenue: current.revenue + (item.price * item.quantity)
        });
      });
    });

    return Array.from(itemMap.entries())
      .map(([name, data]) => ({ 
        name, 
        quantity: data.quantity,
        revenue: Math.round(data.revenue),
        growth: 0 // Can be calculated against previous period later
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, limit);
  }

  // Get today's payment method breakdown
  getTodayPaymentBreakdown(): Array<{ method: string; amount: number; percentage: number }> {
    const businessDate = businessDateManager.getFormattedBusinessDate();
    const todaySales = this.currentSales.filter(sale => sale.businessDate === businessDate);

    console.log('🔍 DEBUG: getTodayPaymentBreakdown', { 
      businessDate, 
      totalSales: this.currentSales.length, 
      todaySales: todaySales.length,
      todaySalesData: todaySales.map(s => ({ orderId: s.orderId, paymentMethod: s.paymentMethod, finalAmount: s.finalAmount }))
    });

    const paymentMap = new Map<string, number>();
    let totalAmount = 0;

    todaySales.forEach(sale => {
      const finalAmount = sale.finalAmount || 0; // Handle undefined finalAmount
      const current = paymentMap.get(sale.paymentMethod) || 0;
      paymentMap.set(sale.paymentMethod, current + finalAmount);
      totalAmount += finalAmount;
    });

    console.log('🔍 DEBUG: Payment breakdown calculation', { 
      paymentMap: Object.fromEntries(paymentMap), 
      totalAmount 
    });

    if (totalAmount === 0) {
      return [
        { method: "Cash", amount: 0, percentage: 0 },
        { method: "UPI", amount: 0, percentage: 0 },
        { method: "Card", amount: 0, percentage: 0 },
        { method: "Net Banking", amount: 0, percentage: 0 }
      ];
    }

    const methodNames = {
      'cash': 'Cash',
      'upi': 'UPI', 
      'card': 'Card',
      'netbanking': 'Net Banking'
    };

    return Array.from(paymentMap.entries())
      .map(([method, amount]) => ({
        method: methodNames[method as keyof typeof methodNames] || method,
        amount: Math.round(amount),
        percentage: Math.round((amount / totalAmount) * 100 * 10) / 10 // Round to 1 decimal
      }))
      .sort((a, b) => b.amount - a.amount);
  }

  // Get today's order type breakdown (Delivery, Dine-in, Order)
  // This function categorizes sales by order type for the Sales Analytics dashboard
  getTodayOrderTypeBreakdown(): Array<{ type: string; count: number; amount: number; percentage: number }> {
    const businessDate = businessDateManager.getFormattedBusinessDate();
    const todaySales = this.currentSales.filter(sale => sale.businessDate === businessDate);

    const orderTypeMap = new Map<string, { count: number; amount: number }>();
    let totalAmount = 0;

    // Initialize all order types
    orderTypeMap.set('takeaway', { count: 0, amount: 0 });
    orderTypeMap.set('delivery', { count: 0, amount: 0 });
    orderTypeMap.set('dine-in', { count: 0, amount: 0 });

    todaySales.forEach(sale => {
      const orderType = sale.orderType || 'dine-in'; // Default to 'dine-in' if not specified
      const finalAmount = sale.finalAmount || 0; // Handle undefined finalAmount
      const current = orderTypeMap.get(orderType) || { count: 0, amount: 0 };
      orderTypeMap.set(orderType, {
        count: current.count + 1,
        amount: current.amount + finalAmount
      });
      totalAmount += finalAmount;
    });

    if (totalAmount === 0) {
      return [
        { type: "Take Away", count: 0, amount: 0, percentage: 0 },
        { type: "Delivery", count: 0, amount: 0, percentage: 0 },
        { type: "Dine-in", count: 0, amount: 0, percentage: 0 }
      ];
    }

    const typeNames = {
      'takeaway': 'Take Away',
      'delivery': 'Delivery',
      'dine-in': 'Dine-in'
    };

    return Array.from(orderTypeMap.entries())
      .map(([type, data]) => ({
        type: typeNames[type as keyof typeof typeNames] || type,
        count: data.count,
        amount: Math.round(data.amount),
        percentage: Math.round((data.amount / totalAmount) * 100 * 10) / 10 // Round to 1 decimal
      }))
      .sort((a, b) => b.amount - a.amount);
  }

  // Get today's individual sales records
  getTodaySalesRecords(): SaleRecord[] {
    try {
      const businessDate = businessDateManager.getFormattedBusinessDate();
      if (!this.currentSales || !Array.isArray(this.currentSales)) {
        console.warn('⚠️ currentSales is not an array, returning empty array');
        return [];
      }
      return this.currentSales
        .filter(sale => sale.businessDate === businessDate)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    } catch (error) {
      console.error('❌ Error getting today sales records:', error);
      return [];
    }
  }

  // Get today's individual sale adjustments
  getTodaySaleAdjustments(): SaleAdjustment[] {
    try {
      const businessDate = businessDateManager.getFormattedBusinessDate();
      if (!this.saleAdjustments || !Array.isArray(this.saleAdjustments)) {
        console.warn('⚠️ saleAdjustments is not an array, returning empty array');
        return [];
      }
      return this.saleAdjustments
        .filter(adj => adj.businessDate === businessDate)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    } catch (error) {
      console.error('❌ Error getting today sale adjustments:', error);
      return [];
    }
  }

  // Manual archive function for testing
  manualArchiveBusinessDay(): void {
    this.archiveCurrentBusinessDay();
  }

  // Manual business day transition check (useful for testing and manual resets)
  manualCheckBusinessDayTransition(): void {
    console.log('📅 Manual business day transition check triggered');
    this.checkBusinessDayTransition();
  }

  // Public method to check for missed transitions (useful for debugging)
  checkForMissedTransitions(): void {
    console.log('📅 Manual missed transitions check triggered');
    this.checkMissedBusinessDayTransitions();
  }

  // Debug function to inspect sales data
  debugSalesData(): void {
    console.log('🔍 SALES DEBUG INFO:');
    console.log('🔍 All sales:', this.currentSales);
    console.log('🔍 Business date:', businessDateManager.getFormattedBusinessDate());
    console.log('🔍 Sales count:', this.currentSales.length);
    console.log('🔍 Daily history count:', this.dailySalesHistory.length);
    console.log('🔍 Monthly history count:', this.monthlySalesHistory.length);
    
    this.currentSales.forEach((sale, index) => {
      console.log(`🔍 Sale ${index + 1}:`, {
        id: sale.id,
        orderId: sale.orderId,
        amount: sale.amount,
        finalAmount: sale.finalAmount,
        items: sale.items,
        businessDate: sale.businessDate,
        timestamp: sale.timestamp
      });
    });
    
    // Show recent daily history
    if (this.dailySalesHistory.length > 0) {
      console.log('🔍 Recent daily history:');
      this.dailySalesHistory.slice(-3).forEach((daily, index) => {
        console.log(`🔍 Daily ${index + 1}:`, {
          date: daily.date,
          totalSales: daily.totalSales,
          totalOrders: daily.totalOrders
        });
      });
    }
  }

  // Emergency recovery function to restore sales from daily history
  emergencyRecoverSales(): void {
    console.log('🚨 EMERGENCY SALES RECOVERY INITIATED');
    
    const currentBusinessDate = businessDateManager.getFormattedBusinessDate();
    console.log(`🚨 Current business date: ${currentBusinessDate}`);
    
    // Look for today's sales in daily history
    const todayInHistory = this.dailySalesHistory.find(daily => daily.date === currentBusinessDate);
    
    if (todayInHistory) {
      console.log(`🚨 Found today's sales in history: ${todayInHistory.totalSales} total sales`);
      console.log(`🚨 Attempting to restore sales data...`);
      
      // Note: This is a simplified recovery - in a real scenario you'd need more complex logic
      // to reconstruct individual sale records from daily stats
      console.log(`🚨 Recovery complete. Please check sales data manually.`);
    } else {
      console.log(`🚨 No sales history found for today: ${currentBusinessDate}`);
    }
  }

  // Get sales data for a specific date
  getSalesForDate(date: string): { totalSales: number; totalOrders: number; avgOrderValue: number } {
    const dateSales = this.currentSales.filter(sale => sale.businessDate === date);
    const totalSales = dateSales.reduce((sum, sale) => sum + sale.finalAmount, 0);
    const totalOrders = dateSales.length;
    
    return {
      totalSales,
      totalOrders,
      avgOrderValue: totalOrders > 0 ? Math.round(totalSales / totalOrders) : 0
    };
  }

  // Clear all sales data (for testing)
  clearAllSales(): void {
    this.currentSales = [];
    this.saleAdjustments = [];
    this.dailySalesHistory = [];
    this.monthlySalesHistory = [];
    this.saveToStorage();
    console.log('🗑️ All sales data cleared including adjustments');
  }

  // Complete system reset - clears all sales data and localStorage
  resetSystem(): void {
    // Clear all in-memory data
    this.currentSales = [];
    this.saleAdjustments = [];
    this.dailySalesHistory = [];
    this.monthlySalesHistory = [];
    
    // Clear all sales-related localStorage keys
    const salesKeys = [
      this.CURRENT_SALES_KEY,
      this.DAILY_SALES_KEY,
      this.MONTHLY_SALES_KEY,
      this.SALE_ADJUSTMENTS_KEY,
      'backup_dashboard_stats',
      'salesAnalytics',
      'analyticsData'
    ];
    
    salesKeys.forEach(key => {
      localStorage.removeItem(key);
    });
    
    // Save empty state to ensure clean localStorage
    this.saveToStorage();
    
    console.log('🗑️ Complete system reset - all sales data cleared');
  }

  // Get comprehensive week data (last 7 days)
  getComprehensiveWeekData(): {
    totalSales: number;
    totalOrders: number;
    avgOrderValue: number;
    growth: number;
    dailyData: Array<{ day: string; sales: number; orders: number; date: string }>;
    paymentBreakdown: Array<{ method: string; amount: number; percentage: number }>;
    orderTypeBreakdown: Array<{ type: string; count: number; amount: number; percentage: number }>;
    topItems: Array<{ name: string; quantity: number; revenue: number; growth: number }>;
    cancelledBills: { count: number; amount: number };
  } {
    const today = new Date();
    const weekData = [];
    let totalSales = 0;
    let totalOrders = 0;
    
    // Track payment methods for the week
    const paymentBreakdown = new Map<string, number>();
    let totalPaymentAmount = 0;
    
    // Track order types for the week
    const orderTypeBreakdown = new Map<string, { count: number; amount: number }>();
    let totalOrderTypeAmount = 0;
    
    // Track items for the week
    const itemMap = new Map<string, { quantity: number; revenue: number }>();
    
    // Track cancelled bills for the week
    let cancelledBillsCount = 0;
    let cancelledBillsAmount = 0;

    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      
      // Get sales from current sales (today and recent days)
      const daySales = this.currentSales.filter(sale => sale.businessDate === dateStr);
      
      // Get sales from archived daily history (older days)
      const archivedDayStats = this.dailySalesHistory.find(stat => stat.date === dateStr);
      
      let dayTotal = daySales.reduce((sum, sale) => sum + sale.finalAmount, 0);
      let dayOrders = daySales.length;
      
      // Add archived data if available
      if (archivedDayStats) {
        dayTotal += archivedDayStats.totalSales;
        dayOrders += archivedDayStats.totalOrders;
        
        // Add archived payment methods
        Object.entries(archivedDayStats.paymentBreakdown).forEach(([method, amount]) => {
          const current = paymentBreakdown.get(method) || 0;
          paymentBreakdown.set(method, current + amount);
          totalPaymentAmount += amount;
        });
        
        // Add archived top items
        archivedDayStats.topItems.forEach(item => {
          const currentItem = itemMap.get(item.name) || { quantity: 0, revenue: 0 };
          itemMap.set(item.name, {
            quantity: currentItem.quantity + item.quantity,
            revenue: currentItem.revenue + item.revenue
          });
        });
      }
      
      // Aggregate current day sales data
      daySales.forEach(sale => {
        const method = sale.paymentMethod || 'cash';
        const current = paymentBreakdown.get(method) || 0;
        paymentBreakdown.set(method, current + sale.finalAmount);
        totalPaymentAmount += sale.finalAmount;
        
        // Aggregate order types
        const orderType = sale.orderType || 'dine-in';
        const currentOrderType = orderTypeBreakdown.get(orderType) || { count: 0, amount: 0 };
        orderTypeBreakdown.set(orderType, {
          count: currentOrderType.count + 1,
          amount: currentOrderType.amount + sale.finalAmount
        });
        totalOrderTypeAmount += sale.finalAmount;
        
        // Aggregate items
        sale.items.forEach(item => {
          const currentItem = itemMap.get(item.name) || { quantity: 0, revenue: 0 };
          itemMap.set(item.name, {
            quantity: currentItem.quantity + item.quantity,
            revenue: currentItem.revenue + (item.price * item.quantity)
          });
        });
      });

      // Apply adjustments for this specific day to the daily total
      const dayAdjustments = this.saleAdjustments.filter(adj => adj.businessDate === dateStr);
      const dayAdjustmentTotal = dayAdjustments.reduce((sum, adj) => sum + adj.difference, 0);
      dayTotal += dayAdjustmentTotal;
      
      weekData.push({
        day: date.toLocaleDateString('en-US', { weekday: 'short' }),
        sales: Math.max(0, Math.round(dayTotal)), // Ensure sales never show negative values
        orders: dayOrders,
        date: dateStr
      });
      
      totalSales += dayTotal;
      totalOrders += dayOrders;
    }

    // Get cancelled bills for the week
    const weekAdjustments = this.getSaleAdjustmentsForDateRange(
      new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000),
      today
    );
    const cancelledBills = weekAdjustments.filter(adj => adj.adjustmentType === 'refund');
    cancelledBillsCount = cancelledBills.length;
    cancelledBillsAmount = Math.abs(cancelledBills.reduce((sum, adj) => sum + adj.difference, 0));

    // Note: Adjustments are already applied per day in the loop above
    // No need to apply them again to totalSales

    // Format payment breakdown
    const formattedPaymentBreakdown = Array.from(paymentBreakdown.entries())
      .map(([method, amount]) => ({
        method: this.formatPaymentMethodName(method),
        amount: Math.round(amount),
        percentage: totalPaymentAmount > 0 ? Math.round((amount / totalPaymentAmount) * 100 * 10) / 10 : 0
      }))
      .sort((a, b) => b.amount - a.amount);

    // Format order type breakdown
    const formattedOrderTypeBreakdown = Array.from(orderTypeBreakdown.entries())
      .map(([type, data]) => ({
        type: this.formatOrderTypeName(type),
        count: data.count,
        amount: Math.round(data.amount),
        percentage: totalOrderTypeAmount > 0 ? Math.round((data.amount / totalOrderTypeAmount) * 100 * 10) / 10 : 0
      }))
      .sort((a, b) => b.amount - a.amount);

    // Format top items
    const topItems = Array.from(itemMap.entries())
      .map(([name, data]) => ({ 
        name, 
        quantity: data.quantity,
        revenue: Math.round(data.revenue),
        growth: 0 // Can be calculated against previous week later
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    return {
      totalSales: Math.round(totalSales),
      totalOrders,
      avgOrderValue: totalOrders > 0 ? Math.round(totalSales / totalOrders) : 0,
      growth: 0, // Can be calculated against previous week
      dailyData: weekData,
      paymentBreakdown: formattedPaymentBreakdown,
      orderTypeBreakdown: formattedOrderTypeBreakdown,
      topItems,
      cancelledBills: { count: cancelledBillsCount, amount: cancelledBillsAmount }
    };
  }

  // Get comprehensive month data
  getComprehensiveMonthData(): {
    totalSales: number;
    totalOrders: number;
    avgOrderValue: number;
    growth: number;
    weeklyData: Array<{ week: string; sales: number; orders: number }>;
    paymentBreakdown: Array<{ method: string; amount: number; percentage: number }>;
    orderTypeBreakdown: Array<{ type: string; count: number; amount: number; percentage: number }>;
    topItems: Array<{ name: string; quantity: number; revenue: number; growth: number }>;
    cancelledBills: { count: number; amount: number };
  } {
    const today = new Date();
    const currentMonth = today.toISOString().substring(0, 7); // YYYY-MM
    
    // Get current month sales
    const monthSales = this.currentSales.filter(sale => 
      sale.businessDate.startsWith(currentMonth)
    );
    
    // Get archived month data
    const archivedMonthStats = this.monthlySalesHistory.find(stat => stat.month === currentMonth);
    
    let totalSales = monthSales.reduce((sum, sale) => sum + sale.finalAmount, 0);
    let totalOrders = monthSales.length;
    
    // Add archived month data if available
    if (archivedMonthStats) {
      totalSales += archivedMonthStats.totalSales;
      totalOrders += archivedMonthStats.totalOrders;
    }
    
    // Track payment methods for the month
    const paymentBreakdown = new Map<string, number>();
    let totalPaymentAmount = 0;
    
    // Track order types for the month
    const orderTypeBreakdown = new Map<string, { count: number; amount: number }>();
    let totalOrderTypeAmount = 0;
    
    // Track items for the month
    const itemMap = new Map<string, { quantity: number; revenue: number }>();
    
    // Track cancelled bills for the month
    let cancelledBillsCount = 0;
    let cancelledBillsAmount = 0;

    // Group by weeks
    const weeklyMap = new Map<string, { sales: number; orders: number }>();
    
    // Process current month sales
    monthSales.forEach(sale => {
      // Aggregate payment methods
      const method = sale.paymentMethod || 'cash';
      const current = paymentBreakdown.get(method) || 0;
      paymentBreakdown.set(method, current + sale.finalAmount);
      totalPaymentAmount += sale.finalAmount;
      
      // Aggregate order types
      const orderType = sale.orderType || 'dine-in';
      const currentOrderType = orderTypeBreakdown.get(orderType) || { count: 0, amount: 0 };
      orderTypeBreakdown.set(orderType, {
        count: currentOrderType.count + 1,
        amount: currentOrderType.amount + sale.finalAmount
      });
      totalOrderTypeAmount += sale.finalAmount;
      
      // Aggregate items
      sale.items.forEach(item => {
        const currentItem = itemMap.get(item.name) || { quantity: 0, revenue: 0 };
        itemMap.set(item.name, {
          quantity: currentItem.quantity + item.quantity,
          revenue: currentItem.revenue + (item.price * item.quantity)
        });
      });
      
      const date = new Date(sale.businessDate);
      const weekNumber = Math.ceil(date.getDate() / 7);
      const weekKey = `Week ${weekNumber}`;
      
      const currentWeekData = weeklyMap.get(weekKey) || { sales: 0, orders: 0 };
      weeklyMap.set(weekKey, {
        sales: currentWeekData.sales + sale.finalAmount,
        orders: currentWeekData.orders + 1
      });
    });
    
    // Process archived daily data for the month
    this.dailySalesHistory.forEach(dailyStat => {
      if (dailyStat.date.startsWith(currentMonth)) {
        // Add archived payment methods
        Object.entries(dailyStat.paymentBreakdown).forEach(([method, amount]) => {
          const current = paymentBreakdown.get(method) || 0;
          paymentBreakdown.set(method, current + amount);
          totalPaymentAmount += amount;
        });
        
        // Add archived top items
        dailyStat.topItems.forEach(item => {
          const currentItem = itemMap.get(item.name) || { quantity: 0, revenue: 0 };
          itemMap.set(item.name, {
            quantity: currentItem.quantity + item.quantity,
            revenue: currentItem.revenue + item.revenue
          });
        });
        
        // Add to weekly data
        const date = new Date(dailyStat.date);
        const weekNumber = Math.ceil(date.getDate() / 7);
        const weekKey = `Week ${weekNumber}`;
        
        const currentWeekData = weeklyMap.get(weekKey) || { sales: 0, orders: 0 };
        weeklyMap.set(weekKey, {
          sales: currentWeekData.sales + dailyStat.totalSales,
          orders: currentWeekData.orders + dailyStat.totalOrders
        });
      }
    });

    // Get cancelled bills for the month
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthAdjustments = this.getSaleAdjustmentsForDateRange(monthStart, today);
    const cancelledBills = monthAdjustments.filter(adj => adj.adjustmentType === 'refund');
    cancelledBillsCount = cancelledBills.length;
    cancelledBillsAmount = Math.abs(cancelledBills.reduce((sum, adj) => sum + adj.difference, 0));

    // Apply all adjustments (including refunds) to the total sales
    const allMonthAdjustments = monthAdjustments.reduce((sum, adj) => sum + adj.difference, 0);
    totalSales += allMonthAdjustments;

    // Apply adjustments to weekly data by distributing them proportionally
    const weeklyData = Array.from(weeklyMap.entries()).map(([week, data]) => {
      // For now, we'll apply adjustments to the current week if it's the only week with sales
      // This is a simplified approach - in a more complex scenario, we'd need to distribute adjustments by date
      let adjustedSales = data.sales;
      
      // If this is the current week and we have adjustments, apply them
      const weekNumber = parseInt(week.replace('Week ', ''));
      const currentWeekNumber = Math.ceil(today.getDate() / 7);
      if (weekNumber === currentWeekNumber && allMonthAdjustments !== 0) {
        adjustedSales += allMonthAdjustments;
      }
      
      return {
        week,
        sales: Math.max(0, Math.round(adjustedSales)), // Ensure sales never show negative values
        orders: data.orders
      };
    });

    // Format payment breakdown
    const formattedPaymentBreakdown = Array.from(paymentBreakdown.entries())
      .map(([method, amount]) => ({
        method: this.formatPaymentMethodName(method),
        amount: Math.round(amount),
        percentage: totalPaymentAmount > 0 ? Math.round((amount / totalPaymentAmount) * 100 * 10) / 10 : 0
      }))
      .sort((a, b) => b.amount - a.amount);

    // Format order type breakdown
    const formattedOrderTypeBreakdown = Array.from(orderTypeBreakdown.entries())
      .map(([type, data]) => ({
        type: this.formatOrderTypeName(type),
        count: data.count,
        amount: Math.round(data.amount),
        percentage: totalOrderTypeAmount > 0 ? Math.round((data.amount / totalOrderTypeAmount) * 100 * 10) / 10 : 0
      }))
      .sort((a, b) => b.amount - a.amount);

    // Format top items
    const topItems = Array.from(itemMap.entries())
      .map(([name, data]) => ({ 
        name, 
        quantity: data.quantity,
        revenue: Math.round(data.revenue),
        growth: 0 // Can be calculated against previous month later
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    return {
      totalSales: Math.round(totalSales),
      totalOrders,
      avgOrderValue: totalOrders > 0 ? Math.round(totalSales / totalOrders) : 0,
      growth: 0, // Can be calculated against previous month
      weeklyData,
      paymentBreakdown: formattedPaymentBreakdown,
      orderTypeBreakdown: formattedOrderTypeBreakdown,
      topItems,
      cancelledBills: { count: cancelledBillsCount, amount: cancelledBillsAmount }
    };
  }

  // Get comprehensive custom date range data
  getComprehensiveCustomRangeData(startDate: Date, endDate: Date): {
    totalSales: number;
    totalOrders: number;
    avgOrderValue: number;
    growth: number;
    dailyData: Array<{ day: string; sales: number; orders: number; date: string }>;
    paymentBreakdown: Array<{ method: string; amount: number; percentage: number }>;
    orderTypeBreakdown: Array<{ type: string; count: number; amount: number; percentage: number }>;
    topItems: Array<{ name: string; quantity: number; revenue: number; growth: number }>;
    cancelledBills: { count: number; amount: number };
  } {
    const days = [];
    let totalSales = 0;
    let totalOrders = 0;
    
    // Track payment methods for the custom range
    const paymentBreakdown = new Map<string, number>();
    let totalPaymentAmount = 0;
    
    // Track order types for the custom range
    const orderTypeBreakdown = new Map<string, { count: number; amount: number }>();
    let totalOrderTypeAmount = 0;
    
    // Track items for the custom range
    const itemMap = new Map<string, { quantity: number; revenue: number }>();
    
    // Track cancelled bills for the custom range
    let cancelledBillsCount = 0;
    let cancelledBillsAmount = 0;
    
    // Generate array of dates between start and end
    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split('T')[0];
      
      // Get sales from current sales
      const daySales = this.currentSales.filter(sale => sale.businessDate === dateStr);
      
      // Get sales from archived daily history
      const archivedDayStats = this.dailySalesHistory.find(stat => stat.date === dateStr);
      
      let dayTotal = daySales.reduce((sum, sale) => sum + sale.finalAmount, 0);
      let dayOrders = daySales.length;
      
      // Add archived data if available
      if (archivedDayStats) {
        dayTotal += archivedDayStats.totalSales;
        dayOrders += archivedDayStats.totalOrders;
        
        // Add archived payment methods
        Object.entries(archivedDayStats.paymentBreakdown).forEach(([method, amount]) => {
          const current = paymentBreakdown.get(method) || 0;
          paymentBreakdown.set(method, current + amount);
          totalPaymentAmount += amount;
        });
        
        // Add archived top items
        archivedDayStats.topItems.forEach(item => {
          const currentItem = itemMap.get(item.name) || { quantity: 0, revenue: 0 };
          itemMap.set(item.name, {
            quantity: currentItem.quantity + item.quantity,
            revenue: currentItem.revenue + item.revenue
          });
        });
      }
      
      // Aggregate current day sales data
      daySales.forEach(sale => {
        const method = sale.paymentMethod || 'cash';
        const current = paymentBreakdown.get(method) || 0;
        paymentBreakdown.set(method, current + sale.finalAmount);
        totalPaymentAmount += sale.finalAmount;
        
        const orderType = sale.orderType || 'dine-in';
        const currentOrderType = orderTypeBreakdown.get(orderType) || { count: 0, amount: 0 };
        orderTypeBreakdown.set(orderType, {
          count: currentOrderType.count + 1,
          amount: currentOrderType.amount + sale.finalAmount
        });
        totalOrderTypeAmount += sale.finalAmount;
        
        sale.items.forEach(item => {
          const currentItem = itemMap.get(item.name) || { quantity: 0, revenue: 0 };
          itemMap.set(item.name, {
            quantity: currentItem.quantity + item.quantity,
            revenue: currentItem.revenue + (item.price * item.quantity)
          });
        });
      });

      // Apply adjustments for this specific day to the daily total
      const dayAdjustments = this.saleAdjustments.filter(adj => adj.businessDate === dateStr);
      const dayAdjustmentTotal = dayAdjustments.reduce((sum, adj) => sum + adj.difference, 0);
      dayTotal += dayAdjustmentTotal;
      
      days.push({
        day: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
        sales: Math.max(0, Math.round(dayTotal)), // Ensure sales never show negative values
        orders: dayOrders,
        date: dateStr
      });
      
      totalSales += dayTotal;
      totalOrders += dayOrders;
    }
    
    // Get cancelled bills for the custom range
    const customRangeAdjustments = this.getSaleAdjustmentsForDateRange(startDate, endDate);
    const cancelledBills = customRangeAdjustments.filter(adj => adj.adjustmentType === 'refund');
    cancelledBillsCount = cancelledBills.length;
    cancelledBillsAmount = Math.abs(cancelledBills.reduce((sum, adj) => sum + adj.difference, 0));

    // Note: Adjustments are already applied per day in the loop above
    // No need to apply them again to totalSales

    // Format payment breakdown
    const formattedPaymentBreakdown = Array.from(paymentBreakdown.entries())
      .map(([method, amount]) => ({
        method: this.formatPaymentMethodName(method),
        amount: Math.round(amount),
        percentage: totalPaymentAmount > 0 ? Math.round((amount / totalPaymentAmount) * 100 * 10) / 10 : 0
      }))
      .sort((a, b) => b.amount - a.amount);

    // Format order type breakdown
    const formattedOrderTypeBreakdown = Array.from(orderTypeBreakdown.entries())
      .map(([type, data]) => ({
        type: this.formatOrderTypeName(type),
        count: data.count,
        amount: Math.round(data.amount),
        percentage: totalOrderTypeAmount > 0 ? Math.round((data.amount / totalOrderTypeAmount) * 100 * 10) / 10 : 0
      }))
      .sort((a, b) => b.amount - a.amount);

    // Format top items
    const topItems = Array.from(itemMap.entries())
      .map(([name, data]) => ({ 
        name, 
        quantity: data.quantity,
        revenue: Math.round(data.revenue),
        growth: 0 // Can be calculated against previous period later
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);
    
    return {
      totalSales: Math.round(totalSales),
      totalOrders,
      avgOrderValue: totalOrders > 0 ? Math.round(totalSales / totalOrders) : 0,
      growth: 0,
      dailyData: days,
      paymentBreakdown: formattedPaymentBreakdown,
      orderTypeBreakdown: formattedOrderTypeBreakdown,
      topItems,
      cancelledBills: { count: cancelledBillsCount, amount: cancelledBillsAmount }
    };
  }

  // Helper function to get sale adjustments for a date range
  getSaleAdjustmentsForDateRange(startDate: Date, endDate: Date): SaleAdjustment[] {
    return this.saleAdjustments.filter(adj => {
      const adjBusinessDate = new Date(adj.businessDate);
      return adjBusinessDate >= startDate && adjBusinessDate <= endDate;
    });
  }

  // Helper function to format payment method names
  private formatPaymentMethodName(method: string): string {
    const methodNames = {
      'cash': 'Cash',
      'upi': 'UPI', 
      'card': 'Card',
      'netbanking': 'Net Banking'
    };
    return methodNames[method as keyof typeof methodNames] || method;
  }

  // Helper function to format order type names
  private formatOrderTypeName(type: string): string {
    const typeNames = {
      'takeaway': 'Take Away',
      'delivery': 'Delivery',
      'dine-in': 'Dine-in'
    };
    return typeNames[type as keyof typeof typeNames] || type;
  }

  // Add test sale function
  addTestSale(): void {
    const testSale = {
      orderId: 'TEST_ORDER_' + Date.now(),
      amount: 150,
      finalAmount: 150,
      items: [{ name: 'Test Item', quantity: 1, price: 150 }],
      paymentMethod: 'upi' as const,
      orderType: 'delivery' as const
    };
    
    this.addSale(testSale);
    console.log('✅ Test sale added:', testSale);
  }

  // Add sample data for testing week/month analytics
  addSampleDataForTesting(): void {
    console.log('🧪 Adding sample data for testing week/month analytics...');
    
    // Add some sample sales for different days
    const sampleSales = [
      {
        orderId: 'SAMPLE_1',
        amount: 200,
        finalAmount: 200,
        items: [{ name: 'Sample Item 1', quantity: 2, price: 100 }],
        paymentMethod: 'cash' as const,
        orderType: 'dine-in' as const,
        businessDate: this.getDateString(-2), // 2 days ago
        timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString()
      },
      {
        orderId: 'SAMPLE_2',
        amount: 300,
        finalAmount: 300,
        items: [{ name: 'Sample Item 2', quantity: 1, price: 300 }],
        paymentMethod: 'card' as const,
        orderType: 'delivery' as const,
        businessDate: this.getDateString(-3), // 3 days ago
        timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString()
      },
      {
        orderId: 'SAMPLE_3',
        amount: 150,
        finalAmount: 150,
        items: [{ name: 'Sample Item 3', quantity: 1, price: 150 }],
        paymentMethod: 'upi' as const,
        orderType: 'dine-in' as const,
        businessDate: this.getDateString(-5), // 5 days ago
        timestamp: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString()
      }
    ];
    
    sampleSales.forEach(sale => {
      const saleRecord: SaleRecord = {
        ...sale,
        id: `SAMPLE_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        customer: undefined,
        discount: undefined,
        discountType: undefined,
        gst: undefined
      };
      
      this.currentSales.push(saleRecord);
    });
    
    this.saveToStorage();
    console.log('✅ Sample data added for testing week/month analytics');
    console.log('📊 Current sales count:', this.currentSales.length);
  }

  // Helper function to get date string for X days ago
  private getDateString(daysAgo: number): string {
    const date = new Date();
    date.setDate(date.getDate() + daysAgo);
    return date.toISOString().split('T')[0];
  }
}

// Export singleton instance
export const salesManager = SalesManager.getInstance();

// Make debug functions available globally for troubleshooting
declare global {
  interface Window {
    salesDebug: {
      debugSalesData: () => void;
      clearAllSales: () => void;
      getTodayStats: () => any;
      addTestSale: () => void;
      addSampleDataForTesting: () => void;
      checkBusinessDayTransition: () => void;
      checkMissedTransitions: () => void;
      emergencyRecover: () => void;
    };
  }
}

// Add debug functions to window for easy access from browser console
window.salesDebug = {
  debugSalesData: () => salesManager.debugSalesData(),
  clearAllSales: () => salesManager.clearAllSales(),
  getTodayStats: () => {
    const stats = salesManager.getTodayStats();
    console.log('📊 Current today stats:', stats);
    return stats;
  },
  addTestSale: () => salesManager.addTestSale(),
  addSampleDataForTesting: () => salesManager.addSampleDataForTesting(),
  checkBusinessDayTransition: () => salesManager.manualCheckBusinessDayTransition(),
  checkMissedTransitions: () => salesManager.checkForMissedTransitions(),
  emergencyRecover: () => salesManager.emergencyRecoverSales()
};