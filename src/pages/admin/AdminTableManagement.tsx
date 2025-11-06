import { useState, useEffect, useCallback, useRef } from "react";
import { Capacitor } from '@capacitor/core';
import { useIsMobile } from '@/hooks/use-mobile';
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ArrowLeft,
  Users,
  Clock,
  Plus,
  CheckCircle,
  AlertCircle,
  Coffee,
  Utensils,
  Trash2,
  MoreVertical,
  Move,
  ArrowRightLeft,
  Merge,
  Replace,
  Shield,
  LogOut,
  Truck
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { useNavigate } from "react-router-dom";
import { Logo } from "@/components/ui/logo";
import { kotStorage } from "@/utils/kotStorage";
import { useToast } from "@/hooks/use-toast";
import PrintService from "@/services/printService";
import { staffModeManager } from "@/utils/staffModeManager";
import { customerOrderManager, CustomerOrder, CustomerOrderStatus } from "@/utils/customerOrdersStorage";

const AdminTableManagement = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  const isNative = Capacitor.isNativePlatform();

  // Load tables from localStorage or use default
  const loadTables = () => {
    try {
      const stored = localStorage.getItem('restaurant_tables');
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (error) {
      console.error('Error loading tables:', error);
    }
    // Default tables
    return [
      { id: "1", capacity: 4, status: "available", orderNumber: null },
      { id: "2", capacity: 2, status: "available", orderNumber: null },
      { id: "3", capacity: 6, status: "available", orderNumber: null },
      { id: "4", capacity: 4, status: "available", orderNumber: null },
      { id: "5", capacity: 2, status: "available", orderNumber: null },
      { id: "6", capacity: 4, status: "available", orderNumber: null },
      { id: "7", capacity: 8, status: "available", orderNumber: null },
      { id: "8", capacity: 4, status: "available", orderNumber: null },
    ];
  };

  const [tables, setTables] = useState(loadTables);
  const [isAddTableDialogOpen, setIsAddTableDialogOpen] = useState(false);
  const [newTableCapacity, setNewTableCapacity] = useState("4");
  const [newTableNumber, setNewTableNumber] = useState("");
  const [isDeliveryTable, setIsDeliveryTable] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [tableToDelete, setTableToDelete] = useState<any>(null);
  const [currentInput, setCurrentInput] = useState("");
  
  // OTP verification is now handled in AdminOrderTaking page
  
  // Drag and Drop state
  const [isDragModeEnabled, setIsDragModeEnabled] = useState(false);
  const [draggedTable, setDraggedTable] = useState<any>(null);
  const [dragOverTable, setDragOverTable] = useState<any>(null);
  const [showTransferDialog, setShowTransferDialog] = useState(false);
  const [transferSource, setTransferSource] = useState<any>(null);
  const [transferDestination, setTransferDestination] = useState<any>(null);
  const [transferType, setTransferType] = useState<'simple' | 'active-to-active'>('simple');
  const [selectedTransferOption, setSelectedTransferOption] = useState<number>(0);
  const [deliveryOrders, setDeliveryOrders] = useState<CustomerOrder[]>([]);
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string | null>(null);

  // Global Escape key handler for back navigation
  useEscapeKey("/admin/dashboard", !isAddTableDialogOpen && !currentInput);

  // Save tables to localStorage
  const saveTables = (updatedTables: any[]) => {
    try {
      localStorage.setItem('restaurant_tables', JSON.stringify(updatedTables));
      setTables(updatedTables);
    } catch (error) {
      console.error('Error saving tables:', error);
    }
  };

  // Get order type for a table
  const getTableOrderType = (tableId: string) => {
    const activeKOT = kotStorage.getActiveKOTForTable(tableId);
    return activeKOT?.orderType || null;
  };

  // Get order type badge color and text
  const getOrderTypeBadge = (orderType: string | null) => {
    if (!orderType) return null;
    
    switch (orderType) {
      case 'delivery':
        return {
          text: 'DELIVERY',
          className: 'bg-blue-500 text-white text-xs px-2 py-1 rounded-full font-bold shadow-md'
        };
      case 'dine-in':
        return {
          text: 'DINE IN',
          className: 'bg-green-500 text-white text-xs px-2 py-1 rounded-full font-bold shadow-md'
        };
      case 'takeaway':
        return {
          text: 'TAKE AWAY',
          className: 'bg-orange-500 text-white text-xs px-2 py-1 rounded-full font-bold shadow-md'
        };
      default:
        return null;
    }
  };

  // Handle keyboard shortcuts
  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    // Don't handle shortcuts if dialog is open or user is typing in an input
    if (isAddTableDialogOpen || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
      return;
    }

    // Ctrl + D to toggle drag mode
    if (event.ctrlKey && event.key === 'd') {
      event.preventDefault();
      console.log('🎯 Ctrl+D pressed - toggling drag mode');
      setIsDragModeEnabled(prev => !prev);
      toast({
        title: "Drag Mode Toggled",
        description: `Drag mode is now ${!isDragModeEnabled ? 'ON' : 'OFF'}`,
        variant: "default",
      });
      return;
    }

    // Alt + N to open add table dialog (avoiding Ctrl+N browser conflict)
    if (event.altKey && event.key === 'n') {
      event.preventDefault();
      setIsAddTableDialogOpen(true);
      return;
    }

    // Escape key to clear input (back navigation handled by useEscapeKey hook)
    if (event.key === 'Escape') {
      if (currentInput) {
        setCurrentInput("");
      }
      return;
    }

    // Number keys for table navigation
    if (event.key >= '0' && event.key <= '9') {
      setCurrentInput(prev => prev + event.key);
      return;
    }

    // 'd' key to prefix delivery table navigation (e.g., d1 + Enter)
    if (!event.ctrlKey && (event.key === 'd' || event.key === 'D')) {
      setCurrentInput(prev => prev + 'd');
      return;
    }

    // Enter key to navigate to table
    if (event.key === 'Enter') {
      if (currentInput) {
        const raw = currentInput.toLowerCase();
        let tableId: string | null = null;

        if (/^\d+$/.test(raw)) {
          tableId = raw; // numeric tables
        } else if (/^d\d+$/.test(raw)) {
          tableId = 'D' + raw.slice(1); // delivery tables with uppercase D
        }

        if (!tableId) {
          toast({
            title: "Invalid Table Shortcut",
            description: `Use number or 'd' + number (e.g., d1)`,
            variant: "destructive",
          });
          setCurrentInput("");
          return;
        }

        const table = tables.find(t => t.id === tableId);
        if (table) {
          handleTableClick(table);
        } else {
          toast({
            title: "Table Not Found",
            description: `Table ${tableId} does not exist`,
            variant: "destructive",
          });
        }
        setCurrentInput("");
      }
      return;
    }

    // Delete/Del key to delete table
    if ((event.key === 'Delete' || event.key === 'Del') && currentInput) {
      const raw = currentInput.toLowerCase();
      const tableId = /^d\d+$/.test(raw) ? ('D' + raw.slice(1)) : raw;
      const table = tables.find(t => t.id === tableId);
      if (table) {
        if (table.status === "available") {
          // Direct deletion without confirmation
          const updatedTables = tables.filter(t => t.id !== tableId);
          saveTables(updatedTables);
          toast({
            title: "Table Deleted",
            description: `Table ${tableId} has been deleted successfully`,
          });
        } else {
          toast({
            title: "Cannot Delete Table",
            description: `Table ${tableId} is currently ${table.status} and cannot be deleted`,
            variant: "destructive",
          });
        }
      } else {
        toast({
          title: "Table Not Found",
          description: `Table ${tableId} does not exist`,
          variant: "destructive",
        });
      }
      setCurrentInput("");
      return;
    }

    // Backspace to remove last digit
    if (event.key === 'Backspace') {
      setCurrentInput(prev => prev.slice(0, -1));
      return;
    }
  }, [currentInput, tables, toast, navigate, isAddTableDialogOpen]);

  // Add keyboard event listeners
  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown]);

  // Load and refresh Delivery Orders for sidebar
  useEffect(() => {
    const loadDeliveryOrders = () => {
      try {
        const orders = customerOrderManager.getOrdersByType('delivery');
        // Show most recent first
        const sorted = orders.sort((a, b) => {
          const at = a.timestamps?.orderPlaced ? new Date(a.timestamps.orderPlaced).getTime() : 0;
          const bt = b.timestamps?.orderPlaced ? new Date(b.timestamps.orderPlaced).getTime() : 0;
          return bt - at;
        });
        setDeliveryOrders(sorted);
      } catch (e) {
        console.error('Failed to load delivery orders:', e);
      }
    };

    // Initial load and periodic refresh
    loadDeliveryOrders();
    const interval = setInterval(loadDeliveryOrders, 15000);
    return () => clearInterval(interval);
  }, []);

  const getDeliveryStatusBadge = (status: CustomerOrderStatus) => {
    switch (status) {
      case 'ready':
        return { label: 'READY FOR PICKUP', className: 'bg-orange-500 text-white' };
      case 'picked-up':
        return { label: 'IN TRANSIT', className: 'bg-teal-600 text-white' };
      case 'preparing':
      case 'accepted':
        return { label: 'PREPARING', className: 'bg-yellow-500 text-white' };
      case 'new':
        return { label: 'NEW', className: 'bg-blue-600 text-white' };
      case 'delivered':
        return { label: 'DELIVERED', className: 'bg-green-600 text-white' };
      case 'cancelled':
        return { label: 'CANCELLED', className: 'bg-red-600 text-white' };
      default:
        // Ensure TypeScript doesn't infer 'never' here; coerce to string safely
        return { label: String(status).toUpperCase(), className: 'bg-gray-600 text-white' };
    }
  };

  // No longer needed - OTP verification is now handled in AdminOrderTaking

  // Update table statuses based on active KOTs
  useEffect(() => {
    const updateTableStatuses = () => {
      const updatedTables = tables.map(table => {
        const activeKOT = kotStorage.getActiveKOTForTable(table.id);
        if (activeKOT) {
          return {
            ...table,
            status: "occupied",
            orderNumber: activeKOT.kotNumber,
            orderTime: new Date(activeKOT.createdAt).toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: true
            }),
            guests: activeKOT.items.length // Using items count as guest count for now
          };
        }
        return { ...table, status: "available", orderNumber: null };
      });
      setTables(updatedTables);
    };

    updateTableStatuses();
    
    // Listen for events that should trigger table status updates
    const handleKOTCompleted = () => {
      console.log('🔄 KOT completed event received, updating table statuses');
      updateTableStatuses();
    };
    
    const handleBillCancelled = () => {
      console.log('🔄 Bill cancelled event received, updating table statuses');
      updateTableStatuses();
    };
    
    // Add event listeners
    window.addEventListener('kotCompleted', handleKOTCompleted);
    window.addEventListener('billCancelled', handleBillCancelled);
    window.addEventListener('salesDataChanged', handleKOTCompleted);
    
    // Refresh every 30 seconds to check for updates
    const interval = setInterval(updateTableStatuses, 30000);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('kotCompleted', handleKOTCompleted);
      window.removeEventListener('billCancelled', handleBillCancelled);
      window.removeEventListener('salesDataChanged', handleKOTCompleted);
    };
  }, [tables]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "available": return "bg-white border-2 border-gray-300 text-gray-900";
      case "occupied": return "bg-red-500 text-white";
      case "preparing": return "bg-yellow-500 text-white";
      default: return "bg-gray-400 text-white";
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case "available": return "Free";
      case "occupied": return "Occupied";
      case "preparing": return "Preparing";
      default: return status;
    }
  };

  const stats = {
    total: tables.length,
    available: tables.filter(t => t.status === "available").length,
    occupied: tables.filter(t => t.status === "occupied").length,
    preparing: tables.filter(t => t.status === "preparing").length,
  };

  // Sidebar: Show actual Delivery tables (D1, D2, ...) with statuses
  type DeliveryCardStatus = 'Preparing' | 'Out for Delivery' | 'Complete';

  const getDeliveryTableStatus = (tableId: string): DeliveryCardStatus => {
    const billPrinted = localStorage.getItem(`table_${tableId}_bill_printed`) === 'true';
    const kotPrinted = localStorage.getItem(`table_${tableId}_kot_printed`) === 'true';
    const activeKOT = kotStorage.getActiveKOTForTable(tableId);

    // If the table has been cleared (no active KOT), treat as Complete
    // and proactively clean any stale flags that could mislead the UI.
    if (!activeKOT) {
      if (billPrinted) localStorage.removeItem(`table_${tableId}_bill_printed`);
      if (kotPrinted) localStorage.removeItem(`table_${tableId}_kot_printed`);
      return 'Complete';
    }

    // Only show "Out for Delivery" when a bill is printed AND the order is still active
    if (billPrinted) return 'Out for Delivery';

    // Preparing while KOT exists (regardless of temporary flags)
    return 'Preparing';
  };

  const deliverySidebarTables: { id: string; kotNumber: string | null; status: DeliveryCardStatus; customerName?: string }[] = (() => {
    const deliveries = tables
      .filter(t => /^D\d+$/.test(t.id))
      .sort((a, b) => parseInt(a.id.slice(1)) - parseInt(b.id.slice(1)));

    return deliveries.map(t => {
      const activeKOT = kotStorage.getActiveKOTForTable(t.id);
      const status = getDeliveryTableStatus(t.id);

      // Show customer name ONLY when a bill has been printed for this table
      let customerName: string | undefined = undefined;
      if (status === 'Out for Delivery') {
        try {
          const printedBillsRaw = localStorage.getItem('printedBillsData') || '[]';
          const printedBills = JSON.parse(printedBillsRaw);
          const billsForTable = printedBills.filter((bill: any) => bill.tableId === t.id);
          if (billsForTable.length > 0) {
            billsForTable.sort((a: any, b: any) => new Date(b.printTime).getTime() - new Date(a.printTime).getTime());
            customerName = billsForTable[0]?.customerName || undefined;
          }
        } catch (err) {
          console.warn('Could not get printed bills for delivery table', t.id, err);
        }
      }

      return {
        id: t.id,
        kotNumber: activeKOT?.kotNumber || null,
        status,
        customerName
      };
    });
  })();

  const getDeliveryTableBadge = (status: DeliveryCardStatus) => {
    switch (status) {
      case 'Preparing':
        return { label: 'PREPARING', className: 'bg-orange-500 text-white' };
      case 'Out for Delivery':
        return { label: 'OUT FOR DELIVERY', className: 'bg-blue-600 text-white' };
      case 'Complete':
      default:
        return { label: 'COMPLETE', className: 'bg-green-600 text-white' };
    }
  };

  // Delivery card color classes based on status and selection
  const getDeliveryCardColorClasses = (status: DeliveryCardStatus, selected: boolean) => {
    const base = selected ? 'border-2 ring-2 ring-orange-300' : 'border';
    switch (status) {
      case 'Preparing':
        return `${base} border-orange-300 bg-orange-50 hover:border-orange-400 hover:bg-orange-100`;
      case 'Out for Delivery':
        return `${base} border-blue-300 bg-blue-50 hover:border-blue-400 hover:bg-blue-100`;
      case 'Complete':
      default:
        return `${base} border-green-300 bg-green-50 hover:border-green-400 hover:bg-green-100`;
    }
  };

  // Add new table
  const handleAddTable = () => {
    // Delivery tables: skip capacity prompt and auto-number as D1, D2, ...
    if (isDeliveryTable) {
      const deliveryIds = tables.map(t => t.id).filter(id => /^D\d+$/.test(id));
      const nextDeliveryNum = deliveryIds.length
        ? Math.max(...deliveryIds.map(id => parseInt(id.slice(1)))) + 1
        : 1;
      const tableId = `D${nextDeliveryNum}`;

      // Safety: ensure no duplicate
      const existingTable = tables.find(t => t.id === tableId);
      if (existingTable) {
        toast({
          title: "Delivery Table Exists",
          description: `Delivery table ${tableId} already exists. Please try again.`,
          variant: "destructive",
        });
        return;
      }

      const newTable = {
        id: tableId,
        capacity: null,
        status: "available",
        orderNumber: null
      } as any;

      const updatedTables = [...tables, newTable];
      saveTables(updatedTables);

      setIsAddTableDialogOpen(false);
      setNewTableCapacity("4");
      setNewTableNumber("");
      setIsDeliveryTable(false);

      toast({
        title: "Delivery Table Added",
        description: `Delivery table ${tableId} has been added successfully`,
      });
      return;
    }

    // Dine-in tables: validate capacity and number
    const capacity = parseInt(newTableCapacity);
    if (capacity < 1 || capacity > 20 || isNaN(capacity)) {
      toast({
        title: "Invalid Capacity",
        description: "Table capacity must be between 1 and 20 seats",
        variant: "destructive",
      });
      return;
    }

    // Use specified table number or generate next available numeric ID
    let tableId = newTableNumber.trim();
    if (!tableId) {
      const numericIds = tables
        .map(t => t.id)
        .filter(id => /^\d+$/.test(id))
        .map(id => parseInt(id));
      const nextNum = numericIds.length ? Math.max(...numericIds) + 1 : 1;
      tableId = nextNum.toString();
    }

    // Check if table already exists
    const existingTable = tables.find(t => t.id === tableId);
    if (existingTable) {
      toast({
        title: "Table Already Exists",
        description: `Table ${tableId} already exists. Please choose a different number.`,
        variant: "destructive",
      });
      return;
    }

    const newTable = {
      id: tableId,
      capacity: capacity,
      status: "available",
      orderNumber: null
    };

    const updatedTables = [...tables, newTable];
    saveTables(updatedTables);

    setIsAddTableDialogOpen(false);
    setNewTableCapacity("4");
    setNewTableNumber("");

    toast({
      title: "Table Added",
      description: `Table ${tableId} with ${capacity} seats has been added successfully`,
    });
  };

  // Quick add: create next Delivery table directly (D1, D2, ...)
  const quickAddDeliveryTable = () => {
    const deliveryIds = tables.map(t => t.id).filter(id => /^D\d+$/.test(id));
    const nextDeliveryNum = deliveryIds.length
      ? Math.max(...deliveryIds.map(id => parseInt(id.slice(1)))) + 1
      : 1;
    const tableId = `D${nextDeliveryNum}`;

    if (tables.find(t => t.id === tableId)) {
      toast({
        title: "Delivery Table Exists",
        description: `Delivery table ${tableId} already exists.`,
        variant: "destructive",
      });
      return;
    }

    const newTable = {
      id: tableId,
      capacity: null,
      status: "available",
      orderNumber: null
    } as any;

    saveTables([...tables, newTable]);

    toast({
      title: "Delivery Table Added",
      description: `Delivery table ${tableId} has been added successfully`,
    });
  };

  // Delete table
  const handleDeleteTable = (table: any, event: React.MouseEvent) => {
    event.stopPropagation(); // Prevent table click

    // Check if table is occupied
    if (table.status === "occupied" || table.status === "preparing") {
      toast({
        title: "Cannot Delete Table",
        description: "Cannot delete a table that is currently occupied or has orders in preparation",
        variant: "destructive",
      });
      return;
    }

    setTableToDelete(table);
    setIsDeleteDialogOpen(true);
  };

  const confirmDeleteTable = () => {
    if (!tableToDelete) return;

    const updatedTables = tables.filter(t => t.id !== tableToDelete.id);
    saveTables(updatedTables);

    setIsDeleteDialogOpen(false);
    setTableToDelete(null);

    toast({
      title: "Table Deleted",
      description: `Table ${tableToDelete.id} has been deleted successfully`,
    });
  };

  const handleTableClick = (table: any) => {
    // Don't navigate if drag mode is enabled
    if (isDragModeEnabled) return;
    
    // Route based on table type
    const isDelivery = /^D/.test(table.id);
    const orderTypeParam = isDelivery ? 'delivery' : 'dine-in';
    navigate(`/admin/take-order?table=${table.id}&orderType=${orderTypeParam}`);
  };


  // Drag and Drop functions
  const handleDragStart = (e: React.DragEvent, table: any) => {
    if (!isDragModeEnabled) return;
    
    setDraggedTable(table);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', table.id);
  };

  const handleDragOver = (e: React.DragEvent, table: any) => {
    if (!isDragModeEnabled || !draggedTable || draggedTable.id === table.id) return;
    
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverTable(table);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    setDragOverTable(null);
  };

  const handleDrop = (e: React.DragEvent, destinationTable: any) => {
    if (!isDragModeEnabled || !draggedTable || draggedTable.id === destinationTable.id) return;
    
    e.preventDefault();
    setDragOverTable(null);
    
    // Determine transfer type
    const sourceHasOrder = draggedTable.status === 'occupied' || draggedTable.status === 'preparing';
    const destHasOrder = destinationTable.status === 'occupied' || destinationTable.status === 'preparing';
    
    if (sourceHasOrder && destHasOrder) {
      // Active to Active transfer - show 3 options
      setTransferType('active-to-active');
      setTransferSource(draggedTable);
      setTransferDestination(destinationTable);
      setSelectedTransferOption(0);
      setShowTransferDialog(true);
    } else if (sourceHasOrder && !destHasOrder) {
      // Simple transfer to empty table
      setTransferType('simple');
      setTransferSource(draggedTable);
      setTransferDestination(destinationTable);
      setShowTransferDialog(true);
    }
    
    setDraggedTable(null);
  };

  const handleTransferConfirm = async () => {
    if (!transferSource || !transferDestination) return;
    
    try {
      if (transferType === 'simple') {
        // Simple transfer: move order from source to destination
        await performSimpleTransfer(transferSource, transferDestination);
      } else if (transferType === 'active-to-active') {
        // Active to active transfer based on selected option
        await performActiveToActiveTransfer(transferSource, transferDestination, selectedTransferOption);
      }
      
      setShowTransferDialog(false);
      setTransferSource(null);
      setTransferDestination(null);
      setTransferType('simple');
      setSelectedTransferOption(0);
      
    } catch (error) {
      console.error('Transfer failed:', error);
      toast({
        title: "Transfer Failed",
        description: "An error occurred during the transfer. Please try again.",
        variant: "destructive"
      });
    }
  };

  const performSimpleTransfer = async (sourceTable: any, destTable: any) => {
    // Get source table KOT
    const sourceKOT = kotStorage.getActiveKOTForTable(sourceTable.id);
    if (!sourceKOT) return;
    
    // Update KOT table ID
    const success = kotStorage.updateKOTTable(sourceKOT.kotNumber, destTable.id);
    if (!success) throw new Error('Failed to update KOT table ID');
    
    // Update table statuses
    const updatedTables = tables.map(table => {
      if (table.id === sourceTable.id) {
        return { ...table, status: 'available', orderNumber: null, orderTime: null };
      }
      if (table.id === destTable.id) {
        return { ...table, status: sourceTable.status, orderNumber: sourceKOT.kotNumber, orderTime: sourceTable.orderTime };
      }
      return table;
    });
    
    saveTables(updatedTables);
    
    // Print table transfer status (non-blocking - transfer completes even if printing fails)
    try {
      const currentTime = new Date().toLocaleTimeString('en-IN', { 
        hour: '2-digit', 
        minute: '2-digit',
        hour12: true 
      });
      
      await PrintService.printTableTransfer({
        sourceTable: sourceTable.id,
        destinationTable: destTable.id,
        kotNumber: sourceKOT.kotNumber,
        timestamp: currentTime
      });
    } catch (printError) {
      console.warn('Table transfer printing failed, but transfer completed successfully:', printError);
      // Don't show error to user since transfer succeeded
    }
    
    toast({
      title: "Transfer Successful!",
      description: `Order moved from Table ${sourceTable.id} to Table ${destTable.id}`,
    });
  };

  const performActiveToActiveTransfer = async (sourceTable: any, destTable: any, option: number) => {
    const sourceKOT = kotStorage.getActiveKOTForTable(sourceTable.id);
    const destKOT = kotStorage.getActiveKOTForTable(destTable.id);
    
    if (!sourceKOT) return;
    
    // Helper function to print transfer status
    const printTransferStatus = async (transferType: string, sourceTableId: string, destTableId: string, kotNumber: string) => {
      try {
        const currentTime = new Date().toLocaleTimeString('en-IN', { 
          hour: '2-digit', 
          minute: '2-digit',
          hour12: true 
        });
        
        await PrintService.printTableTransfer({
          sourceTable: sourceTableId,
          destinationTable: destTableId,
          kotNumber: kotNumber,
          timestamp: currentTime
        });
      } catch (printError) {
        console.warn(`${transferType} transfer printing failed, but transfer completed successfully:`, printError);
        // Don't show error to user since transfer succeeded
      }
    };
    
    switch (option) {
      case 0: // Swap tables
        if (destKOT) {
          // Update both KOTs with new table IDs
          kotStorage.updateKOTTable(sourceKOT.kotNumber, destTable.id);
          kotStorage.updateKOTTable(destKOT.kotNumber, sourceTable.id);
          
          // Update table statuses
          const updatedTables = tables.map(table => {
            if (table.id === sourceTable.id) {
              return { ...table, status: destTable.status, orderNumber: destKOT.kotNumber, orderTime: destTable.orderTime };
            }
            if (table.id === destTable.id) {
              return { ...table, status: sourceTable.status, orderNumber: sourceKOT.kotNumber, orderTime: sourceTable.orderTime };
            }
            return table;
          });
          
          saveTables(updatedTables);
          
          // Print transfer status for both tables
          await printTransferStatus('Swap', sourceTable.id, destTable.id, sourceKOT.kotNumber);
          await printTransferStatus('Swap', destTable.id, sourceTable.id, destKOT.kotNumber);
          
          toast({
            title: "Tables Swapped!",
            description: `Table ${sourceTable.id} and Table ${destTable.id} have been swapped`,
          });
        }
        break;
        
      case 1: // Add to existing
        if (destKOT) {
          // Add source items to destination KOT
          const updatedKOT = kotStorage.addItemsToKOT(destKOT.kotNumber, sourceKOT.items, '');
          if (updatedKOT) {
            // Complete source KOT (mark as completed)
            kotStorage.completeKOT(sourceKOT.kotNumber);
            
            // Update table statuses
            const updatedTables = tables.map(table => {
              if (table.id === sourceTable.id) {
                return { ...table, status: 'available', orderNumber: null, orderTime: null };
              }
              if (table.id === destTable.id) {
                return { ...table, orderNumber: updatedKOT.kotNumber };
              }
              return table;
            });
            
            saveTables(updatedTables);
            
            // Print transfer status
            await printTransferStatus('Merge', sourceTable.id, destTable.id, sourceKOT.kotNumber);
            
            toast({
              title: "Orders Merged!",
              description: `Table ${sourceTable.id} items added to Table ${destTable.id}`,
            });
          }
        }
        break;
        
      case 2: // Replace current
        if (destKOT) {
          // Complete destination KOT (mark as completed)
          kotStorage.completeKOT(destKOT.kotNumber);
        }
        
        // Update source KOT table ID
        const success = kotStorage.updateKOTTable(sourceKOT.kotNumber, destTable.id);
        if (!success) throw new Error('Failed to update KOT table ID');
        
        // Update table statuses
        const updatedTables = tables.map(table => {
          if (table.id === sourceTable.id) {
            return { ...table, status: 'available', orderNumber: null, orderTime: null };
          }
          if (table.id === destTable.id) {
            return { ...table, status: sourceTable.status, orderNumber: sourceKOT.kotNumber, orderTime: sourceTable.orderTime };
          }
          return table;
        });
        
        saveTables(updatedTables);
        
        // Print transfer status
        await printTransferStatus('Replace', sourceTable.id, destTable.id, sourceKOT.kotNumber);
        
        toast({
          title: "Order Replaced!",
          description: `Table ${destTable.id} order replaced with Table ${sourceTable.id} order`,
        });
        break;
    }
  };

  const handleKeyboardNavigation = (e: KeyboardEvent) => {
    if (!showTransferDialog) return;
    
    if (transferType === 'active-to-active') {
      switch (e.key) {
        case 'ArrowUp':
          e.preventDefault();
          setSelectedTransferOption(prev => Math.max(0, prev - 1));
          break;
        case 'ArrowDown':
          e.preventDefault();
          setSelectedTransferOption(prev => Math.min(2, prev + 1));
          break;
        case 'Enter':
          e.preventDefault();
          handleTransferConfirm();
          break;
        case 'Escape':
          e.preventDefault();
          setShowTransferDialog(false);
          setTransferSource(null);
          setTransferDestination(null);
          setTransferType('simple');
          setSelectedTransferOption(0);
          break;
      }
    } else {
      switch (e.key) {
        case 'Enter':
          e.preventDefault();
          handleTransferConfirm();
          break;
        case 'Escape':
          e.preventDefault();
          setShowTransferDialog(false);
          setTransferSource(null);
          setTransferDestination(null);
          setTransferType('simple');
          setSelectedTransferOption(0);
          break;
      }
    }
  };

  // Add keyboard event listener for transfer dialog
  useEffect(() => {
    document.addEventListener('keydown', handleKeyboardNavigation);
    return () => {
      document.removeEventListener('keydown', handleKeyboardNavigation);
    };
  }, [showTransferDialog, transferType, selectedTransferOption]);

  // OTP verification is now handled in AdminOrderTaking page

  return (
    <div className="apk-page-container bg-gray-50 min-h-screen" style={{paddingTop: '80px'}}>
      {/* Header */}
      <div className="bg-white shadow-sm border-b apk-header-fixed" style={{zIndex: 1000}}>
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-3">
          <div className="flex items-center gap-2 sm:gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/admin/dashboard")}
              className="flex items-center gap-1 sm:gap-2 shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Back</span>
            </Button>
            <Logo className="h-6 sm:h-8 shrink-0" />
            <div className="min-w-0 flex-1">
              <h1 className="text-lg sm:text-xl font-bold text-gray-900 truncate">Table Management</h1>
              
              {/* Staff Mode Indicator */}
              {staffModeManager.isStaffMode() && (
                <div className="flex items-center gap-2 mt-1">
                  <div className="flex items-center gap-2 bg-orange-100 border border-orange-300 rounded-lg px-3 py-1">
                    <Shield className="h-3 w-3 text-orange-600" />
                    <span className="text-xs font-medium text-orange-700">Staff Mode</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        staffModeManager.exitStaffMode();
                        navigate('/admin/login');
                      }}
                      className="h-5 px-2 text-xs text-orange-600 hover:bg-orange-200"
                    >
                      <LogOut className="h-3 w-3 mr-1" />
                      Exit Staff Mode
                    </Button>
                  </div>
                </div>
              )}
              
              {!staffModeManager.isStaffMode() && !(isMobile || isNative) && (
                <div className="flex items-center gap-2">
                  <p className="text-xs sm:text-sm text-gray-600 truncate">
                    Number+Enter: Go to table • Number+Del: Delete table • Alt+N: Add table • Ctrl+D: Toggle drag mode • Esc: Back
                  </p>
                  {isDragModeEnabled && (
                    <p className="text-xs sm:text-sm text-purple-600 truncate font-medium">
                      🎯 Drag Mode Active: Drag tables to transfer orders • Enter: Confirm • Esc: Cancel
                    </p>
                  )}
                  {currentInput && (
                    <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs font-mono">
                      Table: {currentInput}
                    </span>
                  )}
                </div>
              )}
            </div>
            {/* Keep header compact: move actions to content toolbar below */}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-2 sm:p-3 space-y-3 sm:space-y-4">
        {/* Actions Toolbar (below header to avoid overlap) */}
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <div className={`flex items-center gap-2 rounded-lg px-3 py-2 border transition-all duration-200 ${
            isDragModeEnabled 
              ? 'bg-purple-100 border-purple-300' 
              : 'bg-gray-100 border-gray-200'
          }`}>
            <Move className={`h-4 w-4 ${isDragModeEnabled ? 'text-purple-600' : 'text-gray-500'}`} />
            <div className="flex items-center gap-2">
              <Switch
                checked={isDragModeEnabled}
                onCheckedChange={setIsDragModeEnabled}
                className="data-[state=checked]:bg-purple-600"
              />
              <span className={`text-xs font-medium ${isDragModeEnabled ? 'text-purple-700' : 'text-gray-600'}`}>
                {isDragModeEnabled ? 'Drag Mode ON' : 'Drag Mode OFF'}
              </span>
              <span className="text-xs text-gray-500 hidden sm:inline">
                (Ctrl+D)
              </span>
            </div>
            {draggedTable && (
              <div className="bg-purple-600 text-white px-2 py-1 rounded text-xs font-medium animate-pulse">
                🎯 Dragging Table {draggedTable.id}
              </div>
            )}
          </div>

          <Button
            onClick={() => setIsAddTableDialogOpen(true)}
            className="flex items-center gap-2 bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white shadow-lg hover:shadow-xl transition-all duration-300 px-4 py-2 rounded-xl font-semibold text-sm"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Add New Table</span>
            <span className="sm:hidden">Add</span>
          </Button>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-2 gap-3 sm:gap-4">
          <Card className="bg-gradient-to-br from-blue-500 via-blue-600 to-blue-700 text-white shadow-xl hover:shadow-2xl transition-all duration-300 border-0 overflow-hidden relative">
            <div className="absolute top-0 right-0 w-16 h-16 bg-white/10 rounded-full -translate-y-8 translate-x-8"></div>
            <CardContent className="p-3 sm:p-4 text-center relative z-10">
              <div className="text-xl sm:text-2xl font-bold mb-1">{stats.total}</div>
              <div className="text-xs font-medium uppercase tracking-wide text-blue-100">Total Tables</div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-green-500 via-green-600 to-green-700 text-white shadow-xl hover:shadow-2xl transition-all duration-300 border-0 overflow-hidden relative">
            <div className="absolute top-0 right-0 w-16 h-16 bg-white/10 rounded-full -translate-y-8 translate-x-8"></div>
            <CardContent className="p-3 sm:p-4 text-center relative z-10">
              <div className="text-xl sm:text-2xl font-bold mb-1">{stats.available}</div>
              <div className="text-xs font-medium uppercase tracking-wide text-green-100">Available</div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-red-500 via-red-600 to-red-700 text-white shadow-xl hover:shadow-2xl transition-all duration-300 border-0 overflow-hidden relative">
            <div className="absolute top-0 right-0 w-16 h-16 bg-white/10 rounded-full -translate-y-8 translate-x-8"></div>
            <CardContent className="p-3 sm:p-4 text-center relative z-10">
              <div className="text-xl sm:text-2xl font-bold mb-1">{stats.occupied}</div>
              <div className="text-xs font-medium uppercase tracking-wide text-red-100">Occupied</div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-yellow-500 via-yellow-600 to-yellow-700 text-white shadow-xl hover:shadow-2xl transition-all duration-300 border-0 overflow-hidden relative">
            <div className="absolute top-0 right-0 w-16 h-16 bg-white/10 rounded-full -translate-y-8 translate-x-8"></div>
            <CardContent className="p-3 sm:p-4 text-center relative z-10">
              <div className="text-xl sm:text-2xl font-bold mb-1">{stats.preparing}</div>
              <div className="text-xs font-medium uppercase tracking-wide text-yellow-100">Preparing</div>
            </CardContent>
          </Card>
        </div>

        {/* Drag Mode Instructions */}
        {isDragModeEnabled && (
          <div className="bg-gradient-to-r from-purple-50 to-purple-100 border-2 border-purple-300 rounded-xl p-4 shadow-lg">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-8 h-8 bg-purple-600 rounded-full flex items-center justify-center">
                <Move className="h-5 w-5 text-white" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-purple-900">🎯 Drag & Drop Mode Active</h3>
                <p className="text-sm text-purple-700">Drag tables to transfer orders between them</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-purple-800">
              <div className="bg-white/50 rounded-lg p-2">
                <div className="font-semibold mb-1">📤 Drag Active → Empty Table</div>
                <div>Simple transfer with confirmation</div>
              </div>
              <div className="bg-white/50 rounded-lg p-2">
                <div className="font-semibold mb-1">🔄 Drag Active → Active Table</div>
                <div>Choose: Swap, Add, or Replace</div>
              </div>
              <div className="bg-white/50 rounded-lg p-2">
                <div className="font-semibold mb-1">⌨️ Keyboard Shortcuts</div>
                <div>↑↓ Navigate • Enter Confirm • Esc Cancel</div>
              </div>
            </div>
          </div>
        )}

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-6 bg-gradient-to-r from-gray-50 to-blue-50 rounded-xl p-3 shadow-md border border-gray-100">
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-lg border-2 border-gray-400 bg-white shadow-sm"></div>
            <span className="text-sm font-semibold text-gray-700">Free</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-lg bg-gradient-to-br from-red-500 to-red-600 shadow-sm"></div>
            <span className="text-sm font-semibold text-gray-700">Occupied</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-lg bg-gradient-to-br from-yellow-500 to-yellow-600 shadow-sm"></div>
            <span className="text-sm font-semibold text-gray-700">Preparing</span>
          </div>
          {isDragModeEnabled && (
            <div className="flex items-center gap-3 border-l border-gray-300 pl-4 shrink-0">
              <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-lg bg-purple-600 shadow-sm flex items-center justify-center">
                <Move className="h-3 w-3 text-white" />
              </div>
              <span className="text-sm font-semibold text-purple-700">Draggable</span>
            </div>
          )}
          {/* Quick Add Delivery Table Button */}
          <div className="w-full sm:w-auto">
            <Button
              onClick={quickAddDeliveryTable}
              className="bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-700 hover:to-teal-700 text-white shadow-md px-3 py-2 rounded-lg text-sm font-semibold"
            >
              Add New D Table
            </Button>
          </div>
        </div>

        {/* Tables Grid + Delivery Sidebar */}
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-4">
          {/* Left: Dine-In & Delivery Tables Grid */}
          <div className="flex-1">
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2 gap-2 sm:gap-3">
              {tables.filter((t) => !/^D/.test(t.id)).map((table) => {
                const orderType = getTableOrderType(table.id);
                const orderTypeBadge = getOrderTypeBadge(orderType);
                const isDelivery = /^D/.test(table.id);
                
                return (
                  <Card
                    key={table.id}
                    className={`
                      transition-all duration-300 shadow-xl hover:shadow-2xl border-0 relative overflow-hidden min-w-0
                      ${table.status === "available" && !isDelivery ? "bg-gradient-to-br from-white via-gray-50 to-blue-50 hover:from-blue-50 hover:to-blue-100" : ""}
                      ${table.status === "available" && isDelivery ? "bg-gradient-to-br from-cyan-500 via-cyan-600 to-cyan-700 text-white hover:from-cyan-600 hover:to-cyan-800" : ""}
                      ${table.status === "occupied" ? "bg-gradient-to-br from-red-500 via-red-600 to-red-700 text-white" : ""}
                      ${table.status === "preparing" ? "bg-gradient-to-br from-yellow-500 via-yellow-600 to-yellow-700 text-white" : ""}
                      ${isDragModeEnabled ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"}
                      ${draggedTable?.id === table.id ? "opacity-50" : ""}
                      ${dragOverTable?.id === table.id ? "ring-4 ring-purple-400 ring-opacity-50" : ""}
                    `}
                    onClick={() => handleTableClick(table)}
                    draggable={isDragModeEnabled && (table.status === 'occupied' || table.status === 'preparing')}
                    onDragStart={(e) => handleDragStart(e, table)}
                    onDragOver={(e) => handleDragOver(e, table)}
                    onDragLeave={handleDragLeave}
                    onDrop={(e) => handleDrop(e, table)}
                  >
                  {/* Decorative Elements */}
                  <div className="absolute top-0 right-0 w-16 h-16 bg-white/10 rounded-full -translate-y-8 translate-x-8"></div>
                  <div className="absolute bottom-0 left-0 w-12 h-12 bg-white/5 rounded-full translate-y-6 -translate-x-6"></div>

                  {/* Delete Button - Only show for available tables */}
                  {table.status === "available" && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="absolute top-2 right-2 h-8 w-8 p-0 hover:bg-red-100 hover:text-red-600 z-20 rounded-full shadow-md bg-white/80 backdrop-blur-sm"
                      onClick={(e) => handleDeleteTable(table, e)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}

                  <CardContent className="p-3 sm:p-4 text-center min-h-[120px] sm:min-h-[130px] flex flex-col justify-center relative z-10">
                    {/* Order Type Badge */}
                    {orderTypeBadge && (
                      <div className="absolute top-2 left-2 z-20">
                        <span className={orderTypeBadge.className}>
                          {orderTypeBadge.text}
                        </span>
                      </div>
                    )}
                    
                    {/* Drag Mode Indicator */}
                    {isDragModeEnabled && (table.status === 'occupied' || table.status === 'preparing') && (
                      <div className="absolute top-2 left-2 z-20 bg-purple-600 text-white rounded-full w-6 h-6 flex items-center justify-center shadow-lg">
                        <Move className="h-3 w-3" />
                      </div>
                    )}
                    
                    {/^D/.test(table.id) ? (
                      <div className="mb-3 flex items-center justify-center gap-2">
                        <h3 className="text-sm sm:text-base font-bold uppercase tracking-wide opacity-90">Delivery</h3>
                        <Truck className="h-4 w-4 sm:h-5 sm:w-5" />
                        <h2 className="text-2xl sm:text-3xl font-bold">{table.id}</h2>
                      </div>
                    ) : (
                      <div className="mb-3">
                        <h3 className="text-sm sm:text-base font-bold mb-1 uppercase tracking-wide opacity-90">Table</h3>
                        <h2 className="text-2xl sm:text-3xl font-bold">{table.id}</h2>
                      </div>
                    )}

                    {!/^D/.test(table.id) && (
                      <div className="flex items-center justify-center gap-2 mb-3 bg-white/20 rounded-full px-3 py-1 w-fit mx-auto">
                        <Users className="h-4 w-4 sm:h-5 sm:w-5" />
                        <span className="text-sm font-semibold">{table.capacity} seats</span>
                      </div>
                    )}

                    {table.orderNumber && (
                      <div className="bg-white/30 rounded-xl px-3 py-2 mb-2 backdrop-blur-sm shadow-sm break-words">
                        <span className="text-xs font-bold uppercase tracking-wide">KOT</span>
                        <div className="text-sm font-bold">#{table.orderNumber}</div>
                      </div>
                    )}

                    {table.orderTime && (
                      <div className="text-xs font-semibold opacity-90 mb-2 bg-white/20 rounded-full px-3 py-1 w-fit mx-auto">
                        {table.orderTime}
                      </div>
                    )}

                    <div className="mt-2">
                      <span className="text-sm font-bold px-4 py-2 rounded-full bg-white/30 backdrop-blur-sm shadow-sm">
                        {getStatusText(table.status)}
                      </span>
                    </div>
                  </CardContent>
                </Card>
                );
              })}
            </div>
          </div>

          {/* Right: Delivery Orders Sidebar */}
          <div className="space-y-3">
            <Card className="border-2 border-gray-200 shadow-md">
              <CardContent className="p-3">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-base font-bold">Delivery Orders</h3>
                  <Truck className="h-4 w-4 text-gray-600" />
                </div>

                {deliverySidebarTables.length === 0 ? (
                  <div className="text-sm text-gray-500">No delivery orders yet</div>
                ) : (
                  <div className="space-y-2 xl:max-h-[65vh] xl:overflow-y-auto pr-1">
                    {deliverySidebarTables.map((dt, idx) => {
                      const badge = getDeliveryTableBadge(dt.status);
                      const isSelected = selectedDeliveryId === dt.id;
                      const cardClasses = getDeliveryCardColorClasses(dt.status, isSelected);
                      const tableObj = tables.find(t => t.id === dt.id);
                      return (
                        <Card
                          key={dt.id}
                          className={`shadow-sm cursor-pointer transition-colors relative ${cardClasses}`}
                          onClick={() => {
                            setSelectedDeliveryId(dt.id);
                            navigate(`/admin/take-order?table=${dt.id}&orderType=delivery`);
                          }}
                        >
                          {/* Delete Button on delivery card */}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="absolute top-2 right-2 h-8 w-8 p-0 hover:bg-red-100 hover:text-red-600 z-20 rounded-full"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (tableObj) {
                                handleDeleteTable(tableObj, e as any);
                              }
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>

                          <CardContent className="p-3">
                            <div className="flex items-center justify-between pr-8">
                              <div>
                                <div className="text-xs text-gray-600 font-semibold uppercase">Delivery {idx + 1}</div>
                                {dt.status !== 'Complete' && (
                                  <div className="text-sm font-bold">{dt.customerName ? dt.customerName : `Table: ${dt.id}`}</div>
                                )}
                                {dt.kotNumber && (
                                  <div className="text-xs text-gray-700">KOT: #{dt.kotNumber}</div>
                                )}
                              </div>
                              <Truck className="h-5 w-5 text-gray-500" />
                            </div>
                            <div className="mt-2">
                              <span className={`inline-block text-xs font-semibold px-3 py-1 rounded ${badge.className}`}>
                                {badge.label}
                              </span>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

      </div>

      {/* Add New Table Dialog */}
      <Dialog open={isAddTableDialogOpen} onOpenChange={setIsAddTableDialogOpen}>
        <DialogContent
          className="max-w-md"
          style={{zIndex: 9999}}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsAddTableDialogOpen(false);
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>Add New Table</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="deliveryTable"
                checked={isDeliveryTable}
                onCheckedChange={(checked) => setIsDeliveryTable(!!checked)}
              />
              <Label htmlFor="deliveryTable">Delivery Table</Label>
            </div>
            <p className="text-sm text-gray-500 -mt-2">
              If selected, capacity is skipped and table is auto-numbered as D1, D2, ...
            </p>
            <div>
              <Label htmlFor="tableNumber">Table Number (Optional)</Label>
              <Input
                id="tableNumber"
                type="text"
                value={newTableNumber}
                onChange={(e) => setNewTableNumber(e.target.value)}
                placeholder={isDeliveryTable ? "Auto-number as D1, D2, ..." : "Leave empty for auto-number"}
                disabled={isDeliveryTable}
                className="mt-1"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (isDeliveryTable) {
                      handleAddTable();
                    } else {
                      // Move focus to capacity input
                      const capacityInput = document.getElementById('capacity');
                      if (capacityInput) {
                        capacityInput.focus();
                      }
                    }
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (!isDeliveryTable) {
                      const capacityInput = document.getElementById('capacity');
                      if (capacityInput) {
                        capacityInput.focus();
                      }
                    }
                  }
                }}
              />
              <p className="text-sm text-gray-500 mt-1">
                {isDeliveryTable ? 'Delivery tables use auto-numbering (D1, D2, ...)' : 'Specify table number or leave empty for auto-numbering'}
              </p>
            </div>
            {!isDeliveryTable && (
              <div>
                <Label htmlFor="capacity">Table Capacity (Number of Seats)</Label>
                <Input
                  id="capacity"
                  type="number"
                  min="1"
                  max="20"
                  value={newTableCapacity}
                  onChange={(e) => setNewTableCapacity(e.target.value)}
                  placeholder="Enter number of seats"
                  className="mt-1"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTable();
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      const tableNumberInput = document.getElementById('tableNumber');
                      if (tableNumberInput) {
                        tableNumberInput.focus();
                      }
                    }
                  }}
                />
                <p className="text-sm text-gray-500 mt-1">
                  Enter the number of seats for this table (1-20)
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddTableDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddTable}>
              Add Table
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent style={{zIndex: 10000}}>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure you want to delete this table?</AlertDialogTitle>
          <AlertDialogDescription>
            {tableToDelete && (
              <>
                {/^D/.test(tableToDelete.id) ? (
                  <>You are about to delete <strong>Delivery Table {tableToDelete.id}</strong>. This action cannot be undone.</>
                ) : (
                  <>You are about to delete <strong>Table {tableToDelete.id}</strong> with {tableToDelete.capacity} seats. This action cannot be undone.</>
                )}
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)}>
            No, Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={confirmDeleteTable}
            className="bg-red-600 hover:bg-red-700 text-white"
          >
            Yes, Delete Table
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

      {/* Table Transfer Dialog */}
      <Dialog open={showTransferDialog} onOpenChange={setShowTransferDialog}>
        <DialogContent className="sm:max-w-md" style={{zIndex: 10001}}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowRightLeft className="h-5 w-5 text-purple-500" />
              {transferType === 'simple' ? 'Transfer Table Order' : 'Table Transfer Options'}
            </DialogTitle>
            <DialogDescription>
              {transferType === 'simple' 
                ? `Move order from Table ${transferSource?.id} to Table ${transferDestination?.id}?`
                : `Choose how to handle the transfer between Table ${transferSource?.id} and Table ${transferDestination?.id}`
              }
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* Source Table Info */}
            <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                <span className="text-sm font-semibold text-blue-900">From: Table {transferSource?.id}</span>
                <Badge variant="secondary" className="bg-blue-200 text-blue-800 text-xs">
                  {transferSource?.status?.toUpperCase()}
                </Badge>
              </div>
              <div className="text-xs text-blue-700">
                📋 {transferSource?.orderNumber ? 'Active Order' : 'No Order'} • 💰 {transferSource?.orderNumber ? 'KOT #' + transferSource.orderNumber : 'Empty'}
              </div>
            </div>

            {/* Destination Table Info */}
            <div className="bg-green-50 p-3 rounded-lg border border-green-200">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                <span className="text-sm font-semibold text-green-900">To: Table {transferDestination?.id}</span>
                <Badge variant="secondary" className="bg-green-200 text-green-800 text-xs">
                  {transferDestination?.status?.toUpperCase()}
                </Badge>
              </div>
              <div className="text-xs text-green-700">
                📋 {transferDestination?.orderNumber ? 'Active Order' : 'No Order'} • 💰 {transferDestination?.orderNumber ? 'KOT #' + transferDestination.orderNumber : 'Empty'}
              </div>
            </div>

            {/* Transfer Options for Active-to-Active */}
            {transferType === 'active-to-active' && (
              <div className="space-y-3">
                <Label className="text-sm font-medium text-gray-700">Choose Transfer Option:</Label>
                <div className="space-y-2">
                  <Button
                    variant={selectedTransferOption === 0 ? 'default' : 'outline'}
                    className={`w-full justify-start ${
                      selectedTransferOption === 0 
                        ? 'bg-purple-600 hover:bg-purple-700 text-white' 
                        : 'border-gray-300'
                    }`}
                    onClick={() => setSelectedTransferOption(0)}
                  >
                    <ArrowRightLeft className="h-4 w-4 mr-2" />
                    Swap Tables
                    {selectedTransferOption === 0 && <span className="ml-auto">←</span>}
                  </Button>
                  <Button
                    variant={selectedTransferOption === 1 ? 'default' : 'outline'}
                    className={`w-full justify-start ${
                      selectedTransferOption === 1 
                        ? 'bg-green-600 hover:bg-green-700 text-white' 
                        : 'border-gray-300'
                    }`}
                    onClick={() => setSelectedTransferOption(1)}
                  >
                    <Merge className="h-4 w-4 mr-2" />
                    Add to Existing
                    {selectedTransferOption === 1 && <span className="ml-auto">←</span>}
                  </Button>
                  <Button
                    variant={selectedTransferOption === 2 ? 'default' : 'outline'}
                    className={`w-full justify-start ${
                      selectedTransferOption === 2 
                        ? 'bg-orange-600 hover:bg-orange-700 text-white' 
                        : 'border-gray-300'
                    }`}
                    onClick={() => setSelectedTransferOption(2)}
                  >
                    <Replace className="h-4 w-4 mr-2" />
                    Replace Current
                    {selectedTransferOption === 2 && <span className="ml-auto">←</span>}
                  </Button>
                </div>
                <div className="text-xs text-gray-500 text-center">
                  Use ↑↓ arrows to navigate, Enter to confirm
                </div>
              </div>
            )}

            {/* Transfer Warning */}
            <div className="bg-yellow-50 p-3 rounded-lg border border-yellow-200">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2 h-2 bg-yellow-500 rounded-full"></div>
                <span className="text-sm font-semibold text-yellow-900">Important Notes</span>
              </div>
              <div className="text-xs text-yellow-700 space-y-1">
                {transferType === 'simple' ? (
                  <>
                    <div>• Order will be moved to the new table</div>
                    <div>• KOT number will remain the same</div>
                    <div>• Kitchen will be notified of the table change</div>
                  </>
                ) : (
                  <>
                    <div>• <strong>Swap:</strong> Exchange all data between tables</div>
                    <div>• <strong>Add:</strong> Merge orders into destination table</div>
                    <div>• <strong>Replace:</strong> Remove destination order, add source order</div>
                  </>
                )}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowTransferDialog(false);
                setTransferSource(null);
                setTransferDestination(null);
                setTransferType('simple');
                setSelectedTransferOption(0);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleTransferConfirm}
              className="bg-purple-600 hover:bg-purple-700 text-white"
            >
              {transferType === 'simple' ? 'Confirm Transfer' : 'Confirm Transfer'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* OTP verification is now handled in AdminOrderTaking page */}
    </div>
  );
};

export default AdminTableManagement;
