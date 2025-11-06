import { useState, useEffect } from "react";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { gstSettingsManager, GSTSettings } from "@/utils/gstSettings";
import {
  ArrowLeft,
  Users,
  Clock,
  DollarSign,
  Plus,
  CheckCircle,
  Receipt,
  Utensils,
  FileText,
  Printer,
  Calculator,
  Loader2,
  Percent,
  CreditCard,
  Smartphone,
  Globe,
  XCircle
} from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { Logo } from "@/components/ui/logo";
import { kotStorage } from "@/utils/kotStorage";
import { useToast } from "@/hooks/use-toast";
import CustomerSelectionDialog from "@/components/CustomerSelectionDialog";
import { Customer, customerManager } from "@/utils/customerStorage";
import PrintService from "@/services/printService";
import EnhancedPaymentMethodDialog, { EnhancedPaymentMethod, SplitPayment, OwnerSettlement } from "@/components/EnhancedPaymentMethodDialog";
import { getFormattedBusinessDateTime } from "@/utils/businessDateUtils";
import { salesManager } from "@/utils/salesStorage";
import DiscountDialog from "@/components/DiscountDialog";
import { salesFirebaseSync } from "@/services/salesFirebaseSync";
import { deductInventoryForOrder, checkLowStockAlerts, testInventoryIntegration, restoreInventoryForCancelledOrder } from "@/utils/inventoryOrderIntegration";

// Helper function to trigger immediate Firebase sync
const triggerFirebaseSync = async () => {
  try {
    await salesFirebaseSync.syncCurrentSales();
    await salesFirebaseSync.syncRealtimeStats();
    console.log('✅ Firebase sync triggered immediately after sale');
  } catch (error) {
    console.error('❌ Failed to trigger immediate Firebase sync:', error);
  }
};

// Utility function to clear inventory processed flags for a table
const clearInventoryProcessedFlag = (tableId: string) => {
  // Clear all inventory processed flags for this table (both old and new format)
  const keys = Object.keys(localStorage);
  keys.forEach(key => {
    if (key.startsWith(`inventory_processed_${tableId}_`) || key === `inventory_processed_table_${tableId}`) {
      localStorage.removeItem(key);
      console.log(`🧹 DEBUG: Removed flag: ${key}`);
    }
  });
  console.log(`🧹 DEBUG: Cleared all inventory processed flags for table ${tableId}`);
};

// Persistent GST setting utility
const GST_PREFERENCE_KEY = 'admin_gst_preference';

const getGSTPreference = (): boolean => {
  const saved = localStorage.getItem(GST_PREFERENCE_KEY);
  return saved !== null ? JSON.parse(saved) : true; // Default to true
};

const setGSTPreference = (includeGST: boolean): void => {
  localStorage.setItem(GST_PREFERENCE_KEY, JSON.stringify(includeGST));
};

const AdminTableDetails = () => {
  const navigate = useNavigate();
  const { tableId } = useParams();
  const { toast } = useToast();

  // Global Escape key handler for back navigation
  useEscapeKey("/admin/tables");
  const [tableData, setTableData] = useState<any>(null);
  const [allKOTs, setAllKOTs] = useState<any[]>([]);
  const [showCustomerDialog, setShowCustomerDialog] = useState(false);
  const [showPaymentMethodDialog, setShowPaymentMethodDialog] = useState(false);
  const [isPrintingBill, setIsPrintingBill] = useState(false);
  const [isPrintingKOT, setIsPrintingKOT] = useState(false);
  const [includeGST, setIncludeGST] = useState(getGSTPreference()); // GST toggle state with persistence
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<EnhancedPaymentMethod>('cash');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedKOTForPrint, setSelectedKOTForPrint] = useState<any>(null); // Store KOT for printing
  const [printingKOTIds, setPrintingKOTIds] = useState<Set<string>>(new Set()); // Track which specific KOTs are being printed
  const [printingBillIds, setPrintingBillIds] = useState<Set<string>>(new Set()); // Track which specific bills are being printed
  const [gstSettings, setGSTSettings] = useState<GSTSettings>(
    gstSettingsManager.getGSTSettings()
  );
  const [showDiscountDialog, setShowDiscountDialog] = useState(false);
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [showSettleBillDialog, setShowSettleBillDialog] = useState(false);
  const [hasUnsettledBill, setHasUnsettledBill] = useState(false);
  const [showCancelBillDialog, setShowCancelBillDialog] = useState(false);
const [settleBillOption, setSettleBillOption] = useState<'print' | 'leave'>('leave');
  // Flag to indicate we are in a print-only flow that requires customer selection
  const [isPrintOnlyCustomerFlow, setIsPrintOnlyCustomerFlow] = useState(false);

  useEffect(() => {
    if (tableId) {
      // Get all active KOTs for this table
      const activeKOTs = kotStorage.getAllActiveKOTsForTable(tableId);

      if (activeKOTs.length > 0) {
        setAllKOTs(activeKOTs);

        // Use the first KOT for main table data (for backward compatibility)
        const primaryKOT = activeKOTs[0];

        // Calculate total items and amount across all KOTs
        const totalItems = activeKOTs.reduce((sum, kot) => sum + kot.items.length, 0);
        const totalAmount = activeKOTs.reduce((sum, kot) => sum + kot.totalAmount, 0);

        setTableData({
          id: tableId,
          capacity: 4, // Default capacity
          guests: totalItems,
          status: "occupied",
          orderTime: new Date(primaryKOT.createdAt).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
          }),
          kotNumber: primaryKOT.kotNumber,
          orders: primaryKOT.items.map((item: any, index: number) => ({
            id: index + 1,
            name: item.name,
            quantity: item.quantity,
            price: item.price,
            status: "served" // Default status
          })),
          totalAmount: totalAmount, // Total across all KOTs
          createdAt: primaryKOT.createdAt,
          versions: primaryKOT.versions,
          kotCount: activeKOTs.length // Track number of KOTs
        });

        // Load existing discount from KOT
        if (primaryKOT.discount && primaryKOT.discountType) {
          setDiscount(primaryKOT.discount);
          setDiscountType(primaryKOT.discountType);
        }
      } else {
        // No active KOT found, redirect back
        navigate("/admin/tables");
      }
    }
  }, [tableId, navigate]);

  // Listen for GST settings changes
  useEffect(() => {
    const handleGSTSettingsChange = (event: CustomEvent<GSTSettings>) => {
      setGSTSettings(event.detail);
    };

    window.addEventListener('gstSettingsChanged', handleGSTSettingsChange as EventListener);

    return () => {
      window.removeEventListener('gstSettingsChanged', handleGSTSettingsChange as EventListener);
    };
  }, []);

  // Listen for GST settings changes
  useEffect(() => {
    const handleGSTSettingsChange = (event: CustomEvent<GSTSettings>) => {
      setGSTSettings(event.detail);
    };

    window.addEventListener('gstSettingsChanged', handleGSTSettingsChange as EventListener);

    return () => {
      window.removeEventListener('gstSettingsChanged', handleGSTSettingsChange as EventListener);
    };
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
          case 'a':
            event.preventDefault();
            // Add More Items
            navigate(`/admin/take-order?table=${tableId}&dine-in=true`);
            break;
          case 'k':
            event.preventDefault();
            // Print KOT
            if (!isPrintingKOT) {
              handlePrintKOT();
            }
            break;
          case 'p':
            event.preventDefault();
            // Print Bill
            if (!isPrintingBill) {
              handlePrintBill();
            }
            break;
          case 'c':
            event.preventDefault();
            // Complete Order - inline logic
            if (tableData && tableData.kotNumber) {
              kotStorage.completeKOT(tableData.kotNumber);
              toast({
                title: "Order Completed!",
                description: `Table ${tableId} order has been completed successfully`,
              });
              navigate("/admin/tables");
            }
            break;
          case 'g':
            event.preventDefault();
            // Toggle GST - inline logic
            const newGSTState = !includeGST;
            setIncludeGST(newGSTState);
            setGSTPreference(newGSTState);
            toast({
              title: `GST ${newGSTState ? 'Enabled' : 'Disabled'}`,
              description: `GST will be ${newGSTState ? 'included' : 'excluded'} in all future bills until changed`,
            });
            break;
          case 'd':
            event.preventDefault();
            // Open Discount Dialog
            setShowDiscountDialog(true);
            break;
          case 'r':
            event.preventDefault();
            // Remove Discount
            handleRemoveDiscount();
            break;
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [tableId, isPrintingKOT, isPrintingBill, includeGST, navigate, tableData, toast, showDiscountDialog]);

  // Check for unsettled bills
  useEffect(() => {
    if (tableId && allKOTs.length > 0) {
      // Check if any KOT has been printed but not settled
      const unsettledKOTs = allKOTs.filter(kot => {
        const printedBills = JSON.parse(localStorage.getItem('printedBills') || '[]');
        return printedBills.includes(kot.kotNumber);
      });
      
      setHasUnsettledBill(unsettledKOTs.length > 0);
    }
  }, [tableId, allKOTs, isPrintingBill]); // Added isPrintingBill dependency to update when printing completes



  const getTotalAmount = () => {
    const subtotal = tableData?.totalAmount || 0;
    const discountAmount = discountType === 'percentage' 
      ? (subtotal * discount) / 100 
      : discount;
    return subtotal - discountAmount;
  };

  const getDiscountAmount = () => {
    const subtotal = tableData?.totalAmount || 0;
    return discountType === 'percentage' 
      ? (subtotal * discount) / 100 
      : discount;
  };

  const handleApplyDiscount = (discountValue: number, discountTypeValue: 'percentage' | 'fixed') => {
    setDiscount(discountValue);
    setDiscountType(discountTypeValue);
    
    // Save discount to KOT storage
    if (tableData && tableData.kotNumber) {
      kotStorage.updateKOTDiscount(tableData.kotNumber, discountValue, discountTypeValue);
    }
    
    toast({
      title: "Discount Applied!",
      description: `Discount of ${discountTypeValue === 'percentage' ? `${discountValue}%` : `₹${discountValue}`} has been applied`,
    });
  };

  const handleRemoveDiscount = () => {
    if (discount > 0) {
      setDiscount(0);
      
      // Remove discount from KOT storage
      if (tableData && tableData.kotNumber) {
        kotStorage.removeKOTDiscount(tableData.kotNumber);
      }
      
      toast({
        title: "Discount Removed!",
        description: "Discount has been removed from the order",
      });
    } else {
      toast({
        title: "No Discount Applied",
        description: "There is no discount to remove",
        variant: "destructive"
      });
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "served": return "bg-green-100 text-green-700";
      case "preparing": return "bg-yellow-100 text-yellow-700";
      case "pending": return "bg-red-100 text-red-700";
      default: return "bg-gray-100 text-gray-700";
    }
  };

  // Handler for printing KOT for a specific bill
  const handlePrintKOTForSpecific = async (kot: any) => {
    const kotId = kot.kotNumber;
    
    // Add this KOT to printing set
    setPrintingKOTIds(prev => new Set(prev).add(kotId));
    
    try {
      const success = await PrintService.printKOT(kot);
      if (success) {
        toast({
          title: "KOT Printed Successfully!",
          description: `KOT #${kot.kotNumber} has been printed.`,
        });
      } else {
        throw new Error("Print service failed");
      }
    } catch (error) {
      console.error('Failed to print KOT:', error);
      toast({
        title: "Print Error",
        description: "Failed to print KOT. Please try again.",
        variant: "destructive"
      });
    } finally {
      // Remove this KOT from printing set
      setPrintingKOTIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(kotId);
        return newSet;
      });
    }
  };

  // Handler for printing bill for a specific KOT
  const handlePrintBillForSpecific = (kot: any) => {
    console.log('🖨️ [AdminTableDetails] === PRINT BILL FOR SPECIFIC KOT ===');
    console.log('🖨️ [AdminTableDetails] KOT:', kot.kotNumber);
    console.log('🖨️ [AdminTableDetails] Table ID:', tableId);
    console.log('🖨️ [AdminTableDetails] Is delivery table?', tableId && typeof tableId === 'string' && /^d/i.test(tableId));
    
    // Store the selected KOT for printing
    setSelectedKOTForPrint(kot);
    
    // Add to printing bills set
    setPrintingBillIds(prev => new Set(prev).add(kot.kotNumber));
    
    // For delivery tables (D*), require customer selection before printing
    if (tableId && typeof tableId === 'string' && /^d/i.test(tableId)) {
      console.log('🎯 [AdminTableDetails] Delivery table detected - showing customer dialog');
      setIsPrintOnlyCustomerFlow(true);
      setShowCustomerDialog(true);
      console.log('🎯 [AdminTableDetails] Customer dialog state set to true');
    } else {
      console.log('🖨️ [AdminTableDetails] Non-delivery table - printing directly');
      // Print bill immediately without showing payment dialog
      printBillOnly();
    }
  };

  // Handler for completing a specific KOT
  const handleCompleteKOT = (kotNumber: string) => {
    try {
      kotStorage.completeKOT(kotNumber);

      // Refresh the data
      const activeKOTs = kotStorage.getAllActiveKOTsForTable(tableId);
      if (activeKOTs.length > 0) {
        setAllKOTs(activeKOTs);
        // Update table data with remaining KOTs
        const totalAmount = activeKOTs.reduce((sum, kot) => sum + kot.totalAmount, 0);
        setTableData(prev => ({
          ...prev,
          totalAmount,
          kotCount: activeKOTs.length
        }));
      } else {
        // No more active KOTs, redirect back to tables
        navigate("/admin/tables");
      }

      toast({
        title: "Order Completed!",
        description: `KOT #${kotNumber} has been completed.`,
      });
    } catch (error) {
      console.error('Failed to complete KOT:', error);
      toast({
        title: "Error",
        description: "Failed to complete order. Please try again.",
        variant: "destructive"
      });
    }
  };

  // Handler for completing all orders for this table
  const handleCompleteAllOrders = () => {
    try {
      // Complete all KOTs for this table
      allKOTs.forEach(kot => {
        kotStorage.completeKOT(kot.kotNumber);
      });

      toast({
        title: "All Orders Completed!",
        description: `All ${allKOTs.length} orders for Table ${tableId} have been completed.`,
      });

      // Navigate back to tables
      navigate("/admin/tables");
    } catch (error) {
      console.error('Failed to complete all orders:', error);
      toast({
        title: "Error",
        description: "Failed to complete all orders. Please try again.",
        variant: "destructive"
      });
    }
  };

  const handleCompleteOrder = () => {
    if (tableData && tableData.kotNumber) {
      kotStorage.completeKOT(tableData.kotNumber);
      toast({
        title: "Order Completed!",
        description: `Table ${tableId} order has been completed successfully`,
      });
      navigate("/admin/tables");
    }
  };

  // Handle GST toggle with persistence
  const handleGSTToggle = (checked: boolean) => {
    setIncludeGST(checked);
    setGSTPreference(checked);
    toast({
      title: `GST ${checked ? 'Enabled' : 'Disabled'}`,
      description: `GST will be ${checked ? 'included' : 'excluded'} in all future bills until changed`,
    });
  };

  const handleViewFullKOT = () => {
    if (tableData) {
      // Get the actual KOT from storage
      const actualKOT = kotStorage.getActiveKOTForTable(tableId);
      if (actualKOT) {
        navigate(`/admin/kot/${tableId}`, {
          state: {
            existingKOT: actualKOT,
            viewMode: true,
            tableId: tableId
          }
        });
      } else {
        toast({
          title: "Error",
          description: "No active KOT found for this table",
          variant: "destructive",
        });
      }
    }
  };

  const handlePrintBill = () => {
    console.log('🖨️ [AdminTableDetails] === PRINT BILL (MAIN) ===');
    console.log('🖨️ [AdminTableDetails] Table ID:', tableId);
    console.log('🖨️ [AdminTableDetails] Is delivery table?', tableId && typeof tableId === 'string' && /^d/i.test(tableId));
    
    // Clear any selected KOT for printing (this is for printing all/main KOT)
    setSelectedKOTForPrint(null);
    // If this is a delivery table (D*), open customer selection dialog
    if (tableId && typeof tableId === 'string' && /^d/i.test(tableId)) {
      console.log('🎯 [AdminTableDetails] Delivery table detected - showing customer dialog');
      setIsPrintOnlyCustomerFlow(true);
      setShowCustomerDialog(true);
      console.log('🎯 [AdminTableDetails] Customer dialog state set to true');
      console.log('🎯 [AdminTableDetails] isPrintOnlyCustomerFlow set to true');
    } else {
      console.log('🖨️ [AdminTableDetails] Non-delivery table - printing directly');
      // Print bill immediately without showing payment dialog
      printBillOnly();
    }
  };

  // Print bill only - no payment recording dialog
  const printBillOnly = async (customerOverride?: Customer | null) => {
    if (!tableId) return;

    setIsPrintingBill(true);

    try {
      // Determine which KOT to print
      let kotToPrint;

      if (selectedKOTForPrint) {
        // Print specific KOT
        kotToPrint = selectedKOTForPrint;
      } else {
        // Print main/first active KOT (original behavior)
        kotToPrint = kotStorage.getActiveKOTForTable(tableId);
      }

      if (!kotToPrint) {
        toast({
          title: "No Active KOT",
          description: "No active KOT found for this table to generate bill.",
          variant: "destructive"
        });
        return;
      }

      // Print bill immediately with optional customer and default payment method
      const success = await PrintService.printBill(kotToPrint, customerOverride ?? null, {
        includeGST,
        paymentMethod: 'cash', // Default payment method for initial print
        discount,
        discountType,
        orderType: (tableId && typeof tableId === 'string' && /^d/i.test(tableId)) ? 'delivery' : 'dine-in'
      });

      if (success) {
        // AUTO-DEDUCT INVENTORY: Deduct ingredients from inventory based on recipes
        console.log('🔍 DEBUG: ===== STARTING INVENTORY DEDUCTION =====');
        console.log('🔍 DEBUG: KOT Number:', kotToPrint.kotNumber);
        
        // Check if this specific order has already been processed for inventory deduction
        // Use a combination of table ID and order items to create a unique key
        const orderItemsHash = kotToPrint.items.map(item => `${item.id}-${item.quantity}`).join('|');
        const processedKey = `inventory_processed_${tableId}_${orderItemsHash.replace(/[^a-zA-Z0-9]/g, '_')}`;
        console.log('🔍 DEBUG: Generated tracking key:', processedKey);
        console.log('🔍 DEBUG: Checking if already processed...');
        if (localStorage.getItem(processedKey)) {
          console.log('⚠️ DEBUG: This specific order has already been processed for inventory deduction. Skipping...');
        } else {
          try {
            const orderItems = kotToPrint.items.map((item: any) => ({
              id: item.id,
              name: item.name,
              quantity: item.quantity,
              price: item.price,
              category: item.category
            }));

            console.log('🔍 DEBUG: Order items for inventory deduction:', orderItems);
            console.log('🔍 DEBUG: Checking for recipes...');
            
            // Integration test disabled in production to avoid double deduction
            
            const deductionResult = deductInventoryForOrder(orderItems, 'admin');
            
            console.log('🔍 DEBUG: Deduction result:', deductionResult);
            
            if (deductionResult.success) {
              console.log('✅ Inventory auto-deduction successful:', deductionResult.deductedItems);
              
              // Mark this KOT as processed to prevent double deduction
              localStorage.setItem(processedKey, 'true');
              console.log('✅ DEBUG: Marked KOT as processed for inventory deduction');
              
              // Check for low stock alerts after deduction
              const lowStockAlerts = checkLowStockAlerts();
              if (lowStockAlerts.length > 0) {
                console.log('⚠️ Low stock alerts after deduction:', lowStockAlerts);
                // Dispatch event to update dashboard with low stock alerts
                window.dispatchEvent(new CustomEvent('notificationsChanged'));
              }
              
              // Dispatch event to update inventory management page
              window.dispatchEvent(new CustomEvent('inventoryChanged'));
            } else {
              console.log('❌ Inventory auto-deduction failed:', deductionResult.errors);
              toast({
                title: "Inventory Warning",
                description: `Some ingredients could not be deducted: ${deductionResult.errors.join(', ')}`,
                variant: "destructive"
              });
            }
          } catch (error) {
            console.error('❌ Error during inventory deduction:', error);
            toast({
              title: "Inventory Error",
              description: "Failed to deduct inventory. Please check manually.",
              variant: "destructive"
            });
          }
        }

        // Mark bill as printed
        markBillAsPrinted(kotToPrint.kotNumber);
        
        // Update the unsettled bill state immediately
        setHasUnsettledBill(true);
        
        toast({
          title: "Bill Printed Successfully!",
          description: "Bill has been printed and inventory deducted. Use 'Settle Bill' to record payment later.",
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
      setIsPrintingBill(false);
      // Remove from printing bills set
      if (selectedKOTForPrint) {
        setPrintingBillIds(prev => {
          const newSet = new Set(prev);
          newSet.delete(selectedKOTForPrint.kotNumber);
          return newSet;
        });
      }
      
      // Clear the selected KOT after printing
      setSelectedKOTForPrint(null);
    }
  };



  const handlePrintKOT = async () => {
    if (!tableId) return;

    setIsPrintingKOT(true);

    try {
      const activeKOT = kotStorage.getActiveKOTForTable(tableId);
      if (!activeKOT) {
        toast({
          title: "No Active KOT",
          description: "No active KOT found for this table.",
          variant: "destructive"
        });
        return;
      }

      // Print the KOT using unified print service
      const success = await PrintService.printKOT(activeKOT);

      if (success) {
        toast({
          title: "KOT Printed Successfully!",
          description: `KOT #${activeKOT.kotNumber} printed for Table ${tableId}`,
        });
      } else {
        throw new Error("Print service failed");
      }
    } catch (error) {
      toast({
        title: "Print Error",
        description: "Failed to print KOT. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsPrintingKOT(false);
    }
  };

  const generateKOTContent = (kot: any): string => {
    const { date: currentDate, time: currentTime } = getFormattedBusinessDateTime();

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>KOT #${kot.kotNumber}</title>
        <style>
          body {
            font-family: 'Courier New', monospace;
            margin: 0;
            padding: 20px;
            font-size: 12px;
            line-height: 1.4;
          }
          .header {
            text-align: center;
            border-bottom: 2px solid #000;
            padding-bottom: 10px;
            margin-bottom: 15px;
          }
          .restaurant-name {
            font-size: 18px;
            font-weight: bold;
            margin-bottom: 5px;
          }
          .kot-info {
            display: flex;
            justify-content: space-between;
            margin-bottom: 15px;
            font-weight: bold;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 15px;
          }
          th, td {
            border: 1px solid #000;
            padding: 8px;
            text-align: left;
          }
          th {
            background-color: #f0f0f0;
            font-weight: bold;
          }
          .total-row {
            font-weight: bold;
            background-color: #f9f9f9;
          }
          .footer {
            text-align: center;
            margin-top: 20px;
            font-size: 10px;
          }
          @media print {
            body { margin: 0; padding: 10px; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="restaurant-name">🥢 Zaika</div>
          <div>Mumbai Style Chinese & Indian</div>
          <div style="margin-top: 10px; font-size: 16px; font-weight: bold;">KITCHEN ORDER TICKET</div>
        </div>

        <div class="kot-info">
          <div>KOT #: ${kot.kotNumber}</div>
          <div>Table: ${kot.tableId}</div>
        </div>

        <div class="kot-info">
          <div>Date: ${currentDate}</div>
          <div>Time: ${currentTime}</div>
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
            ${kot.items.map((item: any) => `
              <tr>
                <td>${item.name} ${(item.nonVeg || item.egg) ? '🔴' : (item.veg ? '🟢' : '⚪')}</td>
                <td>${item.quantity}</td>
                <td>${item.specialInstructions || '-'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        ${kot.specialInstructions ? `
          <div style="margin-bottom: 15px;">
            <strong>Special Instructions:</strong><br>
            ${kot.specialInstructions}
          </div>
        ` : ''}

        <div class="footer">
          <p><strong>Total Items: ${kot.items.reduce((sum: number, item: any) => sum + item.quantity, 0)}</strong></p>
          <p>Please prepare items as per order</p>
          <p>Printed on: ${currentDate} ${currentTime}</p>
        </div>
      </body>
      </html>
    `;
  };

  const handleCustomerSelection = (customer: Customer | null) => {
    console.log('🎯 [AdminTableDetails] === CUSTOMER SELECTION ===');
    console.log('🎯 [AdminTableDetails] Customer selected:', customer ? {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email
    } : null);
    setShowCustomerDialog(false);
    setSelectedCustomer(customer);
    
    // If we are in print-only customer flow (triggered from Print Bill on delivery),
    // immediately print the bill with selected customer and do not open payment dialog
    if (isPrintOnlyCustomerFlow) {
      printBillOnly(customer);
      setIsPrintOnlyCustomerFlow(false);
      return;
    }

    // Otherwise proceed to payment method selection (settle bill / standard flow)
    setShowPaymentMethodDialog(true);
  };

  const handlePaymentMethodSelection = (paymentMethod: EnhancedPaymentMethod, splitPayments?: SplitPayment[], ownerSettlement?: OwnerSettlement) => {
    console.log('💳 [AdminTableDetails] === PAYMENT METHOD SELECTION ===');
    console.log('💳 [AdminTableDetails] Payment method selected:', paymentMethod);
    console.log('💳 [AdminTableDetails] Selected customer at payment time:', selectedCustomer ? {
      id: selectedCustomer.id,
      name: selectedCustomer.name,
      phone: selectedCustomer.phone
    } : null);
    console.log('💳 [AdminTableDetails] Has unsettled bill:', hasUnsettledBill);
    console.log('💳 [AdminTableDetails] Split payments:', splitPayments);
    console.log('💳 [AdminTableDetails] Owner settlement:', ownerSettlement);
    
    setSelectedPaymentMethod(paymentMethod);
    setShowPaymentMethodDialog(false);
    
    // Check if we're coming from settle bill (hasUnsettledBill indicates settle bill mode)
    if (hasUnsettledBill) {
      // This is for settle bill - handle settlement
      console.log('💳 [AdminTableDetails] Calling handleSettleBillPayment for settlement...');
      handleSettleBillPayment(selectedCustomer, paymentMethod, splitPayments, ownerSettlement);
    } else {
      // This is from regular bill printing
      if (paymentMethod === 'split-bill' && splitPayments) {
        // Handle split bill payment
        handleSplitBillPayment(selectedCustomer, splitPayments);
      } else if (paymentMethod === 'owner-settlement' && ownerSettlement) {
        // Handle owner settlement
        handleOwnerSettlementPayment(selectedCustomer, ownerSettlement);
      } else {
        // Handle regular payment method
        printBill(selectedCustomer, paymentMethod);
      }
    }
  };

  // Handle split bill payment
  const handleSplitBillPayment = async (customer: Customer | null, splitPayments: SplitPayment[]) => {
    try {
      // Calculate total from split payments
      const totalAmount = splitPayments.reduce((sum, payment) => sum + payment.amount, 0);
      
      // Record the split payment in sales
      const saleRecord = {
        orderId: `SPLIT_${Date.now()}`,
        tableId: tableId || 'N/A',
        amount: totalAmount,
        items: [], // Will be populated from KOT items
        paymentMethod: 'cash' as 'cash' | 'card' | 'upi' | 'netbanking',
        customer: customer ? {
          id: customer.id,
          name: customer.name,
          phone: customer.phone
        } : undefined,
        discount: 0,
        discountType: 'fixed' as const,
        gst: 0,
        finalAmount: totalAmount,
        splitPayments: splitPayments,
        orderType: 'dine-in' as const,
        timestamp: new Date().toISOString()
      };

      // Add to sales manager
      salesManager.addSale(saleRecord);

      // Trigger immediate Firebase sync
      await triggerFirebaseSync();

      // Complete the order
      await completeOrder(customer, 'split-bill');

      toast({
        title: "Split Bill Payment Recorded",
        description: `Payment of ₹${totalAmount} recorded via split payment methods`,
      });
    } catch (error) {
      console.error('Error recording split bill payment:', error);
      toast({
        title: "Error",
        description: "Failed to record split bill payment",
        variant: "destructive",
      });
    }
  };

  // Handle owner settlement payment
  const handleOwnerSettlementPayment = async (customer: Customer | null, ownerSettlement: OwnerSettlement) => {
    try {
      // Record the owner settlement in sales
      const saleRecord = {
        orderId: `SETTLEMENT_${Date.now()}`,
        tableId: tableId || 'N/A',
        amount: ownerSettlement.originalAmount,
        items: [], // Will be populated from KOT items
        paymentMethod: 'cash' as 'cash' | 'card' | 'upi' | 'netbanking',
        customer: customer ? {
          id: customer.id,
          name: customer.name,
          phone: customer.phone
        } : undefined,
        discount: ownerSettlement.originalAmount - ownerSettlement.settledAmount,
        discountType: 'fixed' as const,
        gst: 0,
        finalAmount: ownerSettlement.settledAmount,
        ownerSettlement: ownerSettlement,
        orderType: 'dine-in' as const,
        timestamp: new Date().toISOString()
      };

      // Add to sales manager
      salesManager.addSale(saleRecord);

      // Trigger immediate Firebase sync
      await triggerFirebaseSync();

      // Complete the order
      await completeOrder(customer, 'owner-settlement');

      toast({
        title: "Owner Settlement Recorded",
        description: `Bill settled for ₹${ownerSettlement.settledAmount} (saved ₹${ownerSettlement.originalAmount - ownerSettlement.settledAmount})`,
      });
    } catch (error) {
      console.error('Error recording owner settlement:', error);
      toast({
        title: "Error",
        description: "Failed to record owner settlement",
        variant: "destructive",
      });
    }
  };

  // Map enhanced payment method to sales manager payment method
  const mapPaymentMethod = (method: EnhancedPaymentMethod): 'cash' | 'card' | 'upi' | 'netbanking' => {
    switch (method) {
      case 'cash': return 'cash';
      case 'card': return 'card';
      case 'upi': return 'upi';
      case 'online': return 'netbanking';
      case 'wallet': return 'cash'; // Map wallet to cash for now
      case 'split-bill': return 'cash'; // Map split bill to cash for now
      case 'owner-settlement': return 'cash'; // Map owner settlement to cash for now
      default: return 'cash';
    }
  };

  // Complete order helper function
  const completeOrder = async (customer: Customer | null, paymentMethod: string) => {
    try {
      // Mark all KOTs as completed
      const updatedKOTs = allKOTs.map(kot => ({
        ...kot,
        status: 'completed' as const
      }));

      // Update KOT storage
      const allStoredKOTs = kotStorage.getAllKOTs();
      const updatedAllKOTs = allStoredKOTs.map(kot => {
        if (allKOTs.some(activeKot => activeKot.kotNumber === kot.kotNumber)) {
          return { ...kot, status: 'completed' as const };
        }
        return kot;
      });

      localStorage.setItem('restaurant_kots', JSON.stringify(updatedAllKOTs));
      setAllKOTs([]);
      setHasUnsettledBill(false);
      clearInventoryProcessedFlag(tableId); // Clear inventory processed flag

      // Navigate back to table management
      navigate("/admin/tables");
    } catch (error) {
      console.error('Error completing order:', error);
      throw error;
    }
  };



  // Track printed bills in localStorage
  const markBillAsPrinted = (kotNumber: string) => {
    const printedBills = JSON.parse(localStorage.getItem('printedBills') || '[]');
    if (!printedBills.includes(kotNumber)) {
      printedBills.push(kotNumber);
      localStorage.setItem('printedBills', JSON.stringify(printedBills));
    }
  };

  const removeBillFromPrinted = (kotNumber: string) => {
    const printedBills = JSON.parse(localStorage.getItem('printedBills') || '[]');
    const updatedBills = printedBills.filter((bill: string) => bill !== kotNumber);
    localStorage.setItem('printedBills', JSON.stringify(updatedBills));
  };

  // Handle settling bill without printing
  const handleSettleBill = () => {
    try {
      if (tableId) {
        const printedBillsData = JSON.parse(localStorage.getItem('printedBillsData') || '[]');
        if (Array.isArray(printedBillsData)) {
          const billsForTable = printedBillsData
            .filter((b: any) => b.tableId === tableId && b.status !== 'cancelled')
            .sort((a: any, b: any) => {
              const ta = a.printTime ? new Date(a.printTime).getTime() : 0;
              const tb = b.printTime ? new Date(b.printTime).getTime() : 0;
              return tb - ta;
            });
          const latestBill = billsForTable[0];
          if (latestBill && (latestBill.customerName || latestBill.customerPhone)) {
            let customer: Customer | null = null;
            if (latestBill.customerName && latestBill.customerPhone) {
              customer = customerManager.getCustomerByNameAndPhone(latestBill.customerName, latestBill.customerPhone);
            }
            if (!customer && latestBill.customerName) {
              customer = customerManager.getCustomerByName(latestBill.customerName);
            }
            if (customer) {
              setSelectedCustomer(customer);
            }
          }
        }
      }
    } catch (err) {
      console.error('Error pre-filling customer from printed bills for settlement:', err);
    }
    // Default to safe option: leave without reprinting unless explicitly chosen
    setSettleBillOption('leave');
    setShowSettleBillDialog(true);
  };

  // Record customer order for settlement - called BEFORE any settlement processing
  const recordCustomerOrderForSettlement = async (customer: Customer) => {
    if (!tableId) {
      console.warn('⚠️ [AdminTableDetails] No table ID, cannot record customer order');
      return;
    }

    try {
      // Get the active KOT for this table
      const kotToSettle = kotStorage.getActiveKOTForTable(tableId);
      console.log('📋 [AdminTableDetails] KOT for customer order recording:', kotToSettle ? kotToSettle.kotNumber : 'null');

      if (!kotToSettle) {
        console.warn('⚠️ [AdminTableDetails] No active KOT found for table:', tableId);
        return;
      }

      console.log('💳 [AdminTableDetails] Recording customer order for settlement:', {
        customerName: customer.name,
        customerId: customer.id,
        orderId: kotToSettle.kotNumber,
        amount: kotToSettle.totalAmount,
        items: kotToSettle.items.length,
        tableId: tableId
      });
      
      // Verify customer exists in manager
      const existingCustomer = customerManager.getCustomerById(customer.id);
      console.log('👤 [AdminTableDetails] Customer exists in manager:', existingCustomer ? 'YES' : 'NO');
      
      if (!existingCustomer) {
        console.error('❌ [AdminTableDetails] Customer not found in manager, cannot record order');
        console.log('🔍 [AdminTableDetails] Available customers in manager:', 
          customerManager.getAllCustomers().map(c => ({ id: c.id, name: c.name }))
        );
        throw new Error(`Customer ${customer.name} (ID: ${customer.id}) not found in customer manager`);
      }
      
      // Validate order data
      if (!kotToSettle.kotNumber) {
        throw new Error('KOT number is missing');
      }
      if (kotToSettle.totalAmount <= 0) {
        throw new Error('Order amount must be greater than 0');
      }
      
      console.log('✅ [AdminTableDetails] All validations passed, recording order...');
      
      // Prepare order data
      const orderData = {
        customerId: customer.id,
        orderId: kotToSettle.kotNumber,
        tableId: tableId,
        kotNumber: kotToSettle.kotNumber,
        amount: kotToSettle.totalAmount,
        items: kotToSettle.items.map(item => ({
          name: item.name,
          quantity: item.quantity,
          price: item.price * item.quantity
        }))
      };
      
      console.log('📝 [AdminTableDetails] Order data to record:', orderData);
      
      // Record the customer order
      customerManager.addCustomerOrder(orderData);
      
      console.log('✅ [AdminTableDetails] Customer order recorded successfully in CRM');
      
      // Show success toast
      toast({
        title: "Customer Order Recorded",
        description: `Order recorded for ${customer.name} in CRM`,
        duration: 3000
      });
      
      // Verify the order was recorded
      setTimeout(() => {
        const updatedCustomer = customerManager.getCustomerById(customer.id);
        const customerOrders = customerManager.getCustomerOrders(customer.id);
        console.log('🔍 [AdminTableDetails] Verification - Updated customer:', {
          id: updatedCustomer?.id,
          name: updatedCustomer?.name,
          totalOrders: updatedCustomer?.totalOrders,
          totalSpent: updatedCustomer?.totalSpent
        });
        console.log('🔍 [AdminTableDetails] Verification - Customer orders count:', customerOrders.length);
      }, 100);
      
    } catch (error) {
      console.error('❌ [AdminTableDetails] Failed to record customer order:', error);
      throw error; // Re-throw so calling function can handle it
    }
  };

  const handleSettleBillPayment = async (customer: Customer | null, paymentMethod: EnhancedPaymentMethod, splitPayments?: SplitPayment[], ownerSettlement?: OwnerSettlement) => {
    console.log('💳 [AdminTableDetails] === SETTLEMENT PROCESS START ===');
    console.log('💳 [AdminTableDetails] Processing settlement payment:', { 
      customer: customer ? {
        id: customer.id,
        name: customer.name,
        phone: customer.phone
      } : null, 
      paymentMethod, 
      settleBillOption,
      tableId
    });
    setShowSettleBillDialog(false);
    
    // CRITICAL: Record customer order FIRST, regardless of settlement method
    if (customer) {
      try {
        console.log('💳 [AdminTableDetails] Recording customer order BEFORE settlement processing...');
        console.log('💳 [AdminTableDetails] Settlement option:', settleBillOption);
        console.log('💳 [AdminTableDetails] Customer details:', {
          id: customer.id,
          name: customer.name,
          phone: customer.phone
        });
        await recordCustomerOrderForSettlement(customer);
        console.log('✅ [AdminTableDetails] Customer order recording completed successfully');
      } catch (error) {
        console.error('❌ [AdminTableDetails] Failed to record customer order:', error);
        // Continue with settlement even if CRM recording fails
      }
    } else {
      console.log('ℹ️ [AdminTableDetails] No customer selected, skipping CRM recording');
    }
    
    if (paymentMethod === 'split-bill' && splitPayments) {
      // Handle split bill payment directly
      await handleSplitBillPayment(customer, splitPayments);
    } else if (paymentMethod === 'owner-settlement' && ownerSettlement) {
      // Handle owner settlement directly
      await handleOwnerSettlementPayment(customer, ownerSettlement);
    } else {
      // Handle regular payment methods
      if (settleBillOption === 'print') {
        // Print bill with customer details
        console.log('🖨️ [AdminTableDetails] Printing bill with customer details');
        await printBillWithCustomerDetails(customer, paymentMethod);
      } else {
        // Just settle without printing
        console.log('✅ [AdminTableDetails] Settling bill without printing');
        await settleBillWithoutPrinting(customer, paymentMethod);
      }
    }
  };

  // Print bill with customer details and then settle
  const printBillWithCustomerDetails = async (customer: Customer | null, paymentMethod: EnhancedPaymentMethod) => {
    console.log('🖨️ [AdminTableDetails] === PRINT BILL WITH CUSTOMER DETAILS START ===');
    console.log('🖨️ [AdminTableDetails] Customer parameter:', customer ? {
      id: customer.id,
      name: customer.name,
      phone: customer.phone
    } : null);
    console.log('🖨️ [AdminTableDetails] Payment method:', paymentMethod);
    console.log('🖨️ [AdminTableDetails] Table ID:', tableId);
    
    if (!tableId) return;

    try {
      // Get the first active KOT (assuming it's the one to settle)
      const kotToSettle = kotStorage.getActiveKOTForTable(tableId);
      console.log('🖨️ [AdminTableDetails] KOT to print:', kotToSettle ? kotToSettle.kotNumber : 'null');

      if (!kotToSettle) {
        toast({
          title: "No Active KOT",
          description: "No active KOT found for this table to settle.",
          variant: "destructive"
        });
        return;
      }

      // Print the bill first
      console.log('🖨️ [AdminTableDetails] Calling PrintService.printBill...');
      const printSuccess = await PrintService.printBill(kotToSettle, customer, {
        includeGST,
        paymentMethod,
        isSettlementPrint: true
      });
      console.log('🖨️ [AdminTableDetails] Print result:', printSuccess);

      if (printSuccess) {
        // After successful printing, settle the bill
        console.log('🖨️ [AdminTableDetails] Print successful, calling settleBillWithoutPrinting...');
        await settleBillWithoutPrinting(customer, paymentMethod);
        
        toast({
          title: "Bill Printed & Settled Successfully!",
          description: `Bill printed with customer details. Payment method: ${paymentMethod.toUpperCase()}. Order completed for Table ${tableId}`,
        });
      } else {
        toast({
          title: "Printing Failed",
          description: "Bill printing failed. Please try again.",
          variant: "destructive"
        });
      }
    } catch (error) {
      console.error('Error printing bill with customer details:', error);
      toast({
        title: "Error",
        description: "Failed to print bill with customer details.",
        variant: "destructive"
      });
    }
  };

  // Settle bill without printing - just record payment and complete
  const settleBillWithoutPrinting = async (customer: Customer | null, paymentMethod: EnhancedPaymentMethod) => {
    console.log('🏁 [AdminTableDetails] === SETTLE BILL WITHOUT PRINTING START ===');
    console.log('🏁 [AdminTableDetails] Customer parameter:', customer ? {
      id: customer.id,
      name: customer.name,
      phone: customer.phone
    } : null);
    console.log('🏁 [AdminTableDetails] Payment method:', paymentMethod);
    console.log('🏁 [AdminTableDetails] Table ID:', tableId);
    if (!tableId) return;

    try {
      // Get the first active KOT (assuming it's the one to settle)
      const kotToSettle = kotStorage.getActiveKOTForTable(tableId);
      console.log('📋 [AdminTableDetails] KOT to settle:', kotToSettle);

      if (!kotToSettle) {
        console.warn('⚠️ [AdminTableDetails] No active KOT found for table:', tableId);
        toast({
          title: "No Active KOT",
          description: "No active KOT found for this table to settle.",
          variant: "destructive"
        });
        return;
      }

      // Customer order recording is now handled BEFORE settlement processing
      console.log('ℹ️ [AdminTableDetails] Customer order recording already handled in main settlement flow');

      // Calculate discount amount
      const discountAmount = discountType === 'percentage' 
        ? (kotToSettle.totalAmount * discount) / 100 
        : discount;

      // Calculate final amount considering GST and discount
      const gstSettings = gstSettingsManager.getGSTSettings();
      let subtotalAfterDiscount = kotToSettle.totalAmount - discountAmount;
      let gstAmount = 0;
      let finalAmount = subtotalAfterDiscount;
      
      if (includeGST && gstSettings.enabled) {
        gstAmount = (subtotalAfterDiscount * gstSettings.totalGSTRate) / 100;
        finalAmount = subtotalAfterDiscount + gstAmount;
      }

      // Add sale to sales tracking with payment method
      salesManager.addSale({
        orderId: kotToSettle.kotNumber,
        tableId: tableId,
        amount: kotToSettle.totalAmount,
        items: kotToSettle.items.map(item => ({
          name: item.name,
          quantity: item.quantity,
          price: item.price
        })),
        paymentMethod: mapPaymentMethod(paymentMethod),
        customer: customer ? {
          id: customer.id,
          name: customer.name,
          phone: customer.phone
        } : undefined,
        discount: discountAmount,
        discountType,
        gst: gstAmount,
        finalAmount: finalAmount
      });

      // Trigger immediate Firebase sync
      await triggerFirebaseSync();

      // Remove from printed bills list
      removeBillFromPrinted(kotToSettle.kotNumber);

      // Complete the KOT
      kotStorage.completeKOT(kotToSettle.kotNumber);

      // Update the unsettled bill state
      setHasUnsettledBill(false);
      clearInventoryProcessedFlag(tableId); // Clear inventory processed flag

      // Show appropriate success message
      if (customer) {
        toast({
          title: "Bill Settled & Customer Record Updated!",
          description: `Payment method: ${paymentMethod.toUpperCase()}. Order recorded for ${customer.name} in CRM. Table ${tableId} completed.`,
        });
      } else {
        toast({
          title: "Bill Settled Successfully!",
          description: `Payment method: ${paymentMethod.toUpperCase()}. Order completed for Table ${tableId}`,
        });
      }

      // Navigate back to tables page
      navigate("/admin/tables");
    } catch (error) {
      console.error('Error settling bill:', error);
      toast({
        title: "Error",
        description: "Failed to settle bill. Please try again.",
        variant: "destructive"
      });
    }
  };

  // Handle cancelling bill
  const [cancelReason, setCancelReason] = useState<string>("");
  const [recipeWasMade, setRecipeWasMade] = useState<boolean>(false);

  const handleCancelBill = () => {
    setCancelReason("");
    setRecipeWasMade(false);
    setShowCancelBillDialog(true);
  };

  const confirmCancelBill = async () => {
    if (!tableId) return;
    if (!cancelReason.trim()) {
      toast({ title: 'Reason required', description: 'Please provide a reason for cancelling this bill.', variant: 'destructive' });
      return;
    }

    try {
      // Get the first active KOT (assuming it's the one to cancel)
      const kotToCancel = kotStorage.getActiveKOTForTable(tableId);

      if (!kotToCancel) {
        toast({
          title: "No Active KOT",
          description: "No active KOT found for this table to cancel.",
          variant: "destructive"
        });
                return;
      }
      
      // Cancel bill and sync to Firebase
      const currentAmount = kotToCancel.totalAmount;
      
      console.log('🔍 AdminTableDetails - Cancelling bill:', {
        originalBillId: kotToCancel.kotNumber,
        originalAmount: currentAmount,
        cancelReason: cancelReason.trim()
      });
      
      try {
        await salesFirebaseSync.cancelBillAndSync(kotToCancel.kotNumber, cancelReason.trim(), 'admin');
        console.log('✅ Bill cancelled and synced to Firebase');
      } catch (error) {
        console.error('❌ Failed to cancel bill and sync to Firebase:', error);
        // Fallback to local cancellation only
        salesManager.addSaleAdjustment({
          originalBillId: kotToCancel.kotNumber,
          adjustmentType: 'refund',
          originalAmount: currentAmount,
          newAmount: 0,
          difference: -currentAmount,
          cancelReason: cancelReason.trim(),
          modifications: [{
            type: 'removed',
            itemName: 'Bill Cancelled',
            timestamp: new Date().toISOString()
          }]
        });
      }

      // Dispatch events to update dashboard and sales analytics
      window.dispatchEvent(new CustomEvent('salesDataChanged'));
      window.dispatchEvent(new CustomEvent('salesChanged'));
      
      console.log('🔍 AdminTableDetails - After adding adjustment, all adjustments:', salesManager.getTodaySaleAdjustments());

      // Restore inventory if recipe was made
      if (recipeWasMade && kotToCancel.items && kotToCancel.items.length > 0) {
        console.log('🔍 AdminTableDetails - Recipe was made, restoring inventory...');
        try {
          const orderItems = kotToCancel.items.map((item: any) => ({
            id: item.id,
            name: item.name,
            quantity: item.quantity,
            price: item.price,
            category: item.category,
            variation: item.variation
          }));

          const restorationResult = restoreInventoryForCancelledOrder(orderItems, 'admin');
          
          if (restorationResult.success && restorationResult.restoredItems.length > 0) {
            console.log('✅ AdminTableDetails - Inventory restored successfully:', restorationResult.restoredItems);
            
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
            console.warn('⚠️ AdminTableDetails - Inventory restoration had issues:', restorationResult.errors);
            toast({
              title: "Inventory Restoration Warning",
              description: `Some inventory items could not be restored: ${restorationResult.errors.join(', ')}`,
              variant: "destructive"
            });
          }
        } catch (error) {
          console.error('❌ AdminTableDetails - Error restoring inventory:', error);
          toast({
            title: "Inventory Restoration Error",
            description: "Failed to restore inventory. Please check inventory manually.",
            variant: "destructive"
          });
        }
      } else {
        console.log('🔍 AdminTableDetails - Recipe was not made or no items, skipping inventory restoration');
      }

      // Remove from printed bills list if it was printed
      removeBillFromPrinted(kotToCancel.kotNumber);

      // Also update Printed Bills Management store to mark as cancelled with reason
      try {
        const printedBillsData = JSON.parse(localStorage.getItem('printedBillsData') || '[]');
        const idx = printedBillsData.findIndex((b: any) => b.kotNumber === kotToCancel.kotNumber);
        if (idx !== -1) {
          printedBillsData[idx] = {
            ...printedBillsData[idx],
            status: 'cancelled',
            cancelReason: cancelReason.trim(),
            // Preserve orderType and isSettled when updating
            orderType: printedBillsData[idx].orderType || 'dine-in',
            isSettled: printedBillsData[idx].isSettled || false
          };
          localStorage.setItem('printedBillsData', JSON.stringify(printedBillsData));
        }
      } catch (e) {
        console.warn('Could not update printedBillsData for cancellation:', e);
      }

      // Complete the KOT (this will clear the table)
      kotStorage.completeKOT(kotToCancel.kotNumber);

      // Update the unsettled bill state
      setHasUnsettledBill(false);
      clearInventoryProcessedFlag(tableId); // Clear inventory processed flag

      // Dispatch event to update dashboard stats
      window.dispatchEvent(new CustomEvent('salesDataChanged'));
      
      // Dispatch event to notify Printed Bills Management to refresh
      window.dispatchEvent(new CustomEvent('billCancelled', {
        detail: { kotNumber: kotToCancel.kotNumber, reason: cancelReason.trim() }
      }));

      toast({ title: "Bill Cancelled Successfully!", description: `Bill ${kotToCancel.kotNumber} cancelled. Reason: ${cancelReason.trim()}` });

      setShowCancelBillDialog(false);
      setCancelReason("");

      // Navigate back to tables page
      navigate("/admin/tables");
    } catch (error) {
      console.error('Error cancelling bill:', error);
      toast({
        title: "Error",
        description: "Failed to cancel bill. Please try again.",
        variant: "destructive"
      });
    }
  };

  // Record payment and complete order after bill is printed
  const recordPaymentAndCompleteOrder = async (customer: Customer | null, paymentMethod: EnhancedPaymentMethod) => {
    if (!tableId) return;

    try {
      // Determine which KOT to record
      let kotToRecord;

      if (selectedKOTForPrint) {
        // Record specific KOT
        kotToRecord = selectedKOTForPrint;
      } else {
        // Record main/first active KOT
        kotToRecord = kotStorage.getActiveKOTForTable(tableId);
      }

      if (!kotToRecord) {
        toast({
          title: "No Active KOT",
          description: "No active KOT found for this table to record payment.",
          variant: "destructive"
        });
        return;
      }

      // Customer order recording is now handled BEFORE settlement processing
      console.log('ℹ️ [AdminTableDetails] Customer order recording already handled in main settlement flow');

      // Calculate discount amount
      const discountAmount = discountType === 'percentage' 
        ? (kotToRecord.totalAmount * discount) / 100 
        : discount;

      // Calculate final amount considering GST and discount
      const gstSettings = gstSettingsManager.getGSTSettings();
      let subtotalAfterDiscount = kotToRecord.totalAmount - discountAmount;
      let gstAmount = 0;
      let finalAmount = subtotalAfterDiscount;
      
      if (includeGST && gstSettings.enabled) {
        gstAmount = (subtotalAfterDiscount * gstSettings.totalGSTRate) / 100;
        finalAmount = subtotalAfterDiscount + gstAmount;
      }

      // Add sale to sales tracking with payment method
      salesManager.addSale({
        orderId: kotToRecord.kotNumber,
        tableId: tableId,
        amount: kotToRecord.totalAmount,
        items: kotToRecord.items.map(item => ({
          name: item.name,
          quantity: item.quantity,
          price: item.price
        })),
        paymentMethod: mapPaymentMethod(paymentMethod),
        customer: customer ? {
          id: customer.id,
          name: customer.name,
          phone: customer.phone
        } : undefined,
        discount: discountAmount,
        discountType,
        gst: gstAmount,
        finalAmount: finalAmount
      });

      // Trigger immediate Firebase sync
      await triggerFirebaseSync();

      // Remove from printed bills list
      removeBillFromPrinted(kotToRecord.kotNumber);

      // Complete the KOT
      kotStorage.completeKOT(kotToRecord.kotNumber);

      // Update the unsettled bill state
      setHasUnsettledBill(false);
      clearInventoryProcessedFlag(tableId); // Clear inventory processed flag

      toast({
        title: "Payment Recorded Successfully!",
        description: `Payment method: ${paymentMethod.toUpperCase()}. Order completed for Table ${tableId}`,
      });

      // Navigate back to tables page
      navigate("/admin/tables");

    } catch (error) {
      console.error('Error recording payment:', error);
      toast({
        title: "Error",
        description: "Failed to record payment. Please try again.",
        variant: "destructive"
      });
    }
  };

  const printBill = async (customer: Customer | null, paymentMethod: EnhancedPaymentMethod = 'cash') => {
    if (!tableId) return;

    setIsPrintingBill(true);

    try {
      // Determine which KOT to print
      let kotToPrint;

      if (selectedKOTForPrint) {
        // Print specific KOT
        kotToPrint = selectedKOTForPrint;
      } else {
        // Print main/first active KOT (original behavior)
        kotToPrint = kotStorage.getActiveKOTForTable(tableId);
      }

      if (!kotToPrint) {
        toast({
          title: "No Active KOT",
          description: "No active KOT found for this table to generate bill.",
          variant: "destructive"
        });
        return;
      }

      // Customer order recording is now handled BEFORE settlement processing
      console.log('ℹ️ [AdminTableDetails] Customer order recording already handled in main settlement flow');

      // Print bill using unified print service
      const success = await PrintService.printBill(kotToPrint, customer, {
        includeGST,
        paymentMethod,
        discount,
        discountType
      });

      if (success) {
        // Mark bill as printed without recording sales
        markBillAsPrinted(kotToPrint.kotNumber);

        // Set unsettled bill state so settlement can be performed later
        setHasUnsettledBill(true);

        const kotDescription = selectedKOTForPrint
          ? `Bill for KOT #${kotToPrint.kotNumber} printed`
          : `Bill printed for Table ${tableId}`;

        toast({
          title: "Bill Printed Successfully!",
          description: customer
            ? `${kotDescription} for ${customer.name}. Use 'Settle Bill' to record payment.`
            : `${kotDescription}. Use 'Settle Bill' to record payment.`,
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
      setIsPrintingBill(false);
      
      // Remove from printing bills set if there was a selected KOT
      if (selectedKOTForPrint) {
        setPrintingBillIds(prev => {
          const newSet = new Set(prev);
          newSet.delete(selectedKOTForPrint.kotNumber);
          return newSet;
        });
      }
      
      // Clear the selected KOT after printing
      setSelectedKOTForPrint(null);
    }
  };

  const generateBillContent = (kot: any, customer: Customer | null, includeGST: boolean = true): string => {
    const { date: currentDate, time: currentTime } = getFormattedBusinessDateTime();

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Bill - Table ${tableId}</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 20px; }
          .header { text-align: center; margin-bottom: 20px; }
          .restaurant-name { font-size: 24px; font-weight: bold; }
          .bill-info { margin: 20px 0; }
          .customer-info { margin: 10px 0; padding: 10px; background-color: #f5f5f5; }
          table { width: 100%; border-collapse: collapse; margin: 20px 0; }
          th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
          th { background-color: #f2f2f2; }
          .total-row { font-weight: bold; background-color: #f9f9f9; }
          .footer { margin-top: 30px; text-align: center; }
          @media print { body { margin: 0; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="restaurant-name">Zaika</div>
          <div>Mumbai Style Chinese & Indian</div>
          <div>Phone: +91 9876543210</div>
        </div>

        <div class="bill-info">
          <strong>Bill No:</strong> ${kot.kotNumber}<br>
          <strong>Table:</strong> ${tableId}<br>
          <strong>Date:</strong> ${currentDate}<br>
          <strong>Time:</strong> ${currentTime}
        </div>

        ${customer ? `
          <div class="customer-info">
            <strong>Customer Details:</strong><br>
            <strong>Name:</strong> ${customer.name}<br>
            ${customer.phone ? `<strong>Phone:</strong> ${customer.phone}<br>` : ''}
            ${customer.email ? `<strong>Email:</strong> ${customer.email}<br>` : ''}
            ${customer.isRegular ? '<strong>Status:</strong> Regular Customer ⭐<br>' : ''}
          </div>
        ` : ''}

        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Qty</th>
              <th>Price</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            ${(() => {
              // Aggregate all items from all KOT versions to handle multiple orders
              const aggregatedItems = new Map();

              // Process all items from all versions
              kot.items.forEach((item: any) => {
                const key = `${item.name}_${item.price}`;
                if (aggregatedItems.has(key)) {
                  const existing = aggregatedItems.get(key);
                  existing.quantity += item.quantity;
                } else {
                  aggregatedItems.set(key, {
                    name: item.name,
                    quantity: item.quantity,
                    price: item.price,
                    veg: item.veg
                  });
                }
              });

              return Array.from(aggregatedItems.values()).map((item: any) => `
                <tr>
                  <td>${item.name} ${(item.nonVeg || item.egg) ? '🔴' : (item.veg ? '🟢' : '⚪')}</td>
                  <td>${item.quantity}</td>
                  <td>₹${item.price}</td>
                  <td>₹${item.price * item.quantity}</td>
                </tr>
              `).join('');
            })()}
            <tr>
              <td colspan="3"><strong>Subtotal</strong></td>
              <td><strong>₹${kot.totalAmount.toFixed(2)}</strong></td>
            </tr>
            ${includeGST ? `
              <tr>
                <td colspan="3"><strong>CGST (${gstSettings.cgstRate}%)</strong></td>
                <td><strong>₹${(kot.totalAmount * gstSettings.cgstRate / 100).toFixed(2)}</strong></td>
              </tr>
              <tr>
                <td colspan="3"><strong>SGST (${gstSettings.sgstRate}%)</strong></td>
                <td><strong>₹${(kot.totalAmount * gstSettings.sgstRate / 100).toFixed(2)}</strong></td>
              </tr>
            ` : `
              <tr style="color: #f59e0b;">
                <td colspan="3"><strong>GST (Excluded)</strong></td>
                <td><strong>₹0.00</strong></td>
              </tr>
            `}
            <tr class="total-row" style="background-color: #e5f3ff; font-size: 16px;">
              <td colspan="3"><strong>Grand Total ${includeGST ? '(incl. GST)' : '(excl. GST)'}</strong></td>
              <td><strong>₹${(kot.totalAmount * (includeGST ? (1 + gstSettings.totalGSTRate / 100) : 1)).toFixed(2)}</strong></td>
            </tr>
          </tbody>
        </table>

        ${kot.versions && kot.versions.length > 1 ? `
          <div style="margin: 20px 0; padding: 15px; background-color: #f8f9fa; border-left: 4px solid #007bff;">
            <strong>Order History (${kot.versions.length} separate orders):</strong><br>
            ${kot.versions.map((version: any, index: number) => `
              <div style="margin: 8px 0; padding: 8px; background-color: white; border-radius: 4px;">
                <strong>Order #${index + 1}</strong> - ${new Date(version.addedAt).toLocaleString('en-IN')}<br>
                <small style="color: #666;">
                  ${version.addedItems.map((item: any) => `${item.name} (${item.quantity})`).join(', ')}
                  ${version.specialInstructions ? `<br><em>Instructions: ${version.specialInstructions}</em>` : ''}
                </small>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div class="footer">
          <p>Thank you for dining with us!</p>
          <p>Visit us again soon!</p>
        </div>
      </body>
      </html>
    `;
  };

  if (!tableData) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading table details...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate("/admin/tables")}
                className="flex items-center gap-1 sm:gap-2 shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Back</span>
              </Button>
              <Logo className="h-6 sm:h-8 shrink-0" />
              <div className="min-w-0 flex-1">
                <h1 className="text-base sm:text-lg font-bold text-gray-900 truncate">Table {tableId}</h1>
                <p className="text-xs sm:text-sm text-gray-600 truncate">Order Details</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge variant="secondary" className="bg-blue-100 text-blue-700 text-xs sm:text-sm">
                KOT #{tableData.kotNumber}
              </Badge>
              {discount > 0 && (
                <Badge variant="secondary" className="bg-red-100 text-red-700 text-xs sm:text-sm">
                  Discount: {discountType === 'percentage' ? `${discount}%` : `₹${discount}`}
                </Badge>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-3 sm:p-4 space-y-4 sm:space-y-6">
        {/* Table Info */}
        <Card>
          <CardContent className="p-4 sm:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex items-center gap-3">
                <div className="bg-blue-100 p-2 rounded-lg shrink-0">
                  <Users className="h-4 w-4 sm:h-5 sm:w-5 text-blue-600" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm text-gray-600">Items Ordered</p>
                  <p className="font-semibold text-sm sm:text-base truncate">{tableData.guests} items</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="bg-green-100 p-2 rounded-lg shrink-0">
                  <Clock className="h-4 w-4 sm:h-5 sm:w-5 text-green-600" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm text-gray-600">Order Time</p>
                  <p className="font-semibold text-sm sm:text-base truncate">{tableData.orderTime}</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Current Orders - Multiple KOTs */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base sm:text-lg flex items-center gap-2">
              <Utensils className="h-4 w-4 sm:h-5 sm:w-5" />
              Current Orders
              {allKOTs.length > 1 && (
                <Badge variant="secondary" className="bg-blue-100 text-blue-800">
                  {allKOTs.length} Bills
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {allKOTs.map((kot, kotIndex) => (
              <div key={kot.kotNumber} className="border rounded-lg p-3 bg-gray-50">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-white">
                      KOT #{kot.kotNumber}
                    </Badge>
                    <span className="text-xs text-gray-500">
                      {new Date(kot.createdAt).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true
                      })}
                    </span>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-blue-600">₹{kot.totalAmount}</p>
                    <p className="text-xs text-gray-500">{kot.items.length} items</p>
                  </div>
                </div>

                <div className="space-y-2 mb-4">
                  {kot.items.map((item: any, itemIndex: number) => (
                    <div key={`${kot.kotNumber}-${itemIndex}`} className="flex items-center justify-between p-2 bg-white rounded">
                      <div className="flex-1 min-w-0 pr-3">
                        <h4 className="font-medium text-gray-900 text-sm truncate">{item.name}</h4>
                        <p className="text-xs text-gray-600">Qty: {item.quantity} × ₹{item.price}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <Badge className="bg-green-100 text-green-800 text-xs mb-1">
                          served
                        </Badge>
                        <p className="font-semibold text-gray-700 text-sm">₹{item.price * item.quantity}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Individual Action Buttons for Each KOT */}
                <div className="border-t pt-3 space-y-2">
                  {/* Discount Section */}
                  {discount > 0 && (
                    <div className="bg-red-50 p-2 rounded-lg border border-red-200">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-red-800 flex items-center gap-1">
                          <Percent className="h-3 w-3" />
                          Discount Applied
                        </span>
                        <div className="text-right">
                          <p className="text-xs text-red-600">
                            {discountType === 'percentage' ? `${discount}%` : `₹${discount}`}
                          </p>
                          <p className="text-sm font-semibold text-red-700">
                            -₹{getDiscountAmount().toFixed(2)}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2 pt-2 border-t border-red-200">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleRemoveDiscount}
                          className="w-full text-xs border-red-300 text-red-700 hover:bg-red-100"
                        >
                          Remove Discount (Ctrl+R)
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* GST Toggle for this KOT */}
                  <div className="bg-yellow-50 p-2 rounded-lg border border-yellow-200">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-yellow-800">
                        GST (CGST {gstSettings.cgstRate}% + SGST {gstSettings.sgstRate}%)
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-yellow-600">
                          Include {gstSettings.totalGSTRate}% GST in bill • Press Ctrl+G to toggle
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleGSTToggle(!includeGST)}
                          className={`h-6 w-12 rounded-full transition-colors ${
                            includeGST
                              ? 'bg-green-500 hover:bg-green-600'
                              : 'bg-gray-300 hover:bg-gray-400'
                          }`}
                        >
                          <div className={`h-4 w-4 rounded-full bg-white transition-transform ${
                            includeGST ? 'translate-x-6' : 'translate-x-0'
                          }`} />
                        </Button>
                        <span className="text-xs font-medium text-yellow-700">
                          {includeGST ? 'With GST' : 'Without GST'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons Row */}
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="default"
                      size="sm"
                      className="bg-blue-600 hover:bg-blue-700 text-white text-xs"
                      onClick={() => navigate(`/admin/take-order?table=${tableId}&dine-in=true`)}
                    >
                      <Plus className="h-3 w-3 mr-1" />
                      Add Items
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className={`text-xs ${
                        discount > 0 
                          ? 'border-red-300 text-red-700 hover:bg-red-50' 
                          : 'border-orange-300 text-orange-700 hover:bg-orange-50'
                      }`}
                      onClick={() => {
                        if (discount > 0) {
                          handleRemoveDiscount();
                        } else {
                          setShowDiscountDialog(true);
                        }
                      }}
                    >
                      <Percent className="h-3 w-3 mr-1" />
                      {discount > 0 ? 'Remove Discount' : 'Discount'}
                      <span className="hidden sm:inline text-xs opacity-60 ml-2">
                        {discount > 0 ? '(Ctrl+R)' : '(Ctrl+D)'}
                      </span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-green-300 text-green-700 hover:bg-green-50 text-xs"
                      onClick={() => handlePrintKOTForSpecific(kot)}
                      disabled={printingKOTIds.has(kot.kotNumber)}
                    >
                      {printingKOTIds.has(kot.kotNumber) ? (
                        <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      ) : (
                        <Printer className="h-3 w-3 mr-1" />
                      )}
                      Print KOT
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-purple-300 text-purple-700 hover:bg-purple-50 text-xs"
                      onClick={() => handlePrintBillForSpecific(kot)}
                      disabled={printingBillIds.has(kot.kotNumber)}
                    >
                      {printingBillIds.has(kot.kotNumber) ? (
                        <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      ) : (
                        <FileText className="h-3 w-3 mr-1" />
                      )}
                      Print Bill
                      <span className="hidden sm:inline text-xs opacity-60 ml-2">(Ctrl+P)</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-green-300 text-green-700 hover:bg-green-50 text-xs"
                      onClick={() => handleCompleteKOT(kot.kotNumber)}
                    >
                      <CheckCircle className="h-3 w-3 mr-1" />
                      Complete
                    </Button>
                  </div>
                </div>
              </div>
            ))}

            <div className="border-t pt-3 mt-4">
              <div className="space-y-2">
                {discount > 0 && (
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-600">Subtotal:</span>
                    <span className="text-gray-700">₹{(tableData?.totalAmount || 0).toFixed(2)}</span>
                  </div>
                )}
                {discount > 0 && (
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-red-600 flex items-center gap-1">
                      <Percent className="h-3 w-3" />
                      Discount ({discountType === 'percentage' ? `${discount}%` : `₹${discount}`}):
                    </span>
                    <span className="text-red-600 font-semibold">-₹{getDiscountAmount().toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center text-base sm:text-lg font-bold border-t pt-2">
                  <span>Total Amount:</span>
                  <span className="text-blue-600">₹{getTotalAmount().toFixed(2)}</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Overall Actions */}
        <div className="space-y-3">
          <Button
            variant="default"
            size="lg"
            className="w-full h-12 sm:h-14 bg-blue-600 hover:bg-blue-700 text-sm sm:text-base"
            onClick={() => navigate(`/admin/take-order?table=${tableId}&dine-in=true`)}
            title="Ctrl+A"
          >
            <Plus className="h-4 w-4 mr-2" />
            Add New Order
            <span className="hidden sm:inline text-xs opacity-70 ml-2">(Ctrl+A)</span>
          </Button>

          {hasUnsettledBill ? (
            <Button
              variant="default"
              size="lg"
              className="w-full h-12 sm:h-14 bg-orange-600 hover:bg-orange-700 text-sm sm:text-base"
              onClick={handleSettleBill}
              title="Settle printed bill without printing again"
            >
              <DollarSign className="h-4 w-4 mr-2" />
              Settle Bill
              <span className="hidden sm:inline text-xs opacity-70 ml-2">(Record Payment)</span>
            </Button>
          ) : (
            <Button
              variant="default"
              size="lg"
              className="w-full h-12 sm:h-14 bg-green-600 hover:bg-green-700 text-sm sm:text-base"
              onClick={handlePrintBill}
              disabled={isPrintingBill}
              title="Ctrl+P"
            >
              {isPrintingBill ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Printer className="h-4 w-4 mr-2" />
              )}
              Print Bill
              <span className="hidden sm:inline text-xs opacity-70 ml-2">(Ctrl+P)</span>
            </Button>
          )}

          {allKOTs.length > 1 && (
            <Button
              variant="default"
              size="lg"
              className="w-full h-12 sm:h-14 bg-green-600 hover:bg-green-700 text-sm sm:text-base"
              onClick={handleCompleteAllOrders}
              title="Complete all orders for this table"
            >
              <CheckCircle className="h-4 w-4 mr-2" />
              Complete All Orders ({allKOTs.length} Bills)
            </Button>
          )}

          <Button
            variant="default"
            size="lg"
            className="w-full h-12 sm:h-14 bg-red-600 hover:bg-red-700 text-sm sm:text-base"
            onClick={handleCancelBill}
            title="Cancel bill and clear table"
          >
            <XCircle className="h-4 w-4 mr-2" />
            Cancel Bill
            <span className="hidden sm:inline text-xs opacity-70 ml-2">(Clear Table)</span>
          </Button>
        </div>

        {/* Order Timeline */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Order Timeline</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 bg-green-500 rounded-full"></div>
              <div className="flex-1">
                <p className="font-medium text-gray-900">Order Placed</p>
                <p className="text-sm text-gray-600">{tableData.orderTime}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 bg-green-500 rounded-full"></div>
              <div className="flex-1">
                <p className="font-medium text-gray-900">KOT Sent to Kitchen</p>
                <p className="text-sm text-gray-600">{tableData.orderTime}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 bg-yellow-500 rounded-full"></div>
              <div className="flex-1">
                <p className="font-medium text-gray-900">Food Being Prepared</p>
                <p className="text-sm text-gray-600">In Progress</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 bg-gray-300 rounded-full"></div>
              <div className="flex-1">
                <p className="font-medium text-gray-400">Ready to Serve</p>
                <p className="text-sm text-gray-400">Pending</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Customer Selection Dialog */}
        <CustomerSelectionDialog
          isOpen={showCustomerDialog}
          onClose={() => setShowCustomerDialog(false)}
          onCustomerSelect={handleCustomerSelection}
          title="Select Customer for Bill"
          description="Choose a customer for this bill or skip to print without customer details"
        />

        {/* Enhanced Payment Method Selection Dialog */}
        <EnhancedPaymentMethodDialog
          open={showPaymentMethodDialog}
          onClose={() => setShowPaymentMethodDialog(false)}
          onSelect={handlePaymentMethodSelection}
          title="Select Payment Method"
          totalAmount={tableData?.totalAmount || 0}
        />

        {/* Discount Dialog */}
        <DiscountDialog
          isOpen={showDiscountDialog}
          onClose={() => setShowDiscountDialog(false)}
          onApplyDiscount={handleApplyDiscount}
          currentDiscount={discount}
          currentDiscountType={discountType}
          subtotal={tableData?.totalAmount || 0}
        />



        {/* Settle Bill Dialog */}
              <Dialog open={showSettleBillDialog} onOpenChange={setShowSettleBillDialog}>
        <DialogContent className="max-w-[95vw] md:max-w-2xl mx-4 p-0">
            <div className="flex h-[85vh] flex-col">
            <DialogHeader className="px-4 pt-4">
              <DialogTitle>Settle Bill</DialogTitle>
              <DialogDescription>
                Record the payment method for the printed bill without printing again.
              </DialogDescription>
            </DialogHeader>
            
            <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-4">
              {/* Customer Selection */}
              <div>
                <Label>Customer (Optional)</Label>
                <div className="flex gap-2 mt-2">
                  <Button
                    variant="outline"
                    onClick={() => setShowCustomerDialog(true)}
                    className="flex-1"
                  >
                    <Users className="h-4 w-4 mr-2" />
                    Select Customer
                  </Button>
                </div>
                {selectedCustomer && (
                  <div className="mt-2 p-2 bg-green-50 border border-green-200 rounded">
                    <span className="text-sm text-green-700">
                      Selected: {selectedCustomer.name}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedCustomer(null)}
                      className="ml-2 text-red-600 hover:text-red-700"
                    >
                      Remove
                    </Button>
                  </div>
                )}
              </div>

              {/* Payment Method Selection */}
              <div>
                <Label>Payment Method *</Label>
                <div className="mt-2 space-y-2">
                  {/* Direct Payment Method Buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant={selectedPaymentMethod === 'cash' ? 'default' : 'outline'}
                      onClick={() => setSelectedPaymentMethod('cash')}
                      className={`justify-start ${
                        selectedPaymentMethod === 'cash' 
                          ? 'bg-green-600 hover:bg-green-700 text-white' 
                          : 'border-gray-300'
                      }`}
                    >
                      <DollarSign className="h-4 w-4 mr-2" />
                      Cash
                    </Button>
                    <Button
                      variant={selectedPaymentMethod === 'card' ? 'default' : 'outline'}
                      onClick={() => setSelectedPaymentMethod('card')}
                      className={`justify-start ${
                        selectedPaymentMethod === 'card' 
                          ? 'bg-blue-600 hover:bg-blue-700 text-white' 
                          : 'border-gray-300'
                      }`}
                    >
                      <CreditCard className="h-4 w-4 mr-2" />
                      Card
                    </Button>
                    <Button
                      variant={selectedPaymentMethod === 'online' ? 'default' : 'outline'}
                      onClick={() => setSelectedPaymentMethod('online')}
                      className={`justify-start ${
                        selectedPaymentMethod === 'online' 
                          ? 'bg-purple-600 hover:bg-purple-700 text-white' 
                          : 'border-gray-300'
                      }`}
                    >
                      <Globe className="h-4 w-4 mr-2" />
                      Online
                    </Button>
                    <Button
                      variant={selectedPaymentMethod === 'upi' ? 'default' : 'outline'}
                      onClick={() => setSelectedPaymentMethod('upi')}
                      className={`justify-start ${
                        selectedPaymentMethod === 'upi' 
                          ? 'bg-indigo-600 hover:bg-indigo-700 text-white' 
                          : 'border-gray-300'
                      }`}
                    >
                      <Smartphone className="h-4 w-4 mr-2" />
                      UPI
                    </Button>
                  </div>
                  
                  {/* Others Button - Opens Enhanced Payment Dialog */}
                  <Button
                    variant={['split-bill', 'owner-settlement'].includes(selectedPaymentMethod) ? 'default' : 'outline'}
                    onClick={() => setShowPaymentMethodDialog(true)}
                    className={`w-full justify-start ${
                      ['split-bill', 'owner-settlement'].includes(selectedPaymentMethod)
                        ? 'bg-orange-600 hover:bg-orange-700 text-white' 
                        : 'border-gray-300'
                    }`}
                  >
                    <Users className="h-4 w-4 mr-2" />
                    {selectedPaymentMethod === 'split-bill' && 'Split Bill'}
                    {selectedPaymentMethod === 'owner-settlement' && 'Owner Settlement'}
                    {!['split-bill', 'owner-settlement'].includes(selectedPaymentMethod) && 'Others (Split Bill / Owner Settlement)'}
                  </Button>
                  
                  <p className="text-xs text-gray-500 mt-1">
                    Click "Others" for Split Bill (multiple payment modes) or Owner Settlement (discounted amounts)
                  </p>
                </div>
              </div>
            </div>

            {/* Settle Bill Options */}
            <div className="space-y-3 pt-4">
              <Label className="text-sm font-medium">Choose Action:</Label>
              <div className="space-y-2">
                <Button
                  variant={settleBillOption === 'print' ? 'default' : 'outline'}
                  className={`w-full justify-start ${
                    settleBillOption === 'print' 
                      ? 'bg-blue-600 hover:bg-blue-700 text-white' 
                      : 'border-gray-300'
                  }`}
                  onClick={() => setSettleBillOption('print')}
                >
                  <Printer className="h-4 w-4 mr-2" />
                  Print Bill with Customer Details
                  {settleBillOption === 'print' && <span className="ml-auto">←</span>}
                </Button>
                <Button
                  variant={settleBillOption === 'leave' ? 'default' : 'outline'}
                  className={`w-full justify-start ${
                    settleBillOption === 'leave' 
                      ? 'bg-green-600 hover:bg-green-700 text-white' 
                      : 'border-gray-300'
                  }`}
                  onClick={() => setSettleBillOption('leave')}
                >
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Leave (Don't Print Bill)
                  {settleBillOption === 'leave' && <span className="ml-auto">←</span>}
                </Button>
              </div>
            </div>

            <DialogFooter className="px-4 py-3 border-t">
              <Button
                variant="outline"
                onClick={() => setShowSettleBillDialog(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={() => handleSettleBillPayment(selectedCustomer, selectedPaymentMethod)}
                className="bg-blue-600 hover:bg-blue-700"
                disabled={!selectedPaymentMethod}
              >
                {settleBillOption === 'print' ? 'Print Bill & Complete' : 'Complete Without Printing'}
              </Button>
            </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>

        {/* Cancel Bill Confirmation Dialog */}
        <Dialog open={showCancelBillDialog} onOpenChange={setShowCancelBillDialog}>
        <DialogContent>
            <DialogHeader>
              <DialogTitle>Cancel Bill</DialogTitle>
              <DialogDescription>
                Are you sure you want to cancel the bill for Table {tableId}? This will remove the bill amount from sales and clear the table.
              </DialogDescription>
            </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="cancel-reason">Reason for Cancellation</Label>
              <Textarea id="cancel-reason" placeholder="Enter the reason (required)" value={cancelReason} onChange={(e)=>setCancelReason(e.target.value)} />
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
                onClick={() => setShowCancelBillDialog(false)}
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
      </div>
    </div>
  );
};

export default AdminTableDetails;
