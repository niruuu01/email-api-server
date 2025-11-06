import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { Textarea } from "@/components/ui/textarea";
import {
  ArrowLeft,
  Printer,
  Edit,
  DollarSign,
  Users,
  FileText,
  AlertTriangle,
  RefreshCw,
  XCircle,
  Download,
  Filter,
  Clock,
  CheckCircle,
  Search,
  X
} from "lucide-react";
import { Logo } from "@/components/ui/logo";
import PrintService from "@/services/printService";
import { completeMenuItems as originalMenuItems } from "@/data/completeMenuData";
import { salesManager } from "@/utils/salesStorage";
import { kotStorage, KOTItem, KOT } from "@/utils/kotStorage";
import { businessDateManager } from "@/utils/businessDateUtils";
import { restoreInventoryForCancelledOrder } from "@/utils/inventoryOrderIntegration";
import { salesFirebaseSync } from "@/services/salesFirebaseSync";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";

interface PrintedBill {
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
  orderType?: 'dine-in' | 'delivery' | 'takeaway'; // Add orderType field
  isSettled?: boolean; // Track if bill was settled with payment method
  invoiceId?: string; // Persisted invoice ID for display
}

const PrintedBillsManagement = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [printedBills, setPrintedBills] = useState<PrintedBill[]>([]);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [billToCancel, setBillToCancel] = useState<PrintedBill | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("");
  const [recipeWasMade, setRecipeWasMade] = useState<boolean>(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [showViewDialog, setShowViewDialog] = useState(false);
  const [billToView, setBillToView] = useState<PrintedBill | null>(null);
  const [exportFilter, setExportFilter] = useState<'all' | 'cancelled' | 'edited' | 'reprinted'>('all');
  const [exportFormat, setExportFormat] = useState<'pdf' | 'excel'>('pdf');
  const [isReprinting, setIsReprinting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  
     // Filter states
   const [selectedTable, setSelectedTable] = useState<string>('all');
   const [selectedOrderType, setSelectedOrderType] = useState<string>('all');
   const [startTime, setStartTime] = useState<string>('');
   const [endTime, setEndTime] = useState<string>('');
   const [availableTables, setAvailableTables] = useState<string[]>([]);
   const [showOnlyCancelled, setShowOnlyCancelled] = useState(false);
  const [cancellationRequests, setCancellationRequests] = useState<any[]>([]);
  const [showCancellationRequestDialog, setShowCancellationRequestDialog] = useState(false);
  const [selectedCancellationRequest, setSelectedCancellationRequest] = useState<any>(null);
  const [showCloseCancellationDialog, setShowCloseCancellationDialog] = useState(false);
  const [cancellationRequestToClose, setCancellationRequestToClose] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    console.log('🚀 PrintedBillsManagement component mounted');
    console.log('🚀 Initial localStorage state:');
    console.log('🚀 printedBillsData:', localStorage.getItem('printedBillsData'));
    console.log('🚀 lastBusinessDateForBills:', localStorage.getItem('lastBusinessDateForBills'));
    console.log('🚀 Current business date:', businessDateManager.getFormattedBusinessDate());
    
    // Immediate cleanup of split bills before loading
    cleanupSplitBillsImmediately();
    
    loadPrintedBills();
    loadAvailableTables();
    loadCancellationRequests(); // Load cancellation requests on mount
    
    // Set up periodic cleanup and refresh - less aggressive
    const interval = setInterval(() => {
      // Only cleanup expired bills every 4 hours instead of every minute
      const now = new Date();
      const lastCleanup = localStorage.getItem('lastCleanupTime');
      const shouldCleanup = !lastCleanup || 
        (now.getTime() - new Date(lastCleanup).getTime()) > (4 * 60 * 60 * 1000); // 4 hours
      
      if (shouldCleanup) {
        cleanupExpiredBills();
        localStorage.setItem('lastCleanupTime', now.toISOString());
      }
      
      // Always refresh bills and tables
      loadPrintedBills();
      loadAvailableTables();
      loadCancellationRequests(); // Reload requests periodically
    }, 60000); // Check every minute but cleanup less frequently

    // Listen for bill settlement events from AdminOrderTaking
    const handleBillSettled = () => {
      console.log('🔄 Bill settlement event received, refreshing bills...');
      loadPrintedBills();
    };

    // Listen for bill cancellation events from AdminTableDetails
    const handleBillCancelled = (event: CustomEvent) => {
      console.log('🔄 Bill cancellation event received:', event.detail);
      console.log('🔄 Refreshing bills to show cancellation status...');
      loadPrintedBills();
    };

    // Add event listeners
    window.addEventListener('billSettled', handleBillSettled);
    window.addEventListener('billCancelled', handleBillCancelled as EventListener);
    
    // Listen for specific printed bills refresh event from admin order taking
    const handlePrintedBillsRefresh = () => {
      console.log('🔄 Printed bills refresh event received from admin order taking');
      loadPrintedBills();
    };
    window.addEventListener('printedBillsRefresh', handlePrintedBillsRefresh);

    // Monitor business day transitions - only check once per day, not every minute
    const checkBusinessDayTransition = () => {
      const currentBusinessDate = businessDateManager.getFormattedBusinessDate();
      const lastBusinessDate = localStorage.getItem('lastBusinessDateForBills');
      
      console.log('🔄 Business day transition check:');
      console.log('🔄 Current business date:', currentBusinessDate);
      console.log('🔄 Last business date:', lastBusinessDate);
      
      // Only proceed if we have a last business date and it's different
      if (lastBusinessDate && lastBusinessDate !== currentBusinessDate) {
        // Check if this is a significant business day change (more than 1 day difference)
        const lastDate = new Date(lastBusinessDate);
        const currentDate = new Date(currentBusinessDate);
        const daysDifference = Math.abs((currentDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));
        
        console.log('🔄 Days difference:', daysDifference);
        
        if (daysDifference >= 1) {
          // Significant business day change, archive old bills instead of clearing
          console.log('🔄 Significant business day changed, archiving old bills');
          localStorage.setItem('lastBusinessDateForBills', currentBusinessDate);
          
          // Archive old bills instead of clearing them
          const existingBills = JSON.parse(localStorage.getItem('printedBillsData') || '[]');
          const archivedBills = JSON.parse(localStorage.getItem('archivedBillsData') || '[]');
          
          // Add existing bills to archive with business date
          const billsToArchive = existingBills.map((bill: any) => ({
            ...bill,
            businessDate: lastBusinessDate,
            archivedAt: new Date().toISOString()
          }));
          
          // Combine with existing archived bills
          const updatedArchivedBills = [...archivedBills, ...billsToArchive];
          localStorage.setItem('archivedBillsData', JSON.stringify(updatedArchivedBills));
          
          // Clear current bills for new business day
          localStorage.setItem('printedBillsData', '[]');
          setPrintedBills([]);
          
          toast({
            title: "New Business Day",
            description: `Previous day's bills archived. ${billsToArchive.length} bills moved to archive.`,
          });
        } else {
          // Minor time change (like midnight), just update the date but keep bills
          console.log('🔄 Minor business time change, updating date but keeping bills');
          localStorage.setItem('lastBusinessDateForBills', currentBusinessDate);
        }
      } else if (!lastBusinessDate) {
        // First time, set the current business date
        console.log('🔄 First time setup, setting business date to:', currentBusinessDate);
        localStorage.setItem('lastBusinessDateForBills', currentBusinessDate);
      } else {
        console.log('🔄 No business day change detected');
      }
    };

    // Check business day transition only once per hour instead of every minute
    const businessDayInterval = setInterval(checkBusinessDayTransition, 3600000); // 1 hour
    
    // Initial check
    checkBusinessDayTransition();

    return () => {
      clearInterval(interval);
      clearInterval(businessDayInterval);
      window.removeEventListener('billSettled', handleBillSettled);
      window.removeEventListener('billCancelled', handleBillCancelled as EventListener);
      window.removeEventListener('printedBillsRefresh', handlePrintedBillsRefresh);
    };
  }, []);

  // Handle ESC key for navigation
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        navigate("/admin/dashboard");
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  // Immediate cleanup of split bills
  const cleanupSplitBillsImmediately = () => {
    try {
      const storedBills = localStorage.getItem('printedBillsData');
      if (!storedBills) return;

      const bills = JSON.parse(storedBills);
      const originalLength = bills.length;
      
      // Filter out split-bill records
      const cleanedBills = bills.filter((bill: any) => bill.paymentMethod !== 'split-bill');
      
      if (cleanedBills.length !== originalLength) {
        localStorage.setItem('printedBillsData', JSON.stringify(cleanedBills));
        console.log(`🧹 IMMEDIATE CLEANUP: Removed ${originalLength - cleanedBills.length} split-bill records`);
      }
    } catch (error) {
      console.error('Error in immediate split bill cleanup:', error);
    }
  };

  // Clean up duplicate bills (remove any duplicates that might exist)
  const cleanupDuplicateBills = (bills: any[]) => {
    try {
      // Remove split-bill records to prevent duplicates
      const filtered = bills.filter((bill: any) => bill.paymentMethod !== 'split-bill');

      const byKot = new Map<string, any>();
      filtered.forEach((bill: any) => {
        const key = bill.kotNumber;
        const existing = byKot.get(key);
        if (!existing) {
          byKot.set(key, bill);
          return;
        }

        const existingTime = new Date(existing.lastModified || existing.printTime || 0).getTime();
        const currentTime = new Date(bill.lastModified || bill.printTime || 0).getTime();

        // Prefer cancelled record; otherwise prefer the most recently modified/printed
        const chooseCurrent =
          (existing.status !== 'cancelled' && bill.status === 'cancelled') ||
          (currentTime > existingTime);

        if (chooseCurrent) {
          const merged = {
            ...existing,
            ...bill,
            // Preserve most informative fields
            cancelReason: bill.cancelReason || existing.cancelReason,
            status: bill.status || existing.status || 'active',
            paymentMethod: bill.paymentMethod || existing.paymentMethod,
          };
          byKot.set(key, merged);
        }
      });

      const uniqueBills = Array.from(byKot.values());

      if (uniqueBills.length !== bills.length) {
        console.log(`🧹 Cleaned up ${bills.length - uniqueBills.length} duplicate bills (preferring cancelled/latest)`);
        // Save cleaned current bills back to localStorage (exclude archived)
        const currentOnly = uniqueBills.filter((b: any) => !b.isArchived);
        localStorage.setItem('printedBillsData', JSON.stringify(currentOnly));
      }

      return uniqueBills;
    } catch (error) {
      console.error('Error in duplicate bill cleanup:', error);
      return bills;
    }
  };

  // Load printed bills data
  const loadPrintedBills = () => {
    try {
      const storedBills = localStorage.getItem('printedBillsData');
      const archivedBills = localStorage.getItem('archivedBillsData');
      
      let allBills: any[] = [];
      
      // Load current bills
      if (storedBills) {
        const currentBills = JSON.parse(storedBills);
        console.log('🔍 Loaded current bills:', currentBills.length);
        allBills = [...currentBills];
      }
      
      // Load archived bills
      if (archivedBills) {
        const archived = JSON.parse(archivedBills);
        console.log('🔍 Loaded archived bills:', archived.length);
        // Add archived flag to identify archived bills
        const processedArchived = archived.map((bill: any) => ({
          ...bill,
          isArchived: true
        }));
        allBills = [...allBills, ...processedArchived];
      }
      
      if (allBills.length > 0) {
        console.log('🔍 Total bills loaded:', allBills.length);
        
        // Add default status, cancelReason, orderType, and isSettled for existing bills
        const processedBills = allBills.map((bill: any) => ({
          ...bill,
          status: bill.status || 'active',
          cancelReason: bill.cancelReason || undefined,
          orderType: bill.orderType || 'dine-in',
          isSettled: bill.isSettled || false
        }));
        
        console.log('🔍 Processed bills with defaults:', processedBills);
        
        // Clean up any duplicate bills that might exist
        const cleanedBills = cleanupDuplicateBills(processedBills);
        
        // Sort bills by print time (newest first)
        const sortedBills = cleanedBills.sort((a: any, b: any) => 
          new Date(b.printTime).getTime() - new Date(a.printTime).getTime()
        );
        
        setPrintedBills(sortedBills);
        
        // Update stats
        const totalBills = sortedBills.length;
        const totalRevenue = sortedBills.reduce((sum: number, bill: any) => {
          if (bill.status === 'cancelled') return sum; // Don't add cancelled bills to revenue
          return sum + (bill.modifiedAmount || bill.originalAmount);
        }, 0);
        const cancelled = sortedBills.filter((b: any) => b.status === 'cancelled').length;
        const cancelledBills = sortedBills.filter((b: any) => b.status === 'cancelled').map((b: any) => ({
          kotNumber: b.kotNumber,
          amount: b.modifiedAmount || b.originalAmount,
          reason: b.cancelReason || 'No reason provided'
        }));
        
        console.log('🔍 Loaded bills with cancel reasons:', sortedBills.map(b => ({
          kotNumber: b.kotNumber,
          status: b.status,
          cancelReason: b.cancelReason
        })));
        
        console.log('📊 Bills stats:', { totalBills, totalRevenue, cancelled, cancelledBills });
        
        // Check for data consistency
        checkDataConsistency(sortedBills);
      } else {
        setPrintedBills([]);
        console.log('📄 No bills found');
      }
    } catch (error) {
      console.error('Error loading printed bills:', error);
      setPrintedBills([]);
    }
  };

  // Load cancellation requests
  const loadCancellationRequests = () => {
    try {
      const storedRequests = localStorage.getItem('cancellationRequests');
      if (storedRequests) {
        const requests = JSON.parse(storedRequests);
        console.log('🔍 Loaded cancellation requests:', requests);
        
        // Clean up stale requests (remove requests for bills that are already cancelled)
        const activeRequests = requests.filter((request: any) => {
          const existingBill = printedBills.find(bill => bill.kotNumber === request.kotNumber);
          return !existingBill || existingBill.status !== 'cancelled';
        });
        
        if (activeRequests.length !== requests.length) {
          console.log(`🧹 Cleaned up ${requests.length - activeRequests.length} stale cancellation requests`);
          localStorage.setItem('cancellationRequests', JSON.stringify(activeRequests));
        }
        
        setCancellationRequests(activeRequests);
      }
    } catch (error) {
      console.error('Error loading cancellation requests:', error);
    }
  };

  // Handle cancellation request approval
  const handleApproveCancellationRequest = (request: any) => {
    setSelectedCancellationRequest(request);
    setShowCancellationRequestDialog(true);
  };

  // Handle closing cancellation request
  const handleCloseCancellationRequest = (request: any) => {
    setCancellationRequestToClose(request);
    setShowCloseCancellationDialog(true);
  };

  // Confirm cancellation request approval
  const confirmCancellationRequest = async () => {
    if (!selectedCancellationRequest) return;

    try {
      console.log('🔍 Attempting to cancel bill:', selectedCancellationRequest.kotNumber);
      console.log('🔍 Available bills:', printedBills.map(b => ({ kotNumber: b.kotNumber, tableId: b.tableId, status: b.status })));
      
      // Try multiple ways to find the bill
      let existingBillIndex = -1;
      
      // First try: exact match by KOT number
      existingBillIndex = printedBills.findIndex(bill => 
        bill.kotNumber === selectedCancellationRequest.kotNumber
      );
      
      // Second try: match by table ID and amount (fallback)
      if (existingBillIndex === -1) {
        existingBillIndex = printedBills.findIndex(bill => 
          bill.tableId === selectedCancellationRequest.tableId &&
          Math.abs(bill.originalAmount - selectedCancellationRequest.originalAmount) < 1 && // Allow small rounding differences
          bill.status !== 'cancelled'
        );
        if (existingBillIndex !== -1) {
          console.log('🔍 Found bill by table and amount match:', printedBills[existingBillIndex]);
        }
      }
      
      // Third try: match by table ID only (last resort)
      if (existingBillIndex === -1) {
        existingBillIndex = printedBills.findIndex(bill => 
          bill.tableId === selectedCancellationRequest.tableId &&
          bill.status !== 'cancelled'
        );
        if (existingBillIndex !== -1) {
          console.log('🔍 Found bill by table ID only:', printedBills[existingBillIndex]);
        }
      }

      if (existingBillIndex === -1) {
        console.error('❌ Bill not found after all search attempts');
        console.error('❌ Looking for:', {
          kotNumber: selectedCancellationRequest.kotNumber,
          tableId: selectedCancellationRequest.tableId,
          amount: selectedCancellationRequest.originalAmount
        });
        console.error('❌ Available bills:', printedBills);
        
        toast({
          title: "Bill Not Found",
          description: `Could not find bill ${selectedCancellationRequest.kotNumber} to cancel. Please check if the bill exists or try refreshing the page.`,
          variant: "destructive",
        });
        return;
      }

      // Check if bill is already cancelled
      if (printedBills[existingBillIndex].status === 'cancelled') {
        toast({
          title: "Bill Already Cancelled",
          description: `Bill ${selectedCancellationRequest.kotNumber} is already cancelled.`,
          variant: "destructive",
        });
        return;
      }

      console.log('✅ Found bill to cancel:', printedBills[existingBillIndex]);

      // Update the existing bill to cancelled status
      const updatedBills = [...printedBills];
      updatedBills[existingBillIndex] = {
        ...updatedBills[existingBillIndex],
        status: 'cancelled',
        paymentMethod: 'cancelled',
        cancelReason: selectedCancellationRequest.requestReason,
        // Keep the original isSettled status - bills in printed bills management are usually settled
        isSettled: updatedBills[existingBillIndex].isSettled || true
      };

      // Save updated bills
      localStorage.setItem('printedBillsData', JSON.stringify(updatedBills));
      setPrintedBills(updatedBills);

      // Remove from cancellation requests
      const updatedRequests = cancellationRequests.filter(req => req.id !== selectedCancellationRequest.id);
      localStorage.setItem('cancellationRequests', JSON.stringify(updatedRequests));
      setCancellationRequests(updatedRequests);

      // Close the dialog
      setShowCancellationRequestDialog(false);
      setSelectedCancellationRequest(null);

      // Add local sales adjustment to immediately deduct from today's totals
      try {
        const cancelledBill = updatedBills[existingBillIndex];
        const cancelAmount = (cancelledBill.modifiedAmount || cancelledBill.originalAmount || 0);
        if (cancelAmount > 0) {
          salesManager.addSaleAdjustment({
            originalBillId: cancelledBill.kotNumber,
            adjustmentType: 'refund',
            originalAmount: cancelAmount,
            newAmount: 0,
            difference: -cancelAmount,
            cancelReason: selectedCancellationRequest.requestReason,
            modifications: [
              {
                type: 'removed',
                itemName: 'Bill Cancelled',
                timestamp: new Date().toISOString()
              }
            ]
          });
          // Notify listeners (Dashboard/Sales Analytics) to refresh live stats
          window.dispatchEvent(new CustomEvent('salesDataChanged'));
        }
      } catch (e) {
        console.error('⚠️ Failed to add local sales adjustment for cancellation request:', e);
      }

      // Cancel bill and sync to Firebase
      try {
        await salesFirebaseSync.cancelBillAndSync(
          selectedCancellationRequest.kotNumber, 
          `Cancellation approved: ${selectedCancellationRequest.requestReason}`, 
          'admin'
        );
        console.log('✅ Bill cancelled and synced to Firebase');
      } catch (error) {
        console.error('❌ Failed to cancel bill and sync to Firebase:', error);
        // Fallback to local cancellation only
        salesManager.addSaleAdjustment({
          originalBillId: selectedCancellationRequest.kotNumber,
          adjustmentType: 'refund',
          originalAmount: selectedCancellationRequest.originalAmount,
          newAmount: 0,
          difference: -selectedCancellationRequest.originalAmount,
          cancelReason: `Cancellation approved: ${selectedCancellationRequest.requestReason}`,
          modifications: []
        });
      }

      // Dispatch events to update dashboard and sales analytics
      window.dispatchEvent(new CustomEvent('salesDataChanged'));
      window.dispatchEvent(new CustomEvent('salesChanged'));

      // Dispatch event to update dashboard
      window.dispatchEvent(new CustomEvent('cancellationRequestsChanged'));

      // Reload bills to ensure UI is updated
      loadPrintedBills();

      toast({
        title: "Cancellation Approved",
        description: `Bill ${selectedCancellationRequest.kotNumber} has been cancelled and removed from sales.`,
      });

      setShowCancellationRequestDialog(false);
      setSelectedCancellationRequest(null);

    } catch (error) {
      console.error('Error approving cancellation request:', error);
      toast({
        title: "Error",
        description: "Failed to approve cancellation request. Please try again.",
        variant: "destructive",
      });
    }
  };

  // Confirm closing cancellation request
  const confirmCloseCancellationRequest = () => {
    if (!cancellationRequestToClose) return;

    try {
      // Remove from cancellation requests
      const updatedRequests = cancellationRequests.filter(req => req.id !== cancellationRequestToClose.id);
      localStorage.setItem('cancellationRequests', JSON.stringify(updatedRequests));
      setCancellationRequests(updatedRequests);

      // Close the dialog
      setShowCloseCancellationDialog(false);
      setCancellationRequestToClose(null);

      toast({
        title: "Cancellation Request Closed",
        description: `Cancellation request for ${cancellationRequestToClose.kotNumber} has been closed.`,
      });

    } catch (error) {
      console.error('Error closing cancellation request:', error);
      toast({
        title: "Error",
        description: "Failed to close cancellation request. Please try again.",
        variant: "destructive",
      });
    }
  };

  // Manual cleanup of duplicate bills
  const handleManualCleanup = () => {
    try {
      const storedBills = localStorage.getItem('printedBillsData');
      if (storedBills) {
        const bills = JSON.parse(storedBills);
        const originalCount = bills.length;
        const cleanedBills = cleanupDuplicateBills(bills);
        
        if (cleanedBills.length !== originalCount) {
          toast({
            title: "Cleanup Complete",
            description: `Removed ${originalCount - cleanedBills.length} duplicate bills.`,
          });
          // Reload bills to show updated list
          loadPrintedBills();
        } else {
          toast({
            title: "No Duplicates Found",
            description: "All bills are unique.",
          });
        }
      }
    } catch (error) {
      console.error('Error during manual cleanup:', error);
      toast({
        title: "Cleanup Error",
        description: "Failed to clean up duplicate bills.",
        variant: "destructive",
      });
    }
  };

  const loadAvailableTables = () => {
    try {
      // Get tables from table management
      const tableData = localStorage.getItem('tableData');
      if (tableData) {
        const tables = JSON.parse(tableData);
        const tableNumbers = tables.map((table: any) => table.tableNumber.toString());
        setAvailableTables(tableNumbers);
      }
      
      // Also get tables from existing bills
      const storedBills = localStorage.getItem('printedBillsData');
      if (storedBills) {
        const bills: PrintedBill[] = JSON.parse(storedBills);
        const billTableNumbers = [...new Set(bills.map(bill => bill.tableId))];
        const allTables = [...new Set([...availableTables, ...billTableNumbers])];
        setAvailableTables(allTables);
      }
    } catch (error) {
      console.error('Error loading available tables:', error);
    }
  };

     const getFilteredBills = () => {
     let filtered = printedBills;

     // Filter by cancelled bills toggle
     if (showOnlyCancelled) {
       filtered = filtered.filter(bill => bill.status === 'cancelled');
     }

     // Filter by table
     if (selectedTable !== 'all') {
       filtered = filtered.filter(bill => bill.tableId === selectedTable);
     }

     // Filter by order type
     if (selectedOrderType !== 'all') {
       filtered = filtered.filter(bill => bill.orderType === selectedOrderType);
     }

     // Filter by time range
     if (startTime || endTime) {
       filtered = filtered.filter(bill => {
         const billDate = new Date(bill.printTime);
         const billTime = billDate.toTimeString().substring(0, 5); // Get HH:MM format
         
         if (startTime && endTime) {
           // Both start and end time specified - check time range
           return billTime >= startTime && billTime <= endTime;
         } else if (startTime) {
           // Only start time specified - check if bill time is after start time
           return billTime >= startTime;
         } else if (endTime) {
           // Only end time specified - check if bill time is before end time
           return billTime <= endTime;
         }
         
         return true;
       });
     }

     return filtered;
   };

     const clearFilters = () => {
     setSelectedTable('all');
     setSelectedOrderType('all');
     setStartTime('');
     setEndTime('');
     setShowOnlyCancelled(false);
   };

  const cleanupExpiredBills = () => {
    try {
      console.log('🧹 Starting expired bills cleanup...');
      const storedBills = localStorage.getItem('printedBillsData');
      if (storedBills) {
        const bills: PrintedBill[] = JSON.parse(storedBills);
        console.log(`🧹 Found ${bills.length} bills to check for expiration`);
        
        const now = new Date();
        const thirtyHoursAgo = new Date(now.getTime() - 30 * 60 * 60 * 1000);
        
        console.log('🧹 Current time:', now.toISOString());
        console.log('🧹 30 hours ago:', thirtyHoursAgo.toISOString());
        
        // Separate expired bills for archiving
        const expiredBills = bills.filter(bill => 
          new Date(bill.printTime) <= thirtyHoursAgo
        );
        
        const validBills = bills.filter(bill => 
          new Date(bill.printTime) > thirtyHoursAgo
        );

        console.log(`🧹 Expired bills: ${expiredBills.length}, Valid bills: ${validBills.length}`);

        if (expiredBills.length > 0) {
          console.log('🧹 Archiving expired bills:', expiredBills.map(b => ({ kotNumber: b.kotNumber, printTime: b.printTime })));
          
          // Archive expired bills to sales analytics
          archiveExpiredBills(expiredBills);
          
          // Remove from printed bills storage
          localStorage.setItem('printedBillsData', JSON.stringify(validBills));
          setPrintedBills(validBills);
          
          console.log(`🧹 Cleanup complete. ${validBills.length} bills remaining`);
          
          toast({
            title: "Auto Cleanup",
            description: `${expiredBills.length} expired bill(s) have been archived and removed`,
          });
        } else {
          console.log('🧹 No expired bills found, cleanup skipped');
        }
      } else {
        console.log('🧹 No bills data found for cleanup');
      }
    } catch (error) {
      console.error('Error cleaning up expired bills:', error);
    }
  };

  // Archive expired bills to sales analytics for record keeping
  // This ensures bills are not lost but moved to a separate storage for historical analysis
  const archiveExpiredBills = (expiredBills: PrintedBill[]) => {
    try {
      const archivedBills = expiredBills.map(bill => ({
        ...bill,
        archivedAt: new Date().toISOString(),
        businessDate: businessDateManager.getFormattedBusinessDate()
      }));

      // Store in archived bills storage
      const existingArchived = localStorage.getItem('archivedBillsData') || '[]';
      const allArchived = JSON.parse(existingArchived);
      allArchived.push(...archivedBills);
      localStorage.setItem('archivedBillsData', JSON.stringify(allArchived));

      console.log(`📁 Archived ${expiredBills.length} expired bills`);
    } catch (error) {
      console.error('Error archiving expired bills:', error);
    }
  };

  const savePrintedBills = (bills: PrintedBill[]) => {
    try {
      localStorage.setItem('printedBillsData', JSON.stringify(bills));
      setPrintedBills(bills);
    } catch (error) {
      console.error('Error saving printed bills:', error);
      toast({
        title: "Error",
        description: "Failed to save bill changes",
        variant: "destructive"
      });
    }
  };

  // Handle manual refresh
  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      // Debug: Check current localStorage state
      console.log('🔄 Manual refresh requested');
      console.log('🔄 Current localStorage printedBillsData:', localStorage.getItem('printedBillsData'));
      console.log('🔄 Current business date:', businessDateManager.getFormattedBusinessDate());
      console.log('🔄 Last business date for bills:', localStorage.getItem('lastBusinessDateForBills'));
      
      // Clean up split bills first
      cleanupSplitBillsImmediately();
      
      // Clean up expired bills
      cleanupExpiredBills();
      
      // Reload all bills
      loadPrintedBills();
      
      toast({
        title: "Refreshed",
        description: "Printed bills data has been updated",
      });
    } catch (error) {
      console.error('Error refreshing bills:', error);
      toast({
        title: "Refresh Error",
        description: "Failed to refresh bills data",
        variant: "destructive"
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleEditBill = (bill: PrintedBill) => {
    // Check if bill is cancelled
    if (bill.status === 'cancelled') {
      toast({
        title: "Cannot Edit",
        description: "This bill has been cancelled and cannot be edited.",
        variant: "destructive"
      });
      return;
    }

    // Navigate to the edit page instead of opening dialog
    navigate(`/admin/edit-printed-bill?billId=${bill.id}`);
  };

  // Export helpers
  const filterBillsForExport = (filter: 'all'|'cancelled'|'edited'|'reprinted'): PrintedBill[] => {
    if (filter === 'all') return printedBills;
    if (filter === 'cancelled') return printedBills.filter(b=>b.status==='cancelled');
    if (filter === 'edited') return printedBills.filter(b=>b.modifications && b.modifications.length>0);
    if (filter === 'reprinted') return printedBills.filter(b=>b.modifications && b.modifications.length>0); // treat modified as reprinted context
    return printedBills;
  };

  const toExportRows = (bills: PrintedBill[]) => bills.map(b => {
    // Debug each bill's cancel reason
    console.log(`🔍 Bill ${b.kotNumber}: status=${b.status}, cancelReason=${b.cancelReason}`);
    
         return {
       BillNo: b.kotNumber,
       Table: b.tableId,
       Status: b.status ?? 'active',
       Customer: b.customerName || 'Walk-in',
       OriginalAmount: Math.round(b.originalAmount),
       ModifiedAmount: b.modifiedAmount ? Math.round(b.modifiedAmount) : Math.round(b.originalAmount),
       Payment: b.isSettled ? b.paymentMethod.toUpperCase() : 'NOT SETTLED',
       PrintedAt: new Date(b.printTime).toLocaleString(),
       LastModified: b.lastModified ? new Date(b.lastModified).toLocaleString() : '',
       CancelReason: b.cancelReason && b.cancelReason.trim() ? b.cancelReason.trim() : (b.status === 'cancelled' ? 'No reason provided' : 'N/A'),
       Items: (b.modifiedItems || b.originalItems).map(i=>`${i.name} (${i.quantity}x)`).join(', '),
     };
  });

  const exportAsPDF = async (bills: PrintedBill[]) => {
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text('Printed Bills Export', 14, 14);
    const rows = toExportRows(bills);
         const head = [[
       'Bill No','Table','Status','Customer','Original Amt','Modified Amt','Payment Status','Printed At','Last Modified','Cancel Reason','Items'
     ]];
    const body = rows.map(r=>[
      r.BillNo,r.Table,r.Status,r.Customer,`₹${r.OriginalAmount}`,`₹${r.ModifiedAmount}`,r.Payment,r.PrintedAt,r.LastModified,r.CancelReason,r.Items
    ]);
    autoTable(doc, { head, body, startY: 20, styles: { fontSize: 8 }, headStyles: { fillColor: [33,150,243] } });
    doc.save(`printed-bills-${Date.now()}.pdf`);
  };

  const exportAsExcel = async (bills: PrintedBill[]) => {
    const rows = toExportRows(bills);
    console.log('🔍 Excel Export - Raw bills data:', bills);
    console.log('🔍 Excel Export - Processed rows:', rows);
    
    // Set column widths for better formatting
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const columnWidths = [
      { wch: 12 }, // BillNo
      { wch: 8 },  // Table
      { wch: 12 }, // Status
      { wch: 15 }, // Customer
      { wch: 15 }, // OriginalAmount
      { wch: 15 }, // ModifiedAmount
      { wch: 10 }, // Payment
      { wch: 20 }, // PrintedAt
      { wch: 20 }, // LastModified
      { wch: 30 }, // CancelReason
      { wch: 40 }, // Items
    ];
    worksheet['!cols'] = columnWidths;
    
    // Add some styling to the worksheet
    const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
    for (let R = range.s.r; R <= range.e.r; ++R) {
      for (let C = range.s.c; C <= range.e.c; ++C) {
        const cell_address = XLSX.utils.encode_cell({ r: R, c: C });
        if (!worksheet[cell_address]) continue;
        
        // Style header row
        if (R === 0) {
          worksheet[cell_address].s = {
            font: { bold: true, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "4472C4" } },
            alignment: { horizontal: "center" }
          };
        } else {
          // Style data rows
          worksheet[cell_address].s = {
            alignment: { horizontal: "left", vertical: "top" },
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
    
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Bills');
    XLSX.writeFile(workbook, `printed-bills-${Date.now()}.xlsx`);
  };

  const handleExport = async (filter: 'all'|'cancelled'|'edited'|'reprinted', format: 'pdf'|'excel') => {
    // Apply current filters to the export data
    let data = filterBillsForExport(filter);
    
    // Apply additional filters (table, order type, time range)
    if (selectedTable !== 'all') {
      data = data.filter(bill => bill.tableId === selectedTable);
    }
    if (selectedOrderType !== 'all') {
      data = data.filter(bill => bill.orderType === selectedOrderType);
    }
    if (startTime || endTime) {
      const today = new Date();
      const currentDate = today.toISOString().split('T')[0];
      
      data = data.filter(bill => {
        const billDate = new Date(bill.printTime);
        const billDateOnly = billDate.toISOString().split('T')[0];
        
        // Only filter bills from today (since we're using time, not date)
        if (billDateOnly !== currentDate) {
          return false;
        }
        
        const billTime = billDate.toTimeString().substring(0, 5);
        
        if (startTime && endTime) {
          return billTime >= startTime && billTime <= endTime;
        } else if (startTime) {
          return billTime >= startTime;
        } else if (endTime) {
          return billTime <= endTime;
        }
        
        return true;
      });
    }
    
    if (data.length === 0) {
      toast({ title: 'No data', description: 'Nothing to export for the selected filter.' });
      return;
    }
    
    // For cancelled bills without reasons, add a default reason
    const processedData = data.map(bill => {
      if (bill.status === 'cancelled' && (!bill.cancelReason || bill.cancelReason.trim() === '')) {
        return {
          ...bill,
          cancelReason: 'Cancelled before reason tracking was implemented'
        };
      }
      return bill;
    });
    
    if (format === 'pdf') {
      await exportAsPDF(processedData);
    } else {
      await exportAsExcel(processedData);
    }
    toast({ title: 'Exported', description: `Exported ${data.length} record(s).` });
  };



  const handleReprintBill = async (bill: PrintedBill) => {
    // Check if bill is cancelled
    if (bill.status === 'cancelled') {
      toast({
        title: "Cannot Reprint",
        description: "This bill has been cancelled and cannot be reprinted.",
        variant: "destructive"
      });
      return;
    }

    setIsReprinting(true);
    try {
      // Create KOT data for reprinting with proper KOTItem structure
      const itemsForKot: KOTItem[] = (bill.modifiedItems || bill.originalItems).map((it, idx) => ({
        id: idx + 1,
        name: it.name,
        price: it.price,
        quantity: it.quantity,
        veg: false,
        spicy: 0,
        image: '',
        addedAt: bill.printTime || new Date().toISOString(),
      }));

      const kotData: KOT = {
        kotNumber: bill.kotNumber,
        tableId: bill.tableId,
        items: itemsForKot,
        totalAmount: bill.modifiedAmount || bill.originalAmount,
        createdAt: bill.printTime,
        status: 'active',
        specialInstructions: '',
        updatedAt: new Date().toISOString(),
        versions: []
      };

      // Create customer data
      const customerData = bill.customerName ? {
        id: `customer_${Date.now()}`,
        name: bill.customerName,
        phone: bill.customerPhone || '',
        email: '',
        address: '',
        createdAt: new Date().toISOString(),
        lastVisit: new Date().toISOString(),
        totalOrders: 0,
        totalSpent: 0,
        isRegular: false
      } : null;

      // Print the bill
      const success = await PrintService.printBill(kotData, customerData, {
        includeGST: bill.includeGST,
        paymentMethod: bill.paymentMethod as any,
        discount: bill.discount || 0,
        discountType: bill.discountType || 'percentage',
        isReprint: true,
        modifications: bill.modifications
      });

             if (success) {
         // Record sales adjustment BEFORE updating the bill
         // This ensures we calculate the difference from the current state
         if (bill.modifications.length > 0 && bill.modifiedAmount !== undefined) {
           // Calculate the difference from the current state to the modified state
           // For incremental tracking, we need to find the previous adjustment for this bill
           const { salesManager } = await import("@/utils/salesStorage");
           
           // Get all adjustments for this bill to find the previous amount
           const billAdjustments = salesManager.getTodaySaleAdjustments()
             .filter(adj => adj.originalBillId === bill.kotNumber)
             .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
           
           // Determine the base amount for this adjustment
           let baseAmount: number;
           if (billAdjustments.length === 0) {
             // First modification: use original amount as base
             baseAmount = bill.originalAmount;
           } else {
             // Subsequent modification: use the previous new amount as base
             baseAmount = billAdjustments[0].newAmount;
           }
           
           const amountDifference = bill.modifiedAmount - baseAmount;
           
           // Debug logging
           console.log('🔍 Reprint Debug:', {
             billId: bill.kotNumber,
             originalAmount: bill.originalAmount,
             modifiedAmount: bill.modifiedAmount,
             baseAmount,
             amountDifference,
             hasModifications: bill.modifications.length > 0,
             modifications: bill.modifications,
             previousAdjustments: billAdjustments.length
           });
           
           // Record adjustment if there's any difference or if there are modifications
           // This ensures we track all modifications, even if the amount doesn't change
           if (amountDifference !== 0 || bill.modifications.length > 0) {
             console.log('✅ Recording adjustment:', {
               originalBillId: bill.kotNumber,
               originalAmount: baseAmount,
               newAmount: bill.modifiedAmount,
               difference: amountDifference
             });
             
             salesManager.addSaleAdjustment({
               originalBillId: bill.kotNumber,
               adjustmentType: 'bill_modification',
               originalAmount: baseAmount,
               newAmount: bill.modifiedAmount,
               difference: amountDifference,
               modifications: bill.modifications
             });

             // Clear backup dashboard stats so dashboard uses live data
             localStorage.removeItem('backup_dashboard_stats');
             
             // Dispatch event to update dashboard stats
             window.dispatchEvent(new CustomEvent('salesDataChanged'));
                       } else {
              console.log('❌ No adjustment recorded - no amount difference and no modifications');
            }
         } else {
           console.log('❌ No adjustment recorded - no modifications or modifiedAmount undefined');
         }

                   // Update print time and add reprint modification
          const updatedBill = {
            ...bill,
            printTime: new Date().toISOString(),
            modifications: [
              ...bill.modifications,
              {
                type: 'added' as const,
                itemName: 'Bill Reprinted',
                timestamp: new Date().toISOString()
              }
            ]
          };

         const updatedBills = printedBills.map(b => 
           b.id === bill.id ? updatedBill : b
         );
         savePrintedBills(updatedBills);

         toast({
           title: "Bill Reprinted Successfully!",
           description: `Bill ${bill.kotNumber} has been reprinted with ${bill.modifications.length > 0 ? 'modifications' : 'original items'}`,
         });
       } else {
         throw new Error("Print service failed");
       }
    } catch (error) {
      console.error('Error reprinting bill:', error);
      toast({
        title: "Print Error",
        description: "Failed to reprint bill. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsReprinting(false);
    }
  };

  const handleViewBill = (bill: PrintedBill) => {
    setBillToView(bill);
    setShowViewDialog(true);
  };

  const handleCancelBill = (bill: PrintedBill) => {
    setBillToCancel(bill);
    setShowCancelDialog(true);
    setCancelReason("");
    setRecipeWasMade(false);
  };

  const confirmCancelBill = async () => {
    if (!billToCancel) return;
    if (!cancelReason.trim()) {
      toast({
        title: "Reason required",
        description: "Please provide a reason for cancelling this bill.",
        variant: "destructive",
      });
      return;
    }

          try {
        // Update bill status to cancelled, add cancel reason, and mark as settled
        // Combine all updates into a single operation to avoid conflicts
        const updatedBills = printedBills.map(bill => 
          bill.id === billToCancel.id 
            ? { 
                ...bill, 
                status: 'cancelled' as const, 
                cancelReason: cancelReason.trim(),
                isSettled: true // Bills in printed bills management are settled
              }
            : bill
        );
        savePrintedBills(updatedBills);

        // Add local sales adjustment to immediately deduct from today's totals
        try {
          const currentAmount = billToCancel.modifiedAmount || billToCancel.originalAmount || 0;
          if (currentAmount > 0) {
            salesManager.addSaleAdjustment({
              originalBillId: billToCancel.kotNumber,
              adjustmentType: 'refund',
              originalAmount: currentAmount,
              newAmount: 0,
              difference: -currentAmount,
              cancelReason: cancelReason.trim(),
              modifications: [
                {
                  type: 'removed',
                  itemName: 'Bill Cancelled',
                  timestamp: new Date().toISOString()
                }
              ]
            });
            // Notify listeners (Dashboard/Sales Analytics) to refresh live stats
            window.dispatchEvent(new CustomEvent('salesDataChanged'));
          }
        } catch (e) {
          console.error('⚠️ Failed to add local sales adjustment on bill cancel:', e);
        }

        // Cancel bill and sync to Firebase
        const currentAmount = billToCancel.modifiedAmount || billToCancel.originalAmount;
        
        console.log('🔍 PrintedBillsManagement - Cancelling bill:', {
          originalBillId: billToCancel.kotNumber,
          originalAmount: currentAmount,
          cancelReason: cancelReason.trim()
        });
        
        try {
        
        await salesFirebaseSync.cancelBillAndSync(billToCancel.kotNumber, cancelReason.trim(), 'admin');
        console.log('✅ Bill cancelled and synced to Firebase');
      } catch (error) {
        console.error('❌ Failed to cancel bill and sync to Firebase:', error);
        // Fallback to local cancellation only
        const { salesManager } = await import("@/utils/salesStorage");
        salesManager.addSaleAdjustment({
          originalBillId: billToCancel.kotNumber,
          adjustmentType: 'refund',
          originalAmount: currentAmount,
          newAmount: 0,
          difference: -currentAmount,
          cancelReason: cancelReason.trim(),
          modifications: []
        });
      }

      // Dispatch events to update dashboard and sales analytics
      window.dispatchEvent(new CustomEvent('salesDataChanged'));
      window.dispatchEvent(new CustomEvent('salesChanged'));
      
      console.log('🔍 PrintedBillsManagement - After adding adjustment, all adjustments:', salesManager.getTodaySaleAdjustments());

      // Restore inventory if recipe was made
      if (recipeWasMade && billToCancel.originalItems && billToCancel.originalItems.length > 0) {
        console.log('🔍 PrintedBillsManagement - Recipe was made, restoring inventory...');
        try {
          // Convert bill items to order items format for inventory restoration
          const orderItems = billToCancel.originalItems.map((item, index) => {
            const originalName = item.name || '';
            // Extract variation and normalize base name for matching
            const variationMatch = originalName.match(/\((half|full)\)/i);
            const variation = variationMatch ? variationMatch[1].toLowerCase() : undefined;
            const baseName = originalName.replace(/\s*\((half|full)\)\s*$/i, '').trim().toLowerCase();

            // Resolve the original menu item by normalized name to get real menuItemId
            let resolved: any = null;
            try {
              for (const [categoryKey, items] of Object.entries(originalMenuItems as any)) {
                if (Array.isArray(items)) {
                  const found = (items as any[]).find(mi => mi?.name && mi.name.trim().toLowerCase() === baseName);
                  if (found) { resolved = found; break; }
                }
              }
            } catch {}

            return {
              id: resolved?.id ?? index + 1,
              name: originalName,
              quantity: item.quantity,
              price: item.price,
              category: resolved?.category ?? 'unknown',
              variation
            };
          });

          const restorationResult = restoreInventoryForCancelledOrder(orderItems, 'admin');
          
          if (restorationResult.success && restorationResult.restoredItems.length > 0) {
            console.log('✅ PrintedBillsManagement - Inventory restored successfully:', restorationResult.restoredItems);
            
            // Show success message for inventory restoration
            const restoredItems = restorationResult.restoredItems.map(item => 
              `${item.inventoryItem.name}: +${item.quantityRestored} ${item.inventoryItem.unit}`
            ).join(', ');
            
            toast({
              title: "Inventory Restored",
              description: `Restored inventory for cancelled order: ${restoredItems}`,
              variant: "default"
            });
          } else if (restorationResult.errors.length > 0) {
            console.warn('⚠️ PrintedBillsManagement - Inventory restoration had issues:', restorationResult.errors);
            toast({
              title: "Inventory Restoration Warning",
              description: `Some inventory items could not be restored: ${restorationResult.errors.join(', ')}`,
              variant: "destructive"
            });
          }
        } catch (error) {
          console.error('❌ PrintedBillsManagement - Error restoring inventory:', error);
          toast({
            title: "Inventory Restoration Error",
            description: "Failed to restore inventory. Please check inventory manually.",
            variant: "destructive"
          });
        }
      } else {
        console.log('🔍 PrintedBillsManagement - Recipe was not made or no items, skipping inventory restoration');
      }

      // Clear backup dashboard stats so dashboard uses live data
      localStorage.removeItem('backup_dashboard_stats');
      
      // Dispatch event to update dashboard stats
      window.dispatchEvent(new CustomEvent('salesDataChanged'));

      toast({
        title: "Bill Cancelled",
        description: `Bill ${billToCancel.kotNumber} cancelled. Reason: ${cancelReason.trim()}`,
      });

      setShowCancelDialog(false);
      setBillToCancel(null);
      setCancelReason("");
      
      // Force refresh the UI to show the cancelled status
      loadPrintedBills();
    } catch (error) {
      console.error('Error cancelling bill:', error);
      toast({
        title: "Error",
        description: "Failed to cancel bill. Please try again.",
        variant: "destructive"
      });
    }
  };

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    
    if (hours < 1) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ${minutes}m ago`;
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
  };

  const getTimeUntilExpiry = (printTime: string) => {
    const printDate = new Date(printTime);
    const expiryDate = new Date(printDate.getTime() + 30 * 60 * 60 * 1000);
    const now = new Date();
    const diff = expiryDate.getTime() - now.getTime();
    
    if (diff <= 0) return 'Expired';
    
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    
    return `${hours}h ${minutes}m remaining`;
  };

  const checkDataConsistency = (bills: PrintedBill[]) => {
    const inconsistentBills = bills.filter((bill: any) => 
      bill.cancelReason && bill.status !== 'cancelled'
    );
    if (inconsistentBills.length > 0) {
      console.warn('⚠️ Found bills with cancel reason but wrong status:', inconsistentBills);
      toast({
        title: "Inconsistent Bills Found",
        description: `${inconsistentBills.length} bills have cancel reasons but wrong status`,
        variant: "destructive"
      });
    }
  };

  // Debug function to check data consistency
  const debugDataConsistency = () => {
    try {
      console.log('🔍 === DATA CONSISTENCY DEBUG ===');
      
      const storedBills = localStorage.getItem('printedBillsData');
      const storedRequests = localStorage.getItem('cancellationRequests');
      
      if (storedBills) {
        const bills = JSON.parse(storedBills);
        console.log('📄 Printed Bills:', bills.map(b => ({
          kotNumber: b.kotNumber,
          tableId: b.tableId,
          amount: b.originalAmount,
          status: b.status
        })));
      }
      
      if (storedRequests) {
        const requests = JSON.parse(storedRequests);
        console.log('📋 Cancellation Requests:', requests.map(r => ({
          kotNumber: r.kotNumber,
          tableId: r.tableId,
          amount: r.originalAmount,
          reason: r.requestReason
        })));
      }
      
      // Check for mismatches
      if (storedBills && storedRequests) {
        const bills = JSON.parse(storedBills);
        const requests = JSON.parse(storedRequests);
        
        requests.forEach(request => {
          const matchingBill = bills.find(bill => bill.kotNumber === request.kotNumber);
          if (!matchingBill) {
            console.warn('⚠️ Request without matching bill:', request.kotNumber);
          } else {
            console.log('✅ Request matches bill:', request.kotNumber);
          }
        });
      }
      
      console.log('🔍 === END DEBUG ===');
    } catch (error) {
      console.error('Error in debug function:', error);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigate("/admin/dashboard")}
                className="shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <Logo className="h-8" />
              <div>
                <h1 className="text-xl font-bold text-gray-900">Printed Bills Management</h1>
              </div>
            </div>
            {/* Header action buttons removed per request */}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-4 space-y-6">
        {/* Filter Controls */}
        <Card className="shadow-lg border-0 bg-gradient-to-br from-white to-gray-50">
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="Search by KOT number, table, or customer..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              
              {/* Filters: arranged into two columns for better alignment */}
              <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={selectedTable}
                  onChange={(e) => setSelectedTable(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-md w-full"
                >
                  <option value="all">All Tables</option>
                  {availableTables.map(table => (
                    <option key={table} value={table}>Table {table}</option>
                  ))}
                </select>
                
                <select
                  value={selectedOrderType}
                  onChange={(e) => setSelectedOrderType(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-md w-full"
                >
                  <option value="all">All Types</option>
                  <option value="dine-in">Dine-in</option>
                  <option value="delivery">Delivery</option>
                  <option value="takeaway">Take Away</option>
                </select>
                
                <select
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-md w-full"
                >
                  <option value="">Start Time</option>
                  {Array.from({ length: 24 }, (_, i) => {
                    const hour = i.toString().padStart(2, '0');
                    return (
                      <option key={hour} value={hour}>
                        {hour}:00
                      </option>
                    );
                  })}
                </select>
                
                <select
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-md w-full"
                >
                  <option value="">End Time</option>
                  {Array.from({ length: 24 }, (_, i) => {
                    const hour = i.toString().padStart(2, '0');
                    return (
                      <option key={hour} value={hour}>
                        {hour}:00
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Cancellation Requests Section */}
        {cancellationRequests.length > 0 && (
          <Card className="shadow-lg border-0 bg-gradient-to-br from-red-50 to-red-100">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-red-800">
                <AlertTriangle className="h-5 w-5 text-red-600" />
                Pending Cancellation Requests ({cancellationRequests.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {cancellationRequests
                  .filter(request => {
                    // Only show requests for bills that haven't been cancelled yet
                    const existingBill = printedBills.find(bill => bill.kotNumber === request.kotNumber);
                    const shouldShow = !existingBill || existingBill.status !== 'cancelled';
                    
                    if (!shouldShow) {
                      console.log('🚫 Hiding cancellation request:', {
                        kotNumber: request.kotNumber,
                        reason: existingBill ? 'Bill already cancelled' : 'No matching bill found'
                      });
                    }
                    
                    return shouldShow;
                  })
                  .map((request) => (
                  <div key={request.id} className="bg-white p-4 rounded-lg border border-red-200 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <Badge variant="outline" className="font-mono bg-red-50 text-red-700 border-red-300">
                            {request.kotNumber}
                          </Badge>
                          <Badge className="bg-red-100 text-red-800">
                            Table {request.tableId}
                          </Badge>
                          <Badge variant="outline" className="bg-orange-50 text-orange-700 border-orange-300">
                            ₹{request.originalAmount.toLocaleString()}
                          </Badge>
                        </div>
                        
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm mb-3">
                          <div>
                            <p className="text-gray-600">Customer</p>
                            <p className="font-medium">{request.customerName || 'Walk-in'}</p>
                          </div>
                          <div>
                            <p className="text-gray-600">Order Type</p>
                            <p className="font-medium capitalize">{request.orderType}</p>
                          </div>
                          <div>
                            <p className="text-gray-600">Request Time</p>
                            <p className="font-medium">{new Date(request.requestTime).toLocaleString()}</p>
                          </div>
                          <div>
                            <p className="text-gray-600">Items</p>
                            <p className="font-medium">{request.originalItems.length} items</p>
                          </div>
                        </div>
                        
                        <div className="bg-red-50 p-3 rounded border border-red-200">
                          <p className="text-sm font-medium text-red-800 mb-1">Cancellation Reason:</p>
                          <p className="text-sm text-red-700">{request.requestReason}</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2 ml-4">
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() => handleApproveCancellationRequest(request)}
                          className="bg-red-600 hover:bg-red-700 text-white"
                        >
                          <CheckCircle className="h-4 w-4 mr-1" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleCloseCancellationRequest(request)}
                          className="border-gray-300 text-gray-600 hover:bg-gray-50 hover:text-gray-800"
                          title="Close cancellation request (will remove from pending list)"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              
              {/* Instructions */}
              <div className="mt-3 text-xs text-gray-600 text-center">
                💡 <strong>Approve</strong> button processes the cancellation • <strong>✕</strong> button closes the request
              </div>
            </CardContent>
          </Card>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Bills</p>
                  <p className="text-2xl font-bold text-gray-900">{getFilteredBills().length}</p>
                </div>
                <FileText className="h-8 w-8 text-blue-600" />
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Cancelled Bills</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {getFilteredBills().filter(bill => bill.status === 'cancelled').length}
                  </p>
                </div>
                <XCircle className="h-8 w-8 text-red-600" />
              </div>
            </CardContent>
          </Card>
          
                     <Card>
             <CardContent className="p-4">
               <div className="flex items-center justify-between">
                 <div>
                   <p className="text-sm font-medium text-gray-600">Total Revenue</p>
                   <p className="text-2xl font-bold text-gray-900">
                     ₹{getFilteredBills().reduce((sum, bill) => {
                       if (bill.status === 'cancelled') {
                         return sum; // Don't add cancelled bills to revenue
                       }
                       return sum + (bill.modifiedAmount || bill.originalAmount);
                     }, 0).toLocaleString()}
                   </p>
                 </div>
                 <DollarSign className="h-8 w-8 text-green-600" />
               </div>
             </CardContent>
           </Card>
           
           <Card>
             <CardContent className="p-4">
               <div className="flex items-center justify-between">
                 <div>
                   <p className="text-sm font-medium text-gray-600">Reprinted Bills</p>
                   <p className="text-2xl font-bold text-gray-900">
                     {getFilteredBills().filter(bill => 
                       bill.modifications && bill.modifications.some(mod => 
                         mod.itemName === 'Bill Reprinted' || 
                         mod.type === 'added' || 
                         mod.type === 'removed' || 
                         mod.type === 'quantity_changed'
                       )
                     ).length}
                   </p>
                 </div>
                 <Printer className="h-8 w-8 text-orange-600" />
               </div>
             </CardContent>
           </Card>
        </div>

        {/* Bills List */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Printed Bills ({getFilteredBills().length})
            </CardTitle>
                         {/* Active Filters Summary */}
             {(selectedTable !== 'all' || selectedOrderType !== 'all' || startTime || endTime || showOnlyCancelled) && (
               <div className="flex flex-wrap gap-2 mt-2">
                 {showOnlyCancelled && (
                   <Badge variant="destructive" className="text-xs">
                     Cancelled Bills Only
                   </Badge>
                 )}
                 {selectedTable !== 'all' && (
                   <Badge variant="secondary" className="text-xs">
                     Table: {selectedTable}
                   </Badge>
                 )}
                 {selectedOrderType !== 'all' && (
                   <Badge variant="secondary" className="text-xs">
                     Type: {selectedOrderType}
                   </Badge>
                 )}
                 {startTime && (
                   <Badge variant="secondary" className="text-xs">
                     From: {startTime}
                   </Badge>
                 )}
                 {endTime && (
                   <Badge variant="secondary" className="text-xs">
                     To: {endTime}
                   </Badge>
                 )}
               </div>
             )}
          </CardHeader>
          <CardContent>
            {getFilteredBills().length === 0 ? (
              <div className="text-center py-12">
                <FileText className="h-12 w-12 mx-auto text-gray-400 mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No Bills Found</h3>
                <p className="text-gray-600">
                  {printedBills.length === 0 
                    ? "Printed bills will appear here and will be automatically deleted after 24 hours."
                    : "No bills match the selected filters. Try adjusting your filter criteria."
                  }
                </p>
              </div>
            ) : (
              <ScrollArea className="h-[600px]">
                <div className="space-y-4">
                  {getFilteredBills().map((bill) => (
                    <Card key={bill.id} className={`hover:shadow-md transition-shadow ${bill.status === 'cancelled' ? 'bg-red-50 border-red-200' : ''}`}>
                      <CardContent className="p-4">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-3 mb-2">
                              <Badge variant="outline" className="font-mono">
                                #{bill.invoiceId || bill.kotNumber}
                              </Badge>
                              {/* Order Type Tag with different colors */}
                              {bill.orderType && (
                                <Badge 
                                  className={`text-white font-semibold ${
                                    bill.orderType === 'delivery' 
                                      ? 'bg-blue-600 hover:bg-blue-700' 
                                      : bill.orderType === 'dine-in' 
                                      ? 'bg-green-600 hover:bg-green-700' 
                                      : 'bg-orange-600 hover:bg-orange-700'
                                  }`}
                                >
                                  {bill.orderType === 'dine-in' ? 'DINE IN' : bill.orderType.toUpperCase()}
                                </Badge>
                              )}
                              <Badge variant="outline">
                                Table {bill.tableId}
                              </Badge>
                              {bill.status === 'cancelled' && (
                                <Badge className="bg-red-100 text-red-800">
                                  Cancelled
                                  {bill.cancelReason && bill.cancelReason.trim() ? 
                                    ` • ${bill.cancelReason.trim()}` : 
                                    ' • No reason provided'
                                  }
                                </Badge>
                              )}
                              {bill.modifications.length > 0 && bill.status !== 'cancelled' && (
                                <Badge className="bg-orange-100 text-orange-800">
                                  Modified ({bill.modifications.length} changes)
                                </Badge>
                              )}
                                                             {/* Payment Status Badge - Only show when settled */}
                               {bill.isSettled && (
                                 <Badge className="bg-green-100 text-green-800 text-xs">
                                   {bill.paymentMethod.toUpperCase()}
                                 </Badge>
                               )}
                            </div>
                            
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                              <div>
                                <p className="text-gray-600">Customer</p>
                                <p className="font-medium">{bill.customerName || 'Walk-in'}</p>
                              </div>
                                                             <div>
                                 <p className="text-gray-600">Original Amount</p>
                                 <p className="font-medium">₹{Math.round(bill.originalAmount)}</p>
                               </div>
                               {bill.modifiedAmount && bill.modifiedAmount !== bill.originalAmount && (
                                 <div>
                                   <p className="text-gray-600">Modified Amount</p>
                                   <p className="font-medium text-orange-600">₹{Math.round(bill.modifiedAmount)}</p>
                                 </div>
                               )}
                              <div>
                                <p className="text-gray-600">Items</p>
                                <p className="font-medium">{(bill.modifiedItems || bill.originalItems).length}</p>
                              </div>
                            </div>
                            
                            <div className="flex flex-wrap items-center gap-4 mt-2 text-xs text-gray-500">
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                Printed: {formatTime(bill.printTime)}
                              </span>
                              {bill.lastModified && (
                                <span className="flex items-center gap-1">
                                  <Edit className="h-3 w-3" />
                                  Modified: {formatTime(bill.lastModified)}
                                </span>
                              )}
                              <span className="flex items-center gap-1">
                                <AlertTriangle className="h-3 w-3" />
                                {getTimeUntilExpiry(bill.printTime)}
                              </span>
                            </div>
                          </div>
                          
                                                     <div className="flex flex-wrap items-center gap-2 sm:ml-4 mt-2 sm:mt-0">
                             <Button
                               size="sm"
                               variant="outline"
                               onClick={() => handleViewBill(bill)}
                               className="flex items-center gap-2"
                             >
                               <FileText className="h-4 w-4" />
                               View
                             </Button>
                             {bill.status !== 'cancelled' ? (
                               <>
                                 <Button
                                   size="sm"
                                   onClick={() => handleReprintBill(bill)}
                                   disabled={isReprinting}
                                   className="flex items-center gap-2"
                                 >
                                   <Printer className="h-4 w-4" />
                                   Reprint
                                 </Button>
                                 <Button
                                   size="sm"
                                   variant="outline"
                                   onClick={() => handleCancelBill(bill)}
                                   className="flex items-center gap-2 text-red-600 hover:text-red-700"
                                 >
                                   <XCircle className="h-4 w-4" />
                                   Cancel Bill
                                 </Button>
                               </>
                             ) : (
                               <Badge className="bg-red-100 text-red-800">
                                 Bill Cancelled
                               </Badge>
                             )}
                           </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>
      </div>



                     {/* View Bill Details Dialog */}
        <Dialog open={showViewDialog} onOpenChange={setShowViewDialog}>
          <DialogContent className="max-w-[95vw] md:max-w-2xl max-h-[90vh] overflow-y-auto">
           <DialogHeader>
             <DialogTitle className="flex items-center gap-2">
               <FileText className="h-5 w-5 text-blue-600" />
               Bill Details - #{billToView?.kotNumber}
             </DialogTitle>
             <DialogDescription>
               Complete order details and information for this bill
             </DialogDescription>
           </DialogHeader>
           
                       {billToView && (
              <div className="space-y-6 px-1">
                               {/* Basic Information */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                 <div className="space-y-2">
                   <Label className="text-sm font-medium text-gray-700">Order Date & Time</Label>
                   <p className="text-sm text-gray-900">
                     {new Date(billToView.printTime).toLocaleDateString('en-IN', {
                       year: 'numeric',
                       month: 'long',
                       day: 'numeric'
                     })}
                   </p>
                   <p className="text-sm text-gray-600">
                     {new Date(billToView.printTime).toLocaleTimeString('en-IN', {
                       hour: '2-digit',
                       minute: '2-digit',
                       hour12: true
                     })}
                   </p>
                 </div>
                 
                 <div className="space-y-2">
                   <Label className="text-sm font-medium text-gray-700">Table Number</Label>
                   <p className="text-sm text-gray-900">Table {billToView.tableId}</p>
                 </div>
                 
                 <div className="space-y-2">
                   <Label className="text-sm font-medium text-gray-700">Order Type</Label>
                   <Badge className={`text-white ${
                     billToView.orderType === 'delivery' 
                       ? 'bg-blue-600' 
                       : billToView.orderType === 'dine-in' 
                       ? 'bg-green-600' 
                       : 'bg-orange-600'
                   }`}>
                     {billToView.orderType === 'dine-in' ? 'DINE IN' : (billToView.orderType || 'DINE IN').toUpperCase()}
                   </Badge>
                 </div>
                 
                 <div className="space-y-2">
                   <Label className="text-sm font-medium text-gray-700">Customer</Label>
                   <p className="text-sm text-gray-900">{billToView.customerName || 'Walk-in Customer'}</p>
                   {billToView.customerPhone && (
                     <p className="text-xs text-gray-600">{billToView.customerPhone}</p>
                   )}
                 </div>
               </div>
               
               {/* Order Items */}
               <div className="space-y-3">
                 <Label className="text-sm font-medium text-gray-700">Order Items</Label>
                 <div className="border rounded-lg divide-y">
                   {(billToView.modifiedItems || billToView.originalItems).map((item, index) => (
                     <div key={index} className="flex items-center justify-between p-3">
                       <div className="flex-1">
                         <p className="font-medium text-gray-900">{item.name}</p>
                         <p className="text-sm text-gray-600">Quantity: {item.quantity}</p>
                       </div>
                       <div className="text-right">
                         <p className="font-medium text-gray-900">₹{item.price}</p>
                         <p className="text-sm text-gray-600">Total: ₹{item.total}</p>
                       </div>
                     </div>
                   ))}
                 </div>
               </div>
               
               {/* Financial Summary */}
               <div className="bg-gray-50 p-4 rounded-lg space-y-2">
                 <div className="flex justify-between items-center">
                   <span className="text-sm font-medium text-gray-700">Original Amount:</span>
                   <span className="text-sm text-gray-900">₹{Math.round(billToView.originalAmount)}</span>
                 </div>
                 
                 {billToView.modifiedAmount && billToView.modifiedAmount !== billToView.originalAmount && (
                   <div className="flex justify-between items-center">
                     <span className="text-sm font-medium text-gray-700">Modified Amount:</span>
                     <span className="text-sm text-orange-600 font-medium">₹{Math.round(billToView.modifiedAmount)}</span>
                   </div>
                 )}
                 
                 {billToView.discount && billToView.discount > 0 && (
                   <div className="flex justify-between items-center">
                     <span className="text-sm font-medium text-gray-700">Discount:</span>
                     <span className="text-sm text-green-600">
                       {billToView.discountType === 'percentage' ? `${billToView.discount}%` : `₹${billToView.discount}`}
                     </span>
                   </div>
                 )}
                 
                 <div className="border-t pt-2">
                   <div className="flex justify-between items-center">
                     <span className="font-medium text-gray-900">Final Amount:</span>
                     <span className="font-bold text-lg text-gray-900">
                       ₹{Math.round(billToView.modifiedAmount || billToView.originalAmount)}
                     </span>
                   </div>
                 </div>
               </div>
               
                                                {/* Additional Information */}
                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-gray-700">Bill Status</Label>
                    <Badge className={billToView.status === 'cancelled' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}>
                      {billToView.status === 'cancelled' ? 'Cancelled' : 'Active'}
                    </Badge>
                  </div>
                
                {/* Cancellation Details */}
                {billToView.status === 'cancelled' && billToView.cancelReason && (
                  <div className="bg-red-50 p-4 rounded-lg border border-red-200">
                    <Label className="text-sm font-medium text-red-700">Cancellation Reason</Label>
                    <p className="text-sm text-red-800 mt-1">{billToView.cancelReason}</p>
                  </div>
                )}
                
                {/* Modifications History */}
                {billToView.modifications && billToView.modifications.length > 0 && (
                  <div className="space-y-3">
                    <Label className="text-sm font-medium text-gray-700">Modifications History</Label>
                    <div className="space-y-2">
                      {billToView.modifications.map((mod, index) => (
                        <div key={index} className="flex items-center gap-2 text-sm">
                          <span className={`w-2 h-2 rounded-full ${
                            mod.type === 'added' ? 'bg-green-500' : 
                            mod.type === 'removed' ? 'bg-red-500' : 'bg-orange-500'
                          }`}></span>
                          <span className="text-gray-600">{mod.itemName}</span>
                          <span className="text-gray-400">•</span>
                          <span className="text-gray-500">
                            {new Date(mod.timestamp).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: true
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            
            <DialogFooter>
              <Button onClick={() => setShowViewDialog(false)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

       {/* Cancel Bill Confirmation Dialog */}
       <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
         <DialogContent>
           <DialogHeader>
             <DialogTitle>Cancel Bill</DialogTitle>
             <DialogDescription>
               Are you sure you want to cancel bill #{billToCancel?.kotNumber}? This will remove the bill amount from sales and prevent any further actions on this bill.
             </DialogDescription>
           </DialogHeader>
           <div className="space-y-4">
             <div className="space-y-2">
               <Label htmlFor="cancel-reason">Reason for Cancellation</Label>
               <Textarea
                 id="cancel-reason"
                 placeholder="Enter the reason (required)"
                 value={cancelReason}
                 onChange={(e) => setCancelReason(e.target.value)}
               />
               <p className="text-xs text-gray-500">Reason is mandatory and will be stored in Sales Analytics.</p>
             </div>
             
             <div className="space-y-2">
               <Label htmlFor="recipe-made">Was the recipe already made?</Label>
               <div className="flex items-center space-x-2">
                 <Switch
                   id="recipe-made"
                   checked={recipeWasMade}
                   onCheckedChange={setRecipeWasMade}
                 />
                 <Label htmlFor="recipe-made" className="text-sm">
                   {recipeWasMade ? "Yes, recipe was made" : "No, recipe was not made"}
                 </Label>
               </div>
               <p className="text-xs text-gray-500">
                 {recipeWasMade 
                   ? "Inventory will be restored for the cancelled order." 
                   : "No inventory restoration will be performed."
                 }
               </p>
             </div>
           </div>
           <DialogFooter>
             <Button
               variant="outline"
               onClick={() => setShowCancelDialog(false)}
             >
               No, Keep Bill
             </Button>
             <Button
               variant="destructive"
               onClick={confirmCancelBill}
               disabled={!cancelReason.trim()}
             >
               Yes, Cancel Bill
             </Button>
           </DialogFooter>
         </DialogContent>
       </Dialog>

      {/* Export Dialog */}
      <Dialog open={showExportDialog} onOpenChange={setShowExportDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Export Printed Bills</DialogTitle>
            <DialogDescription>
              Choose what to export and in which format.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Data to include</Label>
              <div className="grid grid-cols-2 gap-2">
                <Button variant={exportFilter==='all'? 'default':'outline'} onClick={()=>setExportFilter('all')}>All</Button>
                <Button variant={exportFilter==='cancelled'? 'default':'outline'} onClick={()=>setExportFilter('cancelled')}>Cancelled</Button>
                <Button variant={exportFilter==='edited'? 'default':'outline'} onClick={()=>setExportFilter('edited')}>Edited</Button>
                <Button variant={exportFilter==='reprinted'? 'default':'outline'} onClick={()=>setExportFilter('reprinted')}>Reprinted</Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Format</Label>
              <div className="flex gap-2">
                <Button variant={exportFormat==='pdf'? 'default':'outline'} onClick={()=>setExportFormat('pdf')}>PDF</Button>
                <Button variant={exportFormat==='excel'? 'default':'outline'} onClick={()=>setExportFormat('excel')}>Excel</Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={()=>setShowExportDialog(false)}>Cancel</Button>
            <Button onClick={async()=>{ await handleExport(exportFilter, exportFormat); setShowExportDialog(false); }}>Export</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancellation Request Approval Dialog */}
      <Dialog open={showCancellationRequestDialog} onOpenChange={setShowCancellationRequestDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve Cancellation Request</DialogTitle>
            <DialogDescription>
              Are you sure you want to approve the cancellation request for bill #{selectedCancellationRequest?.kotNumber}? This will create a new printed bill entry and remove the amount from sales.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label className="text-sm font-medium text-gray-700">Bill Details</Label>
            <div className="grid grid-cols-2 gap-2">
              <p className="text-sm text-gray-900">KOT Number:</p>
              <p className="text-sm text-gray-900">{selectedCancellationRequest?.kotNumber}</p>
              <p className="text-sm text-gray-900">Table:</p>
              <p className="text-sm text-gray-900">{selectedCancellationRequest?.tableId}</p>
              <p className="text-sm text-gray-900">Customer:</p>
              <p className="text-sm text-gray-900">{selectedCancellationRequest?.customerName || 'Walk-in'}</p>
              <p className="text-sm text-gray-900">Original Amount:</p>
              <p className="text-sm text-gray-900">₹{Math.round(selectedCancellationRequest?.originalAmount)}</p>
              <p className="text-sm text-gray-900">Cancellation Reason:</p>
              <p className="text-sm text-gray-900">{selectedCancellationRequest?.requestReason}</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCancellationRequestDialog(false)}>
              Cancel
            </Button>
            <Button variant="default" onClick={confirmCancellationRequest}>
              Approve Cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Close Cancellation Request Dialog */}
      <Dialog open={showCloseCancellationDialog} onOpenChange={setShowCloseCancellationDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close Cancellation Request</DialogTitle>
            <DialogDescription>
              Are you sure you want to close the cancellation request for bill #{cancellationRequestToClose?.kotNumber}? This will remove the request from the pending list.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label className="text-sm font-medium text-gray-700">Request Details</Label>
            <div className="grid grid-cols-2 gap-2">
              <p className="text-sm text-gray-900">KOT Number:</p>
              <p className="text-sm text-gray-900">{cancellationRequestToClose?.kotNumber}</p>
              <p className="text-sm text-gray-900">Table:</p>
              <p className="text-sm text-gray-900">{cancellationRequestToClose?.tableId}</p>
              <p className="text-sm text-gray-900">Customer:</p>
              <p className="text-sm text-gray-900">{cancellationRequestToClose?.customerName || 'Walk-in'}</p>
              <p className="text-sm text-gray-900">Original Amount:</p>
              <p className="text-sm text-gray-900">₹{Math.round(cancellationRequestToClose?.originalAmount)}</p>
              <p className="text-sm text-gray-900">Cancellation Reason:</p>
              <p className="text-sm text-gray-900">{cancellationRequestToClose?.requestReason}</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCloseCancellationDialog(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmCloseCancellationRequest}>
              Close Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PrintedBillsManagement;
