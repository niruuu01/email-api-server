import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/use-toast";
import { salesManager, SaleRecord, SaleAdjustment } from "@/utils/salesStorage";
import { staffModeManager } from "@/utils/staffModeManager";
import { businessDateManager } from "@/utils/businessDateUtils";
import { openRouterAI, type AIInsight } from "@/services/openRouterAI";
import { getAllInventoryItems } from "@/utils/inventoryStorage";
import { InteractiveChatbot } from "@/components/ai/InteractiveChatbot";
import {
  ArrowLeft,
  Calendar,
  TrendingUp,
  TrendingDown,
  DollarSign,
  ShoppingCart,
  Users,
  BarChart3,
  Download,
  RefreshCw,
  Clock,
  X,
  Truck,
  Utensils,
  Trash2,
  ShoppingBag,
  FileText,
  Brain,
  Lightbulb,
  AlertTriangle,
  Target,
  Sparkles
} from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";
import { Logo } from "@/components/ui/logo";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";

// Interface for archived bills
interface ArchivedBill {
  id: string;
  kotNumber: string;
  tableId: string;
  customerName?: string;
  customerPhone?: string;
  originalItems: Array<{
    name: string;
    quantity: number;
    price: number;
    total: number;
  }>;
  modifiedItems?: Array<{
    name: string;
    quantity: number;
    price: number;
    total: number;
  }>;
  originalAmount: number;
  modifiedAmount?: number;
  paymentMethod: string;
  printTime: string;
  lastModified?: string;
  modifications: Array<{
    type: 'added' | 'removed' | 'quantity_changed';
    itemName: string;
    oldQuantity?: number;
    newQuantity?: number;
    timestamp: string;
  }>;
  includeGST: boolean;
  discount?: number;
  discountType?: 'percentage' | 'fixed';
  status?: 'active' | 'cancelled';
  cancelReason?: string;
  archivedAt: string;
  businessDate: string;
}

const getCancelledBillsStatsForRange = (start: Date, end: Date) => {
  try {
    const current = JSON.parse(localStorage.getItem('printedBillsData') || '[]');
    const archived = JSON.parse(localStorage.getItem('archivedBillsData') || '[]');
    const allBills = [...current, ...archived];
    const inRange = allBills.filter((b: any) => {
      const ts = b.printTime || b.archivedAt || b.lastModified;
      const d = ts ? new Date(ts) : null;
      if (!d) return false;
      return d >= start && d <= end;
    });
    const cancelled = inRange.filter((b: any) => b.status === 'cancelled');
    const amount = cancelled.reduce((sum: number, b: any) => {
      const val = typeof b.modifiedAmount === 'number' ? b.modifiedAmount : b.originalAmount;
      return sum + (val || 0);
    }, 0);
    return { count: cancelled.length, amount };
  } catch (e) {
    console.warn('Cancelled bills range calculation failed:', e);
    return { count: 0, amount: 0 };
  }
};

const SalesAnalytics = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  
  // Add error boundary state
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Global Escape key handler for back navigation
  useEscapeKey('/admin/dashboard');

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

  // Show error state if there's an error
  if (hasError) {
    return (
      <div className="min-h-screen bg-gray-50 p-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-white rounded-lg shadow p-8 text-center">
            <AlertTriangle className="h-16 w-16 mx-auto mb-4 text-red-500" />
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Error Loading Sales Analytics</h2>
            <p className="text-gray-600 mb-4">{errorMessage}</p>
            <Button 
              onClick={() => {
                setHasError(false);
                setErrorMessage('');
                window.location.reload();
              }}
              className="mr-2"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Retry
            </Button>
            <Button 
              variant="outline" 
              onClick={() => navigate('/admin/dashboard')}
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Dashboard
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Check for automatic business day transitions on startup
  useEffect(() => {
    const checkStartupTransitions = () => {
      try {
        // Check if any business day transitions were automatically processed
        const currentBusinessDate = businessDateManager.getFormattedBusinessDate();
        if (!salesManager) {
          console.error('Sales manager not initialized during startup check');
          return;
        }
        const currentSalesData = salesManager.getCurrentSalesData();
        
        // If we have sales data, check if it's from the current business day
        if (currentSalesData?.today?.totalSales > 0) {
          console.log('🎯 Sales Analytics - Business day transition check completed');
          console.log('🎯 Current business date:', currentBusinessDate);
          console.log('🎯 Today sales:', currentSalesData?.today?.totalSales);
        } else {
          console.log('🎯 Sales Analytics - Fresh business day started');
          console.log('🎯 Current business date:', currentBusinessDate);
        }
      } catch (error) {
        console.error('Error checking startup transitions:', error);
      }
    };

    // Check after a short delay to ensure sales manager is fully initialized
    const timer = setTimeout(checkStartupTransitions, 1000);
    return () => clearTimeout(timer);
  }, []);

  // Beautiful color schemes for charts
  const TOP_ITEMS_COLORS = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
    '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'
  ];
  
  const PAYMENT_COLORS = [
    '#2E86AB', '#A23B72', '#F18F01', '#C73E1D', '#7209B7',
    '#4361EE', '#3A0CA3', '#560BAD', '#480CA8', '#7209B7'
  ];

  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedPeriod, setSelectedPeriod] = useState<"today" | "week" | "month" | "custom">("today");
  const [refreshKey, setRefreshKey] = useState(0);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [exportFormat, setExportFormat] = useState<'pdf' | 'excel'>('pdf');
  
  // AI Insights state
  const [aiInsights, setAiInsights] = useState<AIInsight[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [lastAiUpdate, setLastAiUpdate] = useState<Date | null>(null);

  // Sales data state
  const [salesData, setSalesData] = useState<any>({});

  // Initialize sales data
  useEffect(() => {
    try {
      if (!salesManager) {
        console.error('Sales manager not available');
        setSalesData({});
        return;
      }
      const data = salesManager.getCurrentSalesData() || {};
      setSalesData(data);
    } catch (error) {
      console.error('Error getting sales data:', error);
      setSalesData({});
    }
  }, []);

  // Get sales data based on selected period
  const getPeriodStats = () => {
    if (!salesManager) {
      console.error('Sales manager not initialized');
      return {
        totalSales: 0,
        totalOrders: 0,
        avgOrderValue: 0,
        growth: 0,
        cancelledBillsCount: 0,
        cancelledBillsAmount: 0
      };
    }
    const salesData = salesManager.getCurrentSalesData() || {};
    const now = new Date();
    
    if (selectedPeriod === "today") {
      // Use live salesManager stats so due settlements and actual payments are included
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      const cancelledStats = getCancelledBillsStatsForRange(start, end);

      const todayStats = salesManager.getTodayStats();
      const yesterdayStats = salesManager.getYesterdayStats();

      const growth = yesterdayStats.totalSales > 0
        ? Math.round(((todayStats.totalSales - yesterdayStats.totalSales) / yesterdayStats.totalSales) * 100)
        : 0;

      return {
        totalSales: Math.round(todayStats.totalSales || 0),
        totalOrders: todayStats.totalOrders || 0,
        avgOrderValue: todayStats.avgOrderValue || 0,
        growth,
        cancelledBillsCount: cancelledStats.count,
        cancelledBillsAmount: cancelledStats.amount
      };
    } else if (selectedPeriod === "week") {
      // Compute Monday–Sunday week totals from archived bills + today's printed bills (deduped, excluding cancelled)
      const { start, end, startStr, endStr, currentBusinessDate } = getMondaySundayWeekRange();
      const cancelledStats = getCancelledBillsStatsForRange(start, end);

      let uniqueOrderCount = 0;
      let totalSales = 0;
      const seen = new Set<string>();

      // Archived bills within week range
      try {
        const archivedRaw = localStorage.getItem('archivedBillsData');
        if (archivedRaw) {
          const archived = JSON.parse(archivedRaw);
          archived.forEach((bill: any) => {
            const bdStr = bill.businessDate || (bill.archivedAt ? new Date(bill.archivedAt).toISOString().split('T')[0] : undefined);
            if (!bdStr) return;
            if (bdStr >= startStr && bdStr <= endStr) {
              if (bill.status === 'cancelled') return;
              const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
              if (seen.has(key)) return;
              seen.add(key);
              uniqueOrderCount += 1;
              const amount = typeof bill.modifiedAmount === 'number' ? bill.modifiedAmount : (typeof bill.originalAmount === 'number' ? bill.originalAmount : 0);
              totalSales += amount;
            }
          });
        }
      } catch {}

      // Include current business day's printed bills if within the week range
      try {
        const printedRaw = localStorage.getItem('printedBillsData');
        if (printedRaw && currentBusinessDate >= startStr && currentBusinessDate <= endStr) {
          const printed = JSON.parse(printedRaw);
          printed.forEach((bill: any) => {
            if (bill.status === 'cancelled') return;
            const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
            if (seen.has(key)) return;
            seen.add(key);
            uniqueOrderCount += 1;
            const amount = typeof bill.modifiedAmount === 'number' ? bill.modifiedAmount : (typeof bill.originalAmount === 'number' ? bill.originalAmount : 0);
            totalSales += amount;
          });
        }
      } catch {}

      const avgOrderValue = uniqueOrderCount > 0 ? Math.round(totalSales / uniqueOrderCount) : 0;
      
      return {
        totalSales: totalSales,
        totalOrders: uniqueOrderCount,
        avgOrderValue,
        growth: 0,
        cancelledBillsCount: cancelledStats.count,
        cancelledBillsAmount: cancelledStats.amount
      };
    } else if (selectedPeriod === "month") {
      // Recompute month totals from archived bills + current business day's printed bills (deduped, excluding cancelled)
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      const cancelledStats = getCancelledBillsStatsForRange(start, end);

      let uniqueOrderCount = 0;
      let totalSales = 0;
      const seen = new Set<string>();

      // Archived bills within month range
      try {
        const archivedRaw = localStorage.getItem('archivedBillsData');
        if (archivedRaw) {
          const archived = JSON.parse(archivedRaw);
          archived.forEach((bill: any) => {
            const bd = new Date(bill.businessDate || bill.archivedAt);
            if (bd >= start && bd <= end) {
              if (bill.status === 'cancelled') return;
              const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
              if (seen.has(key)) return;
              seen.add(key);
              uniqueOrderCount += 1;
              const amount = typeof bill.modifiedAmount === 'number' ? bill.modifiedAmount : (typeof bill.originalAmount === 'number' ? bill.originalAmount : 0);
              totalSales += amount;
            }
          });
        }
      } catch {}

      // Include current business day's printed bills if within month range
      try {
        const printedRaw = localStorage.getItem('printedBillsData');
        const currentBusinessDate = businessDateManager.getFormattedBusinessDate();
        const startStr = start.toISOString().split('T')[0];
        const endStr = end.toISOString().split('T')[0];
        if (printedRaw && currentBusinessDate >= startStr && currentBusinessDate <= endStr) {
          const printed = JSON.parse(printedRaw);
          printed.forEach((bill: any) => {
            if (bill.status === 'cancelled') return;
            const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
            if (seen.has(key)) return;
            seen.add(key);
            uniqueOrderCount += 1;
            const amount = typeof bill.modifiedAmount === 'number' ? bill.modifiedAmount : (typeof bill.originalAmount === 'number' ? bill.originalAmount : 0);
            totalSales += amount;
          });
        }
      } catch {}

      const avgOrderValue = uniqueOrderCount > 0 ? Math.round(totalSales / uniqueOrderCount) : 0;

      // Preserve growth from sales manager if available
      let growth = 0;
      try {
        const md = salesManager.getComprehensiveMonthData();
        growth = md.growth || 0;
      } catch {}

      return {
        totalSales: totalSales,
        totalOrders: uniqueOrderCount,
        avgOrderValue,
        growth,
        cancelledBillsCount: cancelledStats.count,
        cancelledBillsAmount: cancelledStats.amount
      };
    } else if (selectedPeriod === "custom") {
      // Recompute custom range totals from archived bills + current business day's printed bills (deduped, excluding cancelled)
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      const cancelledStats = getCancelledBillsStatsForRange(start, end);

      let uniqueOrderCount = 0;
      let totalSales = 0;
      const seen = new Set<string>();

      // Archived bills within custom range
      try {
        const archivedRaw = localStorage.getItem('archivedBillsData');
        if (archivedRaw) {
          const archived = JSON.parse(archivedRaw);
          archived.forEach((bill: any) => {
            const bd = new Date(bill.businessDate || bill.archivedAt);
            if (bd >= start && bd <= end) {
              if (bill.status === 'cancelled') return;
              const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
              if (seen.has(key)) return;
              seen.add(key);
              uniqueOrderCount += 1;
              const amount = typeof bill.modifiedAmount === 'number' ? bill.modifiedAmount : (typeof bill.originalAmount === 'number' ? bill.originalAmount : 0);
              totalSales += amount;
            }
          });
        }
      } catch {}

      // Include current business day's printed bills if it falls within the range
      try {
        const printedRaw = localStorage.getItem('printedBillsData');
        const currentBusinessDate = businessDateManager.getFormattedBusinessDate();
        const startStr = start.toISOString().split('T')[0];
        const endStr = end.toISOString().split('T')[0];
        if (printedRaw && currentBusinessDate >= startStr && currentBusinessDate <= endStr) {
          const printed = JSON.parse(printedRaw);
          printed.forEach((bill: any) => {
            if (bill.status === 'cancelled') return;
            const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
            if (seen.has(key)) return;
            seen.add(key);
            uniqueOrderCount += 1;
            const amount = typeof bill.modifiedAmount === 'number' ? bill.modifiedAmount : (typeof bill.originalAmount === 'number' ? bill.originalAmount : 0);
            totalSales += amount;
          });
        }
      } catch {}

      const avgOrderValue = uniqueOrderCount > 0 ? Math.round(totalSales / uniqueOrderCount) : 0;
      
      return {
        totalSales: totalSales,
        totalOrders: uniqueOrderCount,
        avgOrderValue,
        growth: 0,
        cancelledBillsCount: cancelledStats.count,
        cancelledBillsAmount: cancelledStats.amount
      };
    } else {
      const todayStats = salesManager.getTodayStats();

      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      const cancelledStats = getCancelledBillsStatsForRange(start, end);

      return {
        totalSales: todayStats.totalSales,
        totalOrders: todayStats.totalOrders,
        avgOrderValue: todayStats.avgOrderValue,
        growth: 0,
        cancelledBillsCount: cancelledStats.count,
        cancelledBillsAmount: cancelledStats.amount
      };
    }
  };

  const getPeriodChartData = () => {
    if (selectedPeriod === "today") {
      // Recompute hourly trend from deduped printed bills (exclude cancelled)
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      // Initialize hours map for 24 hours
      const hours: Record<string, { sales: number; orders: number }> = {};
      for (let h = 0; h < 24; h++) {
        const label = `${String(h).padStart(2, '0')}:00`;
        hours[label] = { sales: 0, orders: 0 };
      }

      try {
        const printedRaw = localStorage.getItem('printedBillsData') || '[]';
        const printed = JSON.parse(printedRaw);
        const seen = new Set<string>();
        printed.forEach((bill: any) => {
          const time = new Date(bill.printTime);
          if (time >= start && time <= end) {
            if (bill.status === 'cancelled') return;
            const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
            if (seen.has(key)) return;
            seen.add(key);
            const amount = typeof bill.modifiedAmount === 'number' ? bill.modifiedAmount : (typeof bill.originalAmount === 'number' ? bill.originalAmount : 0);
            const h = `${String(time.getHours()).padStart(2, '0')}:00`;
            hours[h].sales += amount;
            hours[h].orders += 1;
          }
        });
      } catch {}

      return Object.entries(hours).map(([hour, vals]) => ({ hour, sales: vals.sales, orders: vals.orders }));
    } else if (selectedPeriod === "week") {
      // Build daily trend for Monday–Sunday using archived bills, plus current printed bills (deduped, excluding cancelled)
      const { start, end, startStr, endStr, currentBusinessDate } = getMondaySundayWeekRange();

      const archived = JSON.parse(localStorage.getItem('archivedBillsData') || '[]');
      const seen = new Set<string>();

      const days: Record<string, { sales: number; orders: number }> = {};
      const loop = new Date(start);
      while (loop <= end) {
        const key = loop.toISOString().split('T')[0];
        days[key] = { sales: 0, orders: 0 };
        loop.setDate(loop.getDate() + 1);
      }

      // Archived bills
      archived.forEach((bill: any) => {
        const dayStr = bill.businessDate || (bill.archivedAt ? new Date(bill.archivedAt).toISOString().split('T')[0] : undefined);
        if (!dayStr) return;
        if (dayStr >= startStr && dayStr <= endStr) {
          if (bill.status === 'cancelled') return;
          const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.archivedAt || bill.printTime}`;
          if (seen.has(key)) return;
          seen.add(key);
          const amount = typeof bill.modifiedAmount === 'number' ? bill.modifiedAmount : (typeof bill.originalAmount === 'number' ? bill.originalAmount : 0);
          if (days[dayStr]) {
            days[dayStr].sales += amount;
            days[dayStr].orders += 1;
          }
        }
      });

      // Printed bills for current business day if within this week
      try {
        const printedRaw = localStorage.getItem('printedBillsData');
        if (printedRaw && currentBusinessDate >= startStr && currentBusinessDate <= endStr) {
          const printed = JSON.parse(printedRaw);
          printed.forEach((bill: any) => {
            if (bill.status === 'cancelled') return;
            const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
            if (seen.has(key)) return;
            seen.add(key);
            const amount = typeof bill.modifiedAmount === 'number' ? bill.modifiedAmount : (typeof bill.originalAmount === 'number' ? bill.originalAmount : 0);
            if (days[currentBusinessDate]) {
              days[currentBusinessDate].sales += amount;
              days[currentBusinessDate].orders += 1;
            }
          });
        }
      } catch {}

      return Object.entries(days).map(([day, vals]) => ({ day, sales: vals.sales, orders: vals.orders }));
    } else if (selectedPeriod === "month") {
      // Build daily trend from archived bills for current month (deduped) and include current-day printed bills
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

      const archived = JSON.parse(localStorage.getItem('archivedBillsData') || '[]');
      const seen = new Set<string>();

      const days: Record<string, { sales: number; orders: number }> = {};
      const loop = new Date(start);
      while (loop <= end) {
        const key = loop.toISOString().split('T')[0];
        days[key] = { sales: 0, orders: 0 };
        loop.setDate(loop.getDate() + 1);
      }

      archived.forEach((bill: any) => {
        const billDay = bill.businessDate || (bill.archivedAt ? new Date(bill.archivedAt).toISOString().split('T')[0] : undefined);
        if (!billDay) return;
        const monthStartStr = start.toISOString().split('T')[0];
        const monthEndStr = end.toISOString().split('T')[0];
        if (billDay >= monthStartStr && billDay <= monthEndStr) {
          if (bill.status === 'cancelled') return;
          const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.archivedAt || bill.printTime}`;
          if (seen.has(key)) return;
          seen.add(key);
          const amount = typeof bill.modifiedAmount === 'number' ? bill.modifiedAmount : (typeof bill.originalAmount === 'number' ? bill.originalAmount : 0);
          if (days[billDay]) {
            days[billDay].sales += amount;
            days[billDay].orders += 1;
          }
        }
      });

      try {
        const printedRaw = localStorage.getItem('printedBillsData');
        const currentBusinessDate = businessDateManager.getFormattedBusinessDate();
        const monthStartStr = start.toISOString().split('T')[0];
        const monthEndStr = end.toISOString().split('T')[0];
        if (printedRaw && currentBusinessDate >= monthStartStr && currentBusinessDate <= monthEndStr) {
          const printed = JSON.parse(printedRaw);
          printed.forEach((bill: any) => {
            if (bill.status === 'cancelled') return;
            const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
            if (seen.has(key)) return;
            seen.add(key);
            const amount = typeof bill.modifiedAmount === 'number' ? bill.modifiedAmount : (typeof bill.originalAmount === 'number' ? bill.originalAmount : 0);
            if (days[currentBusinessDate]) {
              days[currentBusinessDate].sales += amount;
              days[currentBusinessDate].orders += 1;
            }
          });
        }
      } catch {}

      return Object.entries(days).map(([day, vals]) => ({ day, sales: vals.sales, orders: vals.orders }));
    } else if (selectedPeriod === "custom") {
      // Build daily trend from archived bills for selected range (deduped) and include current-day printed bills if within range
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);

      const archived = JSON.parse(localStorage.getItem('archivedBillsData') || '[]');
      const seen = new Set<string>();

      const days: Record<string, { sales: number; orders: number }> = {};
      const loop = new Date(start);
      while (loop <= end) {
        const key = loop.toISOString().split('T')[0];
        days[key] = { sales: 0, orders: 0 };
        loop.setDate(loop.getDate() + 1);
      }

      archived.forEach((bill: any) => {
        const dayStr = bill.businessDate || (bill.archivedAt ? new Date(bill.archivedAt).toISOString().split('T')[0] : undefined);
        if (!dayStr) return;
        const startStr = start.toISOString().split('T')[0];
        const endStr = end.toISOString().split('T')[0];
        if (dayStr >= startStr && dayStr <= endStr) {
          if (bill.status === 'cancelled') return;
          const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.archivedAt || bill.printTime}`;
          if (seen.has(key)) return;
          seen.add(key);
          const amount = typeof bill.modifiedAmount === 'number' ? bill.modifiedAmount : (typeof bill.originalAmount === 'number' ? bill.originalAmount : 0);
          if (days[dayStr]) {
            days[dayStr].sales += amount;
            days[dayStr].orders += 1;
          }
        }
      });

      // Printed bills for current business day if within the selected range
      try {
        const printedRaw = localStorage.getItem('printedBillsData');
        const currentBusinessDate = businessDateManager.getFormattedBusinessDate();
        const startStr = start.toISOString().split('T')[0];
        const endStr = end.toISOString().split('T')[0];
        if (printedRaw && currentBusinessDate >= startStr && currentBusinessDate <= endStr) {
          const printed = JSON.parse(printedRaw);
          printed.forEach((bill: any) => {
            if (bill.status === 'cancelled') return;
            const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
            if (seen.has(key)) return;
            seen.add(key);
            const amount = typeof bill.modifiedAmount === 'number' ? bill.modifiedAmount : (typeof bill.originalAmount === 'number' ? bill.originalAmount : 0);
            if (days[currentBusinessDate]) {
              days[currentBusinessDate].sales += amount;
              days[currentBusinessDate].orders += 1;
            }
          });
        }
      } catch {}

      return Object.entries(days).map(([day, vals]) => ({ day, sales: vals.sales, orders: vals.orders }));
    } else {
      return salesManager.getTodayHourlyData();
    }
  };

  // Get chart data with proper structure for different periods
  const getChartDataForPeriod = () => {
    const data = getPeriodChartData();
    
    if (selectedPeriod === "today") {
      // Today data has hour property
      return data.map((item: any) => ({
        name: item.hour,
        sales: item.sales,
        orders: item.orders
      }));
    } else if (selectedPeriod === "week" || selectedPeriod === "custom") {
      // Week and custom data have day property
      return data.map((item: any) => ({
        name: item.day,
        sales: item.sales,
        orders: item.orders
      }));
    } else if (selectedPeriod === "month") {
      // Month data has day property (daily trend)
      return data.map((item: any) => ({
        name: item.day,
        sales: item.sales,
        orders: item.orders
      }));
    }
    
    return [];
  };

  const getCustomRangeData = () => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const days = [];
    
    // Generate array of dates between start and end
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split('T')[0];
      const daySales = salesManager.getSalesForDate(dateStr);
      
      days.push({
        day: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
        sales: Math.round(daySales.totalSales),
        orders: daySales.totalOrders,
        date: dateStr
      });
    }
    
    return days;
  };

  const getPeriodTopItems = () => {
    if (selectedPeriod === "today") {
      return salesManager.getTodayTopItems(5);
    } else if (selectedPeriod === "week") {
      // Top items for Monday–Sunday week using archived + printed bills
      const { start, end } = getMondaySundayWeekRange();
      return getTopItemsForDateRange(start, end);
    } else if (selectedPeriod === "month") {
      // Top items for current month using archived + current printed bills
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      return getTopItemsForDateRange(start, end);
    } else if (selectedPeriod === "custom") {
      // Top items for selected custom range using archived + printed bills
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      return getTopItemsForDateRange(start, end);
    }
    return salesManager.getTodayTopItems(5);
  };

  const getPeriodPaymentMethods = () => {
    if (selectedPeriod === "today") {
      return salesManager.getTodayPaymentBreakdown();
    } else if (selectedPeriod === "week") {
      // Payment methods for Monday–Sunday week range
      const { start, end } = getMondaySundayWeekRange();
      return getPaymentBreakdownForDateRange(start, end);
    } else if (selectedPeriod === "month") {
      // Payment methods for the current month using archived + current printed bills
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      return getPaymentBreakdownForDateRange(start, end);
    } else if (selectedPeriod === "custom") {
      // Payment methods for selected custom range using archived + printed bills
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      return getPaymentBreakdownForDateRange(start, end);
    }
    return salesManager.getTodayPaymentBreakdown();
  };

  // Get order type breakdown for different periods
  const getPeriodOrderTypeBreakdown = () => {
    const now = new Date();
    if (selectedPeriod === "today") {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      return getOrderTypeBreakdownForDateRange(start, end);
    } else if (selectedPeriod === "week") {
      const { start, end } = getMondaySundayWeekRange();
      return getOrderTypeBreakdownForDateRange(start, end);
    } else if (selectedPeriod === "month") {
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      return getOrderTypeBreakdownForDateRange(start, end);
    } else if (selectedPeriod === "custom") {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      return getOrderTypeBreakdownForDateRange(start, end);
    }
    return [];
  };

  // Helper function to get top items for a date range
  const getTopItemsForDateRange = (startDate: Date, endDate: Date) => {
    try {
      const itemMap = new Map<string, { quantity: number; revenue: number }>();
      let totalRevenue = 0;

      // First, try to get data from current sales manager if available
      try {
        if (selectedPeriod === "week") {
          // For week, we can use the sales manager's week data if available
          const currentSalesData = salesManager.getCurrentSalesData();
          if (currentSalesData?.week && currentSalesData.week.topItems) {
            currentSalesData.week.topItems.forEach(item => {
              const current = itemMap.get(item.name) || { quantity: 0, revenue: 0 };
              itemMap.set(item.name, {
                quantity: current.quantity + item.quantity,
                revenue: current.revenue + item.revenue
              });
              totalRevenue += item.revenue;
            });
          }
        } else if (selectedPeriod === "month") {
          // For month, we can use the sales manager's month data if available
          const currentSalesData = salesManager.getCurrentSalesData();
          if (currentSalesData?.month && currentSalesData.month.topItems) {
            currentSalesData.month.topItems.forEach(item => {
              const current = itemMap.get(item.name) || { quantity: 0, revenue: 0 };
              itemMap.set(item.name, {
                quantity: current.quantity + item.quantity,
                revenue: current.revenue + item.revenue
              });
              totalRevenue += item.revenue;
            });
          }
        }
      } catch (error) {
        console.log('Sales manager data not available for period, using archived bills');
      }

      // Fallback to archived bills data
      const storedArchived = localStorage.getItem('archivedBillsData');
      const seenBills = new Set<string>();
      if (storedArchived) {
        const allArchived: ArchivedBill[] = JSON.parse(storedArchived);
        
        // Filter archived bills within the date range
        const rangeArchived = allArchived.filter(bill => {
          const billDate = new Date(bill.businessDate);
          return billDate >= startDate && billDate <= endDate;
        });

        rangeArchived.forEach(bill => {
          const billKey = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.archivedAt || bill.printTime}`;
          if (seenBills.has(billKey)) return;
          seenBills.add(billKey);
          const items = bill.modifiedItems || bill.originalItems;
          items.forEach(item => {
            const current = itemMap.get(item.name) || { quantity: 0, revenue: 0 };
            itemMap.set(item.name, {
              quantity: current.quantity + item.quantity,
              revenue: current.revenue + (item.price * item.quantity)
            });
            totalRevenue += (item.price * item.quantity);
          });
        });
      }

      // Include current business day printed bills if it falls within the range
      const currentBusinessDate = businessDateManager.getFormattedBusinessDate();
      const startStr = startDate.toISOString().split('T')[0];
      const endStr = endDate.toISOString().split('T')[0];
      const printedRaw = localStorage.getItem('printedBillsData');
      if (printedRaw && currentBusinessDate >= startStr && currentBusinessDate <= endStr) {
        const printedBills = JSON.parse(printedRaw);
        printedBills.forEach((bill: any) => {
          if (bill.status === 'cancelled') return;
          const billKey = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
          if (seenBills.has(billKey)) return;
          seenBills.add(billKey);
          const items = bill.modifiedItems || bill.originalItems || [];
          items.forEach((item: any) => {
            const current = itemMap.get(item.name) || { quantity: 0, revenue: 0 };
            // price may be on item.total, fallback to price * quantity
            const itemRevenue = (typeof item.total === 'number' ? item.total : (item.price || 0) * (item.quantity || 0));
            itemMap.set(item.name, {
              quantity: current.quantity + (item.quantity || 0),
              revenue: current.revenue + itemRevenue
            });
            totalRevenue += itemRevenue;
          });
        });
      }

      return Array.from(itemMap.entries())
        .map(([name, data]) => ({ 
          name, 
          quantity: data.quantity,
          revenue: Math.round(data.revenue),
          growth: 0,
          percentage: totalRevenue > 0 ? Math.round((data.revenue / totalRevenue) * 100 * 10) / 10 : 0
        }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5);
    } catch (error) {
      console.error('Error getting top items for date range:', error);
      return [];
    }
  };

  // Get payment breakdown for a specific date range
  const getPaymentBreakdownForDateRange = (startDate: Date, endDate: Date) => {
    try {
      const currentSalesData = (salesManager?.getCurrentSalesData?.() as any) || { today: { totalSales: 0 }, week: {}, month: {} };
      const currentBusinessDate = businessDateManager.getFormattedBusinessDate();
      const startDateStr = startDate.toISOString().split('T')[0];
      const endDateStr = endDate.toISOString().split('T')[0];
      
      // Check if we're looking at current business day and if sales data is empty
      const isCurrentBusinessDay = startDateStr === currentBusinessDate;
      const hasCurrentSalesData = Number(currentSalesData?.today?.totalSales || 0) > 0;
      
      console.log('🎯 Payment breakdown check:', {
        startDate: startDateStr,
        currentBusinessDate,
        isCurrentBusinessDay,
        hasCurrentSalesData,
        currentSalesData: currentSalesData?.today || {}
      });

      // If this is current business day and sales data is empty, check if we have any sales records
      // Note: We no longer rely on printed bills data for payment methods as it may be inaccurate
      if (isCurrentBusinessDay && !hasCurrentSalesData) {
        console.log('🎯 Current business day has no sales data, but printed bills may have incorrect payment methods');
        console.log('🎯 Payment methods will only be shown after bills are properly settled with actual payment methods');
        return [];
      }

      // Original logic for week/month data
      if (startDate.getTime() === endDate.getTime()) {
        // Single day - check if it's current business day
        if (startDateStr === currentBusinessDate) {
          // Current business day - use sales manager data
          if (Number(currentSalesData?.today?.totalSales || 0) > 0) {
            console.log('🎯 Using sales manager data for current business day');
            return salesManager.getTodayPaymentBreakdown();
          }
        }
        
        // Check archived bills for historical data
        const archivedBillsData = JSON.parse(localStorage.getItem('archivedBillsData') || '[]');
        const dayBills = archivedBillsData.filter((bill: any) => {
          const billDate = bill.businessDate ? bill.businessDate : new Date(bill.printTime).toISOString().split('T')[0];
          return billDate === startDateStr;
        });
        
        if (dayBills.length > 0) {
          console.log('🎯 Using archived bills data for historical day');
          return calculatePaymentBreakdownFromBills(dayBills);
        }
      } else {
        // Date range - check sales manager first
        if (startDateStr === currentBusinessDate) {
          // Week or month starting from current business day
          const periodData = endDate.getTime() - startDate.getTime() <= 7 * 24 * 60 * 60 * 1000 
            ? currentSalesData?.week 
            : currentSalesData?.month;
          
                  if (periodData && periodData.paymentBreakdown) {
          console.log('🎯 Using sales manager period data');
          return Object.entries(periodData.paymentBreakdown)
            .filter(([_, amount]) => (amount as number) > 0)
            .map(([method, amount]) => ({
              method: method.charAt(0).toUpperCase() + method.slice(1),
              amount: Math.round(amount as number),
              percentage: (periodData.totalSales && (periodData.totalSales as number) > 0)
                ? Math.round(((amount as number) / (periodData.totalSales as number)) * 100 * 10) / 10
                : 0
            }))
            .sort((a, b) => b.amount - a.amount);
        }
        }
        
        // Fallback to archived bills (and include current-day printed bills if in range)
        const archivedBillsData = JSON.parse(localStorage.getItem('archivedBillsData') || '[]');
        const rangeBills = archivedBillsData.filter((bill: any) => {
          const billDate = bill.businessDate ? bill.businessDate : new Date(bill.printTime).toISOString().split('T')[0];
          return billDate >= startDateStr && billDate <= endDateStr;
        });

        // Include current business day's printed bills if within range
        const printedRaw = localStorage.getItem('printedBillsData');
        if (printedRaw && currentBusinessDate >= startDateStr && currentBusinessDate <= endDateStr) {
          const seenKeys = new Set<string>(rangeBills.map((b: any) => b.id || b.kotNumber || `${b.tableId || 'NA'}-${b.printTime || b.archivedAt}`));
          const printedBills = JSON.parse(printedRaw);
          printedBills.forEach((bill: any) => {
            if (bill.status === 'cancelled') return;
            const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
            if (seenKeys.has(key)) return;
            seenKeys.add(key);
            rangeBills.push(bill);
          });
        }
        
        if (rangeBills.length > 0) {
          console.log('🎯 Using archived + printed bills data for date range');
          return calculatePaymentBreakdownFromBills(rangeBills);
        }
      }

      console.log('🎯 No payment data found, returning empty array');
      return [];
    } catch (error) {
      console.error('Error getting payment breakdown:', error);
      return [];
    }
  };

  // Helper function to calculate payment breakdown from bills
  const calculatePaymentBreakdownFromBills = (bills: any[]) => {
    const paymentBreakdown = {
      cash: 0,
      card: 0,
      upi: 0,
      netbanking: 0
    };
    
    let totalAmount = 0;
    
    bills.forEach((bill: any) => {
      const amount = (bill.modifiedAmount ?? bill.originalAmount) || 0;
      const paymentMethod = (bill.paymentMethod || 'cash').toLowerCase();
      
      // Skip split-bill records as they should be handled by individual payment methods
      if (paymentMethod === 'split-bill') {
        console.log('⚠️ Skipping split-bill record - should be handled by individual payment methods');
        return;
      }
      
      // Map payment methods
      let mappedMethod = paymentMethod;
      if (paymentMethod === 'online') mappedMethod = 'netbanking';
      // Skip non-method labels that may be stored inadvertently
      if (paymentMethod === 'completed' || paymentMethod === 'settled') {
        return;
      }
      
      if (mappedMethod in paymentBreakdown) {
        paymentBreakdown[mappedMethod as keyof typeof paymentBreakdown] += amount;
        totalAmount += amount;
      }
    });
    
    if (totalAmount === 0) return [];
    
    return Object.entries(paymentBreakdown)
      .filter(([_, amount]) => amount > 0)
      .map(([method, amount]) => ({
        method: method.charAt(0).toUpperCase() + method.slice(1),
        amount: Math.round(amount),
        percentage: Math.round((amount / totalAmount) * 100 * 10) / 10
      }))
      .sort((a, b) => b.amount - a.amount);
  };

  // Helper function to get order type breakdown for a date range
  const getOrderTypeBreakdownForDateRange = (startDate: Date, endDate: Date) => {
    try {
      const orderTypeMap = new Map<string, { count: number; amount: number }>();

      const add = (type: string, amount: number) => {
        const key = type;
        const current = orderTypeMap.get(key) || { count: 0, amount: 0 };
        orderTypeMap.set(key, {
          count: current.count + 1,
          amount: current.amount + (amount || 0)
        });
      };

      const normalize = (type?: string) => {
        if (!type) return 'dine-in';
        const t = type.toLowerCase();
        if (t === 'take away' || t === 'takeaway') return 'takeaway';
        if (t === 'delivery' || t === 'home-delivery') return 'delivery';
        if (t === 'dine-in' || t === 'dine in' || t === 'dine') return 'dine-in';
        return 'dine-in';
      };

      // For today, use salesManager live sales records (includes due settlements)
      if (selectedPeriod === 'today') {
        const currentSales = salesManager.getTodaySalesRecords();
        currentSales.forEach((sale: any) => {
          const time = new Date(sale.timestamp);
          if (time >= startDate && time <= endDate) {
            const type = normalize(sale.orderType);
            const amount = Number(sale.finalAmount) || 0;
            add(type, amount);
          }
        });
      }

      // For ranges (week/month/custom), include archived bills by businessDate and de-duplicate
      const archivedRaw = localStorage.getItem('archivedBillsData');
      const seen = new Set<string>();
      
      if (selectedPeriod !== 'today' && archivedRaw) {
        const archived = JSON.parse(archivedRaw);
        archived.forEach((bill: any) => {
          const bd = new Date(bill.businessDate);
          if (bd >= startDate && bd <= endDate) {
            if (bill.status === 'cancelled') return;
            const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
            if (seen.has(key)) return;
            seen.add(key);
            const amount = bill.modifiedAmount ?? bill.originalAmount ?? 0;
            const type = normalize(bill.orderType);
            add(type, amount);
          }
        });
      }

      // For ranges (week/month/custom), also include current business day's printed bills if the business date falls within range
      const printedBillsRaw = localStorage.getItem('printedBillsData');
      if (selectedPeriod !== 'today' && printedBillsRaw) {
        const startStr = startDate.toISOString().split('T')[0];
        const endStr = endDate.toISOString().split('T')[0];
        const currentBusinessDate = businessDateManager.getFormattedBusinessDate();
        
        if (currentBusinessDate >= startStr && currentBusinessDate <= endStr) {
          const printedBills = JSON.parse(printedBillsRaw);
          printedBills.forEach((bill: any) => {
            if (bill.status === 'cancelled') return;
            const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
            if (seen.has(key)) return; // Skip if already processed from archived bills
            seen.add(key);
            const amount = bill.modifiedAmount ?? bill.originalAmount ?? 0;
            const type = normalize(bill.orderType);
            add(type, amount);
          });
        }
      }

      const totals = Array.from(orderTypeMap.entries());
      const totalAmount = totals.reduce((sum, [, v]) => sum + v.amount, 0);

      const typeNames = {
        'takeaway': 'Take Away',
        'delivery': 'Delivery',
        'dine-in': 'Dine-in'
      } as const;

      if (totalAmount === 0) {
        return [
          { type: 'Delivery', count: 0, amount: 0, percentage: 0 },
          { type: 'Dine-in', count: 0, amount: 0, percentage: 0 },
          { type: 'Take Away', count: 0, amount: 0, percentage: 0 }
        ];
      }

      return totals
        .map(([type, data]) => ({
          type: typeNames[type as keyof typeof typeNames] || type,
          count: data.count,
          amount: Math.round(data.amount),
          percentage: Math.round(((data.amount / totalAmount) * 100) * 10) / 10
        }))
        .sort((a, b) => b.amount - a.amount);
    } catch (error) {
      console.error('Error getting order type breakdown for date range:', error);
      return [];
    }
  };

  // Get business day info
  const getBusinessDayInfo = () => {
    const settings = businessDateManager.getBusinessDaySettings();
    const businessDate = businessDateManager.getFormattedBusinessDate();
    return {
      businessDate,
      endTime: settings.endTime,
      enabled: settings.enabled
    };
  };

  // Helper: Compute current week range aligned to Monday–Sunday using business date
  const getMondaySundayWeekRange = () => {
    const businessDateStr = businessDateManager.getFormattedBusinessDate();
    const ref = new Date(businessDateStr);
    const day = ref.getDay(); // 0 (Sun) .. 6 (Sat)
    const offsetToMonday = (day + 6) % 7; // Sun->6, Mon->0, Tue->1, ...
    const start = new Date(ref);
    start.setDate(ref.getDate() - offsetToMonday);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return {
      start,
      end,
      startStr: start.toISOString().split('T')[0],
      endStr: end.toISOString().split('T')[0],
      currentBusinessDate: businessDateStr
    };
  };

  // Get archived bills data for the selected period
  const getArchivedBillsData = () => {
    try {
      const storedArchived = localStorage.getItem('archivedBillsData');
      if (!storedArchived) return [];

      const allArchived: ArchivedBill[] = JSON.parse(storedArchived);
      const currentBusinessDate = businessDateManager.getFormattedBusinessDate();

      if (selectedPeriod === "today") {
        // Return archived bills from current business day
        return allArchived.filter(bill => bill.businessDate === currentBusinessDate);
      } else if (selectedPeriod === "week") {
        // Return archived bills from Monday–Sunday week range
        const { start, end } = getMondaySundayWeekRange();
        return allArchived.filter(bill => {
          const bd = new Date(bill.businessDate);
          return bd >= start && bd <= end;
        });
      } else if (selectedPeriod === "month") {
        // Return archived bills from current month
        const currentMonth = new Date().toISOString().substring(0, 7);
        return allArchived.filter(bill => bill.businessDate.startsWith(currentMonth));
      } else if (selectedPeriod === "custom") {
        // Return archived bills from custom date range
        return allArchived.filter(bill => {
          const billDate = new Date(bill.businessDate);
          const start = new Date(startDate);
          const end = new Date(endDate);
          return billDate >= start && billDate <= end;
        });
      }

      return [];
    } catch (error) {
      console.error('Error loading archived bills:', error);
      return [];
    }
  };

  // Get archived bills statistics
  const getArchivedBillsStats = () => {
    const archivedBills = getArchivedBillsData();
    
    const totalArchived = archivedBills.length;
    const cancelledArchived = archivedBills.filter(bill => bill.status === 'cancelled').length;
    const modifiedArchived = archivedBills.filter(bill => bill.modifications && bill.modifications.length > 0).length;
    const totalRevenueArchived = archivedBills.reduce((sum, bill) => sum + (bill.modifiedAmount || bill.originalAmount), 0);

    return {
      totalArchived,
      cancelledArchived,
      modifiedArchived,
      totalRevenueArchived
    };
  };

  const handleRefresh = () => {
    try {
      setRefreshKey(prev => prev + 1);
    } catch (error) {
      console.error('Error refreshing SalesAnalytics:', error);
      setHasError(true);
      setErrorMessage('Failed to refresh data');
    }
  };

  // Manual cleanup function
  const handleCleanupSplitBills = () => {
    cleanupSplitBillRecords();
    toast({
      title: "Cleanup Complete",
      description: "Split-bill records have been cleaned up from the system.",
    });
  };

  // Load AI insights for sales analytics
  const loadAISalesInsights = async () => {
    if (aiLoading) return;
    
    setAiLoading(true);
    try {
      // Get current sales data; ensure typed structure for safe access
      const salesData = salesManager.getCurrentSalesData();
      const inventoryItems = getAllInventoryItems();
      
      // Get menu data from localStorage
      const menuData = localStorage.getItem('wokKaTadkaMenuData');
      const parsedMenuData = menuData ? JSON.parse(menuData) : {};
      
      // Create sales context for AI analysis with proper null checks
      const salesContext = {
        todaySales: salesData?.today?.totalSales || 0,
        todayOrders: salesData?.today?.totalOrders || 0,
        yesterdaySales: salesData?.yesterday?.totalSales || 0,
        yesterdayOrders: salesData?.yesterday?.totalOrders || 0,
        weeklySales: salesData?.week?.totalSales || 0,
        monthlySales: salesData?.month?.totalSales || 0,
        topItems: salesData?.today?.topItems?.slice(0, 5) || [],
        paymentMethods: salesData?.today?.paymentMethods || {},
        currentHour: new Date().getHours(),
        currentDay: new Date().toLocaleDateString('en-US', { weekday: 'long' })
      };
      
      // Generate AI insights based on sales data
      const insights = await openRouterAI.getSalesAnalyticsInsights(salesContext, inventoryItems, parsedMenuData);
      setAiInsights(insights);
      setLastAiUpdate(new Date());
      
      toast({
        title: "AI Insights Updated",
        description: "Fresh sales analytics insights generated successfully",
      });
    } catch (error) {
      console.error('Failed to load AI sales insights:', error);
      toast({
        title: "AI Insights Error",
        description: "Failed to generate AI insights. Please try again.",
        variant: "destructive"
      });
    } finally {
      setAiLoading(false);
    }
  };



  // Auto-refresh data every 30 seconds and when period or date range changes
  useEffect(() => {
    const interval = setInterval(handleRefresh, 30000);
    return () => clearInterval(interval);
  }, [selectedPeriod, startDate, endDate]);

  // Load AI insights on component mount
  useEffect(() => {
    loadAISalesInsights();
  }, []);

  // Error boundary effect
  useEffect(() => {
    const handleError = (error: ErrorEvent) => {
      console.error('SalesAnalytics Error:', error);
      setHasError(true);
      setErrorMessage(error.message || 'An unknown error occurred');
    };

    window.addEventListener('error', handleError);
    return () => window.removeEventListener('error', handleError);
  }, []);

  // Listen for sales changes to refresh data in real-time
  useEffect(() => {
    const handleSalesChange = () => {
      try {
        console.log('🔄 Sales change event received, refreshing analytics...');
        handleRefresh();
      } catch (error) {
        console.error('Error handling sales change:', error);
        setHasError(true);
        setErrorMessage('Failed to handle sales data change');
      }
    };

    const handleSalesAnalyticsRefresh = () => {
      try {
        console.log('🔄 Sales analytics refresh event received, refreshing analytics...');
        handleRefresh();
      } catch (error) {
        console.error('Error handling sales analytics refresh:', error);
        setHasError(true);
        setErrorMessage('Failed to handle sales analytics refresh');
      }
    };

    const handleCancelledBillAdded = (event: any) => {
      try {
        console.log('🔄 Cancelled bill added event received:', event.detail);
        handleRefresh();
      } catch (error) {
        console.error('Error handling cancelled bill added:', error);
        setHasError(true);
        setErrorMessage('Failed to handle cancelled bill addition');
      }
    };

    window.addEventListener('salesChanged', handleSalesChange);
    window.addEventListener('salesAnalyticsRefresh', handleSalesAnalyticsRefresh);
    window.addEventListener('cancelledBillAdded', handleCancelledBillAdded);
    return () => {
      window.removeEventListener('salesChanged', handleSalesChange);
      window.removeEventListener('salesAnalyticsRefresh', handleSalesAnalyticsRefresh);
      window.removeEventListener('cancelledBillAdded', handleCancelledBillAdded);
    };
  }, []);

  // Cleanup function to remove split-bill records from printed bills data
  const cleanupSplitBillRecords = () => {
    try {
      const printedBillsData = localStorage.getItem('printedBillsData');
      if (!printedBillsData) return;

      const bills = JSON.parse(printedBillsData);
      const originalLength = bills.length;
      
      // Filter out split-bill records
      const cleanedBills = bills.filter((bill: any) => bill.paymentMethod !== 'split-bill');
      
      if (cleanedBills.length !== originalLength) {
        localStorage.setItem('printedBillsData', JSON.stringify(cleanedBills));
        console.log(`🧹 Cleaned up ${originalLength - cleanedBills.length} split-bill records from printed bills data`);
        // Trigger refresh after cleanup
        handleRefresh();
      }
    } catch (error) {
      console.error('Error cleaning up split-bill records:', error);
    }
  };

  // Run cleanup on component mount and when data changes
  useEffect(() => {
    cleanupSplitBillRecords();
  }, []);

  // Also run cleanup when refresh is triggered
  useEffect(() => {
    cleanupSplitBillRecords();
  }, [refreshKey]);

  // Immediate cleanup on page load - run once
  useEffect(() => {
    const runImmediateCleanup = () => {
      try {
        const printedBillsData = localStorage.getItem('printedBillsData');
        if (!printedBillsData) return;

        const bills = JSON.parse(printedBillsData);
        const splitBillCount = bills.filter((bill: any) => bill.paymentMethod === 'split-bill').length;
        
        if (splitBillCount > 0) {
          console.log(`🧹 Found ${splitBillCount} split-bill records, cleaning up immediately...`);
          cleanupSplitBillRecords();
        }
      } catch (error) {
        console.error('Error in immediate cleanup:', error);
      }
    };

    // Run immediately
    runImmediateCleanup();
  }, []);

  const periodStats = getPeriodStats();
  const chartData = getChartDataForPeriod();
  const topItems = getPeriodTopItems();
  const paymentMethods = getPeriodPaymentMethods();
  const orderTypeBreakdown = getPeriodOrderTypeBreakdown();
  const businessDayInfo = getBusinessDayInfo();
  const archivedBillsStats = getArchivedBillsStats();

  const handlePeriodChange = (period: "today" | "week" | "month" | "custom") => {
    setSelectedPeriod(period);
  };

  const handleExportData = () => {
    setShowExportDialog(true);
  };

  const exportAsPDF = () => {
    // Create PDF document with landscape orientation for better chart display
    const doc = new jsPDF('landscape');
    
    // Add decorative header with gradient effect and restaurant branding
    doc.setFillColor(59, 130, 246);
    doc.rect(0, 0, 297, 35, 'F');
    
    // Add logo placeholder and header
    doc.setFontSize(24);
    doc.setTextColor(255, 255, 255);
    doc.text("ZAIKA", 148.5, 18, { align: "center" });
    
    doc.setFontSize(14);
    doc.setTextColor(219, 234, 254);
    doc.text("Professional Sales Analytics Report", 148.5, 28, { align: "center" });
    
    // Add period information with styled box
    doc.setFillColor(248, 250, 252);
    doc.rect(15, 45, 267, 25, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.rect(15, 45, 267, 25, 'S');
    
    doc.setFontSize(12);
    doc.setTextColor(75, 85, 99);
    const periodText = selectedPeriod === "today" ? "Today" : 
                      selectedPeriod === "week" ? "This Week" : 
                      selectedPeriod === "month" ? "This Month" : 
                      `Custom Range (${startDate} to ${endDate})`;
    doc.text(`Period: ${periodText}`, 20, 55);
    doc.text(`Generated: ${new Date().toLocaleDateString()} at ${new Date().toLocaleTimeString()}`, 20, 63);
    
    // Add business date info with business day logic
    if (businessDayInfo.enabled) {
      doc.text(`Business Date: ${businessDayInfo.businessDate} • Business Day Ends: ${businessDayInfo.endTime}`, 20, 71);
    }
    
    // Add key metrics section with attractive cards
    doc.setFontSize(16);
    doc.setTextColor(34, 34, 34);
    doc.text("Key Performance Metrics", 20, 85);
    
    // Create metrics cards with better spacing
    const metrics = [
      { label: "Total Sales", value: `₹${Math.max(0, periodStats.totalSales).toLocaleString()}`, color: [34, 197, 94] },
      { label: "Total Orders", value: periodStats.totalOrders.toString(), color: [59, 130, 246] },
      { label: "Avg Order Value", value: `₹${periodStats.avgOrderValue}`, color: [168, 85, 247] },
      { label: "Growth", value: `${periodStats.growth > 0 ? '+' : ''}${periodStats.growth}%`, color: periodStats.growth > 0 ? [34, 197, 94] : [239, 68, 68] }
    ];
    
    metrics.forEach((metric, index) => {
      const x = 20 + (index * 65);
      const y = 95;
      
      // Card background with rounded corners effect
      doc.setFillColor(248, 250, 252);
      doc.rect(x, y, 60, 30, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.rect(x, y, 60, 30, 'S');
      
      // Metric value
      doc.setFontSize(12);
      doc.setTextColor(metric.color[0], metric.color[1], metric.color[2]);
      doc.text(metric.value, x + 30, y + 15, { align: "center" });
      
      // Metric label
      doc.setFontSize(8);
      doc.setTextColor(107, 114, 128);
      doc.text(metric.label, x + 30, y + 26, { align: "center" });
    });
    
    // Add sales trend chart with enhanced styling
    const chartY = 135;
    doc.setFontSize(16);
    doc.setTextColor(34, 34, 34);
    doc.text("Sales Trend Analysis", 20, chartY);
    
    // Create enhanced sales trend table
    const trendHeaders = [
      selectedPeriod === "today" ? "Hour" : 
      selectedPeriod === "week" ? "Day" : 
      selectedPeriod === "month" ? "Day" : "Date",
      "Sales (₹)",
      "Orders",
      "Avg Order Value",
      "Performance"
    ];
    
    const trendData = chartData.map(item => {
      const avgValue = item.orders > 0 ? Math.round(item.sales / item.orders) : 0;
      const performance = avgValue > periodStats.avgOrderValue ? "Above Avg" : 
                        avgValue < periodStats.avgOrderValue ? "Below Avg" : "Average";
      
      return [
        item.name,
        `₹${item.sales.toLocaleString()}`,
        item.orders.toString(),
        `₹${avgValue}`,
        performance
      ];
    });
    
    autoTable(doc, {
      head: [trendHeaders],
      body: trendData,
      startY: chartY + 10,
      margin: { left: 20, right: 20 },
      styles: {
        fontSize: 9,
        cellPadding: 5
      },
      headStyles: {
        fillColor: [59, 130, 246],
        textColor: 255,
        fontStyle: 'bold',
        halign: 'center'
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      columnStyles: {
        0: { cellWidth: 35, halign: 'center' },
        1: { cellWidth: 40, halign: 'right' },
        2: { cellWidth: 25, halign: 'center' },
        3: { cellWidth: 35, halign: 'right' },
        4: { cellWidth: 35, halign: 'center' }
      }
    });
    
    // Add new page for detailed charts
    doc.addPage('landscape');
    
    // Order Statistics with enhanced visualization
    let salesRecords, adjustments, totalOrders, cancelledOrders, reprintedOrders;
    
    if (selectedPeriod === "today") {
      salesRecords = salesManager.getTodaySalesRecords();
      adjustments = salesManager.getTodaySaleAdjustments();
      totalOrders = salesRecords.length;
      cancelledOrders = adjustments.filter(adj => adj.adjustmentType === 'refund').length;
      reprintedOrders = adjustments.filter(adj => adj.adjustmentType === 'bill_modification').length;
    } else if (selectedPeriod === "week") {
      const { start, end, startStr, endStr, currentBusinessDate } = getMondaySundayWeekRange();
      const archived = JSON.parse(localStorage.getItem('archivedBillsData') || '[]');
      const seen = new Set<string>();
      archived.forEach((bill: any) => {
        const dStr = bill.businessDate || (bill.archivedAt ? new Date(bill.archivedAt).toISOString().split('T')[0] : undefined);
        if (!dStr) return;
        if (dStr >= startStr && dStr <= endStr) {
          if (bill.status === 'cancelled') return;
          const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
          if (seen.has(key)) return;
          seen.add(key);
        }
      });
      try {
        const printedRaw = localStorage.getItem('printedBillsData');
        if (printedRaw && currentBusinessDate >= startStr && currentBusinessDate <= endStr) {
          const printed = JSON.parse(printedRaw);
          printed.forEach((bill: any) => {
            if (bill.status === 'cancelled') return;
            const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
            if (seen.has(key)) return;
            seen.add(key);
          });
        }
      } catch {}
      totalOrders = seen.size;
      const cancelStats = getCancelledBillsStatsForRange(start, end);
      cancelledOrders = cancelStats.count;
      reprintedOrders = 0;
    } else if (selectedPeriod === "month") {
      const monthData = salesManager.getComprehensiveMonthData();
      totalOrders = monthData.totalOrders;
      cancelledOrders = monthData.cancelledBills.count;
      reprintedOrders = 0; // Can be added later if needed
    } else if (selectedPeriod === "custom") {
      const start = new Date(startDate);
      const end = new Date(endDate);
      const customData = salesManager.getComprehensiveCustomRangeData(start, end);
      totalOrders = customData.totalOrders;
      cancelledOrders = customData.cancelledBills.count;
      reprintedOrders = 0; // Can be added later if needed
    } else {
      salesRecords = salesManager.getTodaySalesRecords();
      adjustments = salesManager.getTodaySaleAdjustments();
      totalOrders = salesRecords.length;
      cancelledOrders = adjustments.filter(adj => adj.adjustmentType === 'refund').length;
      reprintedOrders = adjustments.filter(adj => adj.adjustmentType === 'bill_modification').length;
    }
    const normalOrders = totalOrders - cancelledOrders - reprintedOrders;

    if (totalOrders > 0) {
      doc.setFontSize(18);
      doc.setTextColor(34, 34, 34);
      doc.text("Order Statistics & Analysis", 20, 25);
      
      // Create enhanced order statistics table
      const orderHeaders = ["Order Type", "Count", "Percentage", "Revenue Impact", "Status"];
      const orderData = [
        ["Normal Orders", normalOrders.toString(), `${((normalOrders / totalOrders) * 100).toFixed(1)}%`, `₹${(normalOrders * periodStats.avgOrderValue).toLocaleString()}`, "Active"],
        ["Reprinted Orders", reprintedOrders.toString(), `${((reprintedOrders / totalOrders) * 100).toFixed(1)}%`, `₹${(reprintedOrders * periodStats.avgOrderValue).toLocaleString()}`, "Modified"],
        ["Cancelled Orders", cancelledOrders.toString(), `${((cancelledOrders / totalOrders) * 100).toFixed(1)}%`, `-₹${(cancelledOrders * periodStats.avgOrderValue).toLocaleString()}`, "Lost"],
        ["Total Orders", totalOrders.toString(), "100%", `₹${periodStats.totalSales.toLocaleString()}`, "Net"]
      ];
      
      autoTable(doc, {
        head: [orderHeaders],
        body: orderData,
        startY: 35,
        margin: { left: 20, right: 20 },
        styles: {
          fontSize: 10,
          cellPadding: 6
        },
        headStyles: {
          fillColor: [59, 130, 246],
          textColor: 255,
          fontStyle: 'bold',
          halign: 'center'
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252]
        },
        columnStyles: {
          0: { cellWidth: 50, halign: 'left' },
          1: { cellWidth: 25, halign: 'center' },
          2: { cellWidth: 25, halign: 'center' },
          3: { cellWidth: 40, halign: 'right' },
          4: { cellWidth: 30, halign: 'center' }
        }
      });
      
      // Add pie chart description
      const currentY = (doc as any).lastAutoTable.finalY + 20;
      doc.setFontSize(14);
      doc.setTextColor(75, 85, 99);
      doc.text("Chart Data for Excel Visualization:", 20, currentY);
      doc.setFontSize(10);
      doc.text("Normal Orders: " + normalOrders + " orders (" + ((normalOrders / totalOrders) * 100).toFixed(1) + "%)", 25, currentY + 10);
      doc.text("Reprinted Orders: " + reprintedOrders + " orders (" + ((reprintedOrders / totalOrders) * 100).toFixed(1) + "%)", 25, currentY + 18);
      doc.text("Cancelled Orders: " + cancelledOrders + " orders (" + ((cancelledOrders / totalOrders) * 100).toFixed(1) + "%)", 25, currentY + 26);
    }
    
    // Payment Methods with enhanced bar chart - Use exact same data from live page
    if (paymentMethods.length > 0) {
      // Always start payment methods on a new page for better layout
      doc.addPage('landscape');
      
      doc.setFontSize(18);
      doc.setTextColor(34, 34, 34);
      doc.text("Payment Methods Breakdown", 20, 25);
      
      // Create enhanced payment methods visualization
      const pieData = paymentMethods.map(method => ({
        label: method.method,
        value: method.amount,
        percentage: method.percentage
      }));
      
      const colors = [
        [59, 130, 246],   // Blue
        [16, 185, 129],   // Green
        [168, 85, 247],   // Purple
        [239, 68, 68],    // Red
        [245, 158, 11],   // Orange
        [236, 72, 153]    // Pink
      ];
      
      // Create professional horizontal bar chart
      const chartStartY = 45;
      const barHeight = 22;
      const barSpacing = 32;
      const maxBarWidth = 120;
      const labelWidth = 45;
      
      // Draw chart title
      doc.setFontSize(14);
      doc.setTextColor(34, 34, 34);
      doc.text("Payment Methods Distribution", 20, chartStartY - 5);
      
      // Draw enhanced bars for each payment method
      pieData.forEach((item, index) => {
        const color = colors[index % colors.length];
        const barY = chartStartY + (index * barSpacing);
        const barWidth = (item.percentage / 100) * maxBarWidth;
        
        // Draw background bar (light gray)
        doc.setFillColor(240, 240, 240);
        doc.rect(20 + labelWidth, barY - 6, maxBarWidth, barHeight, 'F');
        doc.setDrawColor(220, 220, 220);
        doc.rect(20 + labelWidth, barY - 6, maxBarWidth, barHeight, 'S');
        
        // Draw colored bar with gradient effect
        doc.setFillColor(color[0], color[1], color[2]);
        doc.rect(20 + labelWidth, barY - 6, barWidth, barHeight, 'F');
        
        // Draw bar border
        doc.setDrawColor(color[0], color[1], color[2]);
        doc.setLineWidth(1);
        doc.rect(20 + labelWidth, barY - 6, barWidth, barHeight, 'S');
        
        // Draw payment method label
        doc.setTextColor(75, 85, 99);
        doc.setFontSize(10);
        doc.text(item.label, 20, barY + 5);
        
        // Draw percentage on the bar
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(9);
        doc.text(`${item.percentage}%`, 20 + labelWidth + barWidth/2, barY + 5, { align: "center" });
        
              // Draw amount on the right
      doc.setTextColor(75, 85, 99);
      
      // Add order type breakdown after payment methods
      if (orderTypeBreakdown.length > 0) {
        // Add new page for order types
        doc.addPage('landscape');
        
        doc.setFontSize(18);
        doc.setTextColor(34, 34, 34);
        doc.text("Order Types Breakdown", 20, 25);
        
        // Create enhanced order types visualization
        const orderTypeData = orderTypeBreakdown.map(type => ({
          label: type.type,
          value: type.amount,
          percentage: type.percentage,
          count: type.count
        }));
        
        const orderTypeColors = [
          [59, 130, 246],   // Blue
          [16, 185, 129],   // Green
          [168, 85, 247],   // Purple
          [239, 68, 68],    // Red
          [245, 158, 11],   // Orange
          [236, 72, 153]    // Pink
        ];
        
        // Create professional horizontal bar chart for order types
        const orderTypeChartStartY = 45;
        const orderTypeBarHeight = 22;
        const orderTypeBarSpacing = 32;
        const orderTypeMaxBarWidth = 120;
        const orderTypeLabelWidth = 45;
        
        // Draw chart title
        doc.setFontSize(14);
        doc.setTextColor(34, 34, 34);
        doc.text("Order Types Distribution", 20, orderTypeChartStartY - 5);
        
        // Draw enhanced bars for each order type
        orderTypeData.forEach((item, index) => {
          const color = orderTypeColors[index % orderTypeColors.length];
          const barY = orderTypeChartStartY + (index * orderTypeBarSpacing);
          const barWidth = (item.percentage / 100) * orderTypeMaxBarWidth;
          
          // Draw background bar (light gray)
          doc.setFillColor(240, 240, 240);
          doc.rect(20 + orderTypeLabelWidth, barY - 6, orderTypeMaxBarWidth, orderTypeBarHeight, 'F');
          doc.setDrawColor(220, 220, 220);
          doc.rect(20 + orderTypeLabelWidth, barY - 6, orderTypeMaxBarWidth, orderTypeBarHeight, 'S');
          
          // Draw colored bar with gradient effect
          doc.setFillColor(color[0], color[1], color[2]);
          doc.rect(20 + orderTypeLabelWidth, barY - 6, barWidth, orderTypeBarHeight, 'F');
          
          // Draw bar border
          doc.setDrawColor(color[0], color[1], color[2]);
          doc.setLineWidth(1);
          doc.rect(20 + orderTypeLabelWidth, barY - 6, barWidth, orderTypeBarHeight, 'S');
          
          // Draw order type label
          doc.setTextColor(75, 85, 99);
          doc.setFontSize(10);
          doc.text(item.label, 20, barY + 5);
          
          // Draw percentage on the bar
          doc.setTextColor(255, 255, 255);
          doc.setFontSize(9);
          doc.text(`${item.percentage}%`, 20 + orderTypeLabelWidth + barWidth/2, barY + 5, { align: "center" });
          
          // Draw count and amount on the right
          doc.setTextColor(75, 85, 99);
          doc.setFontSize(9);
          doc.text(`${item.count} orders • ₹${item.value.toLocaleString()}`, 20 + orderTypeLabelWidth + orderTypeMaxBarWidth + 10, barY + 5);
        });
      }
        doc.setFontSize(9);
        doc.text(`₹${item.value.toLocaleString()}`, 20 + labelWidth + maxBarWidth + 20, barY + 5);
      });
      
      // Draw enhanced chart legend
      const legendStartY = chartStartY + (pieData.length * barSpacing) + 25;
      doc.setFontSize(14);
      doc.setTextColor(34, 34, 34);
      doc.text("Legend & Summary", 20, legendStartY);
      
      pieData.forEach((item, index) => {
        const color = colors[index % colors.length];
        const legendY = legendStartY + 15 + (index * 15);
        
        // Color indicator
        doc.setFillColor(color[0], color[1], color[2]);
        doc.rect(20, legendY - 3, 12, 12, 'F');
        doc.setDrawColor(200, 200, 200);
        doc.rect(20, legendY - 3, 12, 12, 'S');
        
        // Legend text
        doc.setTextColor(75, 85, 99);
        doc.setFontSize(10);
        doc.text(`${item.label} - ${item.percentage}% (₹${item.value.toLocaleString()})`, 38, legendY + 2);
      });
      
      // Add payment methods table
      const paymentHeaders = ["Payment Method", "Amount (₹)", "Percentage", "Rank"];
      const paymentData = paymentMethods.map((method, index) => [
        method.method,
        method.amount.toLocaleString(),
        `${method.percentage}%`,
        `#${index + 1}`
      ]);
      
      // Calculate proper position for payment methods table
      const paymentTableStartY = legendStartY + (pieData.length * 15) + 30;
      
      autoTable(doc, {
        head: [paymentHeaders],
        body: paymentData,
        startY: paymentTableStartY,
        margin: { left: 20, right: 20 },
        styles: {
          fontSize: 9,
          cellPadding: 5
        },
        headStyles: {
          fillColor: [168, 85, 247],
          textColor: 255,
          fontStyle: 'bold',
          halign: 'center'
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252]
        },
        columnStyles: {
          0: { cellWidth: 60, halign: 'left' },
          1: { cellWidth: 50, halign: 'right' },
          2: { cellWidth: 40, halign: 'center' },
          3: { cellWidth: 25, halign: 'center' }
        }
      });
    }
    
    // Add top selling items with enhanced formatting
    if (topItems.length > 0) {
      // Check if we need a new page for top items
      let currentY;
      if (paymentMethods.length > 0) {
        // If we have payment methods, get position from the last table
        currentY = (doc as any).lastAutoTable.finalY + 25;
      } else {
        // If no payment methods, start from a reasonable position
        currentY = 25;
      }
      
      // Always start top items on a new page for better layout
      if (currentY > 200) {
        doc.addPage('landscape');
        currentY = 25;
      }
      
      doc.setFontSize(18);
      doc.setTextColor(34, 34, 34);
      doc.text("Top Selling Items Analysis", 20, currentY);
      
      const itemHeaders = ["Rank", "Item Name", "Quantity", "Revenue (₹)", "Market Share", "Performance"];
      const itemData = topItems.map((item, index) => {
        // Calculate percentage based on total revenue
        const totalRevenue = topItems.reduce((sum, i) => sum + i.revenue, 0);
        const percentage = totalRevenue > 0 ? Math.round((item.revenue / totalRevenue) * 100 * 10) / 10 : 0;
        
        return [
          `#${index + 1}`,
          item.name,
          item.quantity.toString(),
          `₹${item.revenue.toLocaleString()}`,
          `${percentage}%`,
          percentage > 20 ? "Hot" : percentage > 10 ? "Good" : "Average"
        ];
      });
      
      const tableStartY = currentY + 10;
      
      autoTable(doc, {
        head: [itemHeaders],
        body: itemData,
        startY: tableStartY,
        margin: { left: 20, right: 20 },
        styles: {
          fontSize: 9,
          cellPadding: 5
        },
        headStyles: {
          fillColor: [16, 185, 129],
          textColor: 255,
          fontStyle: 'bold',
          halign: 'center'
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252]
        },
        columnStyles: {
          0: { cellWidth: 25, halign: 'center' },
          1: { cellWidth: 80, halign: 'left' },
          2: { cellWidth: 30, halign: 'center' },
          3: { cellWidth: 40, halign: 'right' },
          4: { cellWidth: 30, halign: 'center' },
          5: { cellWidth: 35, halign: 'center' }
        }
      });
    }
    
    // Add enhanced footer with page numbers and branding
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      
      // Footer line with gradient effect
      doc.setDrawColor(226, 232, 240);
      doc.line(20, doc.internal.pageSize.height - 30, 277, doc.internal.pageSize.height - 30);
      
      // Footer content with better spacing
      doc.setFontSize(8);
      doc.setTextColor(156, 163, 175);
      
      // Page number
      doc.text(`Page ${i} of ${pageCount}`, 148.5, doc.internal.pageSize.height - 25, { align: "center" });
      
      // Company name
      doc.text("Generated by Zaika Sales Analytics System", 148.5, doc.internal.pageSize.height - 20, { align: "center" });
      
      // Tagline with more spacing
      doc.text("Professional Restaurant Management Solution", 148.5, doc.internal.pageSize.height - 15, { align: "center" });
      
      // Timestamp
      doc.text(`Report Generated: ${new Date().toLocaleString()}`, 148.5, doc.internal.pageSize.height - 10, { align: "center" });
    }
    
    // Generate filename with business date
    const periodSuffix = selectedPeriod === "today" ? "today" : 
                        selectedPeriod === "week" ? "week" : 
                        selectedPeriod === "month" ? "month" : 
                        `custom-${startDate}-to-${endDate}`;
    const filename = `zaika-sales-report-${periodSuffix}-${businessDayInfo.businessDate}.pdf`;
    
    // Save the PDF
    doc.save(filename);
  };

  const exportAsExcel = () => {
    // Get order statistics for pie chart based on selected period
    let salesRecords, adjustments, totalOrders, cancelledOrders, reprintedOrders, normalOrders;
    
    if (selectedPeriod === "today") {
      salesRecords = salesManager.getTodaySalesRecords();
      adjustments = salesManager.getTodaySaleAdjustments();
      totalOrders = salesRecords.length;
      cancelledOrders = adjustments.filter(adj => adj.adjustmentType === 'refund').length;
      reprintedOrders = adjustments.filter(adj => adj.adjustmentType === 'bill_modification').length;
      normalOrders = totalOrders - cancelledOrders - reprintedOrders;
    } else if (selectedPeriod === "week") {
      const { start, end, startStr, endStr, currentBusinessDate } = getMondaySundayWeekRange();
      const archived = JSON.parse(localStorage.getItem('archivedBillsData') || '[]');
      const seen = new Set<string>();
      archived.forEach((bill: any) => {
        const dStr = bill.businessDate || (bill.archivedAt ? new Date(bill.archivedAt).toISOString().split('T')[0] : undefined);
        if (!dStr) return;
        if (dStr >= startStr && dStr <= endStr) {
          if (bill.status === 'cancelled') return;
          const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
          if (seen.has(key)) return;
          seen.add(key);
        }
      });
      try {
        const printedRaw = localStorage.getItem('printedBillsData');
        if (printedRaw && currentBusinessDate >= startStr && currentBusinessDate <= endStr) {
          const printed = JSON.parse(printedRaw);
          printed.forEach((bill: any) => {
            if (bill.status === 'cancelled') return;
            const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
            if (seen.has(key)) return;
            seen.add(key);
          });
        }
      } catch {}
      totalOrders = seen.size;
      const cancelStats = getCancelledBillsStatsForRange(start, end);
      cancelledOrders = cancelStats.count;
      reprintedOrders = 0; // Can be added later if needed
      normalOrders = totalOrders - cancelledOrders - reprintedOrders;
    } else if (selectedPeriod === "month") {
      const monthData = salesManager.getComprehensiveMonthData();
      totalOrders = monthData.totalOrders;
      cancelledOrders = monthData.cancelledBills.count;
      reprintedOrders = 0; // Can be added later if needed
      normalOrders = totalOrders - cancelledOrders - reprintedOrders;
    } else if (selectedPeriod === "custom") {
      // Recompute orders for custom range using archived + printed bills with deduplication
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      const startStr = start.toISOString().split('T')[0];
      const endStr = end.toISOString().split('T')[0];
      const currentBusinessDate = businessDateManager.getFormattedBusinessDate();

      const archived = JSON.parse(localStorage.getItem('archivedBillsData') || '[]');
      const seen = new Set<string>();
      archived.forEach((bill: any) => {
        const dStr = bill.businessDate || (bill.archivedAt ? new Date(bill.archivedAt).toISOString().split('T')[0] : undefined);
        if (!dStr) return;
        if (dStr >= startStr && dStr <= endStr) {
          if (bill.status === 'cancelled') return;
          const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
          if (seen.has(key)) return;
          seen.add(key);
        }
      });
      try {
        const printedRaw = localStorage.getItem('printedBillsData');
        if (printedRaw && currentBusinessDate >= startStr && currentBusinessDate <= endStr) {
          const printed = JSON.parse(printedRaw);
          printed.forEach((bill: any) => {
            if (bill.status === 'cancelled') return;
            const key = bill.id || bill.kotNumber || `${bill.tableId || 'NA'}-${bill.printTime || bill.archivedAt}`;
            if (seen.has(key)) return;
            seen.add(key);
          });
        }
      } catch {}
      totalOrders = seen.size;
      const cancelStats = getCancelledBillsStatsForRange(start, end);
      cancelledOrders = cancelStats.count;
      reprintedOrders = 0; // Can be added later if needed
      normalOrders = totalOrders - cancelledOrders - reprintedOrders;
    } else {
      salesRecords = salesManager.getTodaySalesRecords();
      adjustments = salesManager.getTodaySaleAdjustments();
      totalOrders = salesRecords.length;
      cancelledOrders = adjustments.filter(adj => adj.adjustmentType === 'refund').length;
      reprintedOrders = adjustments.filter(adj => adj.adjustmentType === 'bill_modification').length;
      normalOrders = totalOrders - cancelledOrders - reprintedOrders;
    }

    // Create workbook
    const workbook = XLSX.utils.book_new();

    // Sheet 1: Executive Summary (Most Important)
    const summaryData = [
      ['🥢 ZAIKA - EXECUTIVE SALES SUMMARY'],
      [''],
      ['📊 PERFORMANCE OVERVIEW'],
      ['Total Revenue', `₹${Math.max(0, periodStats.totalSales).toLocaleString()}`],
      ['Total Orders Processed', totalOrders.toString()],
      ['Average Order Value', `₹${periodStats.avgOrderValue}`],
      ['Revenue per Order', `₹${periodStats.totalSales > 0 ? Math.round(periodStats.totalSales / totalOrders) : 0}`],
      ['Growth from Yesterday', `${periodStats.growth > 0 ? '+' : ''}${periodStats.growth}%`],
      [''],
      ['📈 ORDER STATUS BREAKDOWN'],
      ['Normal Orders', normalOrders.toString(), `${((normalOrders / totalOrders) * 100).toFixed(1)}%`],
      ['Reprinted Orders', reprintedOrders.toString(), `${((reprintedOrders / totalOrders) * 100).toFixed(1)}%`],
      ['Cancelled Orders', cancelledOrders.toString(), `${((cancelledOrders / totalOrders) * 100).toFixed(1)}%`],
      [''],
      ['💰 FINANCIAL IMPACT'],
      ['Revenue from Normal Orders', `₹${(normalOrders * periodStats.avgOrderValue).toLocaleString()}`],
      ['Revenue from Reprints', `₹${(reprintedOrders * periodStats.avgOrderValue).toLocaleString()}`],
      ['Revenue Lost from Cancellations', `-₹${(cancelledOrders * periodStats.avgOrderValue).toLocaleString()}`],
      ['Net Revenue', `₹${Math.max(0, periodStats.totalSales).toLocaleString()}`],
      [''],
      ['🔍 OPERATIONAL INSIGHTS'],
      ['Most Popular Payment Method', paymentMethods.length > 0 ? paymentMethods[0].method : 'N/A'],
      ['Top Selling Item', topItems.length > 0 ? topItems[0].name : 'N/A'],
      ['Peak Sales Hour', chartData.length > 0 ? (chartData.reduce((max, item) => item.sales > max.sales ? item : max)).name || 'N/A' : 'N/A'],
      [''],
      ['💡 RECOMMENDATIONS'],
      ['1. Monitor cancelled orders for operational improvements'],
      ['2. Analyze reprinted orders for order accuracy'],
      ['3. Focus on top-selling items for inventory planning'],
      ['4. Track payment method preferences for customer convenience'],
      [''],
      ['📅 REPORT DETAILS'],
      ['Period', selectedPeriod === "today" ? "Today" : selectedPeriod === "week" ? "This Week" : selectedPeriod === "month" ? "This Month" : `Custom Range (${startDate} to ${endDate})`],
      ['Business Date', businessDayInfo.businessDate],
      ['Business Day End Time', businessDayInfo.enabled ? businessDayInfo.endTime : 'N/A'],
      ['Generated', new Date().toLocaleString()]
    ];

    const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
    
    // Style the summary sheet
    const summaryRange = XLSX.utils.decode_range(summarySheet['!ref'] || 'A1');
    for (let R = summaryRange.s.r; R <= summaryRange.e.r; ++R) {
      for (let C = summaryRange.s.c; C <= summaryRange.e.c; ++C) {
        const cell_address = XLSX.utils.encode_cell({ r: R, c: C });
        if (!summarySheet[cell_address]) continue;
        
        if (R === 0) {
          // Main title styling
          summarySheet[cell_address].s = {
            font: { bold: true, size: 18, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "1F2937" } },
            alignment: { horizontal: "center" }
          };
        } else if (R === 2 || R === 8 || R === 13 || R === 18 || R === 23 || R === 28) {
          // Section title styling
          summarySheet[cell_address].s = {
            font: { bold: true, size: 14, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "4472C4" } },
            alignment: { horizontal: "left" }
          };
        } else if (R > 2 && R <= 7) {
          // Data styling
          summarySheet[cell_address].s = {
            font: { bold: true },
            alignment: { horizontal: "left" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        } else if (R > 8 && R <= 12) {
          // Order breakdown styling
          summarySheet[cell_address].s = {
            alignment: { horizontal: "left" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        } else if (R > 13 && R <= 17) {
          // Financial impact styling
          summarySheet[cell_address].s = {
            alignment: { horizontal: "left" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        } else if (R > 18 && R <= 22) {
          // Operational insights styling
          summarySheet[cell_address].s = {
            alignment: { horizontal: "left" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        } else if (R > 23 && R <= 27) {
          // Recommendations styling
          summarySheet[cell_address].s = {
            alignment: { horizontal: "left" },
            font: { italic: true }
          };
        } else if (R > 28) {
          // Report details styling
          summarySheet[cell_address].s = {
            alignment: { horizontal: "left" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        }
      }
    }

    summarySheet['!cols'] = [{ wch: 40 }, { wch: 25 }, { wch: 15 }];

    // Sheet 2: Key Metrics Dashboard
    const metricsData = [
      ['📊 KEY METRICS DASHBOARD'],
      [''],
      ['Metric', 'Value', 'Status', 'Trend'],
      ['Total Sales', `₹${Math.max(0, periodStats.totalSales).toLocaleString()}`, 'Active', periodStats.growth > 0 ? '📈 Up' : periodStats.growth < 0 ? '📉 Down' : '➡️ Stable'],
      ['Total Orders', periodStats.totalOrders.toString(), 'Active', '📋 Live'],
      ['Average Order Value', `₹${periodStats.avgOrderValue}`, 'Active', '💰 Calculated'],
      ['Growth from Yesterday', `${periodStats.growth > 0 ? '+' : ''}${periodStats.growth}%`, periodStats.growth > 0 ? 'Positive' : periodStats.growth < 0 ? 'Negative' : 'Neutral', periodStats.growth > 0 ? '📈' : periodStats.growth < 0 ? '📉' : '➡️'],
      [''],
      ['📅 PERIOD INFORMATION'],
      ['Period Type', selectedPeriod === "today" ? "Today" : selectedPeriod === "week" ? "This Week" : selectedPeriod === "month" ? "This Month" : `Custom Range`],
      ['Start Date', selectedPeriod === "custom" ? startDate : 'N/A'],
      ['End Date', selectedPeriod === "custom" ? endDate : 'N/A'],
      ['Business Date', businessDayInfo.businessDate],
      ['Business Day Logic', businessDayInfo.enabled ? 'Enabled' : 'Disabled'],
      ['Business Day End Time', businessDayInfo.enabled ? businessDayInfo.endTime : 'N/A'],
      ['Report Generated', new Date().toLocaleString()]
    ];

    const metricsSheet = XLSX.utils.aoa_to_sheet(metricsData);
    
    // Style the metrics sheet
    const metricsRange = XLSX.utils.decode_range(metricsSheet['!ref'] || 'A1');
    for (let R = metricsRange.s.r; R <= metricsRange.e.r; ++R) {
      for (let C = metricsRange.s.c; C <= metricsRange.e.c; ++C) {
        const cell_address = XLSX.utils.encode_cell({ r: R, c: C });
        if (!metricsSheet[cell_address]) continue;
        
        if (R === 0) {
          // Main title styling
          metricsSheet[cell_address].s = {
            font: { bold: true, size: 18, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "1F2937" } },
            alignment: { horizontal: "center" }
          };
        } else if (R === 2 || R === 8) {
          // Section title styling
          metricsSheet[cell_address].s = {
            font: { bold: true, size: 14, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "4472C4" } },
            alignment: { horizontal: "center" }
          };
        } else if (R === 3) {
          // Header styling
          metricsSheet[cell_address].s = {
            font: { bold: true, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "10B981" } },
            alignment: { horizontal: "center" }
          };
        } else if (R > 3 && R <= 7) {
          // Data styling
          metricsSheet[cell_address].s = {
            alignment: { horizontal: "left" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        } else if (R > 8 && R <= 15) {
          // Period info styling
          metricsSheet[cell_address].s = {
            alignment: { horizontal: "left" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        }
      }
    }

    // Set column widths
    metricsSheet['!cols'] = [{ wch: 30 }, { wch: 25 }, { wch: 20 }, { wch: 15 }];

    // Sheet 3: Order Statistics with Pie Chart Data
    const orderStatsData = [
      ['ORDER STATISTICS & ANALYSIS'],
      [''],
      ['Order Type', 'Count', 'Percentage', 'Revenue Impact'],
      ['Normal Orders', normalOrders, `${((normalOrders / totalOrders) * 100).toFixed(1)}%`, '₹' + (normalOrders * periodStats.avgOrderValue).toLocaleString()],
      ['Reprinted Orders', reprintedOrders, `${((reprintedOrders / totalOrders) * 100).toFixed(1)}%`, '₹' + (reprintedOrders * periodStats.avgOrderValue).toLocaleString()],
      ['Cancelled Orders', cancelledOrders, `${((cancelledOrders / totalOrders) * 100).toFixed(1)}%`, '-₹' + (cancelledOrders * periodStats.avgOrderValue).toLocaleString()],
      ['Total Orders', totalOrders, '100%', '₹' + Math.max(0, periodStats.totalSales).toLocaleString()],
      [''],
      ['PIE CHART DATA FOR VISUALIZATION'],
      ['Order Type', 'Count', 'Color Code', 'RGB Values'],
      ['Normal Orders', normalOrders, 'Green', '34, 197, 94'],
      ['Reprinted Orders', reprintedOrders, 'Orange', '245, 158, 11'],
      ['Cancelled Orders', cancelledOrders, 'Red', '239, 68, 68'],
      [''],
      ['CHART INSTRUCTIONS'],
      ['1. Select the data from A11:C13'],
      ['2. Insert > Chart > Pie Chart'],
      ['3. Use the RGB values for custom colors'],
      ['4. Add data labels showing percentages']
    ];

    const orderStatsSheet = XLSX.utils.aoa_to_sheet(orderStatsData);
    
    // Style the order stats sheet
    const orderStatsRange = XLSX.utils.decode_range(orderStatsSheet['!ref'] || 'A1');
    for (let R = orderStatsRange.s.r; R <= orderStatsRange.e.r; ++R) {
      for (let C = orderStatsRange.s.c; C <= orderStatsRange.e.c; ++C) {
        const cell_address = XLSX.utils.encode_cell({ r: R, c: C });
        if (!orderStatsSheet[cell_address]) continue;
        
        if (R === 0) {
          orderStatsSheet[cell_address].s = {
            font: { bold: true, size: 16, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "1F2937" } },
            alignment: { horizontal: "center" }
          };
        } else if (R === 2 || R === 9) {
          orderStatsSheet[cell_address].s = {
            font: { bold: true, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "4472C4" } },
            alignment: { horizontal: "center" }
          };
        } else if (R > 2 && R <= 6) {
          orderStatsSheet[cell_address].s = {
            alignment: { horizontal: "left" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        } else if (R > 9 && R <= 13) {
          orderStatsSheet[cell_address].s = {
            alignment: { horizontal: "left" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        }
      }
    }

    orderStatsSheet['!cols'] = [{ wch: 25 }, { wch: 15 }, { wch: 15 }, { wch: 20 }];

    // Sheet 4: Sales Trend Data
    const trendHeaders = [
      selectedPeriod === "today" ? "Hour" : 
      selectedPeriod === "week" ? "Day" : 
      selectedPeriod === "month" ? "Day" : "Date",
      "Sales (₹)",
      "Orders",
      "Average Order Value"
    ];
    
    const trendData = chartData.map(item => [
      item.name,
      item.sales,
      item.orders,
      item.orders > 0 ? Math.round(item.sales / item.orders) : 0
    ]);

    const trendSheet = XLSX.utils.aoa_to_sheet([trendHeaders, ...trendData]);
    
    // Style the trend sheet
    const trendRange = XLSX.utils.decode_range(trendSheet['!ref'] || 'A1');
    for (let R = trendRange.s.r; R <= trendRange.e.r; ++R) {
      for (let C = trendRange.s.c; C <= trendRange.e.c; ++C) {
        const cell_address = XLSX.utils.encode_cell({ r: R, c: C });
        if (!trendSheet[cell_address]) continue;
        
        if (R === 0) {
          trendSheet[cell_address].s = {
            font: { bold: true, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "4472C4" } },
            alignment: { horizontal: "center" }
          };
        } else {
          trendSheet[cell_address].s = {
            alignment: { horizontal: "left" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        }
      }
    }

    trendSheet['!cols'] = [{ wch: 20 }, { wch: 15 }, { wch: 15 }, { wch: 20 }];

    // Sheet 5: Payment Methods
    const paymentHeaders = ["Payment Method", "Amount (₹)", "Percentage"];
    const paymentData = paymentMethods.map(method => [
      method.method,
      method.amount,
      `${method.percentage}%`
    ]);

    const paymentSheet = XLSX.utils.aoa_to_sheet([paymentHeaders, ...paymentData]);
    
    // Create order type breakdown sheet
    const orderTypeHeaders = ['Order Type', 'Count', 'Amount (₹)', 'Percentage (%)'];
    const orderTypeData = orderTypeBreakdown.map(type => [
      type.type,
      type.count.toString(),
      type.amount.toString(),
      type.percentage.toString()
    ]);
    
    const orderTypeSheet = XLSX.utils.aoa_to_sheet([orderTypeHeaders, ...orderTypeData]);
    
    // Style the order type sheet
    const orderTypeRange = XLSX.utils.decode_range(orderTypeSheet['!ref'] || 'A1');
    for (let R = orderTypeRange.s.r; R <= orderTypeRange.e.r; ++R) {
      for (let C = orderTypeRange.s.c; C <= orderTypeRange.e.c; ++C) {
        const cell_address = XLSX.utils.encode_cell({ r: R, c: C });
        if (!orderTypeSheet[cell_address]) continue;
        
        if (R === 0) {
          // Header styling
          orderTypeSheet[cell_address].s = {
            font: { bold: true, size: 12, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "1F2937" } },
            alignment: { horizontal: "center" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        } else {
          // Data styling
          orderTypeSheet[cell_address].s = {
            alignment: { horizontal: "center" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        }
      }
    }
    
    orderTypeSheet['!cols'] = [{ wch: 20 }, { wch: 15 }, { wch: 20 }, { wch: 20 }];
    
    // Style the payment sheet
    const paymentRange = XLSX.utils.decode_range(paymentSheet['!ref'] || 'A1');
    for (let R = paymentRange.s.r; R <= paymentRange.e.r; ++R) {
      for (let C = paymentRange.s.c; C <= paymentRange.e.c; ++C) {
        const cell_address = XLSX.utils.encode_cell({ r: R, c: C });
        if (!paymentSheet[cell_address]) continue;
        
        if (R === 0) {
          paymentSheet[cell_address].s = {
            font: { bold: true, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "16885F7" } },
            alignment: { horizontal: "center" }
          };
        } else {
          paymentSheet[cell_address].s = {
            alignment: { horizontal: "left" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        }
      }
    }

    paymentSheet['!cols'] = [{ wch: 20 }, { wch: 15 }, { wch: 15 }];

    // Sheet 6: Top Selling Items
    const itemHeaders = ["Item Name", "Quantity", "Revenue (₹)"];
    const itemData = topItems.map(item => [
      item.name,
      item.quantity,
      item.revenue
    ]);

    const itemSheet = XLSX.utils.aoa_to_sheet([itemHeaders, ...itemData]);
    
    // Style the item sheet
    const itemRange = XLSX.utils.decode_range(itemSheet['!ref'] || 'A1');
    for (let R = itemRange.s.r; R <= itemRange.e.r; ++R) {
      for (let C = itemRange.s.c; C <= itemRange.e.c; ++C) {
        const cell_address = XLSX.utils.encode_cell({ r: R, c: C });
        if (!itemSheet[cell_address]) continue;
        
        if (R === 0) {
          itemSheet[cell_address].s = {
            font: { bold: true, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "10B981" } },
            alignment: { horizontal: "center" }
          };
        } else {
          itemSheet[cell_address].s = {
            alignment: { horizontal: "left" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        }
      }
    }

    itemSheet['!cols'] = [{ wch: 30 }, { wch: 15 }, { wch: 15 }];

    // Sheet 7: Sales Records and Adjustments
    const salesRecordsData = [
      ['Sales Records'],
      [''],
      ['Order Number', 'Amount', 'Payment Method', 'Time']
    ];
    
    salesRecords.forEach(record => {
      salesRecordsData.push([
        record.orderId,
        record.finalAmount.toString(),
        record.paymentMethod,
        new Date(record.timestamp).toLocaleString()
      ]);
    });

    salesRecordsData.push(['']);
    salesRecordsData.push(['Bill Adjustments']);
    salesRecordsData.push(['Order Number', 'Type', 'Original Amount', 'New Amount', 'Difference', 'Cancel Reason']);

    adjustments.forEach(adj => {
      salesRecordsData.push([
        adj.originalBillId,
        adj.adjustmentType,
        adj.originalAmount.toString(),
        adj.newAmount.toString(),
        adj.difference.toString(),
        adj.cancelReason || 'N/A'
      ]);
    });

    const recordsSheet = XLSX.utils.aoa_to_sheet(salesRecordsData);
    
    // Style the records sheet
    const recordsRange = XLSX.utils.decode_range(recordsSheet['!ref'] || 'A1');
    for (let R = recordsRange.s.r; R <= recordsRange.e.r; ++R) {
      for (let C = recordsRange.s.c; C <= recordsRange.e.c; ++C) {
        const cell_address = XLSX.utils.encode_cell({ r: R, c: C });
        if (!recordsSheet[cell_address]) continue;
        
        if (R === 0 || R === 3 + salesRecords.length + 1) {
          recordsSheet[cell_address].s = {
            font: { bold: true, size: 14, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "4472C4" } },
            alignment: { horizontal: "center" }
          };
        } else if (R === 2 || R === 3 + salesRecords.length + 2) {
          recordsSheet[cell_address].s = {
            font: { bold: true, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "4472C4" } },
            alignment: { horizontal: "center" }
          };
        } else if (R > 2 && R <= 2 + salesRecords.length) {
          recordsSheet[cell_address].s = {
            alignment: { horizontal: "left" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        } else if (R > 3 + salesRecords.length + 2) {
          recordsSheet[cell_address].s = {
            alignment: { horizontal: "left" },
            border: {
              top: { style: "thin" },
              bottom: { style: "thin" },
              left: { style: "thin" },
              right: { style: "thin" }
            }
          };
        }
      }
    }

    recordsSheet['!cols'] = [{ wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 30 }];

    // Add all sheets to workbook
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Executive Summary');
    XLSX.utils.book_append_sheet(workbook, metricsSheet, 'Key Metrics');
    XLSX.utils.book_append_sheet(workbook, orderStatsSheet, 'Order Statistics');
    XLSX.utils.book_append_sheet(workbook, trendSheet, 'Sales Trend');
    XLSX.utils.book_append_sheet(workbook, paymentSheet, 'Payment Methods');
    XLSX.utils.book_append_sheet(workbook, orderTypeSheet, 'Order Types');
    XLSX.utils.book_append_sheet(workbook, itemSheet, 'Top Items');
    XLSX.utils.book_append_sheet(workbook, recordsSheet, 'Sales Records');

    // Generate filename
    const periodSuffix = selectedPeriod === "today" ? "today" : 
                        selectedPeriod === "week" ? "week" : 
                        selectedPeriod === "month" ? "month" : 
                        `custom-${startDate}-to-${endDate}`;
    const filename = `zaika-sales-report-${periodSuffix}-${businessDayInfo.businessDate}.xlsx`;
    
    // Save the Excel file
    XLSX.writeFile(workbook, filename);
  };

  const handleExport = () => {
    if (exportFormat === 'pdf') {
      exportAsPDF();
    } else {
      exportAsExcel();
    }
    setShowExportDialog(false);
  };



  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-10">
        <div className="flex items-center justify-between p-3 sm:p-4">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/admin/dashboard")}
              className="text-gray-600 shrink-0"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg sm:text-xl font-bold text-gray-900 truncate">Sales Analytics</h1>
              <p className="text-xs sm:text-sm text-gray-500 truncate">
                Revenue and performance insights • {selectedPeriod.charAt(0).toUpperCase() + selectedPeriod.slice(1)} • Business Date: {businessDayInfo.businessDate}
                {businessDayInfo.enabled && selectedPeriod === "today" && (
                  <span className="ml-2 text-blue-600">
                    <Clock className="inline h-3 w-3 mr-1" />
                    Ends at {businessDateManager.convertTo12Hour(businessDayInfo.endTime)}
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportData}
              className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm"
            >
              <Download className="h-3 w-3 sm:h-4 sm:w-4" />
              <span className="hidden sm:inline">Export</span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleRefresh}
              className="text-gray-600 shrink-0"
            >
              <RefreshCw className="h-4 w-4 sm:h-5 sm:w-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleCleanupSplitBills}
              className="text-orange-600 shrink-0"
              title="Clean up split-bill records"
            >
              <Trash2 className="h-4 w-4 sm:h-5 sm:w-5" />
            </Button>
          </div>
        </div>
      </div>

      <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
        {/* Period Selection */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Calendar className="h-4 w-4 sm:h-5 sm:w-5" />
              Select Time Period
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2 sm:gap-3 mb-4">
              <Button
                variant={selectedPeriod === "today" ? "default" : "outline"}
                onClick={() => handlePeriodChange("today")}
                size="sm"
                className="text-xs sm:text-sm"
              >
                Today
              </Button>
              <Button
                variant={selectedPeriod === "week" ? "default" : "outline"}
                onClick={() => handlePeriodChange("week")}
                size="sm"
                className="text-xs sm:text-sm"
              >
                This Week
              </Button>
              <Button
                variant={selectedPeriod === "month" ? "default" : "outline"}
                onClick={() => handlePeriodChange("month")}
                size="sm"
                className="text-xs sm:text-sm"
              >
                This Month
              </Button>
              <Button
                variant={selectedPeriod === "custom" ? "default" : "outline"}
                onClick={() => handlePeriodChange("custom")}
                size="sm"
                className="text-xs sm:text-sm"
              >
                Custom Range
              </Button>
            </div>

            {selectedPeriod === "custom" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="startDate">Start Date</Label>
                  <Input
                    id="startDate"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="endDate">End Date</Label>
                  <Input
                    id="endDate"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1"
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* AI Insights Tab */}
        <Tabs defaultValue="analytics" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="analytics" className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4" />
              Analytics
            </TabsTrigger>
            <TabsTrigger value="ai-insights" className="flex items-center gap-2">
              <Brain className="h-4 w-4" />
              AI Insights
            </TabsTrigger>
          </TabsList>

          <TabsContent value="analytics" className="space-y-4 sm:space-y-6">
            {/* Key Metrics */}
        {/* Top Row: 3 Main KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 mb-6">
          <Card className="group bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-all h-32">
            <CardContent className="p-4 sm:p-6 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="min-w-0 flex-1 pr-3">
                  <p className="text-xs sm:text-sm font-medium text-slate-600">Total Sales</p>
                  <p className="text-2xl sm:text-3xl font-bold mt-1 text-slate-900">₹{Math.max(0, periodStats.totalSales).toLocaleString()}</p>
                </div>
                <div className="p-2 rounded-lg bg-white border border-gray-200 group-hover:border-emerald-300">
                  <DollarSign className="h-8 w-8 sm:h-10 sm:w-10 text-emerald-600 shrink-0" />
                </div>
              </div>
              <div className="mt-auto">
                <div className="flex items-center gap-1">
                  {periodStats.growth > 0 ? (
                    <TrendingUp className="h-3 w-3 sm:h-4 sm:w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <TrendingDown className="h-3 w-3 sm:h-4 sm:w-4 shrink-0 text-rose-600" />
                  )}
                  <span className="text-xs sm:text-sm text-slate-600">
                    {selectedPeriod === "today" ? `${periodStats.growth > 0 ? '+' : ''}${periodStats.growth}% from yesterday` : "Live data"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="group bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-all h-32">
            <CardContent className="p-4 sm:p-6 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="min-w-0 flex-1 pr-3">
                  <p className="text-xs sm:text-sm font-medium text-slate-600">Total Orders</p>
                  <p className="text-2xl sm:text-3xl font-bold mt-1 text-slate-900">{periodStats.totalOrders}</p>
                </div>
                <div className="p-2 rounded-lg bg-white border border-gray-200 group-hover:border-blue-300">
                  <ShoppingCart className="h-8 w-8 sm:h-10 sm:w-10 text-blue-600 shrink-0" />
                </div>
              </div>
              <div className="mt-auto">
                <div className="flex items-center gap-1">
                  <TrendingUp className="h-3 w-3 sm:h-4 sm:w-4 shrink-0 text-blue-600" />
                  <span className="text-xs sm:text-sm text-slate-600">Live data</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="group bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-all h-32">
            <CardContent className="p-4 sm:p-6 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="min-w-0 flex-1 pr-3">
                  <p className="text-xs sm:text-sm font-medium text-slate-600">Cancelled Bills</p>
                  <p className="text-2xl sm:text-3xl font-bold mt-1 text-slate-900">{periodStats.cancelledBillsCount}</p>
                </div>
                <div className="p-2 rounded-lg bg-white border border-gray-200 group-hover:border-rose-300">
                  <X className="h-8 w-8 sm:h-10 sm:w-10 text-rose-600 shrink-0" />
                </div>
              </div>
              <div className="mt-auto">
                <span className="text-xs sm:text-sm text-slate-600">
                  ₹{periodStats.cancelledBillsAmount.toLocaleString()} lost
                </span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Bottom Row: 3 Order Type Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 mb-6">
          {/* Delivery Orders Card */}
          <Card className="group bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-all h-32">
            <CardContent className="p-4 sm:p-6 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="min-w-0 flex-1 pr-3">
                  <p className="text-xs sm:text-sm font-medium text-slate-600">Delivery Orders</p>
                  <p className="text-2xl sm:text-3xl font-bold mt-1 text-slate-900">
                    {orderTypeBreakdown.find(item => item.type === 'Delivery')?.count || 0}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-white border border-gray-200 group-hover:border-blue-300">
                  <Truck className="h-8 w-8 sm:h-10 sm:w-10 text-blue-600 shrink-0" />
                </div>
              </div>
              <div className="mt-auto">
                <span className="text-xs sm:text-sm text-slate-600">
                  ₹{orderTypeBreakdown.find(item => item.type === 'Delivery')?.amount.toLocaleString() || 0}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Dine-in Orders Card */}
          <Card className="group bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-all h-32">
            <CardContent className="p-4 sm:p-6 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="min-w-0 flex-1 pr-3">
                  <p className="text-xs sm:text-sm font-medium text-slate-600">Dine-in Orders</p>
                  <p className="text-2xl sm:text-3xl font-bold mt-1 text-slate-900">
                    {orderTypeBreakdown.find(item => item.type === 'Dine-in')?.count || 0}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-white border border-gray-200 group-hover:border-emerald-300">
                  <Utensils className="h-8 w-8 sm:h-10 sm:w-10 text-emerald-600 shrink-0" />
                </div>
              </div>
              <div className="mt-auto">
                <span className="text-xs sm:text-sm text-slate-600">
                  ₹{orderTypeBreakdown.find(item => item.type === 'Dine-in')?.amount.toLocaleString() || 0}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Takeaway Orders Card */}
          <Card className="group bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-all h-32">
            <CardContent className="p-4 sm:p-6 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="min-w-0 flex-1 pr-3">
                  <p className="text-xs sm:text-sm font-medium text-slate-600">Take Away Orders</p>
                  <p className="text-2xl sm:text-3xl font-bold mt-1 text-slate-900">
                    {orderTypeBreakdown.find(item => item.type === 'Take Away')?.count || 0}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-white border border-gray-200 group-hover:border-orange-300">
                  <ShoppingBag className="h-8 w-8 sm:h-10 sm:w-10 text-orange-600 shrink-0" />
                </div>
              </div>
              <div className="mt-auto">
                <span className="text-xs sm:text-sm text-slate-600">
                  ₹{orderTypeBreakdown.find(item => item.type === 'Take Away')?.amount.toLocaleString() || 0}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Sales Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base sm:text-lg">
              {selectedPeriod === "today" ? "Hourly Sales Trend" : 
               selectedPeriod === "week" ? "Daily Sales Trend" : 
               selectedPeriod === "month" ? "Daily Sales Trend" : 
               selectedPeriod === "custom" ? `Sales Trend (${startDate} to ${endDate})` : 
               "Sales Trend"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-48 sm:h-64 lg:h-80 flex items-end justify-between gap-1 sm:gap-2 p-2 sm:p-4 bg-gray-50 rounded-lg overflow-x-auto">
              {chartData && Array.isArray(chartData) && chartData.length > 0 ? (
                chartData.map((item, index) => {
                const maxSales = Math.max(...chartData.map(d => d.sales));
                const baseHeight = window.innerWidth < 640 ? 120 : window.innerWidth < 1024 ? 160 : 200;
                  const height = maxSales > 0 ? (item.sales / maxSales) * baseHeight : 0;
                  const label = item.name;
                return (
                  <div key={index} className="flex flex-col items-center flex-1 min-w-[40px] sm:min-w-[60px]">
                    <div className="text-[10px] sm:text-xs text-gray-600 mb-1 sm:mb-2 text-center leading-tight">
                      ₹{item.sales > 1000 ? `${(item.sales/1000).toFixed(1)}k` : item.sales.toLocaleString()}
                    </div>
                    <div
                      className="bg-blue-500 rounded-t w-full min-h-[15px] sm:min-h-[20px] transition-all duration-300 hover:bg-blue-600 cursor-pointer"
                      style={{ height: `${Math.max(height, 15)}px` }}
                        title={`₹${item.sales.toLocaleString()} - ${item.orders} orders`}
                    />
                    <div className="text-[10px] sm:text-xs text-gray-500 mt-1 sm:mt-2 text-center leading-tight">
                        {label}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="flex items-center justify-center w-full h-full text-gray-500">
                  <div className="text-center">
                    <BarChart3 className="h-12 w-12 mx-auto mb-2 text-gray-300" />
                    <p className="text-sm">No sales data available</p>
                    <p className="text-xs text-gray-400">Sales will appear here as orders are completed</p>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          {/* Top Selling Items */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base sm:text-lg">Top Selling Items</CardTitle>
            </CardHeader>
            <CardContent>
              {topItems.length > 0 ? (
                <div className="space-y-4">
                  {/* Beautiful Pie Chart */}
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={topItems}
                          cx="50%"
                          cy="50%"
                          labelLine={false}
                          label={({ name, percentage }) => `${name} (${percentage}%)`}
                          outerRadius={80}
                          innerRadius={30}
                          fill="#8884d8"
                          dataKey="revenue"
                          paddingAngle={2}
                          stroke="#fff"
                          strokeWidth={2}
                        >
                          {topItems.map((entry, index) => (
                            <Cell 
                              key={`cell-${index}`} 
                              fill={TOP_ITEMS_COLORS[index % TOP_ITEMS_COLORS.length]} 
                            />
                          ))}
                        </Pie>
                        <Tooltip 
                          formatter={(value: any) => [`₹${value.toLocaleString()}`, 'Revenue']}
                          labelFormatter={(label) => `${label}`}
                        />
                        <Legend 
                          verticalAlign="bottom" 
                          height={36}
                          formatter={(value, entry: any) => (
                            <span style={{ color: entry.color, fontSize: '12px' }}>
                              {value}
                            </span>
                          )}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  
                  {/* Detailed List Below Chart */}
                  <div className="space-y-2 max-h-32 overflow-y-auto">
                    {topItems && Array.isArray(topItems) ? topItems.map((item, index) => (
                      <div key={index} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg">
                        <div className="flex items-center gap-2">
                          <div 
                            className="w-3 h-3 rounded-full" 
                            style={{ backgroundColor: TOP_ITEMS_COLORS[index % TOP_ITEMS_COLORS.length] }}
                          />
                          <div className="flex-1 min-w-0 pr-3">
                            <p className="font-semibold text-xs truncate">{item.name}</p>
                            <p className="text-xs text-gray-600">{item.quantity} orders</p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-bold text-xs">₹{item.revenue.toLocaleString()}</p>
                        </div>
                      </div>
                    )) : (
                      <div className="text-center py-4 text-gray-500">
                        <ShoppingCart className="h-8 w-8 mx-auto mb-2 text-gray-300" />
                        <p className="text-sm">No items data available</p>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500">
                  <ShoppingCart className="h-12 w-12 mx-auto mb-2 text-gray-300" />
                  <p className="text-sm">No items sold yet</p>
                  <p className="text-xs text-gray-400">Top selling items will appear here</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Payment Methods */}
          <Card>
            <CardHeader>
              <CardTitle>Payment Methods</CardTitle>
            </CardHeader>
            <CardContent>
              {paymentMethods.length > 0 ? (
                <div className="space-y-4">
                  {/* Beautiful Pie Chart */}
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={paymentMethods}
                          cx="50%"
                          cy="50%"
                          labelLine={false}
                          label={({ method, percentage }) => `${method} (${percentage}%)`}
                          outerRadius={80}
                          innerRadius={30}
                          fill="#8884d8"
                          dataKey="amount"
                          paddingAngle={2}
                          stroke="#fff"
                          strokeWidth={2}
                        >
                          {paymentMethods.map((entry, index) => (
                            <Cell 
                              key={`cell-${index}`} 
                              fill={PAYMENT_COLORS[index % PAYMENT_COLORS.length]} 
                            />
                          ))}
                        </Pie>
                        <Tooltip 
                          formatter={(value: any) => [`₹${value.toLocaleString()}`, 'Amount']}
                          labelFormatter={(label) => `${label}`}
                        />
                        <Legend 
                          verticalAlign="bottom" 
                          height={36}
                          formatter={(value, entry: any) => (
                            <span style={{ color: entry.color, fontSize: '12px' }}>
                              {value}
                            </span>
                          )}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  
                  {/* Detailed List Below Chart */}
                  <div className="space-y-2 max-h-32 overflow-y-auto">
                    {paymentMethods && Array.isArray(paymentMethods) ? paymentMethods.map((method, index) => (
                      <div key={index} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg">
                        <div className="flex items-center gap-2">
                          <div 
                            className="w-3 h-3 rounded-full" 
                            style={{ backgroundColor: PAYMENT_COLORS[index % PAYMENT_COLORS.length] }}
                          />
                          <span className="text-sm font-medium">{method.method}</span>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold">₹{method.amount.toLocaleString()}</p>
                          <p className="text-xs text-gray-500">{method.percentage}%</p>
                        </div>
                      </div>
                    )) : (
                      <div className="text-center py-4 text-gray-500">
                        <DollarSign className="h-8 w-8 mx-auto mb-2 text-gray-300" />
                        <p className="text-sm">No payment data available</p>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500">
                  <DollarSign className="h-12 w-12 mx-auto mb-2 text-gray-300" />
                  <p className="text-sm">No payments yet</p>
                  <p className="text-xs text-gray-400">Payment methods will appear here</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Order Type Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 mt-6">
          {/* Order Types */}
          <Card>
            <CardHeader>
              <CardTitle>Order Types</CardTitle>
              <p className="text-sm text-gray-600">Breakdown by Delivery, Dine-in, and Orders</p>
            </CardHeader>
            <CardContent>
              {orderTypeBreakdown.length > 0 ? (
                <div className="space-y-4">
                  {/* Beautiful Pie Chart */}
                  <div className="h-64 w-full flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={orderTypeBreakdown}
                          cx="50%"
                          cy="50%"
                          labelLine={false}
                          label={({ type, percentage }) => `${type} (${percentage}%)`}
                          outerRadius={80}
                          innerRadius={30}
                          fill="#8884d8"
                          dataKey="amount"
                          paddingAngle={2}
                          stroke="#fff"
                          strokeWidth={2}
                        >
                          {orderTypeBreakdown.map((entry, index) => (
                            <Cell 
                              key={`cell-${index}`} 
                              fill={TOP_ITEMS_COLORS[index % TOP_ITEMS_COLORS.length]} 
                            />
                          ))}
                        </Pie>
                        <Tooltip 
                          formatter={(value: any) => [`₹${value.toLocaleString()}`, 'Amount']}
                          labelFormatter={(label) => `${label}`}
                        />
                        <Legend 
                          verticalAlign="bottom" 
                          height={36}
                          formatter={(value, entry: any) => (
                            <span style={{ color: entry.color, fontSize: '12px' }}>
                              {value}
                            </span>
                          )}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  
                  {/* Detailed List Below Chart */}
                  <div className="space-y-2 max-h-32 overflow-y-auto">
                    {orderTypeBreakdown && Array.isArray(orderTypeBreakdown) ? orderTypeBreakdown.map((type, index) => (
                      <div key={index} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg">
                        <div className="flex items-center gap-2">
                          <div 
                            className="w-3 h-3 rounded-full flex-shrink-0" 
                            style={{ backgroundColor: TOP_ITEMS_COLORS[index % TOP_ITEMS_COLORS.length] }}
                          />
                          <span className="text-sm font-medium truncate">{type.type}</span>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <p className="text-sm font-bold">₹{type.amount.toLocaleString()}</p>
                          <p className="text-xs text-gray-500">{type.count} orders • {type.percentage}%</p>
                        </div>
                      </div>
                    )) : (
                      <div className="text-center py-4 text-gray-500">
                        <ShoppingCart className="h-8 w-8 mx-auto mb-2 text-gray-300" />
                        <p className="text-sm">No order type data available</p>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500">
                  <ShoppingCart className="h-12 w-12 mx-auto mb-2 text-gray-300" />
                  <p className="text-sm">No order type data yet</p>
                  <p className="text-xs text-gray-400">Order types will appear here</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Cancelled Bills Summary */}
          <Card>
            <CardHeader>
              <CardTitle>Cancelled Bills</CardTitle>
              <p className="text-sm text-gray-600">Summary of cancelled orders and refunds</p>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="text-center p-6 bg-red-50 rounded-lg">
                  <X className="h-12 w-12 mx-auto mb-3 text-red-500" />
                  <p className="text-3xl font-bold text-red-600">{periodStats.cancelledBillsCount}</p>
                  <p className="text-lg text-red-700">Cancelled Bills</p>
                  <p className="text-sm text-red-600 mt-2">Total Amount: ₹{periodStats.cancelledBillsAmount.toLocaleString()}</p>
                </div>
                
                <div className="space-y-2">
                  <div className="flex justify-between items-center p-2 bg-gray-50 rounded-lg">
                    <span className="text-sm font-medium">Cancellation Rate</span>
                    <span className="text-sm font-bold text-red-600">
                      {periodStats.totalOrders > 0 
                        ? Math.round((periodStats.cancelledBillsCount / periodStats.totalOrders) * 100 * 10) / 10 
                        : 0}%
                    </span>
                  </div>
                  <div className="flex justify-between items-center p-2 bg-gray-50 rounded-lg">
                    <span className="text-sm font-medium">Revenue Impact</span>
                    <span className="text-sm font-bold text-red-600">
                      {periodStats.totalSales > 0 
                        ? Math.round((periodStats.cancelledBillsAmount / periodStats.totalSales) * 100 * 10) / 10 
                        : 0}%
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Archived Bills Section */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base sm:text-lg">Archived Bills</CardTitle>
            <p className="text-sm text-gray-600">Bills that have been automatically archived after 30 hours</p>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
              <div className="text-center p-3 bg-blue-50 rounded-lg">
                <p className="text-2xl font-bold text-blue-600">{archivedBillsStats.totalArchived}</p>
                <p className="text-sm text-blue-700">Total Archived</p>
              </div>
              <div className="text-center p-3 bg-red-50 rounded-lg">
                <p className="text-2xl font-bold text-red-600">{archivedBillsStats.cancelledArchived}</p>
                <p className="text-sm text-red-700">Cancelled</p>
              </div>
              <div className="text-center p-3 bg-orange-50 rounded-lg">
                <p className="text-2xl font-bold text-orange-600">{archivedBillsStats.modifiedArchived}</p>
                <p className="text-sm text-orange-700">Modified</p>
              </div>
              <div className="text-center p-3 bg-green-50 rounded-lg">
                <p className="text-2xl font-bold text-green-600">₹{archivedBillsStats.totalRevenueArchived.toLocaleString()}</p>
                <p className="text-sm text-green-700">Total Revenue</p>
              </div>
            </div>
            
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {(() => {
                const archivedBills = getArchivedBillsData();
                return archivedBills && Array.isArray(archivedBills) && archivedBills.length > 0 ? (
                  archivedBills.slice(0, 10).map((bill, index) => (
                    <div key={bill.id} className="p-3 bg-gray-50 rounded-lg border">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-semibold text-gray-900">
                          {bill.kotNumber}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className={`text-xs px-2 py-1 rounded-full ${
                            bill.status === 'cancelled' 
                              ? 'bg-red-100 text-red-700' 
                              : 'bg-green-100 text-green-700'
                          }`}>
                            {bill.status === 'cancelled' ? 'Cancelled' : 'Active'}
                          </span>
                          <span className="text-sm font-bold text-gray-600">
                            ₹{bill.modifiedAmount || bill.originalAmount}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs text-gray-600 mb-1">
                        {bill.customerName || 'Walk-in'} • {bill.paymentMethod.toUpperCase()} • Table {bill.tableId}
                      </div>
                      <div className="text-xs text-gray-500">
                        Printed: {new Date(bill.printTime).toLocaleString()} • 
                        Archived: {new Date(bill.archivedAt).toLocaleString()}
                      </div>
                      {bill.cancelReason && (
                        <div className="text-xs text-red-600 mt-1">
                          Reason: {bill.cancelReason}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <FileText className="h-12 w-12 mx-auto mb-2 text-gray-300" />
                    <p className="text-sm">No archived bills yet</p>
                    <p className="text-xs text-gray-400">Bills are archived after 30 hours</p>
                  </div>
                );
              })()}
            </div>
          </CardContent>
        </Card>

        {/* Individual Sales Records and Adjustments */}
        {selectedPeriod === "today" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            {/* Sales Records */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base sm:text-lg">Sales Records</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {(() => {
                    const salesRecords = salesManager.getTodaySalesRecords();
                    
                    // Add null/undefined check to prevent map error
                    if (!salesRecords || !Array.isArray(salesRecords)) {
                      console.warn('⚠️ SalesAnalytics - salesRecords is not an array:', salesRecords);
                      return (
                        <div className="text-center py-8 text-gray-500">
                          <AlertTriangle className="h-12 w-12 mx-auto mb-2 text-gray-300" />
                          <p className="text-sm">Error loading sales records</p>
                          <p className="text-xs text-gray-400">Please refresh the page</p>
                        </div>
                      );
                    }
                    
                    return salesRecords.length > 0 ? (
                      salesRecords.map((sale, index) => (
                        <div key={sale.id} className="p-3 bg-gray-50 rounded-lg border">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-semibold text-gray-900">
                              Order #{sale.orderId}
                            </span>
                            <span className="text-sm font-bold text-green-600">
                              ₹{sale.finalAmount}
                            </span>
                          </div>
                          <div className="text-xs text-gray-600 mb-1">
                            {sale.customer?.name || 'Walk-in'} • {sale.paymentMethod.toUpperCase()}
                          </div>
                          <div className="text-xs text-gray-500">
                            {new Date(sale.timestamp).toLocaleTimeString()}
                          </div>
                          <div className="mt-2 text-xs text-gray-600">
                            {sale.items && Array.isArray(sale.items) 
                              ? sale.items.map(item => `${item.name} (${item.quantity}x)`).join(', ')
                              : 'No items'
                            }
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-8 text-gray-500">
                        <ShoppingCart className="h-12 w-12 mx-auto mb-2 text-gray-300" />
                        <p className="text-sm">No sales records yet</p>
                        <p className="text-xs text-gray-400">Sales records will appear here</p>
                      </div>
                    );
                  })()}
                </div>
              </CardContent>
            </Card>

            {/* Sale Adjustments */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base sm:text-lg">Bill Modifications & Adjustments</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {(() => {
                    const adjustments = salesManager.getTodaySaleAdjustments();
                    console.log('🔍 SalesAnalytics - Today adjustments:', adjustments);
                    console.log('🔍 SalesAnalytics - Business date:', businessDateManager.getFormattedBusinessDate());
                    
                    // Add null/undefined check to prevent map error
                    if (!adjustments || !Array.isArray(adjustments)) {
                      console.warn('⚠️ SalesAnalytics - adjustments is not an array:', adjustments);
                      return (
                        <div className="text-center py-8 text-gray-500">
                          <AlertTriangle className="h-12 w-12 mx-auto mb-2 text-gray-300" />
                          <p className="text-sm">Error loading adjustments</p>
                          <p className="text-xs text-gray-400">Please refresh the page</p>
                        </div>
                      );
                    }
                    
                    return adjustments.length > 0 ? (
                      adjustments.map((adj, index) => (
                        <div key={adj.id} className="p-3 bg-gray-50 rounded-lg border">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-semibold text-gray-900">
                              Bill #{adj.originalBillId}
                            </span>
                            <span className={`text-sm font-bold ${
                              (adj.difference || 0) > 0 ? 'text-green-600' : 'text-red-600'
                            }`}>
                              {(adj.difference || 0) > 0 ? '+' : ''}₹{adj.difference || 0}
                            </span>
                          </div>
                          <div className="text-xs text-gray-600 mb-1">
                            {(adj.adjustmentType || 'adjustment').replace('_', ' ').toUpperCase()} • 
                            Original: ₹{adj.originalAmount || 0} → New: ₹{adj.newAmount || 0}
                            {adj.cancelReason ? ` • Reason: ${adj.cancelReason}` : ''}
                          </div>
                          <div className="text-xs text-gray-500">
                            {new Date(adj.timestamp).toLocaleTimeString()}
                          </div>
                          <div className="mt-2 text-xs text-gray-600">
                            {adj.modifications && Array.isArray(adj.modifications)
                              ? adj.modifications.map(mod => {
                                  if (mod.type === 'added') {
                                    return `+ ${mod.itemName} (${mod.newQuantity}x)`;
                                  } else if (mod.type === 'removed') {
                                    return `- ${mod.itemName} (${mod.oldQuantity}x)`;
                                  } else if (mod.type === 'quantity_changed') {
                                    return `${mod.itemName}: ${mod.oldQuantity} → ${mod.newQuantity}`;
                                  }
                                  return mod.itemName;
                                }).join(', ')
                              : 'No modifications'
                            }
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-8 text-gray-500">
                        <RefreshCw className="h-12 w-12 mx-auto mb-2 text-gray-300" />
                        <p className="text-sm">No adjustments yet</p>
                        <p className="text-xs text-gray-400">Bill modifications will appear here</p>
                      </div>
                    );
                  })()}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
          </TabsContent>

          <TabsContent value="ai-insights" className="space-y-4 sm:space-y-6">
            {/* AI Insights Header */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <Brain className="h-4 w-4 sm:h-5 sm:w-5 text-purple-600" />
                    AI Sales Insights
                  </CardTitle>
                  <div className="flex flex-col items-end sm:flex-row sm:items-center gap-2 text-right">
                    {lastAiUpdate && (
                      <span className="text-xs text-gray-500 whitespace-nowrap">
                        Last updated: {lastAiUpdate.toLocaleTimeString()}
                      </span>
                    )}
                    <Button
                      onClick={loadAISalesInsights}
                      disabled={aiLoading}
                      size="sm"
                      className="flex items-center gap-2"
                    >
                      {aiLoading ? (
                        <RefreshCw className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      {aiLoading ? 'Generating...' : 'Generate Insights'}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-600 mb-4">
                  AI-powered analysis of your sales data with actionable recommendations for business growth.
                </p>
                
                {aiInsights.length === 0 ? (
                  <div className="text-center py-8">
                    <Brain className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">No AI Insights Yet</h3>
                    <p className="text-gray-600 mb-4">
                      Click "Generate Insights" to get AI-powered analysis of your sales performance.
                    </p>
                    <Button onClick={loadAISalesInsights} disabled={aiLoading}>
                      <Sparkles className="h-4 w-4 mr-2" />
                      Generate AI Insights
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {aiInsights.map((insight) => (
                      <Card key={insight.id} className={`border-l-4 ${
                        insight.priority === 'high' ? 'border-l-red-500 bg-red-50' :
                        insight.priority === 'medium' ? 'border-l-yellow-500 bg-yellow-50' :
                        'border-l-green-500 bg-green-50'
                      }`}>
                        <CardContent className="p-4">
                          <div className="flex items-start gap-3">
                            <div className="flex-shrink-0 mt-1">
                              {insight.type === 'warning' ? (
                                <AlertTriangle className="h-5 w-5 text-red-600" />
                              ) : insight.type === 'suggestion' ? (
                                <Lightbulb className="h-5 w-5 text-yellow-600" />
                              ) : insight.type === 'optimization' ? (
                                <Target className="h-5 w-5 text-blue-600" />
                              ) : (
                                <TrendingUp className="h-5 w-5 text-green-600" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <h4 className="font-semibold text-gray-900 mb-2">
                                {insight.title}
                              </h4>
                              {insight.description && insight.description.length > 160 ? (
                                <ul className="text-sm text-gray-700 list-disc pl-5 space-y-1">
                                  {insight.description
                                    .split(/(?<=\.)\s+/)
                                    .slice(0, 6)
                                    .map((sentence, idx) => (
                                      <li key={idx}>{sentence.trim()}</li>
                                    ))}
                                </ul>
                              ) : (
                                <p className="text-sm text-gray-700 leading-relaxed">
                                  {insight.description}
                                </p>
                              )}
                              {insight.estimatedSavings && (
                                <div className="mt-2 flex items-center gap-2">
                                  <Badge variant="outline" className="text-green-700 border-green-300">
                                    Potential Savings: ₹{Math.round(insight.estimatedSavings)}
                                  </Badge>
                                </div>
                              )}
                              <div className="mt-2 text-xs text-gray-500">
                                {new Date(insight.timestamp).toLocaleString()}
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Interactive Chatbot */}
            <InteractiveChatbot 
              context="sales"
              currentData={{
                today: salesData?.today || {},
                yesterday: salesData?.yesterday || {},
                week: salesData?.week || {},
                month: salesData?.month || {},
                selectedPeriod: selectedPeriod,
                businessDate: getBusinessDayInfo().businessDate
              }}
            />
          </TabsContent>
        </Tabs>
      </div>

      {/* Export Dialog */}
      <Dialog open={showExportDialog} onOpenChange={setShowExportDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Export Sales Analytics</DialogTitle>
            <DialogDescription>
              Choose the format for your sales analytics export. The Excel version includes multiple sheets with detailed data and pie chart data for order statistics.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Export Format</Label>
              <RadioGroup value={exportFormat} onValueChange={(value: 'pdf' | 'excel') => setExportFormat(value)} className="flex space-x-4 mt-2">
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="pdf" id="pdf" />
                  <Label htmlFor="pdf">PDF Report</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="excel" id="excel" />
                  <Label htmlFor="excel">Excel Workbook</Label>
                </div>
              </RadioGroup>
            </div>
            
            {exportFormat === 'excel' && (
              <div className="p-4 bg-blue-50 rounded-lg">
                <h4 className="font-semibold text-blue-900 mb-2">Excel Workbook Includes:</h4>
                <ul className="text-sm text-blue-800 space-y-1">
                  <li>• Executive Summary Dashboard</li>
                  <li>• Key Performance Metrics</li>
                  <li>• Order Statistics with Pie Chart Data</li>
                  <li>• Sales Trend Analysis</li>
                  <li>• Payment Methods Breakdown</li>
                  <li>• Top Selling Items</li>
                  <li>• Detailed Sales Records & Adjustments</li>
                  <li>• Chart Instructions for Visualization</li>
                </ul>
              </div>
            )}
            
            {exportFormat === 'pdf' && (
              <div className="p-4 bg-green-50 rounded-lg">
                <h4 className="font-semibold text-green-900 mb-2">PDF Report Includes:</h4>
                <ul className="text-sm text-green-800 space-y-1">
                  <li>• Professional formatted report</li>
                  <li>• Key metrics and charts</li>
                  <li>• Sales trend visualization</li>
                  <li>• Payment methods breakdown</li>
                  <li>• Top selling items</li>
                </ul>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowExportDialog(false)}>Cancel</Button>
            <Button onClick={handleExport}>Export</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SalesAnalytics;
