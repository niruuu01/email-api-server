import { useState } from "react";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  Search,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  Printer,
  Eye,
  RefreshCw,
  Utensils,
  FileText,
  Users,
  Package,
  X,
  Trash2
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Logo } from "@/components/ui/logo";
import PrintService from "@/services/printService";
import { kotStorage } from "@/utils/kotStorage";
import { useEffect } from "react";
import { salesManager } from "@/utils/salesStorage";
import { gstSettingsManager } from "@/utils/gstSettings";
import { customerManager } from "@/utils/customerStorage";
import { getFormattedBusinessDateTime } from "@/utils/businessDateUtils";
import CustomerSelectionDialog from "@/components/CustomerSelectionDialog";
import PaymentMethodDialog, { PaymentMethod } from "@/components/PaymentMethodDialog";

const mapPaymentMethodForSale = (method: PaymentMethod): 'cash' | 'card' | 'upi' | 'netbanking' => {
  switch (method) {
    case 'cash':
    case 'card':
    case 'upi':
      return method;
    case 'online':
      return 'netbanking';
    case 'wallet':
    case 'other':
    default:
      return 'cash';
  }
};
import { salesFirebaseSync } from "@/services/salesFirebaseSync";

const AdminKOTManagement = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  // Global Escape key handler for back navigation
  useEscapeKey("/admin/dashboard");

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [selectedTab, setSelectedTab] = useState("active");
  const [selectedKOT, setSelectedKOT] = useState<any>(null);
  const [isKOTDetailsOpen, setIsKOTDetailsOpen] = useState(false);
  const [kots, setKots] = useState<any[]>([]);
  const [kotStats, setKotStats] = useState({
    total: 0,
    active: 0,
    completed: 0,
    cancelled: 0
  });
  const [showCustomerDialog, setShowCustomerDialog] = useState(false);
  const [showPaymentMethodDialog, setShowPaymentMethodDialog] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<PaymentMethod>('cash');
  const [kotForPrint, setKotForPrint] = useState<any>(null);
  const [includeGST, setIncludeGST] = useState(true);
  const [showTableSelectionDialog, setShowTableSelectionDialog] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    type: 'print' | 'complete' | 'view' | 'cancel';
    kotId?: string;
  } | null>(null);

  // Load KOTs from storage
  useEffect(() => {
    loadKOTs();
    
    // Auto-cleanup old KOTs on page load
    const cleanupResult = kotStorage.cleanupOldKOTs();
    if (cleanupResult.deletedCount > 0) {
      toast({
        title: "Old KOTs Cleaned",
        description: `${cleanupResult.deletedCount} KOTs older than 24 hours have been automatically deleted.`,
        variant: "default",
      });
      loadKOTs(); // Reload to reflect changes
    }
    
    // Set up automatic cleanup every hour
    const cleanupInterval = setInterval(() => {
      const result = kotStorage.cleanupOldKOTs();
      if (result.deletedCount > 0) {
        console.log(`🧹 Auto KOT Cleanup: Deleted ${result.deletedCount} old KOTs`);
        loadKOTs(); // Reload to reflect changes
      }
    }, 60 * 60 * 1000); // Every hour
    
    return () => clearInterval(cleanupInterval);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Only handle shortcuts when not in input fields
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }

      if (event.ctrlKey) {
        switch (event.key.toLowerCase()) {
          case 'p':
            event.preventDefault();
            handleShortcutAction('print');
            break;
          case 'c':
            event.preventDefault();
            handleShortcutAction('complete');
            break;
          case 'v':
            event.preventDefault();
            handleShortcutAction('view');
            break;
          case 'x':
            event.preventDefault();
            handleShortcutAction('cancel');
            break;
        }
      }

      // Arrow keys for tab navigation
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        const tabs = ['all', 'active', 'completed', 'cancelled'];
        const currentIndex = tabs.indexOf(selectedTab);
        let newIndex;

        if (event.key === 'ArrowLeft') {
          newIndex = currentIndex > 0 ? currentIndex - 1 : tabs.length - 1;
        } else {
          newIndex = currentIndex < tabs.length - 1 ? currentIndex + 1 : 0;
        }

        setSelectedTab(tabs[newIndex]);
        setSearchTerm(''); // Clear search when changing tabs
      }

      // Direct typing goes to search
      if (!event.ctrlKey && !event.altKey && !event.metaKey && 
          event.key.length === 1 && 
          !(event.target instanceof HTMLInputElement)) {
        const searchInput = document.querySelector('input[placeholder*="Search"]') as HTMLInputElement;
        if (searchInput) {
          searchInput.focus();
          searchInput.value = event.key;
          setSearchTerm(event.key);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedTab, searchTerm]);

  const handleShortcutAction = (actionType: 'print' | 'complete' | 'view' | 'cancel') => {
    let targetKOTs;
    
    // Use all KOTs, not filtered by current tab
    if (actionType === 'cancel') {
      targetKOTs = kots.filter(kot => kot.status === 'cancelled');
    } else {
      targetKOTs = kots.filter(kot => kot.status === 'active');
    }
    
    if (targetKOTs.length === 0) {
      const statusText = actionType === 'cancel' ? 'cancelled' : 'active';
      toast({
        title: `No ${statusText.charAt(0).toUpperCase() + statusText.slice(1)} KOTs`,
        description: `No ${statusText} KOTs found for ${actionType} action`,
        variant: "destructive"
      });
      return;
    }

    if (targetKOTs.length === 1) {
      // Single KOT - execute action directly
      executeAction(actionType, targetKOTs[0].kotNumber);
    } else {
      // Multiple KOTs - show table selection dialog
      setPendingAction({ type: actionType });
      setShowTableSelectionDialog(true);
    }
  };

  const executeAction = (actionType: 'print' | 'complete' | 'view' | 'cancel', kotId: string) => {
    switch (actionType) {
      case 'print':
        handlePrintBill(kotId);
        break;
      case 'complete':
        handleCompleteOrder(kotId);
        break;
      case 'view':
        handleViewDetails(kotId);
        break;
      case 'cancel':
        handleViewDetails(kotId); // For cancelled KOTs, just view details
        break;
    }
  };

  const loadKOTs = () => {
    const allKOTs = kotStorage.getAllKOTs();
    setKots(allKOTs);
    setKotStats(kotStorage.getKOTStats());
  };

  // Mock KOT data (fallback)
  const mockKots = [
    {
      id: "KOT001",
      tableNumber: 3,
      orderNumber: "#ORD001",
      customerName: "Raj Kumar",
      waiter: "Sunita Devi",
      items: [
        { name: "Chicken Biryani", quantity: 2, price: 320, status: "preparing", priority: "normal" },
        { name: "Paneer Butter Masala", quantity: 1, price: 280, status: "ready", priority: "normal" },
        { name: "Garlic Naan", quantity: 3, price: 45, status: "preparing", priority: "normal" }
      ],
      totalItems: 6,
      totalAmount: 1055, // (320*2) + (280*1) + (45*3) = 640 + 280 + 135 = 1055
      status: "preparing",
      createdAt: "12:30 PM",
      orderTime: "12:30 PM",
      estimatedTime: "15 mins",
      specialInstructions: "Less spicy biryani",
      priority: "normal"
    },
    {
      id: "KOT002",
      tableNumber: 7,
      orderNumber: "#ORD002",
      customerName: "Priya Sharma",
      waiter: "Raj Kumar",
      items: [
        { name: "Mutton Curry", quantity: 1, price: 450, status: "ready", priority: "high" },
        { name: "Jeera Rice", quantity: 2, price: 120, status: "ready", priority: "normal" },
        { name: "Raita", quantity: 1, price: 80, status: "ready", priority: "normal" }
      ],
      totalItems: 4,
      totalAmount: 770, // (450*1) + (120*2) + (80*1) = 450 + 240 + 80 = 770
      status: "ready",
      createdAt: "12:45 PM",
      orderTime: "12:45 PM",
      completedAt: "1:15 PM",
      specialInstructions: "",
      priority: "high"
    },
    {
      id: "KOT003",
      tableNumber: 5,
      orderNumber: "#ORD003",
      customerName: "Rohit Gupta",
      waiter: "Sunita Devi",
      items: [
        { name: "Dal Makhani", quantity: 2, price: 240, status: "completed", priority: "normal" },
        { name: "Butter Naan", quantity: 4, price: 55, status: "completed", priority: "normal" },
        { name: "Lassi", quantity: 2, price: 90, status: "completed", priority: "normal" }
      ],
      totalItems: 8,
      totalAmount: 880, // (240*2) + (55*4) + (90*2) = 480 + 220 + 180 = 880
      status: "completed",
      createdAt: "11:15 AM",
      orderTime: "11:15 AM",
      completedAt: "11:45 AM",
      specialInstructions: "Extra butter on naan",
      priority: "normal"
    },
    {
      id: "KOT004",
      tableNumber: 2,
      orderNumber: "#ORD004",
      customerName: "Anjali Singh",
      waiter: "Raj Kumar",
      items: [
        { name: "Chicken Tikka", quantity: 1, price: 350, status: "cancelled", priority: "normal" },
        { name: "Mint Chutney", quantity: 2, price: 25, status: "cancelled", priority: "normal" }
      ],
      totalItems: 3,
      totalAmount: 400, // (350*1) + (25*2) = 350 + 50 = 400
      status: "cancelled",
      createdAt: "1:20 PM",
      orderTime: "1:20 PM",
      cancelledAt: "1:25 PM",
      cancelReason: "Customer cancelled order",
      specialInstructions: "",
      priority: "normal"
    }
  ];

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active": return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "completed": return "bg-green-100 text-green-800 border-green-200";
      case "cancelled": return "bg-red-100 text-red-800 border-red-200";
      default: return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "active": return <Clock className="h-4 w-4" />;
      case "completed": return <CheckCircle className="h-4 w-4" />;
      case "cancelled": return <XCircle className="h-4 w-4" />;
      default: return <AlertCircle className="h-4 w-4" />;
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "high": return "bg-red-500";
      case "medium": return "bg-yellow-500";
      case "low": return "bg-green-500";
      default: return "bg-gray-500";
    }
  };

  const getFilteredKOTs = () => {
    let filtered = kots;
    
    if (selectedTab === "active") {
      filtered = kots.filter(kot => kot.status === "active");
    } else if (selectedTab === "completed") {
      filtered = kots.filter(kot => kot.status === "completed");
    } else if (selectedTab === "cancelled") {
      filtered = kots.filter(kot => kot.status === "cancelled");
    }

    if (searchTerm) {
      filtered = filtered.filter(kot => 
        kot.kotNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
        kot.tableId.toLowerCase().includes(searchTerm.toLowerCase()) ||
        kot.items.some((item: any) => item.name.toLowerCase().includes(searchTerm.toLowerCase()))
      );
    }

    return filtered;
  };

  const handleStatusUpdate = (kotId: string, newStatus: string) => {
    // Update KOT status in storage
    const success = kotStorage.updateKOTStatus(kotId, newStatus as 'active' | 'completed' | 'cancelled');
    
    if (success) {
      toast({
        title: "Status Updated",
        description: `KOT ${kotId} status updated to ${newStatus}`,
      });
      loadKOTs(); // Reload KOTs to reflect changes
    } else {
      toast({
        title: "Update Failed",
        description: `Failed to update KOT ${kotId} status`,
        variant: "destructive"
      });
    }
  };

  const handleCompleteOrder = (kotId: string) => {
    try {
      // Complete the KOT
      kotStorage.completeKOT(kotId);
      
      toast({
        title: "Order Completed!",
        description: `KOT #${kotId} has been completed successfully`,
      });
      
      // Reload KOTs to reflect changes
      loadKOTs();
    } catch (error) {
      console.error('Failed to complete KOT:', error);
      toast({
        title: "Error",
        description: "Failed to complete order. Please try again.",
        variant: "destructive"
      });
    }
  };

  // Generate KOT content for printing
  const generateKOTContent = (kot: any): string => {
    const currentDate = new Date().toLocaleDateString('en-IN');
    const currentTime = new Date().toLocaleTimeString('en-IN');

    const itemsSection = kot.items.map((item: any) =>
      `<tr>
        <td>${item.name}</td>
        <td>${item.quantity}</td>
        <td>-</td>
      </tr>`
    ).join('');

    const instructionsSection = kot.specialInstructions ?
      `<div style="margin: 20px 0;">
        <strong>Special Instructions:</strong> ${kot.specialInstructions}
      </div>` : '';

    return `<!DOCTYPE html>
<html>
<head>
  <title>KOT - Table ${kot.tableNumber}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 20px; }
    .header { text-align: center; margin-bottom: 20px; }
    .restaurant-name { font-size: 24px; font-weight: bold; }
    .kot-info { margin: 20px 0; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
    th { background-color: #f2f2f2; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <div class="header">
    <div class="restaurant-name">🥢 Zaika</div>
    <div>Mumbai Style Chinese & Indian</div>
    <div style="margin-top: 10px; font-size: 16px; font-weight: bold;">KITCHEN ORDER TICKET</div>
  </div>

  <div class="kot-info">
    <strong>KOT No:</strong> ${kot.id}<br>
    <strong>Table:</strong> ${kot.tableNumber}<br>
    <strong>Date:</strong> ${currentDate}<br>
    <strong>Time:</strong> ${currentTime}
  </div>

  <table>
    <thead>
      <tr>
        <th>Item</th>
        <th>Qty</th>
        <th>Special Notes</th>
      </tr>
    </thead>
    <tbody>
      ${itemsSection}
    </tbody>
  </table>

  ${instructionsSection}

  <div style="text-align: center; margin-top: 20px;">
    <p><strong>Total Items: ${kot.items.reduce((sum: number, item: any) => sum + item.quantity, 0)}</strong></p>
    <p>Please prepare items as per order</p>
  </div>
</body>
</html>`;
  };

  const handlePrintBill = (kotId: string) => {
    const kot = kots.find(k => k.kotNumber === kotId);
    if (!kot) {
      toast({
        title: "Error",
        description: "KOT not found",
        variant: "destructive"
      });
      return;
    }

    // Set the KOT for printing and show customer dialog
    setKotForPrint(kot);
    setShowCustomerDialog(true);
  };

  const handleCustomerSelection = (customer: any) => {
    setSelectedCustomer(customer);
    setShowCustomerDialog(false);
    setShowPaymentMethodDialog(true);
  };

  const handlePaymentMethodSelection = (paymentMethod: PaymentMethod) => {
    setSelectedPaymentMethod(paymentMethod);
    setShowPaymentMethodDialog(false);
    
    // Now print the bill with customer and payment method
    printBillWithCustomerAndPayment();
  };

  const printBillWithCustomerAndPayment = async () => {
    if (!kotForPrint) return;

    try {
              // Print bill using unified print service
        const success = await PrintService.printBill(kotForPrint, selectedCustomer, {
          includeGST,
          paymentMethod: selectedPaymentMethod,
          discount: kotForPrint.discount || 0,
          discountType: kotForPrint.discountType || 'percentage'
        });

      if (success) {
        // Calculate discount amount
        const discountAmount = kotForPrint.discount && kotForPrint.discountType 
          ? (kotForPrint.discountType === 'percentage' 
              ? (kotForPrint.totalAmount * kotForPrint.discount) / 100 
              : kotForPrint.discount)
          : 0;

        // Calculate final amount considering GST and discount
        const gstSettings = gstSettingsManager.getGSTSettings();
        let subtotalAfterDiscount = kotForPrint.totalAmount - discountAmount;
        let gstAmount = 0;
        let finalAmount = subtotalAfterDiscount;
        
        if (includeGST && gstSettings.enabled) {
          gstAmount = (subtotalAfterDiscount * gstSettings.totalGSTRate) / 100;
          finalAmount = subtotalAfterDiscount + gstAmount;
        }

        // Add customer order to records if customer is selected
        if (selectedCustomer) {
          customerManager.addCustomerOrder({
            customerId: selectedCustomer.id,
            orderId: kotForPrint.kotNumber,
            tableId: kotForPrint.tableId,
            kotNumber: kotForPrint.kotNumber,
            amount: kotForPrint.totalAmount,
            items: kotForPrint.items.map(item => ({
              name: item.name,
              quantity: item.quantity,
              price: item.price * item.quantity
            }))
          });
        }

        // Add sale to sales tracking with discount
        salesManager.addSale({
          orderId: kotForPrint.kotNumber,
          tableId: kotForPrint.tableId,
          amount: kotForPrint.totalAmount,
          items: kotForPrint.items.map(item => ({
            name: item.name,
            quantity: item.quantity,
            price: item.price
          })),
          paymentMethod: mapPaymentMethodForSale(selectedPaymentMethod),
          customer: selectedCustomer ? {
            id: selectedCustomer.id,
            name: selectedCustomer.name,
            phone: selectedCustomer.phone
          } : undefined,
          discount: discountAmount,
          discountType: kotForPrint.discountType || 'percentage',
          gst: gstAmount,
          finalAmount: Math.round(finalAmount)
        });

        // Trigger immediate Firebase sync for real-time updates
        try {
          await salesFirebaseSync.syncCurrentSales();
          await salesFirebaseSync.syncRealtimeStats();
          console.log('✅ Firebase sync triggered immediately after sale');
        } catch (error) {
          console.error('❌ Failed to trigger immediate Firebase sync:', error);
        }

        const kotDescription = `Bill for KOT #${kotForPrint.kotNumber} printed`;

        toast({
          title: "Bill Printed Successfully!",
          description: selectedCustomer
            ? `${kotDescription} for ${selectedCustomer.name}`
            : kotDescription,
        });
      } else {
        throw new Error("Print service failed");
      }
    } catch (error) {
      toast({
        title: "Print Error",
        description: "Failed to print bill. Please try again.",
        variant: "destructive"
      });
    } finally {
      // Reset state
      setKotForPrint(null);
      setSelectedCustomer(null);
      setSelectedPaymentMethod('cash');
    }
  };

  const handleViewDetails = (kotId: string) => {
    const kot = kots.find(k => k.kotNumber === kotId);
    if (kot) {
      setSelectedKOT(kot);
      setIsKOTDetailsOpen(true);
    }
  };

  const filteredKOTs = getFilteredKOTs();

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
              <h1 className="text-lg sm:text-xl font-bold text-gray-900 truncate">KOT Management</h1>
              <p className="text-xs sm:text-sm text-gray-500 truncate">Kitchen Order Ticket management</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => window.location.reload()}
              className="text-gray-600"
            >
              <RefreshCw className="h-4 w-4 sm:h-5 sm:w-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                const oldKOTs = kotStorage.getOldKOTs();
                if (oldKOTs.length === 0) {
                  toast({
                    title: "No Old KOTs",
                    description: "No KOTs older than 24 hours found.",
                    variant: "default",
                  });
                  return;
                }
                
                const result = kotStorage.cleanupOldKOTs();
                loadKOTs();
                toast({
                  title: "Old KOTs Cleaned",
                  description: `${result.deletedCount} KOTs older than 24 hours have been deleted.`,
                  variant: "default",
                });
              }}
              className="text-orange-600"
              title="Clean up KOTs older than 24 hours"
            >
              <Trash2 className="h-4 w-4 sm:h-5 sm:w-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                kotStorage.clearAllKOTs();
                loadKOTs();
                toast({
                  title: "KOTs Cleared",
                  description: "All KOTs have been cleared for testing",
                });
              }}
              className="text-red-600"
              title="Clear all KOTs (for testing)"
            >
              <X className="h-4 w-4 sm:h-5 sm:w-5" />
            </Button>
          </div>
        </div>
      </div>

      <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
        {/* Debug Info removed as requested */}

        {/* KOT Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          <Card className="bg-gradient-to-r from-blue-500 to-blue-600 text-white">
            <CardContent className="p-3 sm:p-4 text-center">
              <p className="text-lg sm:text-2xl font-bold">{kotStats.total}</p>
              <p className="text-xs sm:text-sm text-blue-100">Total KOTs</p>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-r from-yellow-500 to-yellow-600 text-white">
            <CardContent className="p-3 sm:p-4 text-center">
              <p className="text-lg sm:text-2xl font-bold">{kotStats.active}</p>
              <p className="text-xs sm:text-sm text-yellow-100">Active</p>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-r from-green-500 to-green-600 text-white">
            <CardContent className="p-3 sm:p-4 text-center">
              <p className="text-lg sm:text-2xl font-bold">{kotStats.completed}</p>
              <p className="text-xs sm:text-sm text-green-100">Completed</p>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-r from-red-500 to-red-600 text-white">
            <CardContent className="p-3 sm:p-4 text-center">
              <p className="text-lg sm:text-2xl font-bold">{kotStats.cancelled}</p>
              <p className="text-xs sm:text-sm text-red-100">Cancelled</p>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-r from-orange-500 to-orange-600 text-white">
            <CardContent className="p-3 sm:p-4 text-center">
              <p className="text-lg sm:text-2xl font-bold">{kotStorage.getOldKOTs().length}</p>
              <p className="text-xs sm:text-sm text-orange-100">Old KOTs (24h+)</p>
            </CardContent>
          </Card>
        </div>

        {/* Search */}
        <Card>
          <CardContent className="p-4">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search by KOT ID, table number, or item name... (Type directly to search)"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </CardContent>
        </Card>

        {/* KOT Tabs */}
        <Tabs value={selectedTab} onValueChange={setSelectedTab}>
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="all">All KOTs</TabsTrigger>
            <TabsTrigger value="active">Active</TabsTrigger>
            <TabsTrigger value="completed">Completed</TabsTrigger>
            <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
          </TabsList>

          <TabsContent value={selectedTab} className="mt-6">
            <div className="space-y-4">
              {filteredKOTs.map((kot) => (
                <Card key={kot.id} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-4 sm:p-6">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between mb-4 gap-3 sm:gap-4">
                      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                        <div className="flex items-center gap-2 shrink-0">
                          <FileText className="h-4 w-4 sm:h-5 sm:w-5 text-gray-600" />
                          <span className="font-bold text-base sm:text-lg">{kot.kotNumber}</span>
                        </div>
                        <Badge className={`${getStatusColor(kot.status)} flex items-center gap-1 text-xs`}>
                          {getStatusIcon(kot.status)}
                          {kot.status.charAt(0).toUpperCase() + kot.status.slice(1)}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 justify-end sm:justify-start">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleViewDetails(kot.kotNumber)}
                          className="flex items-center gap-1 text-xs sm:text-sm h-8 sm:h-9"
                          title="View Details (Ctrl+V)"
                        >
                          <Eye className="h-3 w-3 sm:h-4 sm:w-4" />
                          <span className="hidden sm:inline">View</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handlePrintBill(kot.kotNumber)}
                          className="flex items-center gap-1 text-xs sm:text-sm h-8 sm:h-9"
                          title="Print Bill (Ctrl+P)"
                        >
                          <Printer className="h-3 w-3 sm:h-4 sm:w-4" />
                          <span className="hidden sm:inline">Print Bill</span>
                        </Button>
                        {kot.status === "active" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleCompleteOrder(kot.kotNumber)}
                            className="flex items-center gap-1 text-xs sm:text-sm h-8 sm:h-9 text-green-600 border-green-600 hover:bg-green-50"
                            title="Complete Order (Ctrl+C)"
                          >
                            <CheckCircle className="h-3 w-3 sm:h-4 sm:w-4" />
                            <span className="hidden sm:inline">Complete</span>
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
                      <div>
                        <p className="text-xs sm:text-sm text-gray-500">Table</p>
                        <p className="font-medium text-sm sm:text-base">Table {kot.tableId}</p>
                        <p className="text-xs sm:text-sm text-gray-600">KOT: {kot.kotNumber}</p>
                      </div>

                      <div>
                        <p className="text-xs sm:text-sm text-gray-500">Order Details</p>
                        <p className="font-medium text-sm sm:text-base truncate">{kot.items.length} items</p>
                        <p className="text-xs sm:text-sm text-gray-600 truncate">₹{kot.totalAmount}</p>
                        {kot.discount && kot.discountType && (
                          <p className="text-xs sm:text-sm text-red-600 font-medium">
                            Discount: {kot.discountType === 'percentage' ? `${kot.discount}%` : `₹${kot.discount}`}
                          </p>
                        )}
                      </div>

                      <div className="sm:col-span-2 lg:col-span-1">
                        <p className="text-xs sm:text-sm text-gray-500">Timing</p>
                        <p className="font-medium text-sm sm:text-base">{new Date(kot.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</p>
                        <p className="text-xs sm:text-sm text-gray-600">{new Date(kot.createdAt).toLocaleDateString('en-IN')}</p>
                        {kot.updatedAt && kot.updatedAt !== kot.createdAt && (
                          <p className="text-xs sm:text-sm text-blue-600">Updated: {new Date(kot.updatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</p>
                        )}
                      </div>
                    </div>

                    <div className="mb-4">
                      <p className="text-xs sm:text-sm text-gray-500 mb-2">Items ({kot.items.length})</p>
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                        {kot.items.map((item, index) => (
                          <div key={index} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                            <div className="flex items-center gap-2 min-w-0 flex-1 pr-2">
                              <span className="text-xs sm:text-sm font-medium shrink-0">{item.quantity}x</span>
                              <span className="text-xs sm:text-sm truncate">{item.name}</span>
                            </div>
                            <div className="text-xs sm:text-sm text-gray-600 shrink-0">
                              ₹{item.price}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {kot.specialInstructions && (
                      <div className="mb-4">
                        <p className="text-xs sm:text-sm text-gray-500">Special Instructions</p>
                        <p className="text-xs sm:text-sm text-orange-600 bg-orange-50 p-2 rounded">
                          {kot.specialInstructions}
                        </p>
                      </div>
                    )}

                    {kot.cancelReason && (
                      <div className="mb-4">
                        <p className="text-sm text-gray-500">Cancel Reason</p>
                        <p className="text-sm text-red-600 bg-red-50 p-2 rounded">
                          {kot.cancelReason}
                        </p>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between pt-4 border-t gap-3 sm:gap-4">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <Users className="h-3 w-3 sm:h-4 sm:w-4 text-gray-400 shrink-0" />
                        <span className="text-xs sm:text-sm text-gray-600 truncate">Table {kot.tableId}</span>
                        <Package className="h-3 w-3 sm:h-4 sm:w-4 text-gray-400 ml-2 shrink-0" />
                        <span className="text-xs sm:text-sm text-gray-600 truncate">{kot.items.length} items</span>
                      </div>

                      {kot.status === "active" && (
                        <div className="flex gap-2 shrink-0 justify-end sm:justify-start">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleStatusUpdate(kot.kotNumber, "cancelled")}
                            className="text-red-600 border-red-600 hover:bg-red-50 text-xs sm:text-sm h-8 sm:h-9"
                          >
                            <span className="hidden sm:inline">Cancel</span>
                            <span className="sm:hidden">Cancel</span>
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {filteredKOTs.length === 0 && (
              <Card>
                <CardContent className="p-12 text-center">
                  <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-500">No KOTs found matching your criteria</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* KOT Details Dialog */}
      <Dialog open={isKOTDetailsOpen} onOpenChange={setIsKOTDetailsOpen}>
        <DialogContent className="max-w-lg sm:max-w-2xl max-h-[95vh] w-[95vw] sm:w-full overflow-hidden flex flex-col">
          <DialogHeader className="flex-shrink-0 pb-4">
            <DialogTitle className="flex items-center gap-2 text-lg">
              <FileText className="h-5 w-5" />
              KOT Details - {selectedKOT?.id}
            </DialogTitle>
          </DialogHeader>

          {selectedKOT && (
            <>
              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto space-y-4 pr-2">
              {/* KOT Header Info */}
              <div className="grid grid-cols-2 gap-4 p-4 bg-gray-50 rounded-lg">
                <div>
                  <p className="text-sm text-gray-600">KOT Number</p>
                  <p className="font-semibold">{selectedKOT.kotNumber}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Status</p>
                  <Badge className={`${getStatusColor(selectedKOT.status)}`}>
                    {selectedKOT.status.charAt(0).toUpperCase() + selectedKOT.status.slice(1)}
                  </Badge>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Table</p>
                  <p className="font-semibold">Table {selectedKOT.tableId}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Total Amount</p>
                  <p className="font-semibold text-green-600">₹{selectedKOT.totalAmount}</p>
                </div>
                {selectedKOT.discount && selectedKOT.discountType && (
                  <div>
                    <p className="text-sm text-gray-600">Discount</p>
                    <p className="font-semibold text-red-600">
                      {selectedKOT.discountType === 'percentage' ? `${selectedKOT.discount}%` : `₹${selectedKOT.discount}`}
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-sm text-gray-600">Created</p>
                  <p className="font-semibold">{new Date(selectedKOT.createdAt).toLocaleString('en-IN')}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Last Updated</p>
                  <p className="font-semibold">{new Date(selectedKOT.updatedAt).toLocaleString('en-IN')}</p>
                </div>
              </div>

              {/* Items List */}
              <div>
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <Utensils className="h-4 w-4" />
                  Ordered Items ({selectedKOT.items.length})
                </h3>
                <div className="space-y-2">
                  {selectedKOT.items.map((item: any, index: number) => (
                    <div key={index} className="flex flex-col sm:flex-row sm:justify-between sm:items-center p-3 bg-white border rounded-lg gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm sm:text-base truncate">
                          {item.name} {(item.nonVeg || item.egg) ? '🔴' : (item.veg ? '🟢' : '⚪')}
                        </p>
                        <p className="text-xs sm:text-sm text-gray-600">Qty: {item.quantity}</p>
                        {item.spicy > 0 && (
                          <p className="text-xs text-red-600 mt-1">Spicy Level: {item.spicy}</p>
                        )}
                      </div>
                      <div className="text-left sm:text-right flex-shrink-0">
                        <p className="font-semibold text-sm sm:text-base">₹{item.price * item.quantity}</p>
                        <p className="text-xs sm:text-sm text-gray-600">₹{item.price} each</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Special Instructions */}
              {selectedKOT.specialInstructions && (
                <div className="p-4 bg-orange-50 rounded-lg">
                  <h3 className="font-semibold mb-2 text-orange-800">Special Instructions</h3>
                  <p className="text-orange-700">{selectedKOT.specialInstructions}</p>
                </div>
              )}

              {/* KOT Versions */}
              {selectedKOT.versions && selectedKOT.versions.length > 1 && (
                <div className="p-4 bg-blue-50 rounded-lg">
                  <h3 className="font-semibold mb-2 text-blue-800">Order History</h3>
                  <p className="text-blue-700 text-sm">
                    This KOT has {selectedKOT.versions.length} versions (orders added at different times)
                  </p>
                </div>
              )}
              </div>

              {/* Fixed Action Buttons */}
              <div className="flex-shrink-0 flex flex-wrap gap-2 pt-4 border-t mt-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePrintBill(selectedKOT.kotNumber)}
                  className="flex items-center gap-1 text-xs sm:text-sm"
                >
                  <Printer className="h-3 w-3 sm:h-4 sm:w-4" />
                  <span className="hidden sm:inline">Print Bill</span>
                  <span className="sm:hidden">Print Bill</span>
                </Button>
                {selectedKOT.status === "active" && (
                  <>
                    <Button
                      size="sm"
                      onClick={() => {
                        handleStatusUpdate(selectedKOT.kotNumber, "completed");
                        setIsKOTDetailsOpen(false);
                      }}
                      className="flex items-center gap-1 bg-green-600 hover:bg-green-700 text-xs sm:text-sm"
                    >
                      <CheckCircle className="h-3 w-3 sm:h-4 sm:w-4" />
                      <span className="hidden sm:inline">Mark Completed</span>
                      <span className="sm:hidden">Complete</span>
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        handleStatusUpdate(selectedKOT.kotNumber, "cancelled");
                        setIsKOTDetailsOpen(false);
                      }}
                      className="flex items-center gap-1 text-xs sm:text-sm"
                    >
                      <XCircle className="h-3 w-3 sm:h-4 sm:w-4" />
                      <span className="hidden sm:inline">Cancel</span>
                      <span className="sm:hidden">Cancel</span>
                    </Button>
                  </>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Customer Selection Dialog */}
      <CustomerSelectionDialog
        isOpen={showCustomerDialog}
        onClose={() => {
          setShowCustomerDialog(false);
          setKotForPrint(null);
        }}
        onCustomerSelect={handleCustomerSelection}
        title="Select Customer for Bill"
        description="Choose a customer for this bill or continue without customer"
      />

      {/* Payment Method Dialog */}
      <PaymentMethodDialog
        open={showPaymentMethodDialog}
        onClose={() => {
          setShowPaymentMethodDialog(false);
          setKotForPrint(null);
          setSelectedCustomer(null);
        }}
        onSelect={handlePaymentMethodSelection}
        title="Select Payment Method"
      />

      {/* Table Selection Dialog */}
      <Dialog open={showTableSelectionDialog} onOpenChange={setShowTableSelectionDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Select Table</DialogTitle>
            <DialogDescription>
              Multiple active KOTs found. Select a table to {pendingAction?.type}:
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-3 max-h-60 overflow-y-auto">
            {kots
              .filter(kot => pendingAction?.type === 'cancel' ? kot.status === 'cancelled' : kot.status === 'active')
              .map((kot) => (
                <Button
                  key={kot.kotNumber}
                  variant="outline"
                  className="w-full justify-start text-left h-auto p-3"
                  onClick={() => {
                    if (pendingAction) {
                      executeAction(pendingAction.type, kot.kotNumber);
                    }
                    setShowTableSelectionDialog(false);
                    setPendingAction(null);
                  }}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-semibold">
                      {kot.tableId}
                    </div>
                    <div className="flex-1">
                      <div className="font-medium">Table {kot.tableId}</div>
                      <div className="text-sm text-gray-500">
                        KOT: {kot.kotNumber} • {kot.items.length} items • ₹{kot.totalAmount}
                      </div>
                    </div>
                    <div className="text-xs text-gray-400">
                      {pendingAction?.type === 'print' && <Printer className="h-4 w-4" />}
                      {pendingAction?.type === 'complete' && <CheckCircle className="h-4 w-4" />}
                      {pendingAction?.type === 'view' && <Eye className="h-4 w-4" />}
                      {pendingAction?.type === 'cancel' && <Eye className="h-4 w-4" />}
                    </div>
                  </div>
                </Button>
              ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminKOTManagement;
