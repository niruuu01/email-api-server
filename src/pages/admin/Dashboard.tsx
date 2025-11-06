import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  BarChart3,
  ShoppingCart,
  Users,
  Package,
  TrendingUp,
  TrendingDown,
  Clock,
  DollarSign,
  IndianRupee,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  Calendar,
  Utensils,
  FileText,
  Settings,
  LogOut,
  Gift,
  Smartphone,
  Bell,
  ChefHat,
  Car,
  Shield,
  X,
  User
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Logo } from "@/components/ui/logo";
import { useToast } from "@/hooks/use-toast";
import { sampleDataUtils } from "@/utils/initializeSampleData";
import { staffModeManager } from "@/utils/staffModeManager";

import { multiPlatformOrderManager, PlatformStats } from "@/utils/multiPlatformOrders";
import { getPendingNotificationsCount } from "@/utils/notificationStorage";
import { runOrderIntegrationTest } from "@/utils/testOrderIntegration";
import { salesManager } from "@/utils/salesStorage";
import { kotStorage } from "@/utils/kotStorage";
import { dueSettlementManager } from "@/utils/dueSettlementStorage";
import NotificationPanel from "@/components/NotificationPanel";
import { checkLowStockAlerts, testInventoryIntegration } from "@/utils/inventoryOrderIntegration";

// Make dashboard functions globally available for debugging
declare global {
  interface Window {
    dashboardDebug?: {
      refreshStats: () => void;
      loadLiveStats: () => void;
    };
  }
}

const AdminDashboard = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  // Check if user is in staff mode - redirect to table management if so
  useEffect(() => {
    if (staffModeManager.isStaffMode()) {
      toast({
        title: "Staff Mode Active",
        description: "You are currently in staff mode. Redirecting to table management.",
      });
      navigate('/admin/tables');
      return;
    }
  }, [navigate, toast]);

  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [platformStats, setPlatformStats] = useState<PlatformStats[]>([]);
  const [pendingNotifications, setPendingNotifications] = useState(0);
  const [isNotificationPanelVisible, setIsNotificationPanelVisible] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('dashboard:notifications:visible');
      return saved ? saved === 'true' : false; // default closed
    } catch {
      return false;
    }
  });
  const [cancellationRequestsCount, setCancellationRequestsCount] = useState(0);
  const [dueDateNotifications, setDueDateNotifications] = useState<Array<{
    id: string;
    customerName: string;
    amount: number;
    dueDate: string;
    message: string;
  }>>([]);
  const [lowStockAlerts, setLowStockAlerts] = useState<Array<{
    item: any;
    currentStock: number;
    minStockLevel: number;
    alertLevel: 'critical' | 'low';
  }>>([]);
  const [liveStats, setLiveStats] = useState({
    totalSales: 0,
    totalOrders: 0,
    avgOrderValue: 0,
    completedOrders: 0,
    pendingOrders: 0,
    lowStockItems: 8, // Keep as mock for now
    activeWaiters: 6, // Keep as mock for now
    occupiedTables: 5, // Keep as mock for now
    // Growth percentages
    salesGrowth: 0,
    ordersGrowth: 0,
    avgOrderGrowth: 0,
    tableOccupancyPercentage: 0
  });

  useEffect(() => {
    loadPlatformStats();
    loadPendingNotifications();
    loadCancellationRequestsCount(); // Add this line
    loadLiveStats();
    loadRecentPrintedBills(); // Add this line
    loadDueDateNotifications(); // Add this line

    // Refresh stats every 30 seconds
    const interval = setInterval(() => {
      loadPlatformStats();
      loadPendingNotifications();
      loadCancellationRequestsCount();
      loadLiveStats();
      loadRecentPrintedBills(); // Add this line
    }, 30000);

    // Listen for notification changes
    const handleNotificationsChanged = () => {
      loadPendingNotifications();
    };

    // Listen for sales data changes to refresh stats
    const handleSalesDataChanged = () => {
      console.log('📊 Sales data changed event received - refreshing dashboard stats');
      loadLiveStats();
    };

    // Listen for cancellation requests changes
    const handleCancellationRequestsChanged = () => {
      console.log('🚨 Cancellation requests changed event received - refreshing count');
      loadCancellationRequestsCount();
    };

    window.addEventListener('notificationsChanged', handleNotificationsChanged);
    window.addEventListener('salesDataChanged', handleSalesDataChanged);
    window.addEventListener('cancellationRequestsChanged', handleCancellationRequestsChanged);

    return () => {
      clearInterval(interval);
      window.removeEventListener('notificationsChanged', handleNotificationsChanged);
      window.removeEventListener('salesDataChanged', handleSalesDataChanged);
      window.removeEventListener('cancellationRequestsChanged', handleCancellationRequestsChanged);
    };
  }, []);

  // Persist notification panel visibility so it does not auto-open on return
  useEffect(() => {
    try {
      localStorage.setItem('dashboard:notifications:visible', String(isNotificationPanelVisible));
    } catch {}
  }, [isNotificationPanelVisible]);

  // Expose debug functions globally
  useEffect(() => {
    window.dashboardDebug = {
      refreshStats: () => {
        console.log('🔄 Manual stats refresh triggered');
        loadLiveStats();
        loadPlatformStats();
        loadPendingNotifications();
      },
      loadLiveStats: loadLiveStats
    };

    return () => {
      delete window.dashboardDebug;
    };
  }, []);

  // Number-based keyboard navigation system
  const [typedNumber, setTypedNumber] = useState('');
  const [showNumberInput, setShowNumberInput] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      console.log('🔍 Key pressed:', event.key, 'Target:', event.target, 'TypedNumber:', typedNumber);

      // Handle ESC key for going back
      if (event.key === 'Escape' && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        if (showNumberInput) {
          setShowNumberInput(false);
          setTypedNumber('');
        } else {
          navigate('/admin/dashboard');
        }
        return;
      }

      // Handle Ctrl+L for logout and Ctrl+R for refresh
      if (event.ctrlKey) {
        switch (event.key.toLowerCase()) {
          case 'l':
            event.preventDefault();
            event.stopPropagation();
            console.log('🚪 Ctrl+L pressed - Logging out...');
            handleLogout();
            return;
          case 'r':
            event.preventDefault();
            event.stopPropagation();
            console.log('🔄 Ctrl+R pressed - Refreshing page...');
            window.location.reload();
            return;
        }
      }

      // Handle number input (1-19)
      if (!event.ctrlKey && !event.altKey && !event.shiftKey) {
        const key = event.key;

        // Check if it's a number key
        if (/^[0-9]$/.test(key)) {
          event.preventDefault();
          const newNumber = typedNumber + key;
          console.log('📝 Number input:', newNumber);

          // Only allow numbers 1-19
          const num = parseInt(newNumber);
          if (num >= 1 && num <= 19) {
            setTypedNumber(newNumber);
            setShowNumberInput(true);
            console.log('✅ Valid number:', newNumber);
          } else if (newNumber.length === 1 && num >= 1 && num <= 1) {
            // Allow single digit 1 as it could be part of 10-19
            setTypedNumber(newNumber);
            setShowNumberInput(true);
            console.log('✅ Valid single digit:', newNumber);
          }
          return;
        }

        // Handle Enter key to navigate
        if (key === 'Enter' && typedNumber) {
          event.preventDefault();
          const buttonNumber = parseInt(typedNumber);
          console.log('🚀 Enter pressed with number:', buttonNumber);

          // Map button numbers to navigation paths
          const buttonMap: { [key: number]: string } = {
            1: '/admin/tables',                   // Manage Tables
            2: '/admin/kot',                      // View KOTs
            3: '/admin/inventory',                // Inventory
            4: '/admin/menu-management',          // Menu Management
            5: '/admin/printed-bills',            // Printed Bills Management
            6: '/admin/sales',                    // Sales Analytics
            7: '/admin/staff',                    // Staff Management
            8: '/admin/settings',                 // Settings
            9: '/admin/backup',                   // Backup
            10: '/admin/stock-management',        // Stock Management
            11: '/admin/recipe-management',       // Recipe Management
            12: '/admin/due-payments',            // Due Payments
            13: '/admin/customer-crm',            // Customer CRM
          };

          const path = buttonMap[buttonNumber];
          console.log('🎯 Path found:', path);
          if (path) {
            console.log(`🚀 Navigating to ${path} via button ${buttonNumber}`);
            navigate(path);
                      } else {
              // Show error message for invalid button number
              toast({
                title: "Invalid Button Number",
                description: `Button ${buttonNumber} does not exist. Please use numbers 1-20.`,
                variant: "destructive",
              });
            }

          // Clear the input
          setTypedNumber('');
          setShowNumberInput(false);
          return;
        }

        // Clear number input on any other key
        if (typedNumber && key !== 'Enter') {
          setTypedNumber('');
          setShowNumberInput(false);
        }
      }
    };

    // Add event listener to document with capture phase
    document.addEventListener('keydown', handleKeyDown, true);

    // Also ensure the document can receive focus
    if (document.body.tabIndex === -1) {
      document.body.tabIndex = 0;
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [navigate, typedNumber, showNumberInput]);

  // Auto-hide number input after 3 seconds of inactivity
  useEffect(() => {
    if (showNumberInput) {
      const timer = setTimeout(() => {
        setTypedNumber('');
        setShowNumberInput(false);
      }, 3000);

      return () => clearTimeout(timer);
    }
  }, [showNumberInput, typedNumber]);

  const loadPlatformStats = () => {
    const stats = multiPlatformOrderManager.getPlatformStats();
    setPlatformStats(stats);
  };

  const loadPendingNotifications = () => {
    const count = getPendingNotificationsCount();
    setPendingNotifications(count);
  };


  const loadCancellationRequestsCount = () => {
    try {
      const storedRequests = localStorage.getItem('cancellationRequests');
      if (storedRequests) {
        const requests = JSON.parse(storedRequests);
        setCancellationRequestsCount(requests.length);
      } else {
        setCancellationRequestsCount(0);
      }
    } catch (error) {
      console.error('Error loading cancellation requests count:', error);
      setCancellationRequestsCount(0);
    }
  };

  const loadDueDateNotifications = () => {
    try {
      const allDueSettlements = dueSettlementManager.getAllDueSettlements();
      const today = new Date().toISOString().split('T')[0];
      
      const overdueNotifications = allDueSettlements
        .filter(due => due.status === 'pending' && due.dueDate <= today)
        .map(due => ({
          id: due.id,
          customerName: due.customerName,
          amount: due.originalAmount,
          dueDate: due.dueDate,
          message: `Due payment of ₹${due.originalAmount} from ${due.customerName} is overdue`
        }));
      
      setDueDateNotifications(overdueNotifications);
    } catch (error) {
      console.error('Error loading due date notifications:', error);
      setDueDateNotifications([]);
    }
  };

  const loadLiveStats = () => {
    console.log('🔄 Loading live stats...');
    
    try {
      // Always use live data from salesManager (same as Sales Analytics)
      // Remove backup cache logic to ensure dashboard shows current data
      console.log('📊 Using live data from salesManager (no backup cache)');
      const todayStats = salesManager.getTodayStats();
      const yesterdayStats = salesManager.getYesterdayStats();
      console.log('📊 Raw today stats from salesManager:', todayStats);
      console.log('📊 Raw yesterday stats from salesManager:', yesterdayStats);
      
      const kotStats = kotStorage.getAllKOTs();
      console.log('📊 KOT stats:', kotStats);
      
      // Count pending orders from KOT
      const pendingOrders = kotStats.filter(kot => kot.status === 'active').length;
      
      // Calculate occupied tables by checking unique tables that have active KOTs
      const activeKOTs = kotStats.filter(kot => kot.status === 'active');
      const occupiedTables = new Set(activeKOTs.map(kot => kot.tableId)).size;
      
      // Use salesManager for today's totals (includes due settlements and adjustments)
      let recomputedTotalOrders = todayStats.totalOrders || 0;
      let recomputedTotalSales = Math.round(todayStats.totalSales || 0);
      let recomputedAvgOrderValue = todayStats.avgOrderValue || 0;

      // Calculate percentage changes from yesterday using recomputed values
      const salesGrowth = yesterdayStats.totalSales > 0 
        ? Math.round(((recomputedTotalSales - yesterdayStats.totalSales) / yesterdayStats.totalSales) * 100)
        : 0;
      
      const ordersGrowth = yesterdayStats.totalOrders > 0 
        ? Math.round(((recomputedTotalOrders - yesterdayStats.totalOrders) / yesterdayStats.totalOrders) * 100)
        : 0;
      
      const avgOrderGrowth = yesterdayStats.avgOrderValue > 0 
        ? Math.round(((recomputedAvgOrderValue - yesterdayStats.avgOrderValue) / yesterdayStats.avgOrderValue) * 100)
        : 0;
      
      // Calculate table occupancy percentage (out of 8 total tables)
      const tableOccupancyPercentage = Math.round((occupiedTables / 8) * 100);
      
      // Load real low stock alerts
      const stockAlerts = checkLowStockAlerts();
      setLowStockAlerts(stockAlerts);
      
      console.log('📊 Dashboard stats loaded:', { totalSales: recomputedTotalSales, totalOrders: recomputedTotalOrders, avgOrderValue: recomputedAvgOrderValue });
      console.log('📊 Yesterday stats:', yesterdayStats);
      console.log('📊 Growth percentages:', { salesGrowth, ordersGrowth, avgOrderGrowth, tableOccupancyPercentage });
      console.log('📊 Occupied tables count:', occupiedTables);
      console.log('📊 Low stock alerts:', stockAlerts);
      
      setLiveStats({
        totalSales: recomputedTotalSales,
        totalOrders: recomputedTotalOrders,
        avgOrderValue: recomputedAvgOrderValue,
        completedOrders: recomputedTotalOrders,
        pendingOrders: pendingOrders,
        lowStockItems: stockAlerts.length, // Real low stock count
        activeWaiters: 6, // Keep as mock for now  
        occupiedTables: occupiedTables,
        // Add growth percentages
        salesGrowth,
        ordersGrowth,
        avgOrderGrowth,
        tableOccupancyPercentage
      });
    } catch (error) {
      console.error('❌ Error loading live stats:', error);
      // Set default values on error
      setLiveStats({
        totalSales: 0,
        totalOrders: 0,
        avgOrderValue: 0,
        completedOrders: 0,
        pendingOrders: 0,
        lowStockItems: 8,
        activeWaiters: 6,
        occupiedTables: 0,
        salesGrowth: 0,
        ordersGrowth: 0,
        avgOrderGrowth: 0,
        tableOccupancyPercentage: 0
      });
    }
  };

  // Load recent printed bills for the Recent Orders card
  const [recentPrintedBills, setRecentPrintedBills] = useState<any[]>([]);

  const loadRecentPrintedBills = () => {
    try {
      const printedBillsData = localStorage.getItem('printedBillsData');
      if (printedBillsData) {
        const bills = JSON.parse(printedBillsData);
        
        // Sort by print time (most recent first) and take last 3
        const sortedBills = bills
          .sort((a: any, b: any) => new Date(b.printTime).getTime() - new Date(a.printTime).getTime())
          .slice(0, 3);
        
        setRecentPrintedBills(sortedBills);
      } else {
        setRecentPrintedBills([]);
      }
    } catch (error) {
      console.error('Error loading recent printed bills:', error);
      setRecentPrintedBills([]);
    }
  };

  // Format time ago for display
  const getTimeAgo = (timestamp: string) => {
    const now = new Date();
    const time = new Date(timestamp);
    const diffInMinutes = Math.floor((now.getTime() - time.getTime()) / (1000 * 60));
    
    if (diffInMinutes < 1) return 'Just now';
    if (diffInMinutes < 60) return `${diffInMinutes} min${diffInMinutes > 1 ? 's' : ''} ago`;
    
    const diffInHours = Math.floor(diffInMinutes / 60);
    if (diffInHours < 24) return `${diffInHours} hour${diffInHours > 1 ? 's' : ''} ago`;
    
    const diffInDays = Math.floor(diffInHours / 24);
    return `${diffInDays} day${diffInDays > 1 ? 's' : ''} ago`;
  };

  // Get status for printed bill
  const getBillStatus = (bill: any) => {
    if (bill.status === 'cancelled') return 'cancelled';
    if (bill.isSettled) return 'completed';
    return 'active';
  };

  // Get status color for bill status
  const getStatusColor = (status: string) => {
    switch (status) {
      case "active": return "bg-blue-100 text-blue-800";
      case "completed": return "bg-green-100 text-green-800";
      case "cancelled": return "bg-red-100 text-red-800";
      default: return "bg-gray-100 text-gray-800";
    }
  };

  // Get order type display name
  const getOrderTypeDisplay = (orderType: string) => {
    switch (orderType) {
      case 'dine-in': return 'Dine-in';
      case 'delivery': return 'Delivery';
      case 'takeaway': return 'Take Away';
      default: return 'Dine-in';
    }
  };

  // Get customer/table display
  const getCustomerTableDisplay = (bill: any) => {
    if (bill.orderType === 'delivery' && bill.customerName) {
      return bill.customerName;
    }
    if (bill.tableId) {
      return `Table ${bill.tableId}`;
    }
    return 'N/A';
  };

  // Real low stock items from inventory alerts
  const lowStockItems = lowStockAlerts.map(alert => ({
    name: alert.item.name,
    stock: alert.currentStock,
    minStock: alert.minStockLevel,
    category: alert.item.category,
    alertLevel: alert.alertLevel
  }));

  const handleLogout = () => {
    // Clear any stored user session data
    localStorage.removeItem('currentUser');
    // Navigate to the correct admin login page
    navigate("/admin/login");
  };

  return (
    <div className="apk-page-container bg-gray-50 min-h-screen apk-layout-with-notifications">
      {/* Enhanced Professional Header */}
      <div className="bg-gradient-to-r from-indigo-800 to-indigo-900 text-white border-b border-indigo-900 shadow-xl apk-header-fixed relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-indigo-900/80 to-indigo-800/70"></div>
        <div className="absolute top-0 right-0 w-56 h-28 bg-gradient-to-br from-white/10 to-transparent rounded-full -translate-y-12 translate-x-24"></div>
        <div className="absolute bottom-0 left-0 w-40 h-20 bg-gradient-to-tr from-white/6 to-transparent rounded-full translate-y-10 -translate-x-16"></div>
        <div className="flex items-center justify-between p-3 sm:p-4 relative z-10">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
            <div className="p-2 rounded-xl bg-white/20 backdrop-blur-sm shadow-lg">
              <Logo size="sm" variant="white" showText={false} className="shrink-0" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-xl sm:text-2xl font-black text-white truncate">
                Admin Dashboard
              </h1>
              <p className="text-sm sm:text-base text-white/90 truncate font-medium">
                🏪 Restaurant Management System
              </p>
            </div>
          </div>

          {/* NEXORA Credit - Centered */}
          <div className="absolute left-1/2 transform -translate-x-1/2 top-1/2 -translate-y-1/2 hidden sm:block">
            <div className="bg-white/10 backdrop-blur-sm rounded-full px-4 py-2 border border-white/20 shadow-lg">
              <p className="text-white text-sm text-center">
                Developed by{" "}
                <a 
                  href="https://www.nexora.lt/" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-yellow-300 font-semibold hover:text-white transition-colors duration-300 underline decoration-2 underline-offset-2 hover:decoration-white"
                >
                  NEXORA
                </a>
                <br />
                <span className="text-xs text-white/70">Technology Solution Provider</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsNotificationPanelVisible(!isNotificationPanelVisible)}
              className="text-white hover:bg-white/20 h-10 w-10 sm:h-12 sm:w-12 relative rounded-xl backdrop-blur-sm border border-white/20 shadow-lg transition-all duration-300 hover:scale-110"
            >
              <Bell className="h-5 w-5 sm:h-6 sm:w-6" />
              {pendingNotifications > 0 && (
                <Badge className="absolute -top-1 -right-1 h-5 w-5 p-0 text-xs bg-gradient-to-r from-red-500 to-red-600 text-white rounded-full flex items-center justify-center shadow-lg animate-pulse">
                  {pendingNotifications > 9 ? '9+' : pendingNotifications}
                </Badge>
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                console.log('🔄 Manual refresh triggered');
                loadLiveStats();
                loadPlatformStats();
                loadPendingNotifications();
                loadCancellationRequestsCount(); // Add this line
                toast({
                  title: "Stats Refreshed!",
                  description: "Dashboard statistics have been updated.",
                });
              }}
              className="text-white hover:bg-white/20 h-10 w-10 sm:h-12 sm:w-12 rounded-xl backdrop-blur-sm border border-white/20 shadow-lg transition-all duration-300 hover:scale-110 hover:rotate-180"
              title="Refresh Stats"
            >
              <RefreshCw className="h-5 w-5 sm:h-6 sm:w-6" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleLogout}
              className="text-white hover:bg-red-500/30 h-10 w-10 sm:h-12 sm:w-12 rounded-xl backdrop-blur-sm border border-white/20 shadow-lg transition-all duration-300 hover:scale-110"
              title="Logout (Ctrl+L)"
            >
              <LogOut className="h-5 w-5 sm:h-6 sm:w-6" />
            </Button>
          </div>
        </div>
      </div>

      {/* NEXORA Credit - Mobile Version */}
      <div className="sm:hidden bg-white/5 backdrop-blur-sm border-b border-white/10">
        <div className="px-4 py-2 text-center">
          <p className="text-white text-xs">
            Developed by{" "}
            <a 
              href="https://www.nexora.lt/" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-yellow-300 font-semibold hover:text-white transition-colors duration-300 underline decoration-2 underline-offset-2 hover:decoration-white"
            >
              NEXORA
            </a>
            <span className="text-white/70"> - Technology Solution Provider</span>
          </p>
        </div>
      </div>

      {/* Enhanced Number Input Display */}
      {showNumberInput && (
        <div className="fixed top-24 left-1/2 transform -translate-x-1/2 z-50 bg-gradient-to-r from-orange-500 via-orange-600 to-red-600 text-white px-6 py-4 rounded-2xl shadow-2xl border border-white/20 backdrop-blur-sm">
          <div className="text-center relative">
            <div className="absolute inset-0 bg-gradient-to-r from-white/10 to-transparent rounded-2xl"></div>
            <div className="relative z-10">
              <div className="text-sm font-bold text-white/90 mb-1">🔢 Enter Button Number (1-21)</div>
              <div className="text-4xl font-black mt-2 mb-2 bg-gradient-to-r from-white to-blue-100 bg-clip-text text-transparent">
                {typedNumber}
              </div>
              <div className="text-xs text-white/80 font-medium">⚡ Press Enter to navigate</div>
            </div>
          </div>
        </div>
      )}

      {/* Due Date Notifications */}
      {dueDateNotifications.length > 0 && (
        <div className="fixed top-24 left-1/2 transform -translate-x-1/2 z-40 bg-gradient-to-r from-red-500 via-red-600 to-red-700 text-white px-6 py-4 rounded-2xl shadow-2xl border border-white/20 backdrop-blur-sm max-w-md">
          <div className="text-center relative">
            <div className="absolute inset-0 bg-gradient-to-r from-white/10 to-transparent rounded-2xl"></div>
            <div className="relative z-10">
              <div className="flex items-center justify-center gap-2 mb-2">
                <AlertTriangle className="h-5 w-5 text-yellow-300" />
                <div className="text-sm font-bold text-white/90">⚠️ Due Date Alert</div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setDueDateNotifications([])}
                  className="text-white hover:bg-white/20 h-6 w-6 p-0 ml-2"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="text-xs text-white/80 font-medium mb-2">
                {dueDateNotifications.length} payment{dueDateNotifications.length > 1 ? 's' : ''} overdue
              </div>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {dueDateNotifications.slice(0, 3).map((notification) => (
                  <div key={notification.id} className="text-xs bg-white/10 rounded px-2 py-1">
                    {notification.message}
                  </div>
                ))}
                {dueDateNotifications.length > 3 && (
                  <div className="text-xs text-white/60 italic">
                    +{dueDateNotifications.length - 3} more...
                  </div>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/admin/due-payments')}
                className="mt-2 text-white border-white/30 hover:bg-white/20 bg-transparent"
              >
                View All Due Payments
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className={`${isNotificationPanelVisible ? 'apk-main-content-with-notifications' : 'apk-main-content-without-notifications'}`}>
        <div className="p-2 sm:p-4 space-y-3 sm:space-y-4">
        
        {/* Enhanced Quick Stats Grid */}
        <div className="apk-stats-grid">
          <Card className="group bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-all overflow-hidden">
            <CardContent className="relative p-4 sm:p-6 pr-16 sm:pr-20">
              <div className="flex items-center justify-start">
                <div className="space-y-2">
                  <p className="text-xs sm:text-sm font-heading font-medium text-slate-600 uppercase tracking-wider">Today's Sales</p>
                  <div className="flex items-baseline space-x-2">
                    <p className="text-2xl sm:text-3xl font-black text-slate-900 font-mono tabular-nums">₹{liveStats.totalSales.toLocaleString()}</p>
                    {liveStats.salesGrowth >= 0 ? (
                      <TrendingUp className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <TrendingDown className="h-4 w-4 text-rose-600" />
                    )}
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className={`text-xs font-bold px-3 py-1 rounded-full border ${
                      liveStats.salesGrowth >= 0 
                        ? 'text-emerald-700 bg-emerald-50 border-emerald-200' 
                        : 'text-rose-700 bg-rose-50 border-rose-200'
                    }`}>
                      {liveStats.salesGrowth >= 0 ? '+' : ''}{liveStats.salesGrowth}%
                    </span>
                    <span className="text-xs text-slate-600 font-medium">from yesterday</span>
                  </div>
                </div>
                <div className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 p-1 sm:p-1.5 rounded-lg bg-white border border-gray-200 group-hover:border-blue-300">
                  <IndianRupee className="h-5 w-5 sm:h-6 sm:w-6 text-blue-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="group bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-all overflow-hidden">
            <CardContent className="relative p-4 sm:p-6 pr-16 sm:pr-20">
              <div className="flex items-center justify-start">
                <div className="space-y-2">
                  <p className="text-xs sm:text-sm font-heading font-medium text-slate-600 uppercase tracking-wider">Total Orders</p>
                  <div className="flex items-baseline space-x-2">
                    <p className="text-2xl sm:text-3xl font-black text-slate-900 font-mono tabular-nums">{liveStats.totalOrders}</p>
                    {liveStats.ordersGrowth >= 0 ? (
                      <TrendingUp className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <TrendingDown className="h-4 w-4 text-rose-600" />
                    )}
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className={`text-xs font-bold px-3 py-1 rounded-full border ${
                      liveStats.ordersGrowth >= 0 
                        ? 'text-emerald-700 bg-emerald-50 border-emerald-200' 
                        : 'text-rose-700 bg-rose-50 border-rose-200'
                    }`}>
                      {liveStats.ordersGrowth >= 0 ? '+' : ''}{liveStats.ordersGrowth}%
                    </span>
                    <span className="text-xs text-slate-600 font-medium">from yesterday</span>
                  </div>
                </div>
                <div className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 p-1 sm:p-1.5 rounded-lg bg-white border border-gray-200 group-hover:border-emerald-300">
                  <ShoppingCart className="h-5 w-5 sm:h-6 sm:w-6 text-emerald-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="group bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-all overflow-hidden">
            <CardContent className="relative p-4 sm:p-6 pr-16 sm:pr-20">
              <div className="flex items-center justify-start">
                <div className="space-y-2">
                  <p className="text-xs sm:text-sm font-heading font-medium text-slate-600 uppercase tracking-wider">Avg Order Value</p>
                  <div className="flex items-baseline space-x-2">
                    <p className="text-2xl sm:text-3xl font-black text-slate-900 font-mono tabular-nums">₹{liveStats.avgOrderValue}</p>
                    {liveStats.avgOrderGrowth >= 0 ? (
                      <TrendingUp className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <TrendingDown className="h-4 w-4 text-rose-600" />
                    )}
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className={`text-xs font-bold px-3 py-1 rounded-full border ${
                      liveStats.avgOrderGrowth >= 0 
                        ? 'text-emerald-700 bg-emerald-50 border-emerald-200' 
                        : 'text-rose-700 bg-rose-50 border-rose-200'
                    }`}>
                      {liveStats.avgOrderGrowth >= 0 ? '+' : ''}{liveStats.avgOrderGrowth}%
                    </span>
                    <span className="text-xs text-slate-600 font-medium">from yesterday</span>
                  </div>
                </div>
                <div className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 p-1 sm:p-1.5 rounded-lg bg-white border border-gray-200 group-hover:border-violet-300">
                  <BarChart3 className="h-5 w-5 sm:h-6 sm:w-6 text-violet-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="group bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-all overflow-hidden">
            <CardContent className="relative p-4 sm:p-6 pr-16 sm:pr-20">
              <div className="flex items-center justify-start">
                <div className="space-y-2">
                  <p className="text-xs sm:text-sm font-heading font-medium text-slate-600 uppercase tracking-wider">Active Tables</p>
                  <div className="flex items-baseline space-x-2">
                    <p className="text-2xl sm:text-3xl font-black text-slate-900 font-mono tabular-nums">{liveStats.occupiedTables}/8</p>
                    <CheckCircle className="h-4 w-4 text-emerald-600" />
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-200 font-mono tabular-nums">{liveStats.tableOccupancyPercentage}%</span>
                    <span className="text-xs text-slate-600 font-medium">occupancy rate</span>
                  </div>
                </div>
                <div className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 p-1 sm:p-1.5 rounded-lg bg-white border border-gray-200 group-hover:border-amber-300">
                  <Utensils className="h-5 w-5 sm:h-6 sm:w-6 text-amber-600" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Debug Section - Only visible in development */}
        {process.env.NODE_ENV === 'development' && (
          <Card className="border-2 border-orange-300 bg-orange-50">
            <CardHeader>
              <CardTitle className="text-orange-800 text-sm">🔧 Debug Information</CardTitle>
            </CardHeader>
            <CardContent className="text-xs space-y-2">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <strong>Business Date:</strong> {(() => {
                    try {
                      const { businessDateManager } = require("@/utils/businessDateUtils");
                      return businessDateManager.getFormattedBusinessDate();
                    } catch (e) {
                      return 'Error loading business date';
                    }
                  })()}
                </div>
                <div>
                  <strong>Current Time:</strong> {new Date().toLocaleString()}
                </div>
                <div>
                  <strong>Sales Records:</strong> {(() => {
                    try {
                      return salesManager.getTodaySalesRecords().length;
                    } catch (e) {
                      return 'Error loading sales records';
                    }
                  })()}
                </div>
                <div>
                  <strong>Sale Adjustments:</strong> {(() => {
                    try {
                      return salesManager.getTodaySaleAdjustments().length;
                    } catch (e) {
                      return 'Error loading adjustments';
                    }
                  })()}
                </div>
              </div>
              <div className="pt-2 border-t border-orange-200">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    console.log('🔧 Debug: Manual stats refresh');
                    loadLiveStats();
                  }}
                  className="text-orange-700 border-orange-300 hover:bg-orange-100"
                >
                  🔄 Refresh Stats
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    console.log('🔧 Debug: Check sales data');
                    console.log('📊 Sales records:', salesManager.getTodaySalesRecords());
                    console.log('📊 Adjustments:', salesManager.getTodaySaleAdjustments());
                    console.log('📊 Today stats:', salesManager.getTodayStats());
                  }}
                  className="text-orange-700 border-orange-300 hover:bg-orange-100 ml-2"
                >
                  📊 Log Sales Data
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    console.log('🧪 Testing Inventory Integration...');
                    testInventoryIntegration();
                  }}
                  className="text-blue-700 border-blue-300 hover:bg-blue-100 ml-2"
                >
                  🧪 Test Inventory
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Enhanced Quick Actions */}
        <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-slate-50 via-white to-slate-100 shadow-xl">
          <div className="absolute inset-0 bg-gradient-to-r from-blue-600/5 to-purple-600/5"></div>
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-blue-400/10 to-purple-400/10 rounded-full -translate-y-16 translate-x-16"></div>
          <CardHeader className="relative z-10 pb-4">
            <CardTitle className="flex items-center justify-between text-lg sm:text-xl">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 shadow-lg">
                  <Settings className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
                </div>
                <span className="font-bold font-heading bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                  Quick Actions
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs sm:text-sm text-gray-600 font-medium bg-gradient-to-r from-blue-50 to-purple-50 px-4 py-2 rounded-full border border-blue-200/50">
                <span className="text-lg">⚡</span>
                <span>Press number (1-12) + Enter to navigate</span>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="relative z-10">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <Button
                variant="outline"
                className="quick-action flex flex-col items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm relative group"
                onClick={() => navigate("/admin/tables")}
              >
                <Badge className="absolute -top-2 -left-2 h-6 w-6 p-0 text-xs bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-full flex items-center justify-center shadow-md font-bold">
                  1
                </Badge>
                <div className="p-2 rounded-full bg-white border border-gray-200 group-hover:border-amber-300 transition-colors duration-300">
                  <Utensils className="h-6 w-6 sm:h-7 sm:w-7 text-amber-700" />
                </div>
                <span className="quick-action-label">Manage Tables</span>
              </Button>
              <Button
                variant="outline"
                className="quick-action flex flex-col items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm relative group"
                onClick={() => navigate("/admin/kot")}
              >
                <Badge className="absolute -top-2 -left-2 h-6 w-6 p-0 text-xs bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-full flex items-center justify-center shadow-md font-bold">
                  2
                </Badge>
                <div className="p-2 rounded-full bg-white border border-gray-200 group-hover:border-blue-300 transition-colors duration-300">
                  <FileText className="h-6 w-6 sm:h-7 sm:w-7 text-blue-700" />
                </div>
                <span className="quick-action-label">View KOTs</span>
              </Button>
              <Button
                variant="outline"
                className="quick-action flex flex-col items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm relative group"
                onClick={() => navigate("/admin/inventory")}
              >
                <Badge className="absolute -top-2 -left-2 h-6 w-6 p-0 text-xs bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-full flex items-center justify-center shadow-md font-bold">
                  3
                </Badge>
                <div className="p-2 rounded-full bg-white border border-gray-200 group-hover:border-teal-300 transition-colors duration-300">
                  <Package className="h-6 w-6 sm:h-7 sm:w-7 text-teal-700" />
                </div>
                <span className="quick-action-label">Inventory</span>
              </Button>
              <Button
                variant="outline"
                className="quick-action flex flex-col items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm relative group"
                onClick={() => navigate("/admin/menu-management")}
              >
                <Badge className="absolute -top-2 -left-2 h-6 w-6 p-0 text-xs bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-full flex items-center justify-center shadow-md font-bold">
                  4
                </Badge>
                <div className="p-2 rounded-full bg-white border border-gray-200 group-hover:border-red-300 transition-colors duration-300">
                  <ChefHat className="h-6 w-6 sm:h-7 sm:w-7 text-red-700" />
                </div>
                <span className="quick-action-label">Menu Management</span>
              </Button>
              <Button
                variant="outline"
                className="quick-action flex flex-col items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm relative group"
                onClick={() => navigate("/admin/printed-bills")}
              >
                <Badge className="absolute -top-2 -left-2 h-6 w-6 p-0 text-xs bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-full flex items-center justify-center shadow-md font-bold">
                  5
                </Badge>
                {cancellationRequestsCount > 0 && (
                  <Badge className="absolute -top-2 -right-2 h-6 w-6 p-0 text-xs bg-gradient-to-r from-red-500 to-red-600 text-white rounded-full flex items-center justify-center shadow-md font-bold">
                    {cancellationRequestsCount}
                  </Badge>
                )}
                <div className="p-2 rounded-full bg-white border border-gray-200 group-hover:border-purple-300 transition-colors duration-300">
                  <FileText className="h-6 w-6 sm:h-7 sm:w-7 text-purple-700" />
                </div>
                <span className="quick-action-label">Printed Bills</span>
              </Button>
              <Button
                variant="outline"
                className="quick-action flex flex-col items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm relative group"
                onClick={() => navigate("/admin/sales")}
              >
                <Badge className="absolute -top-2 -left-2 h-6 w-6 p-0 text-xs bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-full flex items-center justify-center shadow-md font-bold">
                  6
                </Badge>
                <div className="p-2 rounded-full bg-white border border-gray-200 group-hover:border-indigo-300 transition-colors duration-300">
                  <BarChart3 className="h-6 w-6 sm:h-7 sm:w-7 text-indigo-700" />
                </div>
                <span className="quick-action-label">Sales Analytics</span>
              </Button>
              <Button
                variant="outline"
                className="quick-action flex flex-col items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm relative group"
                onClick={() => navigate("/admin/staff")}
              >
                <Badge className="absolute -top-2 -left-2 h-6 w-6 p-0 text-xs bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-full flex items-center justify-center shadow-md font-bold">
                  7
                </Badge>
                <div className="p-2 rounded-full bg-white border border-gray-200 group-hover:border-cyan-300 transition-colors duration-300">
                  <Users className="h-6 w-6 sm:h-7 sm:w-7 text-cyan-700" />
                </div>
                <span className="quick-action-label">Staff Management</span>
              </Button>

              <Button
                variant="outline"
                className="quick-action flex flex-col items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm relative group"
                onClick={() => navigate("/admin/settings")}
              >
                <Badge className="absolute -top-2 -left-2 h-6 w-6 p-0 text-xs bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-full flex items-center justify-center shadow-md font-bold">
                  8
                </Badge>
                <div className="p-2 rounded-full bg-white border border-gray-200 group-hover:border-stone-300 transition-colors duration-300">
                  <Settings className="h-6 w-6 sm:h-7 sm:w-7 text-stone-700" />
                </div>
                <span className="quick-action-label">Settings</span>
              </Button>
              <Button
                variant="outline"
                className="quick-action flex flex-col items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm relative group"
                onClick={() => navigate("/admin/backup")}
              >
                <Badge className="absolute -top-2 -left-2 h-6 w-6 p-0 text-xs bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-full flex items-center justify-center shadow-md font-bold">
                  9
                </Badge>
                <div className="p-2 rounded-full bg-white border border-gray-200 group-hover:border-zinc-300 transition-colors duration-300">
                  <Package className="h-6 w-6 sm:h-7 sm:w-7 text-zinc-700" />
                </div>
                <span className="quick-action-label">Backup</span>
              </Button>

              <Button
                variant="outline"
                className="quick-action flex flex-col items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm relative group"
                onClick={() => navigate("/admin/stock-management")}
              >
                <Badge className="absolute -top-2 -left-2 h-6 w-6 p-0 text-xs bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-full flex items-center justify-center shadow-md font-bold">
                  10
                </Badge>
                <div className="p-2 rounded-full bg-white border border-gray-200 group-hover:border-orange-300 transition-colors duration-300">
                  <Package className="h-6 w-6 sm:h-7 sm:w-7 text-orange-700" />
                </div>
                <span className="quick-action-label">Stock Management</span>
              </Button>

              <Button
                variant="outline"
                className="quick-action flex flex-col items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm relative group"
                onClick={() => navigate("/admin/recipe-management")}
              >
                <Badge className="absolute -top-2 -left-2 h-6 w-6 p-0 text-xs bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-full flex items-center justify-center shadow-md font-bold">
                  11
                </Badge>
                <div className="p-2 rounded-full bg-white border border-gray-200 group-hover:border-green-300 transition-colors duration-300">
                  <ChefHat className="h-6 w-6 sm:h-7 sm:w-7 text-green-700" />
                </div>
                <span className="quick-action-label">Recipe Management</span>
              </Button>

              <Button
                variant="outline"
                className="quick-action flex flex-col items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm relative group"
                onClick={() => navigate("/admin/due-payments")}
              >
                <Badge className="absolute -top-2 -left-2 h-6 w-6 p-0 text-xs bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-full flex items-center justify-center shadow-md font-bold">
                  12
                </Badge>
                <div className="p-2 rounded-full bg-white border border-gray-200 group-hover:border-rose-300 transition-colors duration-300">
                  <IndianRupee className="h-6 w-6 sm:h-7 sm:w-7 text-rose-700" />
                </div>
                <span className="quick-action-label">Due Payments</span>
              </Button>

              <Button
                variant="outline"
                className="quick-action flex flex-col items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm relative group"
                onClick={() => navigate("/admin/customer-crm")}
              >
                <Badge className="absolute -top-2 -left-2 h-6 w-6 p-0 text-xs bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-full flex items-center justify-center shadow-md font-bold">
                  13
                </Badge>
                <div className="p-2 rounded-full bg-white border border-gray-200 group-hover:border-violet-300 transition-colors duration-300">
                  <User className="h-6 w-6 sm:h-7 sm:w-7 text-violet-700" />
                </div>
                <span className="quick-action-label">Customer CRM</span>
              </Button>

            </div>
          </CardContent>
        </Card>




        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Quick Orders Section - NEW */}
          <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-green-50 via-green-100 to-emerald-100 shadow-xl hover:shadow-2xl transition-all duration-300">
            <div className="absolute inset-0 bg-gradient-to-r from-green-600/5 to-emerald-600/5"></div>
            <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-green-400/10 to-emerald-400/10 rounded-full -translate-y-12 translate-x-12"></div>
            <CardHeader className="flex flex-row items-center justify-between relative z-10 pb-4">
              <CardTitle className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-gradient-to-br from-green-500 to-emerald-600 shadow-lg">
                  <ShoppingCart className="h-5 w-5 text-white" />
                </div>
                <span className="font-bold bg-gradient-to-r from-green-600 to-emerald-600 bg-clip-text text-transparent">
                  Quick Orders
                </span>
              </CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/admin/kot")}
                className="bg-gradient-to-r from-green-50 to-emerald-50 border-green-200 hover:from-green-100 hover:to-emerald-100 text-green-700 font-medium shadow-sm"
              >
                View All KOTs
              </Button>
            </CardHeader>
            <CardContent className="relative z-10">
              <div className="space-y-3">
                {(() => {
                  const quickOrderKOTs = kotStorage.getAllKOTs()
                    .filter(kot => kot.status === 'active' && (kot.orderType === 'takeaway' || kot.orderType === 'delivery'))
                    .slice(0, 3);
                  
                  return quickOrderKOTs.length > 0 ? (
                    quickOrderKOTs.map((kot) => (
                      <div key={kot.kotNumber} className="flex items-center justify-between p-4 bg-gradient-to-r from-white to-green-50 rounded-xl border border-green-200/50 shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer"
                           onClick={() => navigate(`/admin/bills?kot=${kot.kotNumber}`)}>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2">
                            <span className="font-bold text-sm text-green-800">#{kot.kotNumber}</span>
                            <Badge className={`text-xs px-3 py-1 rounded-full font-medium shadow-sm ${
                              kot.orderType === 'takeaway' 
                                ? 'bg-orange-100 text-orange-800' 
                                : 'bg-blue-100 text-blue-800'
                            }`}>
                              {kot.orderType === 'takeaway' ? 'Take Away' : 'Delivery'}
                            </Badge>
                          </div>
                          <p className="text-sm text-green-600 font-medium">
                            {kot.items.length} items • {getTimeAgo(kot.createdAt)}
                          </p>
                        </div>
                        <div className="text-right flex-shrink-0 min-w-[84px] sm:min-w-[96px]">
                          <p className="font-bold text-lg text-green-800">₹{kot.totalAmount}</p>
                          <Button
                            size="sm"
                            className="bg-green-600 hover:bg-green-700 text-white text-xs mt-1"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/admin/bills?kot=${kot.kotNumber}`);
                            }}
                          >
                            Generate Bill
                          </Button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="flex items-center justify-center p-8 text-center">
                      <div className="space-y-2">
                        <ShoppingCart className="h-8 w-8 text-green-400 mx-auto" />
                        <p className="text-sm text-green-500 font-medium">No quick orders</p>
                        <p className="text-xs text-green-400">Take Away & Delivery orders will appear here</p>
                        <Button
                          size="sm"
                          onClick={() => navigate("/admin/tables")}
                          className="bg-green-600 hover:bg-green-700 text-white text-xs mt-2"
                        >
                          Create Quick Order
                        </Button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </CardContent>
          </Card>

          {/* Enhanced Recent Orders */}
          <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-slate-50 via-white to-slate-100 shadow-xl hover:shadow-2xl transition-all duration-300">
            <div className="absolute inset-0 bg-gradient-to-r from-blue-600/5 to-purple-600/5"></div>
            <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-blue-400/10 to-purple-400/10 rounded-full -translate-y-12 translate-x-12"></div>
            <CardHeader className="flex flex-row items-center justify-between relative z-10 pb-4">
              <CardTitle className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 shadow-lg">
                  <Clock className="h-5 w-5 text-white" />
                </div>
                <span className="font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                  Recent Orders
                </span>
              </CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/admin/printed-bills")}
                className="bg-gradient-to-r from-blue-50 to-purple-50 border-blue-200 hover:from-blue-100 hover:to-purple-100 text-blue-700 font-medium shadow-sm"
              >
                View All
              </Button>
            </CardHeader>
            <CardContent className="relative z-10">
              <div className="space-y-3">
                {recentPrintedBills.length > 0 ? (
                  recentPrintedBills.map((bill) => (
                    <div key={bill.id} className="flex items-center justify-between gap-3 p-4 bg-gradient-to-r from-white to-slate-50 rounded-xl border border-slate-200/50 shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="font-bold text-sm text-slate-800">#{bill.kotNumber}</span>
                          <Badge className={`${getStatusColor(getBillStatus(bill))} text-xs px-3 py-1 rounded-full font-medium shadow-sm`}>
                            {getBillStatus(bill)}
                          </Badge>
                        </div>
                        <p className="text-sm text-slate-600 font-medium">
                          {getOrderTypeDisplay(bill.orderType)} • {getCustomerTableDisplay(bill)} • {bill.originalItems?.length || 0} items
                        </p>
                        <p className="text-xs text-slate-400 mt-1">Printed {getTimeAgo(bill.printTime)}</p>
                      </div>
                      <div className="text-right flex-shrink-0 min-w-[84px] sm:min-w-[96px]">
                        <p className="font-bold text-lg text-slate-800 font-mono tabular-nums whitespace-nowrap leading-none">₹{bill.originalAmount || 0}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="flex items-center justify-center p-8 text-center">
                    <div className="space-y-2">
                      <Clock className="h-8 w-8 text-slate-400 mx-auto" />
                      <p className="text-sm text-slate-500 font-medium">No printed bills yet</p>
                      <p className="text-xs text-slate-400">Bills will appear here after printing</p>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Enhanced Low Stock Alert */}
          <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-orange-50 via-orange-100 to-red-100 shadow-xl hover:shadow-2xl transition-all duration-300">
            <div className="absolute inset-0 bg-gradient-to-r from-orange-600/10 to-red-600/10"></div>
            <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-orange-400/20 to-red-400/20 rounded-full -translate-y-12 translate-x-12"></div>
            <CardHeader className="flex flex-row items-center justify-between relative z-10 pb-4">
              <CardTitle className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-gradient-to-br from-orange-500 to-red-600 shadow-lg">
                  <AlertTriangle className="h-5 w-5 text-white" />
                </div>
                <span className="font-bold bg-gradient-to-r from-orange-600 to-red-600 bg-clip-text text-transparent">
                  Low Stock Alert
                </span>
              </CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/admin/inventory")}
                className="bg-gradient-to-r from-orange-50 to-red-50 border-orange-200 hover:from-orange-100 hover:to-red-100 text-orange-700 font-medium shadow-sm"
              >
                Manage Stock
              </Button>
            </CardHeader>
            <CardContent className="relative z-10">
              <div className="space-y-3">
                {lowStockItems.map((item, index) => (
                  <div key={index} className={`flex items-center justify-between p-4 rounded-xl border shadow-sm hover:shadow-md transition-all duration-200 ${
                    item.alertLevel === 'critical' 
                      ? 'bg-gradient-to-r from-white to-red-50 border-red-200/50' 
                      : 'bg-gradient-to-r from-white to-orange-50 border-orange-200/50'
                  }`}>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-bold text-sm text-gray-800">{item.name}</p>
                        <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                          item.alertLevel === 'critical' 
                            ? 'bg-red-100 text-red-600' 
                            : 'bg-orange-100 text-orange-600'
                        }`}>
                          {item.alertLevel === 'critical' ? '⚠️ Critical' : '⚠️ Low Stock'}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600 font-medium">{item.category}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold">
                        <span className={item.alertLevel === 'critical' ? 'text-red-600' : 'text-orange-600'}>
                          {item.stock}
                        </span>
                        <span className="text-gray-400 text-sm">/{item.minStock}</span>
                      </p>
                      <p className={`text-xs font-medium px-2 py-1 rounded-full mt-1 ${
                        item.alertLevel === 'critical' 
                          ? 'text-red-500 bg-red-50' 
                          : 'text-orange-500 bg-orange-50'
                      }`}>
                        {item.alertLevel === 'critical' ? 'Critical' : 'Low Stock'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Stock Alert System - NEW */}
          {/* The activeStockAlerts state and loadStockAlerts function were removed. */}
          {/* This section will now always show an empty alert if no active alerts are managed. */}
          {/* If active alerts are managed elsewhere, this section would need to be re-evaluated. */}
          {/* For now, it's removed as per the edit hint. */}
        </div>
        </div>
      </div>


      {/* Notification Panel */}
      <NotificationPanel
        isVisible={isNotificationPanelVisible}
        onToggle={() => setIsNotificationPanelVisible(!isNotificationPanelVisible)}
        onNotificationClick={(notification) => {
          // Handle notification click - navigate to relevant page
          if (notification.type === 'online_order' && notification.orderId) {
            navigate(`/admin/multi-platform-order/${notification.orderId}`);
          } else if (notification.type === 'inventory') {
            navigate('/admin/inventory');
          } else if (notification.type === 'staff') {
            navigate('/admin/staff');
          }
        }}
      />

    </div>
  );
};

export default AdminDashboard;
