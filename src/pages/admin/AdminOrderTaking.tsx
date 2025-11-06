import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  ArrowLeft,
  Plus,
  Minus,
  ShoppingCart,
  Search,
  Filter,
  FileText,
  CheckCircle,
  Star,
  Clock,
  Leaf,
  X,
  RotateCcw,
  Percent,
  Printer,
  Loader2,
  Users,
  DollarSign,
  CreditCard,
  Smartphone,
  Globe,
  ArrowRightLeft,
  ChevronUp,
  ChevronDown
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Logo } from "@/components/ui/logo";
import { completeMenuItems as originalMenuItems } from "@/data/completeMenuData";
import { kotStorage, KOTItem, KOT } from "@/utils/kotStorage";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { searchMenuItems } from "@/utils/shortcodeSearch";
import PrintService, { PrintOptions } from "@/services/printService";
import { menuStatusManager } from "@/utils/menuStatusManager";
import VariationSelectionDialog from "@/components/VariationSelectionDialog";
import DiscountDialog from "@/components/DiscountDialog";
import CustomerSelectionDialog from "@/components/CustomerSelectionDialog";
import EnhancedPaymentMethodDialog, { EnhancedPaymentMethod, SplitPayment, OwnerSettlement, DueSettlement } from "@/components/EnhancedPaymentMethodDialog";
import { gstSettingsManager, GSTSettings } from "@/utils/gstSettings";
import { salesManager } from "@/utils/salesStorage";
import { customerManager, Customer } from "@/utils/customerStorage";
import { deductInventoryForOrder, checkLowStockAlerts, testInventoryIntegration, validateOrderStock, type OrderItem } from "@/utils/inventoryOrderIntegration";
import { salesFirebaseSync } from "@/services/salesFirebaseSync";
import OTPVerificationModal from "@/components/OTPVerificationModal";
import CancellationDetailsModal from "@/components/CancellationDetailsModal";
import { CancellationReasonModal } from "@/components/CancellationReasonModal";
import { otpService } from "@/services/otpService";
import { emailService } from "@/services/emailService";
import { adminEmailConfig } from "@/utils/adminEmailConfig";
import { restoreInventoryForCancelledOrder } from "@/utils/inventoryOrderIntegration";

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

  // NOTE: This component now properly records sales data when printing bills,
  // which ensures the Dashboard stat cards (Today Sales, Total Orders, Avg Order)
  // are updated in real-time. Previously, sales were only recorded from the
  // table details page, but now they're recorded from AdminOrderTaking as well.
  //
  // KOT PRINTING BEHAVIOR:
  // - First KOT: Prints only the items in cart (e.g., Roti)
  // - Subsequent KOTs: Each KOT session REPLACES the previous KOT items completely
  // - KOT prints only the new items added in current session
  // - Final Bill: Shows the complete order from the last KOT session
  // This prevents duplicate items and maintains clean order state.
  //
  // NEW KOT REPLACEMENT SYSTEM:
  // - Each time you print KOT, it REPLACES the entire previous KOT with current cart
  // - Example: First KOT stores Roti, Second KOT stores Roti + Kulcha, Third KOT stores Roti + Kulcha + Burger
  // - Each KOT session is independent and replaces the previous one
  // - No accumulation of items from multiple sessions
  //
  // CART MANAGEMENT:
  // - Cart shows the current KOT items when entering existing table
  // - You can modify quantities or add new items
  // - KOT prints only the new items added in current session
  // - Final bill shows complete order from last KOT session
  // - Clean state management prevents duplicates and confusion
  //
  // UI IMPROVEMENTS:
  // - Removed "Active Order" card to reduce clutter when entering existing tables
  // - Added scrollbar to cart area to prevent items from overlapping with totals section
  // - Added bottom padding to cart items for better spacing

interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  image: string;
  category: string;
  isVeg: boolean;
  isEgg?: boolean;
  isNonVeg?: boolean;
  isPopular?: boolean;
  isBestseller?: boolean;
  spicy?: number;
  variation?: string;
  // Smart tracking properties for existing KOT modifications
  originalQuantity?: number;
  quantityChange?: number;
}

const AdminOrderTaking = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast: rawToast } = useToast();
  const toast = (props: any) =>
    rawToast({ ...props, duration: 2000, className: "p-3 pr-6 text-sm md:max-w-[360px]" });

  // Get table ID from URL params
  const tableId = searchParams.get('table') || '';

  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [existingKOT, setExistingKOT] = useState<any>(null);

  // KOT Options Dialog state - REMOVED (simplified flow)
  // const [showKOTOptionsDialog, setShowKOTOptionsDialog] = useState(false);
  // const [kotOptionsSelectedIndex, setKotOptionsSelectedIndex] = useState(0);

  // Keyboard navigation state
  const [selectedItemIndex, setSelectedItemIndex] = useState(0);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const selectedItemRef = useRef<HTMLDivElement>(null);

  // Filter state with categories
  const [selectedFilters, setSelectedFilters] = useState({
    allItems: true,
    popular: false,
    bestseller: false,
    veg: false,
    nonVeg: false,
    egg: false,
  });

  // Category filter state
  const [selectedCategory, setSelectedCategory] = useState("all");

  // Variation selection state
  const [showVariationDialog, setShowVariationDialog] = useState(false);
  const [selectedItemForVariation, setSelectedItemForVariation] = useState<any>(null);

  // Mutable menu data state
  const [menuData, setMenuData] = useState(() => {
    // Try to get menu data from localStorage
    const savedMenuData = localStorage.getItem('wokKaTadkaMenuData');
    if (savedMenuData) {
      try {
        const parsedData = JSON.parse(savedMenuData);
        // Validate that the parsed data has the expected structure
        if (parsedData && typeof parsedData === 'object' && Object.keys(parsedData).length > 0) {
          console.log('AdminOrderTaking: Successfully loaded menu data from localStorage:', Object.keys(parsedData).length, 'categories');
          
          // Debug: Check if any items have variations
          const allItems = Object.values(parsedData).flat();
          const itemsWithVariations = allItems.filter((item: any) => item.hasVariations);
          console.log('🔍 DEBUG: Items with variations found:', itemsWithVariations.length);
          itemsWithVariations.forEach((item: any) => {
            console.log('🔍 DEBUG: Item with variations:', {
              id: item.id,
              name: item.name,
              hasVariations: item.hasVariations,
              variations: item.variations
            });
          });
          
          return parsedData;
        } else {
          console.warn('AdminOrderTaking: Invalid menu data structure in localStorage, starting with empty menu');
          return {};
        }
      } catch (e) {
        console.error('AdminOrderTaking: Error parsing menu data from localStorage:', e);
        // Try to recover from backup if available
        const backupData = localStorage.getItem('wokKaTadkaMenuData_backup');
        if (backupData) {
          try {
            const backupParsed = JSON.parse(backupData);
            if (backupParsed && typeof backupParsed === 'object' && Object.keys(backupParsed).length > 0) {
              console.log('AdminOrderTaking: Recovered menu data from backup localStorage');
              return backupParsed;
            }
          } catch (backupError) {
            console.error('AdminOrderTaking: Failed to parse backup data:', backupError);
          }
        }
        console.log('AdminOrderTaking: No valid backup data found, starting with empty menu');
        return {};
      }
    }
    
    // If no saved data, start with empty menu
    console.log('AdminOrderTaking: No saved menu data found, starting with empty menu');
    return {};
  });

  // GST and Discount state
  const [includeGST, setIncludeGST] = useState(() => {
    const saved = localStorage.getItem('gst_preference');
    return saved ? JSON.parse(saved) : true;
  });
  const [gstSettings, setGSTSettings] = useState<GSTSettings>(
    gstSettingsManager.getGSTSettings()
  );
  const [showDiscountDialog, setShowDiscountDialog] = useState(false);
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [isPrintingKOT, setIsPrintingKOT] = useState(false);
  const [isPrintingBill, setIsPrintingBill] = useState(false);
  
  // Order type state
  const [orderType, setOrderType] = useState<'dine-in' | 'delivery' | 'takeaway'>('dine-in');
  // Collapse state for cart content (items + totals + actions)
  const [isCartCollapsed, setIsCartCollapsed] = useState(false);
  
  // Settle bill dialog state
  const [showSettleBillDialog, setShowSettleBillDialog] = useState(false);
  const [showCustomerDialog, setShowCustomerDialog] = useState(false);
  const [isPrintOnlyCustomerFlow, setIsPrintOnlyCustomerFlow] = useState(false);
  const [showPaymentMethodDialog, setShowPaymentMethodDialog] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<EnhancedPaymentMethod>('cash');
  const [hasPrintedKOTOrBill, setHasPrintedKOTOrBill] = useState(false);
  const [hasPrintedBill, setHasPrintedBill] = useState(false); // Track specifically when bill is printed
  const [settleBillOption, setSettleBillOption] = useState<'print' | 'leave'>('leave');
  
  // Table transfer state
  const [showTransferDialog, setShowTransferDialog] = useState(false);
  const [destinationTable, setDestinationTable] = useState("");
  const [availableTables, setAvailableTables] = useState<any[]>([]);
  const [showRequestCancelDialog, setShowRequestCancelDialog] = useState(false);
  const [cancelRequestReason, setCancelRequestReason] = useState("");
  
  // OTP verification and cancellation flow states
  const [showCancellationReasonDialog, setShowCancellationReasonDialog] = useState(false);
  const [showOTPVerificationDialog, setShowOTPVerificationDialog] = useState(false);
  const [showCancellationDetailsDialog, setShowCancellationDetailsDialog] = useState(false);
  const [cancellationReason, setCancellationReason] = useState("");
  const [recipeWasMade, setRecipeWasMade] = useState(false);
  const [isProcessingCancellation, setIsProcessingCancellation] = useState(false);
  
  // Smart cart tracking for existing KOT modifications
  const [initialCartState, setInitialCartState] = useState<CartItem[]>([]);
  const [isModifyingExistingKOT, setIsModifyingExistingKOT] = useState(false);
  const [hasLoadedExistingKOT, setHasLoadedExistingKOT] = useState(false);
  
  // Countdown timer state - moved up to avoid circular dependency
  const [countdownTime, setCountdownTime] = useState(Date.now());
  
  // Function to detect newly added, modified, or removed items in cart
  const getNewOrModifiedItems = (): CartItem[] => {
    if (!isModifyingExistingKOT || initialCartState.length === 0) {
      // If not modifying existing KOT, return all cart items
      return cart;
    }
    
    const newOrModifiedItems: CartItem[] = [];
    
    // Check for new items (not in initial state)
    cart.forEach(cartItem => {
      const initialItem = initialCartState.find(init => init.id === cartItem.id);
      
      if (!initialItem) {
        // This is a completely new item
        newOrModifiedItems.push(cartItem);
      } else if (initialItem.quantity !== cartItem.quantity) {
        // This item has quantity modified
        newOrModifiedItems.push({
          ...cartItem,
          // Track the change for KOT printing
          originalQuantity: initialItem.quantity,
          quantityChange: cartItem.quantity - initialItem.quantity
        });
      }
    });
    
    // Check for removed items (in initial state but not in current cart)
    initialCartState.forEach(initialItem => {
      const currentItem = cart.find(cartItem => cartItem.id === initialItem.id);
      if (!currentItem) {
        // This item was completely removed
        newOrModifiedItems.push({
          ...initialItem,
          quantity: 0, // Mark as removed
          originalQuantity: initialItem.quantity,
          quantityChange: -initialItem.quantity // Negative change indicates removal
        });
      }
    });
    
    return newOrModifiedItems;
  };

  // Use menuStatusManager to get menu data with disabled items properly processed
  const processedMenuData = useMemo(() => {
    return menuStatusManager.getMenuDataWithDisabledItems(menuData, 'waiter-app');
  }, [menuData, countdownTime]);

  // Available categories from menu data with item counts - dynamic based on processedMenuData
  const availableCategories = useMemo(() => {
    const baseCategories = [
      { key: "all", name: "All Categories", icon: "🍽️" },
      { key: "tandoori-breads", name: "Tandoori Breads", icon: "🫓" },
      { key: "papad-salad", name: "Papad & Salad", icon: "🥗" },
      { key: "extras", name: "Extras", icon: "➕" },
      { key: "biryani", name: "Biryani", icon: "��" },
      { key: "bulk-order", name: "Bulk Order", icon: "📦" },
      { key: "tandoori-veg", name: "Tandoori Veg", icon: "🥬" },
      { key: "tandoori-chicken", name: "Tandoori Chicken", icon: "🍗" },
      { key: "soup-veg", name: "Soup (Veg)", icon: "🥣" },
      { key: "soup-nonveg", name: "Soup (Non-Veg)", icon: "🍲" },
      { key: "starters-veg", name: "Starters (Veg)", icon: "🥘" },
      { key: "starters-nonveg", name: "Starters (Non-Veg)", icon: "🍖" },
      { key: "noodles-veg", name: "Noodles (Veg)", icon: "🍜" },
      { key: "noodles-nonveg", name: "Noodles (Non-Veg)", icon: "🍝" },
      { key: "rice-veg", name: "Rice (Veg)", icon: "🍚" },
      { key: "rice-nonveg", name: "Rice (Non-Veg)", icon: "🍛" },
      { key: "chinese-gravy", name: "Chinese Gravy", icon: "🥘" },
      { key: "indian-punjabi-veg", name: "Indian & Punjabi (Veg)", icon: "🍛" },
      { key: "chicken-gravy", name: "Chicken Gravy", icon: "🍗" },
      { key: "egg-dishes", name: "Egg Dishes", icon: "🥚" }
    ];

    // Add any new categories from menuData that aren't in the base list
    const existingKeys = new Set(baseCategories.map(cat => cat.key));
    const newCategories = Object.keys(menuData)
      .filter(key => !existingKeys.has(key))
      .map(key => {
        // Try to find category info from localStorage or use defaults
        const categoryInfo = localStorage.getItem(`category_${key}`);
        if (categoryInfo) {
          try {
            const info = JSON.parse(categoryInfo);
            return { key, name: info.name, icon: info.icon };
          } catch (e) {
            return { key, name: key.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()), icon: "🍽️" };
          }
        }
        return { key, name: key.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()), icon: "🍽️" };
      });

    // Filter out disabled categories - only show categories that have available items
    const allCategories = [...baseCategories, ...newCategories];
    return allCategories.filter(category => {
      if (category.key === "all") return true; // Always show "All Categories"
      
      // Check if category has any available items in the processed menu data
      const categoryItems = processedMenuData[category.key] || [];
      const hasAvailableItems = categoryItems.some((item: any) => {
        return !item.isDisabled; // Items are already processed with disabled status
      });
      
      return hasAvailableItems;
    });
  }, [menuData, processedMenuData]);

  // Global Escape key handler for back navigation
  useEscapeKey("/admin/tables", !isSearchFocused);

  // Listen for menu data changes from localStorage
  useEffect(() => {
    const handleStorageChange = () => {
      const savedMenuData = localStorage.getItem('wokKaTadkaMenuData');
      if (savedMenuData) {
        try {
          const newMenuData = JSON.parse(savedMenuData);
          setMenuData(newMenuData);
        } catch (e) {
          console.error('Error parsing menu data from localStorage:', e);
        }
      }
    };

    // Listen for storage events (when other tabs/pages update localStorage)
    window.addEventListener('storage', handleStorageChange);
    
    // Also check periodically for changes
    const interval = setInterval(handleStorageChange, 1000);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      clearInterval(interval);
    };
  }, []);

  // Read URL parameters and set order type and table ID
  useEffect(() => {
    const urlOrderType = searchParams.get('orderType');
    const urlTableId = searchParams.get('table');
    
    // Set order type from URL parameter
    if (urlOrderType && ['dine-in', 'delivery', 'takeaway'].includes(urlOrderType)) {
      setOrderType(urlOrderType as 'dine-in' | 'delivery' | 'takeaway');
      console.log('🎯 Order type set from URL:', urlOrderType);
    }
    
    // Set table ID from URL parameter
    if (urlTableId) {
      console.log('🎯 Table ID from URL:', urlTableId);
    }
  }, [searchParams]);

  // Function to refresh existing KOT data
  const refreshExistingKOT = () => {
    if (tableId) {
      console.log('🔄 refreshExistingKOT called for table:', tableId);
      const activeKOT = kotStorage.getActiveKOTForTable(tableId);
      console.log('🔄 Active KOT found:', activeKOT);
      setExistingKOT(activeKOT);
      
      // Check if a bill has been printed for this table and set the state
      console.log('🔄 About to check if bill printed for table:', tableId);
      const billPrinted = checkIfBillPrintedForTable(tableId);
      console.log('🔄 Bill printed for table:', billPrinted);
      
      // SAFETY CHECK: Only set hasPrintedBill to true if we're absolutely sure a bill was printed
      // This prevents KOT printing from accidentally enabling the Request to Cancel button
      if (billPrinted) {
        console.log('🔄 Bill confirmed printed, enabling Request to Cancel button');
        setHasPrintedBill(true);
      } else {
        console.log('🔄 No bill confirmed printed, keeping Request to Cancel button disabled');
        setHasPrintedBill(false);
        // REMOVED: Don't clear the flag here - it might be from a previous session
        // The flag should only be cleared when the table is actually completed/cancelled
      }
    }
  };

  // Function to update printed bills when KOT is settled
  const updatePrintedBillAsSettled = (kotNumber: string, paymentMethod: string) => {
    try {
      const printedBillsData = JSON.parse(localStorage.getItem('printedBillsData') || '[]');
      const billIndex = printedBillsData.findIndex((bill: any) => bill.kotNumber === kotNumber);
      
      if (billIndex === -1) {
        console.warn(`⚠️ [AdminOrderTaking] Bill ${kotNumber} not found for direct update. Dispatching refresh event.`);
        window.dispatchEvent(new CustomEvent('billSettled'));
        return;
      }
      
      if (billIndex !== -1) {
        const bill = printedBillsData[billIndex];
        
        // Update the bill to mark it as settled
        printedBillsData[billIndex] = {
          ...bill,
          isSettled: true,
          paymentMethod: paymentMethod === 'completed' ? 'Completed' : paymentMethod,
          lastModified: new Date().toISOString()
        };
        
        // Save updated bills back to localStorage
        localStorage.setItem('printedBillsData', JSON.stringify(printedBillsData));
        
        // Dispatch event to notify Printed Bills Management to refresh
        window.dispatchEvent(new CustomEvent('billSettled'));
        
        console.log(`✅ Updated printed bill ${kotNumber} as settled with payment method: ${paymentMethod}`);
        
        // Add customer order recording if customer exists
        console.log('🔍 [AdminOrderTaking] Checking bill for customer information:', {
          hasCustomerName: !!bill.customerName,
          hasCustomerPhone: !!bill.customerPhone,
          customerName: bill.customerName,
          customerPhone: bill.customerPhone
        });
        
        if (bill.customerName && bill.customerPhone) {
          try {
            console.log('💳 [AdminOrderTaking] Recording customer order from printed bill:', {
              customerName: bill.customerName,
              customerPhone: bill.customerPhone,
              kotNumber: kotNumber,
              amount: bill.originalAmount,
              tableId: bill.tableId
            });
            
            // Find customer by name and phone
            const customer = customerManager.getCustomerByNameAndPhone(bill.customerName, bill.customerPhone);
            if (customer) {
              console.log('👤 [AdminOrderTaking] Found customer in manager:', {
                id: customer.id,
                name: customer.name,
                phone: customer.phone,
                currentOrders: customer.totalOrders,
                currentSpent: customer.totalSpent
              });
              
              // Record the customer order
              const orderData = {
                customerId: customer.id,
                orderId: kotNumber,
                tableId: bill.tableId || 'Unknown',
                kotNumber: kotNumber,
                amount: bill.originalAmount,
                items: (bill.originalItems || []).map((item: any) => ({
                  name: item.name,
                  quantity: item.quantity,
                  price: (item.price || 0) * (item.quantity || 0)
                }))
              };
              
              console.log('📝 [AdminOrderTaking] Prepared order for CRM:', orderData);
              // Prevent duplicate CRM entry if this order was already recorded
              const existingOrders = customerManager.getCustomerOrders(customer.id);
              const alreadyRecorded = existingOrders && existingOrders.some((o) => o.orderId === kotNumber);
              if (alreadyRecorded) {
                console.log('🛑 [AdminOrderTaking] Skipping CRM recording from printed bill; order already exists:', kotNumber);
              } else {
                customerManager.addCustomerOrder(orderData);
                console.log('✅ [AdminOrderTaking] Customer order recorded successfully in CRM');
              }
              
              // Verify the order was recorded
              setTimeout(() => {
                const updatedCustomer = customerManager.getCustomerById(customer.id);
                const customerOrders = customerManager.getCustomerOrders(customer.id);
                console.log('🔍 [AdminOrderTaking] Verification - Updated customer:', {
                  id: updatedCustomer?.id,
                  name: updatedCustomer?.name,
                  totalOrders: updatedCustomer?.totalOrders,
                  totalSpent: updatedCustomer?.totalSpent
                });
                console.log('🔍 [AdminOrderTaking] Verification - Customer orders count:', customerOrders.length);
              }, 100);
              
            } else {
              console.log('⚠️ [AdminOrderTaking] Customer not found in manager:', {
                name: bill.customerName,
                phone: bill.customerPhone,
                foundCustomer: customer
              });
            }
          } catch (error) {
            console.error('❌ [AdminOrderTaking] Failed to record customer order:', error);
          }
        } else {
          console.log('ℹ️ [AdminOrderTaking] No customer information in printed bill, skipping CRM recording');
        }
      } else {
        console.log(`⚠️ No printed bill found for KOT ${kotNumber} to mark as settled`);
      }
    } catch (error) {
      console.error('Error updating printed bill as settled:', error);
    }
  };

  // Handle Settle Bill - Show dialog for customer and payment selection
  const handleSettleBill = () => {
    // Allow settling if either:
    // 1. A bill was printed in current session, OR
    // 2. A bill was previously printed for this table
    if (!hasPrintedBill && !hasPrintedKOTOrBill) {
      toast({
        title: "Cannot Settle",
        description: "You can only settle after printing a bill.",
        variant: "destructive",
      });
      return;
    }
    
    if (!existingKOT) {
      toast({
        title: "No Order to Settle",
        description: "Please add items to cart or load existing KOT before settling.",
        variant: "destructive",
      });
      return;
    }
    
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

    // Default to safe option: don't reprint unless explicitly chosen
    setSettleBillOption('leave');
    setShowSettleBillDialog(true);
  };

  // Handle final settle bill after selections
  const handleFinalSettleBill = async () => {
    console.log('🚀 [AdminOrderTaking] handleFinalSettleBill called with:', {
      existingKOT: existingKOT ? existingKOT.kotNumber : 'null',
      selectedCustomer: selectedCustomer ? {
        id: selectedCustomer.id,
        name: selectedCustomer.name,
        phone: selectedCustomer.phone
      } : 'null',
      selectedPaymentMethod: selectedPaymentMethod,
      tableId: tableId
    });
    
    if (!existingKOT) {
      console.log('❌ [AdminOrderTaking] No existing KOT found');
      return;
    }

    try {
      // Print final bill with all KOT items and selected customer/payment
      const gstSettings = gstSettingsManager.getGSTSettings();
      const success = await PrintService.printBill(existingKOT, selectedCustomer, {
        includeGST: includeGST && gstSettings.enabled,
        discount: discount > 0 ? discount : undefined,
        discountType: discount > 0 ? discountType : undefined,
        orderType: existingKOT.orderType || orderType,
        paymentMethod: selectedPaymentMethod
      });

      if (success) {
        // Calculate discount amount
        const discountAmount = discount > 0 
          ? (discountType === 'percentage' ? (existingKOT.totalAmount * discount) / 100 : discount)
          : 0;

        // Calculate final amount considering GST and discount
        let subtotalAfterDiscount = existingKOT.totalAmount - discountAmount;
        let gstAmount = 0;
        let finalAmount = subtotalAfterDiscount;
        
        if (includeGST && gstSettings.enabled) {
          gstAmount = (subtotalAfterDiscount * gstSettings.totalGSTRate) / 100;
          finalAmount = subtotalAfterDiscount + gstAmount;
        }

        // Add sale to sales tracking with the selected payment method
        salesManager.addSale({
          orderId: existingKOT.kotNumber,
          tableId: tableId,
          amount: existingKOT.totalAmount,
          items: existingKOT.items.map((item: any) => ({
            name: item.name,
            quantity: item.quantity,
            price: item.price
          })),
          paymentMethod: (selectedPaymentMethod === 'online' ? 'netbanking' : selectedPaymentMethod) as 'cash' | 'card' | 'upi' | 'netbanking',
          customer: selectedCustomer ? {
            id: selectedCustomer.id,
            name: selectedCustomer.name,
            phone: selectedCustomer.phone
          } : undefined,
          discount: discountAmount,
          discountType: discountType,
          gst: gstAmount,
          finalAmount: Math.round(finalAmount),
          orderType: existingKOT.orderType || orderType // Track order type for categorization
        });

        // Add customer order to CRM records if customer is selected
        console.log('🔍 [AdminOrderTaking] About to check customer order recording...');
        console.log('🔍 [AdminOrderTaking] selectedCustomer exists:', !!selectedCustomer);
        console.log('🔍 [AdminOrderTaking] selectedCustomer details:', selectedCustomer);
        
        if (selectedCustomer) {
          console.log('✅ [AdminOrderTaking] Customer found, proceeding with order recording...');
          try {
            console.log('💳 [AdminOrderTaking] Recording customer order for settlement:', {
              customerName: selectedCustomer.name,
              customerId: selectedCustomer.id,
              orderId: existingKOT.kotNumber,
              amount: existingKOT.totalAmount,
              items: existingKOT.items.length
            });
            
            // Verify customer exists in manager
            const existingCustomer = customerManager.getCustomerById(selectedCustomer.id);
            console.log('👤 [AdminOrderTaking] Customer exists in manager:', existingCustomer);
            
            if (!existingCustomer) {
              console.error('❌ [AdminOrderTaking] Customer not found in manager, cannot record order');
              console.log('🔍 [AdminOrderTaking] Available customers in manager:', 
                customerManager.getAllCustomers().map(c => ({ id: c.id, name: c.name }))
              );
              throw new Error(`Customer ${selectedCustomer.name} (ID: ${selectedCustomer.id}) not found in customer manager`);
            }
            
            // Validate order data
            if (!existingKOT.kotNumber) {
              throw new Error('KOT number is missing');
            }
            if (existingKOT.totalAmount <= 0) {
              throw new Error('Order amount must be greater than 0');
            }
            
            console.log('✅ [AdminOrderTaking] All validations passed, recording order...');
            
            customerManager.addCustomerOrder({
              customerId: selectedCustomer.id,
              orderId: existingKOT.kotNumber,
              tableId: tableId,
              kotNumber: existingKOT.kotNumber,
              amount: existingKOT.totalAmount,
              items: existingKOT.items.map((item: any) => ({
                name: item.name,
                quantity: item.quantity,
                price: item.price * item.quantity
              }))
            });
            console.log('✅ [AdminOrderTaking] Customer order recorded successfully in CRM');
          } catch (error) {
            console.error('❌ [AdminOrderTaking] Failed to record customer order:', error);
            // Don't fail the entire settlement process if CRM recording fails
          }
        } else {
          console.log('⚠️ [AdminOrderTaking] No customer selected, skipping CRM recording');
          console.log('🔍 [AdminOrderTaking] selectedCustomer is null/undefined:', selectedCustomer);
          console.log('🔍 [AdminOrderTaking] This means customer order will NOT be recorded in CRM');
        }

        // Clear backup dashboard stats so dashboard uses live data
        localStorage.removeItem('backup_dashboard_stats');
        
        // Dispatch event to update dashboard stats
        window.dispatchEvent(new CustomEvent('salesDataChanged'));

        // Trigger immediate Firebase sync for real-time updates
        try {
          await salesFirebaseSync.syncCurrentSales();
          await salesFirebaseSync.syncRealtimeStats();
          console.log('✅ Firebase sync triggered immediately after sale');
        } catch (error) {
          console.error('❌ Failed to trigger immediate Firebase sync:', error);
        }

        // AUTO-DEDUCT INVENTORY: Deduct ingredients from inventory based on recipes
        console.log('🔍 DEBUG: ===== STARTING INVENTORY DEDUCTION =====');
        try {
          const orderItems = existingKOT.items.map((item: any) => {
            console.log('🔍 DEBUG: Mapping KOT item to order item:', {
              id: item.id,
              name: item.name,
              variation: item.variation,
              quantity: item.quantity
            });
            
            return {
              id: item.id,
              name: item.name,
              quantity: item.quantity,
              price: item.price,
              category: item.category,
              variation: item.variation // Include variation information
            };
          });

          console.log('🔍 DEBUG: Order items for inventory deduction:', orderItems);
          console.log('🔍 DEBUG: Checking for recipes...');
          
          // Integration test disabled in production to avoid double deduction
          
          const deductionResult = deductInventoryForOrder(orderItems, 'admin');
          
          console.log('🔍 DEBUG: Deduction result:', deductionResult);
          
          if (deductionResult.success) {
            console.log('✅ Inventory auto-deduction successful:', deductionResult.deductedItems);
            
            // Show success message if items were deducted
            if (deductionResult.deductedItems.length > 0) {
              const deductedItems = deductionResult.deductedItems.map(item => 
                `${item.inventoryItem.name}: -${item.quantityDeducted} ${item.inventoryItem.unit}`
              ).join(', ');
              
              toast({
                title: "✅ Inventory Updated",
                description: `Stock deducted: ${deductedItems}`,
              });
            }
            
            // Show low stock alerts if any
            if (deductionResult.lowStockAlerts.length > 0) {
              const alertItems = deductionResult.lowStockAlerts.map(alert => 
                `${alert.item.name}: ${alert.currentStock} ${alert.item.unit} (Min: ${alert.minStockLevel} ${alert.item.unit})`
              ).join(', ');
              
              toast({
                title: "⚠️ Low Stock Alert",
                description: `Some items are running low: ${alertItems}`,
                variant: "destructive",
              });
            }
          } else {
            console.warn('⚠️ Inventory deduction failed:', deductionResult.errors);
            
            // Check if it's because no recipes exist
            if (deductionResult.errors.some(error => error.includes('No valid recipes found'))) {
              toast({
                title: "📝 No Recipes Found",
                description: "Create recipes in Recipe Management page to enable auto-deduction.",
                variant: "destructive",
              });
            } else {
              toast({
                title: "Inventory Warning",
                description: `Some ingredients couldn't be deducted: ${deductionResult.errors.join(', ')}`,
                variant: "destructive",
              });
            }
          }
        } catch (error) {
          console.error('❌ Error during inventory deduction:', error);
          toast({
            title: "Inventory Error",
            description: "Failed to deduct inventory automatically. Please check manually.",
            variant: "destructive",
          });
        }

        // Mark KOT as completed
        kotStorage.completeKOT(existingKOT.kotNumber);
        
        // Update printed bills to mark as settled
        updatePrintedBillAsSettled(existingKOT.kotNumber, selectedPaymentMethod);
        
        // Clear the temporary bill printed flag
        clearTableBillPrintedFlag(tableId);
        // Clear the temporary KOT printed flag
        clearTableKOTPrintedFlag(tableId);
        
        setExistingKOT(null);
        setCart([]); // Clear cart
        clearInventoryProcessedFlag(tableId); // Clear inventory processed flag
        setShowSettleBillDialog(false);
        setHasPrintedKOTOrBill(false); // Reset print state
        setHasPrintedBill(false); // Reset bill print state
        
        toast({
          title: "Bill Settled!",
          description: `Final bill printed with payment method: ${selectedPaymentMethod.toUpperCase()}. Sales recorded.`,
        });

        // Navigate back to table management
        setTimeout(() => {
          navigate("/admin/tables");
        }, 1000);
      } else {
        throw new Error("Failed to print bill");
      }
    } catch (error) {
      console.error("Error settling bill:", error);
      toast({
        title: "Error",
        description: "Failed to settle bill. Please try again.",
        variant: "destructive"
      });
    }
  };

  // Handle settle bill option selection with keyboard navigation
  const handleSettleBillOptionChange = (direction: 'up' | 'down') => {
    if (direction === 'up') {
      setSettleBillOption(settleBillOption === 'print' ? 'leave' : 'print');
    } else {
      setSettleBillOption(settleBillOption === 'print' ? 'leave' : 'print');
    }
  };

  // Handle payment method selection
  const handlePaymentMethodSelection = (paymentMethod: EnhancedPaymentMethod, splitPayments?: SplitPayment[], ownerSettlement?: OwnerSettlement, dueSettlement?: DueSettlement) => {
    setSelectedPaymentMethod(paymentMethod);
    setShowPaymentMethodDialog(false);
    
    // Handle the selected payment method
    if (paymentMethod === 'split-bill' && splitPayments) {
      // Handle split bill payment
      handleSplitBillPayment(selectedCustomer, splitPayments);
    } else if (paymentMethod === 'owner-settlement' && ownerSettlement) {
      // Handle owner settlement
      handleOwnerSettlementPayment(selectedCustomer, ownerSettlement);
    } else if (paymentMethod === 'due-settlement' && dueSettlement) {
      // Handle due settlement
      handleDueSettlementPayment(selectedCustomer, dueSettlement);
    } else {
      // For regular payment methods, just update the state
      // The actual settlement will happen when the user clicks the final button
    }
  };

  // Handle split bill payment
  const handleSplitBillPayment = async (customer: any, splitPayments: SplitPayment[]) => {
    try {
      console.log('🔍 DEBUG: Split bill payment started', { splitPayments, existingKOT });
      
      if (!existingKOT) {
        toast({
          title: "Error",
          description: "No KOT found for this table.",
          variant: "destructive"
        });
        return;
      }

      // Validate split payments
      const totalSplitAmount = splitPayments.reduce((sum, payment) => sum + payment.amount, 0);
      const kotTotal = existingKOT.totalAmount;
      
      console.log('🔍 DEBUG: Split validation', { totalSplitAmount, kotTotal, difference: Math.abs(totalSplitAmount - kotTotal) });
      
      if (Math.abs(totalSplitAmount - kotTotal) > 0.01) { // Allow small rounding differences
        toast({
          title: "Invalid Split Amount",
          description: `Total split amount (₹${totalSplitAmount}) does not match bill total (₹${kotTotal}).`,
          variant: "destructive"
        });
        return;
      }

      // Print the bill first
      const printResult = await PrintService.printBill(
        existingKOT,
        customer,
        {
          paymentMethod: 'split-bill', // This is just for display purposes
          splitPayments: splitPayments,
          includeGST: includeGST,
          gstSettings: gstSettings
        }
      );

      if (printResult) {
        console.log('🔍 DEBUG: Print successful, recording split payments');
        
        // Record each split payment as a separate sale
        const businessDate = new Date().toISOString().split('T')[0];
        
        splitPayments.forEach((splitPayment, index) => {
          console.log(`🔍 DEBUG: Processing split payment ${index + 1}:`, splitPayment);
          
          // Calculate proportional items for this split payment
          const splitRatio = splitPayment.amount / kotTotal;
          const splitItems = existingKOT.items.map(item => ({
            name: item.name,
            quantity: Math.round((item.quantity * splitRatio) * 100) / 100, // Round to 2 decimal places
            price: item.price
          }));

          // Calculate base discount and GST before proportional distribution
          const baseDiscountAmount = discount > 0 
            ? (discountType === 'percentage' ? (existingKOT.totalAmount * discount) / 100 : discount)
            : 0;
          const gstSettingsLocal = gstSettingsManager.getGSTSettings();
          const subtotalAfterBaseDiscount = existingKOT.totalAmount - baseDiscountAmount;
          const baseGstAmount = (includeGST && gstSettingsLocal.enabled) 
            ? (subtotalAfterBaseDiscount * gstSettingsLocal.totalGSTRate) / 100 
            : 0;

          // Calculate proportional GST and discount
          const proportionalGST = includeGST ? Math.round((baseGstAmount * splitRatio) * 100) / 100 : 0;
          const proportionalDiscount = Math.round((baseDiscountAmount * splitRatio) * 100) / 100;

          // Map payment method to match sales manager format
          const mappedPaymentMethod = mapPaymentMethod(splitPayment.method);

          const saleRecord = {
            orderId: `${existingKOT.kotNumber}_SPLIT_${index + 1}`,
            tableId: tableId,
            amount: splitPayment.amount,
            finalAmount: splitPayment.amount,
            items: splitItems,
            paymentMethod: mappedPaymentMethod as 'cash' | 'card' | 'upi' | 'netbanking',
            customer: customer ? {
              id: customer.id,
              name: customer.name,
              phone: customer.phone
            } : undefined,
            discount: proportionalDiscount,
            discountType: discountType,
            gst: proportionalGST,
            orderType: 'dine-in' as const,
            notes: `Split payment ${index + 1}/${splitPayments.length} - ${splitPayment.method.toUpperCase()}`
          };

          console.log('🔍 DEBUG: Adding sale record:', saleRecord);
          
          // Record the sale for this payment method
          salesManager.addSale(saleRecord);
          
          console.log('🔍 DEBUG: Sale record added successfully');
        });

        // Mark KOT as completed
        kotStorage.updateKOTStatus(existingKOT.kotNumber, 'completed');
        
        // Trigger real-time updates
        window.dispatchEvent(new CustomEvent('salesChanged'));
        window.dispatchEvent(new CustomEvent('inventoryChanged'));
        
        // Clear cart and reset states
        setCart([]);
        clearInventoryProcessedFlag(tableId);
        // Clear the temporary flags
        clearTableBillPrintedFlag(tableId);
        clearTableKOTPrintedFlag(tableId);
        setShowSettleBillDialog(false);
        setHasPrintedKOTOrBill(false);
        setHasPrintedBill(false);
        
        toast({
          title: "Split Bill Settled!",
          description: `Bill split into ${splitPayments.length} payments and recorded in sales analytics.`,
        });

        // Navigate back to table management
        setTimeout(() => {
          navigate("/admin/tables");
        }, 1000);
      } else {
        throw new Error("Failed to print split bill");
      }
    } catch (error) {
      console.error("Error processing split bill payment:", error);
      toast({
        title: "Error",
        description: "Failed to process split bill payment. Please try again.",
        variant: "destructive"
      });
    }
  };

  // Handle owner settlement payment
  const handleOwnerSettlementPayment = async (customer: any, ownerSettlement: OwnerSettlement) => {
    // Implementation similar to AdminTableDetails
    console.log('Owner settlement:', ownerSettlement);
  };

  // Handle due settlement payment
  const handleDueSettlementPayment = async (customer: any, dueSettlement: DueSettlement) => {
    try {
      // Add due settlement to storage
      const dueSettlementManager = (await import('@/utils/dueSettlementStorage')).dueSettlementManager;
      
      const newDueSettlement = dueSettlementManager.addDueSettlement({
        ...dueSettlement,
        tableId: tableId,
        items: existingKOT?.items || []
      });

      // Complete the KOT
      if (existingKOT) {
        kotStorage.completeKOT(existingKOT.kotNumber);
      }

      // Clear the cart and table
      setCart([]);
      clearInventoryProcessedFlag(tableId); // Clear inventory processed flag
      setExistingKOT(null);

      // Show success message
      toast({
        title: "Due Settlement Created",
        description: `Due payment of ₹${dueSettlement.originalAmount} has been recorded for ${dueSettlement.customerName}`,
      });

      // Navigate back to table management
      navigate("/admin/tables");

    } catch (error) {
      console.error('Error creating due settlement:', error);
      toast({
        title: "Error",
        description: "Failed to create due settlement. Please try again.",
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
      case 'wallet': return 'cash';
      case 'split-bill': return 'cash';
      case 'owner-settlement': return 'cash';
      case 'due-settlement': return 'cash';
      default: return 'cash';
    }
  };

  // Handle settle bill payment with print/leave options
  const handleSettleBillPayment = async (customer: any, paymentMethod: EnhancedPaymentMethod) => {
    if (!existingKOT) return;

    try {
      if (settleBillOption === 'print') {
        // Print final bill with customer details and payment method
        const gstSettings = gstSettingsManager.getGSTSettings();
        const success = await PrintService.printBill(existingKOT, customer, {
          includeGST: includeGST && gstSettings.enabled,
          discount: discount > 0 ? discount : undefined,
          discountType: discount > 0 ? discountType : undefined,
          orderType: existingKOT.orderType || orderType,
          paymentMethod: mapPaymentMethod(paymentMethod),
          isSettlementPrint: true
        });

        if (success) {
          // Calculate discount amount
          const discountAmount = discount > 0 
            ? (discountType === 'percentage' ? (existingKOT.totalAmount * discount) / 100 : discount)
            : 0;

          // Calculate final amount considering GST and discount
          let subtotalAfterDiscount = existingKOT.totalAmount - discountAmount;
          let gstAmount = 0;
          let finalAmount = subtotalAfterDiscount;
          
          if (includeGST && gstSettings.enabled) {
            gstAmount = (subtotalAfterDiscount * gstSettings.totalGSTRate) / 100;
            finalAmount = subtotalAfterDiscount + gstAmount;
          }

          // Add sale to sales tracking
          salesManager.addSale({
            orderId: existingKOT.kotNumber,
            tableId: tableId,
            amount: existingKOT.totalAmount,
            items: existingKOT.items.map((item: any) => ({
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
            discountType: discountType,
            gst: gstAmount,
            finalAmount: Math.round(finalAmount),
            orderType: existingKOT.orderType || orderType // Track order type for categorization
          });

        // Dispatch event to update dashboard stats
        window.dispatchEvent(new CustomEvent('salesDataChanged'));

        // Record customer order in CRM for print settlement
        if (customer) {
          try {
            const existingCustomer = customerManager.getCustomerById(customer.id);
            if (!existingCustomer) {
              console.error('❌ [AdminOrderTaking] Customer not found in manager for print settlement');
              throw new Error(`Customer ${customer.name} (ID: ${customer.id}) not found in customer manager`);
            }

            const orderData = {
              customerId: customer.id,
              orderId: existingKOT.kotNumber,
              tableId: tableId,
              kotNumber: existingKOT.kotNumber,
              amount: existingKOT.totalAmount,
              items: existingKOT.items.map((item: any) => ({
                name: item.name,
                quantity: item.quantity,
                price: item.price * item.quantity
              }))
            };

            console.log('🛑 [AdminOrderTaking] Skipping CRM recording during print bill flow to avoid duplicate entry');
          } catch (error) {
            console.error('❌ [AdminOrderTaking] Failed to record customer order for print settlement:', error);
          }
        } else {
          console.log('ℹ️ [AdminOrderTaking] No customer selected for print settlement, skipping CRM recording');
        }

        toast({
          title: "Bill Printed & Settled!",
          description: `Final bill printed with customer details. Payment method: ${paymentMethod.toUpperCase()}. Sales recorded.`,
        });
        } else {
          toast({
            title: "Bill Print Failed",
            description: "Bill settlement completed but printing failed. Please try printing manually.",
            variant: "destructive"
          });
        }
      } else {
        // Persist settlement in Printed Bills even without printing
        const gstSettings = gstSettingsManager.getGSTSettings();
        PrintService.recordSettlementWithoutPrint(existingKOT, customer, {
          includeGST: includeGST && gstSettings.enabled,
          discount: discount > 0 ? discount : undefined,
          discountType: discount > 0 ? discountType : undefined,
          orderType: existingKOT.orderType || orderType,
          paymentMethod: mapPaymentMethod(paymentMethod),
          isSettlementPrint: true
        });
        // Ensure UI refresh for leave-settlement flows
        window.dispatchEvent(new CustomEvent('billSettled'));
        window.dispatchEvent(new CustomEvent('printedBillsRefresh'));
        // Just complete without printing - BUT STILL RECORD THE SALE WITH PAYMENT METHOD
        // Calculate discount amount
        const discountAmount = discount > 0 
          ? (discountType === 'percentage' ? (existingKOT.totalAmount * discount) / 100 : discount)
          : 0;

        // Calculate final amount considering GST and discount
        let subtotalAfterDiscount = existingKOT.totalAmount - discountAmount;
        let gstAmount = 0;
        let finalAmount = subtotalAfterDiscount;
        
        if (includeGST && gstSettings.enabled) {
          gstAmount = (subtotalAfterDiscount * gstSettings.totalGSTRate) / 100;
          finalAmount = subtotalAfterDiscount + gstAmount;
        }

        // Add sale to sales tracking for the leave option as well
        salesManager.addSale({
          orderId: existingKOT.kotNumber,
          tableId: tableId,
          amount: existingKOT.totalAmount,
          items: existingKOT.items.map((item: any) => ({
            name: item.name,
            quantity: item.quantity,
            price: item.price
          })),
          paymentMethod: (paymentMethod === 'online' ? 'netbanking' : paymentMethod) as 'cash' | 'card' | 'upi' | 'netbanking',
          customer: customer ? {
            id: customer.id,
            name: customer.name,
            phone: customer.phone
          } : undefined,
          discount: discountAmount,
          discountType: discountType,
          gst: gstAmount,
          finalAmount: Math.round(finalAmount),
          orderType: existingKOT.orderType || orderType // Track order type for categorization
        });

        // Dispatch event to update dashboard stats
        window.dispatchEvent(new CustomEvent('salesDataChanged'));

        // CRITICAL: Record customer order in CRM for "Leave (Don't Print Bill)" case
        if (customer) {
          try {
            console.log('💳 [AdminOrderTaking] Recording customer order for "Leave" settlement:', {
              customerName: customer.name,
              customerId: customer.id,
              orderId: existingKOT.kotNumber,
              amount: existingKOT.totalAmount,
              tableId: tableId
            });
            
            // Verify customer exists in manager
            const existingCustomer = customerManager.getCustomerById(customer.id);
            if (!existingCustomer) {
              console.error('❌ [AdminOrderTaking] Customer not found in manager for "Leave" settlement');
              throw new Error(`Customer ${customer.name} (ID: ${customer.id}) not found in customer manager`);
            }
            
            // Record the customer order
            const orderData = {
              customerId: customer.id,
              orderId: existingKOT.kotNumber,
              tableId: tableId,
              kotNumber: existingKOT.kotNumber,
              amount: existingKOT.totalAmount,
              items: existingKOT.items.map((item: any) => ({
                name: item.name,
                quantity: item.quantity,
                price: item.price * item.quantity
              }))
            };
            
            console.log('📝 [AdminOrderTaking] Recording "Leave" order with data:', orderData);
            customerManager.addCustomerOrder(orderData);
            
            console.log('✅ [AdminOrderTaking] Customer order recorded successfully in CRM for "Leave" settlement');
            
            // Verify the order was recorded
            setTimeout(() => {
              const updatedCustomer = customerManager.getCustomerById(customer.id);
              const customerOrders = customerManager.getCustomerOrders(customer.id);
              console.log('🔍 [AdminOrderTaking] "Leave" Verification - Updated customer:', {
                id: updatedCustomer?.id,
                name: updatedCustomer?.name,
                totalOrders: updatedCustomer?.totalOrders,
                totalSpent: updatedCustomer?.totalSpent
              });
              console.log('🔍 [AdminOrderTaking] "Leave" Verification - Customer orders count:', customerOrders.length);
            }, 100);
            
          } catch (error) {
            console.error('❌ [AdminOrderTaking] Failed to record customer order for "Leave" settlement:', error);
            // Don't fail the entire settlement process if CRM recording fails
          }
        } else {
          console.log('ℹ️ [AdminOrderTaking] No customer selected for "Leave" settlement, skipping CRM recording');
        }

        toast({
          title: "Order Completed & Customer Record Updated!",
          description: `Order completed for Table ${tableId}. Payment method: ${paymentMethod.toUpperCase()}. ${customer ? `Order recorded for ${customer.name} in CRM.` : ''} Sales recorded.`,
        });
      }


      // Mark KOT as completed
      kotStorage.completeKOT(existingKOT.kotNumber);
      
      // Update printed bills to mark as settled
      updatePrintedBillAsSettled(existingKOT.kotNumber, paymentMethod);
      
      // Post-settlement validation: ensure printedBillsData reflects isSettled
      try {
        const raw = localStorage.getItem('printedBillsData');
        const data = raw ? JSON.parse(raw) : [];
        const found = Array.isArray(data) ? data.find((b: any) => b.kotNumber === existingKOT.kotNumber) : undefined;
        if (found) {
          console.log('🔎 [AdminOrderTaking] Post-settlement validation:', {
            kotNumber: existingKOT.kotNumber,
            isSettled: !!found.isSettled,
            paymentMethod: found.paymentMethod
          });
          if (!found.isSettled) {
            console.warn('⚠️ [AdminOrderTaking] Validation detected bill not settled in storage. Dispatching refresh.');
            window.dispatchEvent(new CustomEvent('billSettled'));
          }
        } else {
          console.warn('⚠️ [AdminOrderTaking] Post-settlement validation: bill not found in storage. Dispatching refresh.');
          window.dispatchEvent(new CustomEvent('billSettled'));
        }
      } catch (e) {
        console.error('❌ [AdminOrderTaking] Post-settlement validation failed:', e);
      }
      
      setExistingKOT(null);
      setCart([]); // Clear cart
      clearInventoryProcessedFlag(tableId); // Clear inventory processed flag
      // Clear the temporary flags
      clearTableBillPrintedFlag(tableId);
      clearTableKOTPrintedFlag(tableId);
      setShowSettleBillDialog(false);
      setHasPrintedKOTOrBill(false); // Reset print state
      setHasPrintedBill(false); // Reset bill print state
      setSettleBillOption('leave'); // Reset option for next time
      
      // Navigate back to table management
      setTimeout(() => {
        navigate("/admin/tables");
      }, 1500);
    } catch (error) {
      console.error('Error settling bill:', error);
      toast({
        title: "Error",
        description: "Failed to settle bill. Please try again.",
        variant: "destructive"
      });
    }
  };




  // Handle Table Transfer - Show dialog for table selection
  const handleTransferTable = () => {
    if (!existingKOT && cart.length === 0) {
      toast({
        title: "No Order to Transfer",
        description: "Please add items to cart or load existing KOT before transferring.",
        variant: "destructive",
      });
      return;
    }
    
    try {
      // Get available tables (excluding current table)
      const allTables = JSON.parse(localStorage.getItem('tablesData') || '[]');
      const availableTables = allTables
        .filter((table: any) => table.id !== tableId && table.status === 'free')
        .map((table: any) => ({
          id: table.id,
          name: `Table ${table.id}`,
          seats: table.seats || 4
        }));
      
      if (availableTables.length === 0) {
        toast({
          title: "No Available Tables",
          description: "All other tables are currently occupied.",
          variant: "destructive",
        });
        return;
      }
      
      setAvailableTables(availableTables);
      setDestinationTable("");
      setShowTransferDialog(true);
    } catch (error) {
      console.error('Error opening transfer dialog:', error);
      toast({
        title: "Transfer Error",
        description: "Failed to open transfer dialog. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleRequestCancel = () => {
    console.log('🔍 handleRequestCancel called with state:', {
      hasPrintedBill,
      cartLength: cart.length,
      existingKOT: !!existingKOT,
      tableId
    });
    
    // Check if bill has been printed
    if (!hasPrintedBill) {
      toast({
        title: "Bill Not Printed",
        description: "You can only request cancellation after printing a bill. Please print the bill first.",
        variant: "destructive",
      });
      return;
    }

    if (cart.length === 0 && !existingKOT) {
      toast({
        title: "No Order to Cancel",
        description: "Please add items to cart or load existing KOT before requesting cancellation.",
        variant: "destructive",
      });
      return;
    }

    // Check if email service is configured
    if (!emailService.isEmailConfigured()) {
      toast({
        title: "Email Service Not Configured",
        description: "Please configure admin email settings first to enable OTP verification.",
        variant: "destructive",
      });
      return;
    }

    // Check if admin emails are configured
    const adminEmails = adminEmailConfig.getActiveAdminEmails();
    if (adminEmails.length === 0) {
      toast({
        title: "No Admin Emails",
        description: "Please add admin emails first to enable OTP verification.",
        variant: "destructive",
      });
      return;
    }

    // Start cancellation flow - first ask for reason
    setShowCancellationReasonDialog(true);
  };

  // Handle cancellation reason confirmation
  const handleCancellationReasonConfirm = async (reason: string, recipeWasMade: boolean) => {
    setShowCancellationReasonDialog(false);
    setCancellationReason(reason);
    setRecipeWasMade(recipeWasMade);
    
    try {
      // Generate OTP for cancellation
      const { otp, success } = otpService.generateOTPForCancellation(
        tableId,
        existingKOT?.kotNumber || 'N/A',
        selectedCustomer?.name || 'N/A'
      );
      if (!success) {
        toast({
          title: "Failed to Generate OTP",
          description: "Could not generate OTP for cancellation. Please try again.",
          variant: "destructive",
        });
        return;
      }
      
      // Get admin emails
      const adminEmails = adminEmailConfig.getActiveAdminEmails();
      
      // Send OTP email with reason
      const emailData = {
        to: adminEmails,
        subject: `OTP Required for Order Cancellation - Table ${tableId}`,
        tableId: tableId,
        kotNumber: existingKOT?.kotNumber || 'N/A',
        customerName: selectedCustomer?.name || 'N/A',
        otp: otp,
        reason: reason
      };
      
      const emailResult = await emailService.sendOTPEmailFallback(emailData);
      
      if (emailResult.success) {
        toast({
          title: "OTP Sent Successfully",
          description: `OTP has been sent to admin emails. You can now settle the bill.`,
        });
        
        // Store OTP and cancellation details for verification
        localStorage.setItem('pendingCancellation', JSON.stringify({
          tableId,
          kotNumber: existingKOT?.kotNumber || 'N/A',
          customerName: selectedCustomer?.name || 'N/A',
          reason,
          recipeWasMade,
          otp,
          timestamp: Date.now()
        }));
        
        // Show OTP verification dialog (don't auto-settle)
        setShowOTPVerificationDialog(true);
      } else {
        toast({
          title: "Failed to Send OTP",
          description: `Error: ${emailResult.error}`,
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Error sending OTP email:', error);
      toast({
        title: "Error",
        description: "Failed to send OTP email. Please try again.",
        variant: "destructive",
      });
    }
  };

  // Handle OTP verification success
  const handleOTPVerificationSuccess = async () => {
    setShowOTPVerificationDialog(false);
    
    try {
      // Get the stored cancellation data
      const pendingCancellation = localStorage.getItem('pendingCancellation');
      if (!pendingCancellation) {
        toast({
          title: "Error",
          description: "No pending cancellation found.",
          variant: "destructive",
        });
        return;
      }

      const cancellationData = JSON.parse(pendingCancellation);
      const { tableId, kotNumber, reason, recipeWasMade } = cancellationData;
      
      // Get the KOT for this table
      const kot = kotStorage.getActiveKOTForTable(tableId);
      if (!kot) {
        toast({
          title: "Error",
          description: "KOT not found for this table.",
          variant: "destructive",
        });
        return;
      }

      // Restore inventory if recipe was made
      if (recipeWasMade && kot.items && kot.items.length > 0) {
        const restorationResult = restoreInventoryForCancelledOrder(kot.items, 'admin');
        if (restorationResult.success) {
          toast({
            title: "Inventory Restored",
            description: "Inventory has been restored for the cancelled order.",
          });
        } else {
          toast({
            title: "Inventory Restoration Warning",
            description: `Some items could not be restored: ${restorationResult.errors.join(', ')}`,
            variant: "destructive",
          });
        }
      }

      // Complete the KOT (this will clear the table status)
      kotStorage.completeKOT(kot.kotNumber);
      
      // Create or update printed bill record for cancellation FIRST
      // This ensures Firebase sync has the required data
      try {
        const printedBillsData = JSON.parse(localStorage.getItem('printedBillsData') || '[]');
        
        // Look for existing printed bill record by KOT number or table ID
        let idx = printedBillsData.findIndex((b: any) => b.kotNumber === kot.kotNumber);
        
        // If not found by KOT number, look for any bill for this table that's not cancelled
        if (idx === -1) {
          idx = printedBillsData.findIndex((b: any) => 
            b.tableId === tableId && 
            b.status !== 'cancelled' && 
            b.originalAmount === Math.round(kot.totalAmount)
          );
        }
        
        if (idx !== -1) {
          // Update existing printed bill record
          printedBillsData[idx] = {
            ...printedBillsData[idx],
            kotNumber: kot.kotNumber, // Update to actual KOT number
            status: 'cancelled',
            cancelReason: reason,
            orderType: printedBillsData[idx].orderType || 'dine-in',
            isSettled: printedBillsData[idx].isSettled || false
          };
          console.log('✅ Updated existing printed bill record for cancellation with KOT:', kot.kotNumber);
        } else {
          // Create a new printed bill record for OTP cancellation
          // This ensures Firebase sync has the required data
          const newBillRecord = {
            id: `BILL_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
            kotNumber: kot.kotNumber,
            tableId: kot.tableId,
            customerName: selectedCustomer?.name || 'N/A',
            customerPhone: selectedCustomer?.phone || 'N/A',
            originalItems: kot.items.map(item => ({
              name: item.name,
              quantity: item.quantity,
              price: item.price,
              total: Math.round(item.price * item.quantity)
            })),
            originalAmount: Math.round(kot.totalAmount),
            paymentMethod: 'cancelled',
            printTime: new Date().toISOString(),
            modifications: [{
              type: 'removed' as const,
              itemName: 'Bill Cancelled via OTP',
              timestamp: new Date().toISOString()
            }],
            includeGST: true,
            discount: 0,
            discountType: 'percentage' as const,
            status: 'cancelled' as const,
            cancelReason: reason,
            orderType: kot.orderType || 'dine-in',
            isSettled: false
          };
          
          printedBillsData.push(newBillRecord);
          console.log('✅ Created new printed bill record for OTP cancellation:', newBillRecord.kotNumber);
        }
        
        localStorage.setItem('printedBillsData', JSON.stringify(printedBillsData));
        console.log('✅ Printed bill data updated for cancellation:', kot.kotNumber);
      } catch (e) {
        console.warn('Could not update printedBillsData for cancellation:', e);
      }
      
      // Note: Sales adjustment will be added by Firebase sync service
      // This prevents double deduction that was happening before
      console.log('🔍 AdminOrderTaking OTP - Sales adjustment will be handled by Firebase sync service');
      
      // Now sync to Firebase with the bill data available
      // Add a small delay to ensure localStorage is updated
      await new Promise(resolve => setTimeout(resolve, 100));
      
      try {
        // Use the already imported salesFirebaseSync service
        await salesFirebaseSync.cancelBillAndSync(kot.kotNumber, reason, 'admin');
        console.log('✅ Bill cancelled and synced to Firebase');
      } catch (error) {
        console.error('❌ Failed to cancel bill and sync to Firebase:', error);
        console.error('❌ Error details:', {
          message: error.message,
          stack: error.stack,
          kotNumber: kot.kotNumber,
          reason: reason
        });
        
        // Note: No fallback sales adjustment for admin OTP cancellations
        // because these are unsetted bills and should not affect sales
        console.warn('⚠️ Firebase sync failed, but local cancellation was processed successfully (no sales impact for unsetted bills)');
      }
      
      // Clear inventory processed flag
      clearInventoryProcessedFlag(tableId);
      
      // Clear the current table state
      setCart([]);
      setSelectedCustomer(null);
      setExistingKOT(null);
      setHasPrintedBill(false);
      setShowSettleBillDialog(false);
      setShowCancellationReasonDialog(false);
      setShowOTPVerificationDialog(false);
      setShowCancellationDetailsDialog(false);
      
      // Clear the pending cancellation
      localStorage.removeItem('pendingCancellation');

      // Dispatch events to update UI
      window.dispatchEvent(new CustomEvent('salesDataChanged'));
      window.dispatchEvent(new CustomEvent('salesChanged'));
      window.dispatchEvent(new CustomEvent('billCancelled', {
        detail: { kotNumber: kot.kotNumber, reason: reason }
      }));
      window.dispatchEvent(new CustomEvent('kotCompleted', {
        detail: { kotNumber: kot.kotNumber, tableId: tableId }
      }));
      
      // Dispatch specific event for printed bills management to refresh
      window.dispatchEvent(new CustomEvent('printedBillsRefresh'));
      
      // Force refresh of sales analytics with specific event
      window.dispatchEvent(new CustomEvent('forceRefreshSalesAnalytics'));
      window.dispatchEvent(new CustomEvent('cancelledBillAdded', {
        detail: { 
          kotNumber: kot.kotNumber, 
          amount: kot.totalAmount, 
          reason: reason,
          tableId: tableId
        }
      }));
      console.log('🔄 Dispatching sales analytics refresh events');
      window.dispatchEvent(new CustomEvent('salesAnalyticsRefresh'));

      toast({
        title: "Order Cancelled Successfully",
        description: `Order ${kotNumber} has been cancelled. Reason: ${reason}`,
      });

      // Small delay to ensure toast is shown, then navigate
      setTimeout(() => {
        navigate('/admin/tables');
      }, 1000);

    } catch (error) {
      console.error('Error processing cancellation:', error);
      toast({
        title: "Cancellation Error",
        description: "Failed to process cancellation. Please try again.",
        variant: "destructive",
      });
    }
  };

  // Handle cancellation details confirmation
  const handleCancellationDetailsConfirm = async (reason: string, recipeWasMade: boolean) => {
    setIsProcessingCancellation(true);
    setCancellationReason(reason);
    setRecipeWasMade(recipeWasMade);

    try {
      // Get the KOT to cancel
      const kotToCancel = existingKOT || {
        kotNumber: `NO_KOT_${Date.now()}`,
        items: cart.map(item => ({
          id: item.id,
          name: item.name,
          quantity: item.quantity,
          price: item.price,
          category: item.category,
          variation: item.variation
        })),
        totalAmount: getTotalAmount(),
        customerName: selectedCustomer?.name || '',
        customerPhone: selectedCustomer?.phone || ''
      };

      console.log('🔍 Processing cancellation with OTP verification:', {
        tableId,
        kotNumber: kotToCancel.kotNumber,
        reason,
        recipeWasMade
      });

      // Add sales adjustment for cancellation with correct shape
      const adjustmentAmount = -(kotToCancel.totalAmount || 0);
      salesManager.addSaleAdjustment({
        originalBillId: kotToCancel.kotNumber,
        adjustmentType: 'refund',
        originalAmount: kotToCancel.totalAmount || 0,
        newAmount: 0,
        difference: adjustmentAmount,
        cancelReason: reason,
        modifications: []
      });

      // Restore inventory if recipe was made
      if (recipeWasMade && kotToCancel.items && kotToCancel.items.length > 0) {
        console.log('🔍 Recipe was made, restoring inventory...');
        try {
          const orderItems = kotToCancel.items.map((item: any) => ({
            id: item.id,
            name: item.name,
            quantity: item.quantity,
            price: item.price,
            category: item.category,
            variation: item.variation
          }));

          const restorationResult = restoreInventoryForCancelledOrder(orderItems, 'staff');
          
          if (restorationResult.success && restorationResult.restoredItems.length > 0) {
            console.log('✅ Inventory restored successfully:', restorationResult.restoredItems);
            
            const restoredItems = restorationResult.restoredItems.map(item => 
              `${item.inventoryItem.name}: +${item.quantityRestored} ${item.inventoryItem.unit}`
            ).join(', ');
            
            toast({
              title: "Inventory Restored",
              description: `Restored inventory for cancelled order: ${restoredItems}`,
              variant: "default"
            });
          } else if (restorationResult.errors.length > 0) {
            console.warn('⚠️ Inventory restoration had issues:', restorationResult.errors);
            toast({
              title: "Inventory Restoration Warning",
              description: `Some inventory items could not be restored: ${restorationResult.errors.join(', ')}`,
              variant: "destructive"
            });
          }
        } catch (error) {
          console.error('❌ Error restoring inventory:', error);
          toast({
            title: "Inventory Restoration Error",
            description: "Failed to restore inventory. Please check inventory manually.",
            variant: "destructive"
          });
        }
      }

      // Update printed bills to mark as cancelled
      try {
        const printedBillsData = JSON.parse(localStorage.getItem('printedBillsData') || '[]');
        const idx = printedBillsData.findIndex((b: any) => b.kotNumber === kotToCancel.kotNumber);
        if (idx !== -1) {
          printedBillsData[idx] = {
            ...printedBillsData[idx],
            status: 'cancelled',
            cancelReason: reason,
            orderType: printedBillsData[idx].orderType || 'dine-in',
            isSettled: printedBillsData[idx].isSettled || false
          };
          localStorage.setItem('printedBillsData', JSON.stringify(printedBillsData));
        }
      } catch (e) {
        console.warn('Could not update printedBillsData for cancellation:', e);
      }

      // Complete the KOT (this will clear the table)
      if (existingKOT) {
        kotStorage.completeKOT(kotToCancel.kotNumber);
      }

      // Clear inventory processed flag
      clearInventoryProcessedFlag(tableId);

      // Dispatch events to update UI
      window.dispatchEvent(new CustomEvent('salesDataChanged'));
      window.dispatchEvent(new CustomEvent('billCancelled', {
        detail: { kotNumber: kotToCancel.kotNumber, reason: reason }
      }));

      // Show success message
      toast({
        title: "Order Cancelled Successfully!",
        description: `Order ${kotToCancel.kotNumber} has been cancelled with OTP verification.`,
        variant: "default"
      });

      // Close dialogs and reset state
      setShowCancellationDetailsDialog(false);
      setCancellationReason('');
      setRecipeWasMade(false);
      
      // Navigate back to table management
      navigate('/admin/table-management');

    } catch (error) {
      console.error('❌ Error processing cancellation:', error);
      toast({
        title: "Cancellation Error",
        description: "Failed to process cancellation. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsProcessingCancellation(false);
    }
  };

  const confirmRequestCancel = () => {
    if (!cancelRequestReason.trim()) {
      toast({
        title: "Reason Required",
        description: "Please provide a reason for cancellation request.",
        variant: "destructive",
      });
      return;
    }

    try {
      // Create cancellation request data
      const cancellationRequest = {
        id: `cancel_req_${Date.now()}`,
        tableId: tableId,
        kotNumber: existingKOT?.kotNumber || `NO_KOT_${Date.now()}`,
        customerName: existingKOT?.customerName || '',
        customerPhone: existingKOT?.customerPhone || '',
        originalItems: existingKOT?.items || cart.map(item => ({
          name: item.name,
          quantity: item.quantity,
          price: item.price,
          total: item.price * item.quantity
        })),
        originalAmount: existingKOT?.totalAmount || getTotalAmount(),
        requestReason: cancelRequestReason.trim(),
        requestTime: new Date().toISOString(),
        status: 'pending',
        orderType: orderType
      };

      // Save cancellation request to localStorage
      const existingRequests = JSON.parse(localStorage.getItem('cancellationRequests') || '[]');
      existingRequests.push(cancellationRequest);
      localStorage.setItem('cancellationRequests', JSON.stringify(existingRequests));

      // Dispatch event to update dashboard notifications
      window.dispatchEvent(new CustomEvent('cancellationRequestsChanged'));

      // Don't clear the table - keep it active for settling the bill
      // Just record the cancellation request and update the printed bill status
      if (existingKOT) {
        // Update printed bills to mark as having cancellation requested
        updatePrintedBillAsSettled(existingKOT.kotNumber, 'cancellation_requested');
      }

      // Keep cart and existing KOT - don't clear them
      // setCart([]); // REMOVED - keep cart
      // setExistingKOT(null); // REMOVED - keep KOT
      // setHasPrintedKOTOrBill(false); // REMOVED - keep print state
      // setHasPrintedBill(false); // REMOVED - keep bill print state
      
      setCancelRequestReason('');
      setShowRequestCancelDialog(false);

      // Don't clear table status - keep table active
      // The table will be cleared when the bill is actually settled

      // Show success message
      toast({
        title: "Cancellation Request Sent!",
        description: "Your request has been sent to admin for approval. Opening Settle Bill dialog.",
      });

      // Open settle bill dialog instead of redirecting (default to leave)
      setSettleBillOption('leave');
      setShowSettleBillDialog(true);

    } catch (error) {
      console.error('Error sending cancellation request:', error);
      toast({
        title: "Error",
        description: "Failed to send cancellation request. Please try again.",
        variant: "destructive",
      });
    }
  };

  // Confirm Table Transfer - Move order to new table
  const confirmTransfer = async () => {
    try {
      if (!existingKOT && cart.length === 0) {
        toast({
          title: "Transfer Failed",
          description: "No order to transfer. Please add items to cart first.",
          variant: "destructive",
        });
        return;
      }

      if (!destinationTable) {
        toast({
          title: "Transfer Failed",
          description: "Please select a destination table.",
          variant: "destructive",
        });
        return;
      }

      // Validate destination table still exists and is free
      const allTables = JSON.parse(localStorage.getItem('tablesData') || '[]');
      const destTable = allTables.find((t: any) => t.id === destinationTable);
      
      if (!destTable) {
        toast({
          title: "Transfer Failed",
          description: "Selected table no longer exists.",
          variant: "destructive",
        });
        return;
      }

      if (destTable.status !== 'free') {
        toast({
          title: "Transfer Failed",
          description: "Selected table is no longer available.",
          variant: "destructive",
        });
        return;
      }

      // Update KOT with new table ID if it exists
      if (existingKOT) {
        // Update KOT table ID in storage
        const success = kotStorage.updateKOTTable(existingKOT.kotNumber, destinationTable);
        
        if (success) {
          // Update existing KOT state
          setExistingKOT({
            ...existingKOT,
            tableId: destinationTable,
            updatedAt: new Date().toISOString()
          });
        } else {
          throw new Error('Failed to update KOT table ID');
        }
      }
      
      // Update table statuses
      // Free current table
      const currentTableIndex = allTables.findIndex((t: any) => t.id === tableId);
      if (currentTableIndex !== -1) {
        allTables[currentTableIndex].status = 'free';
        allTables[currentTableIndex].kotNumber = null;
        allTables[currentTableIndex].orderType = null;
        allTables[currentTableIndex].lastUpdated = new Date().toISOString();
      }
      
      // Occupy destination table
      const destTableIndex = allTables.findIndex((t: any) => t.id === destinationTable);
      if (destTableIndex !== -1) {
        allTables[destTableIndex].status = 'occupied';
        allTables[destTableIndex].kotNumber = existingKOT?.kotNumber || `TRANSFER_${Date.now()}`;
        allTables[destTableIndex].orderType = orderType;
        allTables[destTableIndex].lastUpdated = new Date().toISOString();
      }
      
      // Save updated tables
      localStorage.setItem('tablesData', JSON.stringify(allTables));
      
      // Update URL to new table
      navigate(`/admin/take-order?table=${destinationTable}`);
      
      toast({
        title: "Table Transferred Successfully!",
        description: `Order moved from Table ${tableId} to Table ${destinationTable}`,
      });

      setShowTransferDialog(false);
      setDestinationTable("");
      
    } catch (error) {
      console.error('Error transferring table:', error);
      toast({
        title: "Transfer Failed",
        description: "Failed to transfer table. Please try again.",
        variant: "destructive"
      });
    }
  };

  // Check if a bill or KOT has been printed for the current table
  const checkIfBillPrintedForTable = (tableId: string) => {
    try {
      console.log('🔍 checkIfBillPrintedForTable called for table:', tableId);
      
      // Check for bill printed flag
      const billFlag = localStorage.getItem(`table_${tableId}_bill_printed`);
      console.log('🔍 Bill flag value:', billFlag);
      if (billFlag === 'true') {
        console.log('🔍 Found bill printed flag for table:', tableId);
        return true;
      }
      
      // Check for KOT printed flag
      const kotFlag = localStorage.getItem(`table_${tableId}_kot_printed`);
      console.log('🔍 KOT flag value:', kotFlag);
      if (kotFlag === 'true') {
        console.log('🔍 Found KOT printed flag for table:', tableId);
        return true;
      }
      
      console.log('🔍 No bill or KOT printed flag found - returning false');
      return false;
    } catch (error) {
      console.error('Error checking if bill printed for table:', error);
      return false;
    }
  };

  // Set temporary flag when bill is printed for a table
  const setTableBillPrintedFlag = (tableId: string) => {
    console.log('✅ Setting bill printed flag for table:', tableId);
    localStorage.setItem(`table_${tableId}_bill_printed`, 'true');
    console.log('✅ Bill printed flag set successfully for table:', tableId);
  };

  // Clear temporary flag when table is cleared
  const clearTableBillPrintedFlag = (tableId: string) => {
    console.log('🗑️ Clearing bill printed flag for table:', tableId);
    localStorage.removeItem(`table_${tableId}_bill_printed`);
    console.log('🗑️ Bill printed flag cleared successfully for table:', tableId);
  };

  // Set temporary flag when KOT is printed for a table
  const setTableKOTPrintedFlag = (tableId: string) => {
    console.log('✅ Setting KOT printed flag for table:', tableId);
    localStorage.setItem(`table_${tableId}_kot_printed`, 'true');
    console.log('✅ KOT printed flag set successfully for table:', tableId);
  };

  // Clear temporary flag when table is cleared
  const clearTableKOTPrintedFlag = (tableId: string) => {
    console.log('🗑️ Clearing KOT printed flag for table:', tableId);
    localStorage.removeItem(`table_${tableId}_kot_printed`);
    console.log('🗑️ KOT printed flag cleared successfully for table:', tableId);
  };

  // Load existing KOT items into cart and track initial state for smart modifications
  const loadExistingKOTIntoCart = () => {
    console.log('🔄 loadExistingKOTIntoCart called with:', {
      existingKOT: !!existingKOT,
      existingKOTItems: existingKOT?.items?.length || 0,
      tableId
    });
    
    if (existingKOT && existingKOT.items) {
      // Convert KOT items to cart items
      const cartItems: CartItem[] = existingKOT.items.map((kotItem: any) => ({
        id: kotItem.id.toString(),
        name: kotItem.name,
        price: kotItem.price,
        quantity: kotItem.quantity,
        image: kotItem.image || "/img/app.png",
        category: "", // KOT doesn't store category, but cart needs it
        isVeg: kotItem.veg || false,
        spicy: kotItem.spicy || 0
      }));
      
      setCart(cartItems);
      
      // Track initial cart state for smart modification detection
      setInitialCartState([...cartItems]);
      setIsModifyingExistingKOT(true);
      setHasLoadedExistingKOT(true); // Mark that we've loaded existing KOT
      
      // Load the order type from existing KOT
      if (existingKOT.orderType) {
        setOrderType(existingKOT.orderType);
      }

      // Enable Settle Bill button ONLY if a bill was previously printed for this table
      // Don't enable it just because there's a KOT - KOT doesn't mean bill was printed
      const billPrintedForSettle = checkIfBillPrintedForTable(tableId);
      if (billPrintedForSettle) {
        setHasPrintedKOTOrBill(true);
      } else {
        setHasPrintedKOTOrBill(false);
      }
      
      // IMPORTANT FIX: When loading existing KOT, we should NOT automatically enable the Request to Cancel button
      // The Request to Cancel button should ONLY be enabled when a bill is actually printed
      // So we'll check if a bill was printed, but we'll be more strict about it
      console.log('🔄 About to check if bill printed for table:', tableId);
      const billPrintedForCancel = checkIfBillPrintedForTable(tableId);
      console.log('🔄 Loading existing KOT - Bill printed for table:', billPrintedForCancel);
      
      // SAFETY CHECK: Only set hasPrintedBill to true if we're absolutely sure a bill was printed
      // This prevents KOT printing from accidentally enabling the Request to Cancel button
      if (billPrintedForCancel) {
        console.log('🔄 Bill confirmed printed, enabling Request to Cancel button');
        setHasPrintedBill(true);
      } else {
        console.log('🔄 No bill confirmed printed, keeping Request to Cancel button disabled');
        setHasPrintedBill(false);
        // REMOVED: Don't clear the flag here - it might be from a previous session
        // The flag should only be cleared when the table is actually completed/cancelled
      }
      
      toast({
        title: "Cart loaded",
      });
    }
  };

  // Check for existing KOT when component mounts or table changes
  useEffect(() => {
    console.log('🔄 Table changed to:', tableId);
    refreshExistingKOT();
    // Reset flags when table changes
    setHasLoadedExistingKOT(false);
    setIsModifyingExistingKOT(false);
    setInitialCartState([]);
    
    // FIXED: Don't reset bill printed state when table changes
    // This ensures buttons stay enabled when returning to a table where bill was printed
    // Only reset if we're starting completely fresh (no existing KOT and no bill printed flag)
    if (tableId) {
      const billPrintedFlag = localStorage.getItem(`table_${tableId}_bill_printed`);
      console.log('🔄 Checking bill printed flag for table:', tableId, 'Flag value:', billPrintedFlag);
      if (billPrintedFlag === 'true') {
        console.log('🔄 Found existing bill printed flag for table:', tableId);
        setHasPrintedBill(true);
      } else {
        console.log('🔄 No bill printed flag found for table:', tableId);
        setHasPrintedBill(false);
      }
    }
  }, [tableId]);

  // Auto-load cart when existing KOT is found (but only once per table session)
  useEffect(() => {
    if (existingKOT && cart.length === 0 && !isModifyingExistingKOT && !hasLoadedExistingKOT) {
      loadExistingKOTIntoCart();
    }
  }, [existingKOT, isModifyingExistingKOT, hasLoadedExistingKOT]);

  // NEW FIX: Reset bill printed state when cart is empty and no existing KOT
  // This ensures fresh orders start with disabled "Request to Cancel" button
  useEffect(() => {
    if (cart.length === 0 && !existingKOT) {
      setHasPrintedBill(false);
      // REMOVED: Don't clear the flag here - it might be from a previous session
      // The flag should only be cleared when the table is actually completed/cancelled
    }
  }, [cart.length, existingKOT, tableId]);

  // Cleanup effect to ensure proper state management when component unmounts
  useEffect(() => {
    return () => {
      // REMOVED: Don't clear flags when component unmounts
      // This was causing the buttons to get disabled when navigating away
      // The flag should only be cleared when the table is actually completed/cancelled
      console.log('🔄 Component unmounting - preserving bill printed flag for table:', tableId);
    };
  }, [tableId]);

  // Auto-enable expired items and update countdown timers
  useEffect(() => {
    // Check for expired items on component mount
    const enabledCount = menuStatusManager.checkAndAutoEnableExpiredItems();
    if (enabledCount > 0) {
      toast({
        title: "Items Auto-Enabled",
        description: `${enabledCount} scheduled disabled items have been automatically enabled.`,
        variant: "default"
      });
    }

    // Set up interval to check for expired items every minute
    const interval = setInterval(() => {
      const enabledCount = menuStatusManager.checkAndAutoEnableExpiredItems();
      if (enabledCount > 0) {
        toast({
          title: "Items Auto-Enabled",
          description: `${enabledCount} scheduled disabled items have been automatically enabled.`,
          variant: "default"
        });
        // Force re-render to update the UI
        window.location.reload();
      }
    }, 60000); // Check every minute

    return () => clearInterval(interval);
  }, []);


  // Update countdown every second
  useEffect(() => {
    const interval = setInterval(() => {
      setCountdownTime(Date.now());
    }, 1000);

    return () => clearInterval(interval);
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

  // GST and Discount functions
  const handleGSTToggle = (checked: boolean) => {
    setIncludeGST(checked);
    localStorage.setItem('gst_preference', JSON.stringify(checked));
    toast({
      title: `GST ${checked ? 'Enabled' : 'Disabled'}`,
      description: `GST will be ${checked ? 'included' : 'excluded'} in all future bills until changed`,
    });
  };

  const getDiscountAmount = () => {
    if (discountType === 'percentage') {
      return (getTotalAmount() * discount) / 100;
    }
    return discount;
  };

  const getTotalAmountWithDiscount = () => {
    const subtotal = getTotalAmount();
    const discountAmount = getDiscountAmount();
    return subtotal - discountAmount;
  };

  const getTotalAmountWithGST = () => {
    const amountAfterDiscount = getTotalAmountWithDiscount();
    if (includeGST && gstSettings.enabled) {
      const gstAmount = (amountAfterDiscount * gstSettings.totalGSTRate) / 100;
      return amountAfterDiscount + gstAmount;
    }
    return amountAfterDiscount;
  };

  const handleApplyDiscount = (discountValue: number, discountTypeValue: 'percentage' | 'fixed') => {
    setDiscount(discountValue);
    setDiscountType(discountTypeValue);
    toast({
      title: "Discount Applied!",
      description: `${discountTypeValue === 'percentage' ? discountValue + '%' : '₹' + discountValue} discount applied to the order.`,
    });
  };

  const handleRemoveDiscount = () => {
    setDiscount(0);
    toast({
      title: "Discount Removed!",
      description: "Discount has been removed from the order.",
    });
  };

  const handlePrintBill = async () => {
    if (cart.length === 0) {
      toast({
        title: "Empty Cart",
        description: "Please add items to cart before printing bill.",
        variant: "destructive"
      });
      return;
    }

    // For delivery tables/orders, require customer selection before printing
    const isDeliveryTable = (orderType === 'delivery') || (tableId && typeof tableId === 'string' && /^d/i.test(tableId));
    if (isDeliveryTable) {
      console.log('🎯 [AdminOrderTaking] Delivery order detected - showing customer dialog before printing');
      setIsPrintOnlyCustomerFlow(true);
      setShowCustomerDialog(true);
      return;
    }

    setIsPrintingBill(true);
    try {
      // Create KOT items from cart
      const kotItems: KOTItem[] = cart.map(item => ({
        id: parseInt(item.id) || Date.now() + Math.random(),
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        veg: item.isVeg || false,
        spicy: item.spicy || 0,
        image: item.image || "/img/app.png",
        addedAt: new Date().toISOString()
      }));

      // Create a temporary KOT for printing
      const tempKOT = {
        kotNumber: `TEMP_${Date.now()}`,
        tableId: tableId,
        items: kotItems,
        specialInstructions: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        totalAmount: getTotalAmountWithGST(),
        status: 'active' as const,
        versions: [],
        discount: discount > 0 ? discount : undefined,
        discountType: discount > 0 ? discountType : undefined,
        orderType: orderType
      };

      // Use PrintService to print the bill
      const gstSettings = gstSettingsManager.getGSTSettings();
      const success = await PrintService.printBill(tempKOT, null, {
        includeGST: includeGST && gstSettings.enabled,
        discount: discount > 0 ? discount : undefined,
        discountType: discount > 0 ? discountType : undefined,
        orderType: orderType
      });
      
      if (success) {
        // Calculate discount amount
        const discountAmount = discount > 0 
          ? (discountType === 'percentage' ? (getTotalAmount() * discount) / 100 : discount)
          : 0;

        // Calculate final amount considering GST and discount
        let subtotalAfterDiscount = getTotalAmount() - discountAmount;
        let gstAmount = 0;
        let finalAmount = subtotalAfterDiscount;
        
        if (includeGST && gstSettings.enabled) {
          gstAmount = (subtotalAfterDiscount * gstSettings.totalGSTRate) / 100;
          finalAmount = subtotalAfterDiscount + gstAmount;
        }

        // AUTO-DEDUCT INVENTORY: Deduct ingredients from inventory based on recipes
        console.log('🔍 DEBUG: ===== STARTING INVENTORY DEDUCTION =====');
        console.log('🔍 DEBUG: KOT Number:', tempKOT.kotNumber);
        
        // Check if this specific order has already been processed for inventory deduction
        // Use a combination of table ID and order items to create a unique key
        const orderItemsHash = tempKOT.items.map(item => `${item.id}-${item.quantity}`).join('|');
        const processedKey = `inventory_processed_${tableId}_${orderItemsHash.replace(/[^a-zA-Z0-9]/g, '_')}`;
        console.log('🔍 DEBUG: Generated tracking key:', processedKey);
        console.log('🔍 DEBUG: Checking if already processed...');
        if (localStorage.getItem(processedKey)) {
          console.log('⚠️ DEBUG: This specific order has already been processed for inventory deduction. Skipping...');
        } else {
          try {
            const orderItems = tempKOT.items.map((item: any) => {
              console.log('🔍 DEBUG: Mapping KOT item to order item (print bill):', {
                id: item.id,
                name: item.name,
                variation: item.variation,
                quantity: item.quantity
              });
              
              return {
                id: item.id,
                name: item.name,
                quantity: item.quantity,
                price: item.price,
                category: item.category,
                variation: item.variation // Include variation information
              };
            });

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

        // Note: Sales are NOT recorded here - they are only recorded when settling bills
        // This prevents duplicate payment method entries in sales analytics
        console.log('📄 Bill printed successfully - sales will be recorded when settling bill');

        setHasPrintedKOTOrBill(true); // Enable Settle Bill button
        setHasPrintedBill(true); // Enable Request Cancel button
        
        // Set temporary flag for this table
        setTableBillPrintedFlag(tableId);
        
        toast({
          title: "Bill printed successfully",
        });
      } else {
        // Print failed - show user-friendly message instead of throwing error
        toast({
          title: "Print Failed",
          description: "Unable to print bill automatically. Please check your printer connection or try printing manually.",
          variant: "destructive"
        });
        
        // Still deduct inventory even if printing fails (do NOT record sales here)
        try {
          await deductInventoryForOrder(kotItems, tempKOT.kotNumber);
          console.log('✅ Inventory deducted despite print failure:', tempKOT.kotNumber);
        } catch (inventoryError) {
          console.error('❌ Failed to deduct inventory:', inventoryError);
        }
        
        // Do NOT record sales on print failure; record only during settlement
        console.log('ℹ️ Skipping sales recording due to print failure. Sales are recorded only when settling bills.');
      }
    } catch (error) {
      console.error('Error printing bill:', error);
      toast({
        title: "Print Error",
        description: "Failed to print bill. Please check printer connection.",
        variant: "destructive"
      });
    } finally {
      setIsPrintingBill(false);
    }
  };

  // Customer selection handler: when in print-only flow, print immediately with selected customer
  const handleCustomerSelection = async (customer: Customer | null) => {
    console.log('🎯 [AdminOrderTaking] === CUSTOMER SELECTION ===');
    console.log('🎯 [AdminOrderTaking] Customer selected:', customer ? {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email
    } : null);
    setShowCustomerDialog(false);
    setSelectedCustomer(customer);

    if (isPrintOnlyCustomerFlow) {
      console.log('🖨️ [AdminOrderTaking] Print-only customer flow active - printing bill now');
      setIsPrintOnlyCustomerFlow(false);
      setIsPrintingBill(true);
      try {
        // Create KOT items from cart
        const kotItems: KOTItem[] = cart.map(item => ({
          id: parseInt(item.id) || Date.now() + Math.random(),
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          veg: item.isVeg || false,
          spicy: item.spicy || 0,
          image: item.image || "/img/app.png",
          addedAt: new Date().toISOString()
        }));

        // Create a temporary KOT for printing
        const tempKOT = {
          kotNumber: `TEMP_${Date.now()}`,
          tableId: tableId,
          items: kotItems,
          specialInstructions: '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          totalAmount: getTotalAmountWithGST(),
          status: 'active' as const,
          versions: [],
          discount: discount > 0 ? discount : undefined,
          discountType: discount > 0 ? discountType : undefined,
          orderType: orderType
        };

        const success = await PrintService.printBill(tempKOT, customer, {
          includeGST: includeGST && gstSettings.enabled,
          discount: discount > 0 ? discount : undefined,
          discountType: discount > 0 ? discountType : undefined,
          orderType: orderType
        });

        if (success) {
          // AUTO-DEDUCT INVENTORY: Deduct ingredients from inventory based on recipes
          console.log('🔍 DEBUG: ===== STARTING INVENTORY DEDUCTION (Customer Flow) =====');
          const orderItemsHash = tempKOT.items.map(item => `${item.id}-${item.quantity}`).join('|');
          const processedKey = `inventory_processed_${tableId}_${orderItemsHash.replace(/[^a-zA-Z0-9]/g, '_')}`;
          if (!localStorage.getItem(processedKey)) {
            try {
              const orderItems = tempKOT.items.map((item: any) => ({
                id: item.id,
                name: item.name,
                quantity: item.quantity,
                price: item.price,
                category: item.category,
                variation: item.variation
              }));

              // Integration test disabled in production to avoid double deduction
              const deductionResult = deductInventoryForOrder(orderItems, 'admin');
              if (deductionResult.success) {
                localStorage.setItem(processedKey, 'true');
                window.dispatchEvent(new CustomEvent('notificationsChanged'));
                window.dispatchEvent(new CustomEvent('inventoryChanged'));
              } else {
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

          console.log('📄 Bill printed successfully (customer selected) - sales will be recorded when settling bill');
          setHasPrintedKOTOrBill(true);
          setHasPrintedBill(true);
          setTableBillPrintedFlag(tableId);
          toast({
            title: "Bill printed successfully",
          });
        } else {
          toast({
            title: "Print Failed",
            description: "Unable to print bill automatically. Please check your printer connection or try printing manually.",
            variant: "destructive"
          });
        }
      } catch (error) {
        console.error('Error printing bill (customer flow):', error);
        toast({
          title: "Print Error",
          description: "Failed to print bill. Please check printer connection.",
          variant: "destructive"
        });
      } finally {
        setIsPrintingBill(false);
      }

      return; // Skip opening payment dialog in print-only flow
    }

    // Otherwise proceed to payment method selection (settle bill / standard flow)
    setShowPaymentMethodDialog(true);
  };



  // Get all items from all categories with disabled status - using processed menu data
  const allItems = Object.entries(processedMenuData as Record<string, any[]>).flatMap(([categoryKey, items]) =>
    items.map(item => {
      const processedItem = {
        ...item,
        id: item.id || `${categoryKey}-${item.name.replace(/\s+/g, '-').toLowerCase()}`,
        category: categoryKey,
        isVeg: item.veg !== undefined ? item.veg : true,
        isEgg: item.egg || false,
        isNonVeg: item.nonVeg || false,
        isPopular: item.popular || false,
        isBestseller: item.bestseller || false,
        preparationTime: item.preparationTime || 15,
        // Preserve variation properties
        hasVariations: item.hasVariations || false,
        variations: item.variations || {}
      };
      
      // Debug logging for items with variations
      if (processedItem.hasVariations) {
        console.log('🔍 DEBUG: Processing item with variations:', {
          id: processedItem.id,
          name: processedItem.name,
          hasVariations: processedItem.hasVariations,
          variations: processedItem.variations
        });
      }
      
      return processedItem;
    })
  );

  // Items are already processed with disabled status from getMenuDataWithDisabledItems
  const processedItems = allItems;

  // Enhanced filtering logic with better search and category matching
  const filteredItems = processedItems.filter(item => {
    // Enhanced search matching - check name, category, and variations
    const searchTerm = searchQuery.trim().toLowerCase();
    const matchesSearch = searchTerm === '' || 
      item.name.toLowerCase().includes(searchTerm) ||
      item.category.toLowerCase().includes(searchTerm) ||
      (item.hasVariations && Object.keys(item.variations).some(key => 
        key.toLowerCase().includes(searchTerm)
      )) ||
      searchMenuItems([item], searchQuery, 'name').length > 0;

    // Apply category filter
    const matchesCategory = selectedCategory === "all" || item.category === selectedCategory;

    // Apply filter logic based on selected filters
    if (selectedFilters.allItems) return matchesSearch && matchesCategory;

    let matchesFilter = false;

    // Enhanced filter matching
    if (selectedFilters.popular && item.isPopular) matchesFilter = true;
    if (selectedFilters.bestseller && item.isBestseller) matchesFilter = true;
    if (selectedFilters.veg && item.isVeg && !item.isEgg) matchesFilter = true;
    if (selectedFilters.nonVeg && !item.isVeg && !item.isEgg) matchesFilter = true;
    if (selectedFilters.egg && item.isEgg) matchesFilter = true;

    return matchesSearch && matchesCategory && matchesFilter;
  }).sort((a, b) => {
    // Sort items to show bestseller and popular items first
    // Priority: 1. Bestseller, 2. Popular, 3. Regular items
    
    // Both are bestseller - maintain original order
    if (a.isBestseller && b.isBestseller) return 0;
    
    // A is bestseller, B is not - A comes first
    if (a.isBestseller && !b.isBestseller) return -1;
    
    // B is bestseller, A is not - B comes first
    if (!a.isBestseller && b.isBestseller) return 1;
    
    // Neither is bestseller, check for popular
    // Both are popular - maintain original order
    if (a.isPopular && b.isPopular) return 0;
    
    // A is popular, B is not - A comes first
    if (a.isPopular && !b.isPopular) return -1;
    
    // B is popular, A is not - B comes first
    if (!a.isPopular && b.isPopular) return 1;
    
    // Neither is popular or bestseller - maintain original order
    return 0;
  });

  // Filter handling - exact same as waiter dashboard
  const handleFilterChange = (filterKey: string, checked: boolean) => {
    if (filterKey === 'allItems') {
      setSelectedFilters({
        allItems: true,
        popular: false,
        bestseller: false,
        veg: false,
        nonVeg: false,
        egg: false,
      });
    } else {
      setSelectedFilters(prev => ({
        ...prev,
        allItems: false,
        [filterKey]: checked
      }));
    }
  };

  const clearAllFilters = () => {
    setSelectedFilters({
      allItems: true,
      popular: false,
      bestseller: false,
      veg: false,
      nonVeg: false,
      egg: false,
    });
    setSelectedCategory("all");
  };
  // Cart functions with variation support
  const addToCart = (item: any) => {
    console.log('🔍 DEBUG: Adding item to cart:', {
      id: item.id,
      name: item.name,
      hasVariations: item.hasVariations,
      variations: item.variations
    });

    // Prevent adding disabled items to cart
    if (item.isDisabled) {
      toast({
        title: "Item Unavailable",
        description: `This item is currently unavailable: ${item.disabledReason || 'No reason specified'}`,
        variant: "destructive"
      });
      return;
    }

    // SAFETY CHECK: If this is the first item being added to an empty cart,
    // ensure we reset the bill printed state for a fresh order
    if (cart.length === 0) {
      setHasPrintedBill(false);
      // REMOVED: Don't clear the flag here - it might be from a previous session
      // The flag should only be cleared when the table is actually completed/cancelled
    }

    // FALLBACK: Check if item name suggests it has variations (contains "Half" or "Full")
    // This handles cases where items were created before proper variation support
    const hasVariationInName = item.name.includes('(Half)') || item.name.includes('(Full)');
    const shouldHaveVariations = item.hasVariations || hasVariationInName;
    
    if (shouldHaveVariations) {
      console.log('🔍 DEBUG: Item has variations (detected via hasVariations or name), showing variation dialog');
      
      // If item doesn't have variations object but should have them, create a fallback
      if (!item.variations && hasVariationInName) {
        console.log('🔍 DEBUG: Creating fallback variations for item:', item.name);
        const fallbackItem = {
          ...item,
          hasVariations: true,
          variations: {
            half: item.price * 0.6, // Assume half is 60% of full price
            full: item.price
          }
        };
        setSelectedItemForVariation(fallbackItem);
      } else {
        setSelectedItemForVariation(item);
      }
      
      setShowVariationDialog(true);
      return;
    }

    const existingItem = cart.find(cartItem => cartItem.id === item.id);
    if (existingItem) {
      setCart(cart.map(cartItem =>
        cartItem.id === item.id
          ? { ...cartItem, quantity: cartItem.quantity + 1 }
          : cartItem
      ));
    } else {
      setCart([...cart, { ...item, quantity: 1 }]);
    }
  };

  // Handle variation selection
  const handleVariationSelection = (variation: string) => {
    if (!selectedItemForVariation) return;

    console.log('🔍 DEBUG: Handling variation selection:', {
      item: selectedItemForVariation,
      variation: variation,
      variations: selectedItemForVariation.variations
    });

    const variationPrice = selectedItemForVariation.variations[variation];
    const itemWithVariation = {
      ...selectedItemForVariation,
      price: variationPrice,
      name: `${selectedItemForVariation.name} (${variation.charAt(0).toUpperCase() + variation.slice(1)})`,
      variation: variation
    };

    console.log('🔍 DEBUG: Created item with variation:', itemWithVariation);

    const existingItem = cart.find(cartItem => 
      cartItem.id === itemWithVariation.id && cartItem.variation === variation
    );

    if (existingItem) {
      setCart(cart.map(cartItem =>
        cartItem.id === itemWithVariation.id && cartItem.variation === variation
          ? { ...cartItem, quantity: cartItem.quantity + 1 }
          : cartItem
      ));
    } else {
      setCart([...cart, { ...itemWithVariation, quantity: 1 }]);
    }

    setShowVariationDialog(false);
    setSelectedItemForVariation(null);
  };

  const removeFromCart = (itemId: string) => {
    const existingItem = cart.find(cartItem => cartItem.id === itemId);
    if (existingItem && existingItem.quantity > 1) {
      setCart(cart.map(cartItem =>
        cartItem.id === itemId
          ? { ...cartItem, quantity: cartItem.quantity - 1 }
          : cartItem
      ));
    } else {
      setCart(cart.filter(cartItem => cartItem.id !== itemId));
      
      // SAFETY CHECK: If cart becomes empty after removing item,
      // reset the bill printed state since this indicates a fresh start
      if (cart.length === 1) { // About to become empty
        setHasPrintedBill(false);
        // REMOVED: Don't clear the flag here - it might be from a previous session
        // The flag should only be cleared when the table is actually completed/cancelled
      }
    }
  };

  const getItemQuantity = (itemId: string) => {
    const item = cart.find(cartItem => cartItem.id === itemId);
    return item ? item.quantity : 0;
  };

  const getTotalItems = () => {
    return cart.reduce((total, item) => total + item.quantity, 0);
  };

  const getTotalAmount = () => {
    return cart.reduce((total, item) => total + (item.price * item.quantity), 0);
  };

  // Function to scroll selected item into view
  const scrollSelectedItemIntoView = useCallback(() => {
    // Use requestAnimationFrame to ensure DOM has updated
    requestAnimationFrame(() => {
      if (selectedItemRef.current && menuContainerRef.current) {
        selectedItemRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
          inline: 'nearest'
        });
      }
    });
  }, []);

  // Function to get price display for menu items
  const getPriceDisplay = (item: any) => {
    if (item.hasVariations && item.variations) {
      const halfPrice = item.variations.half;
      const fullPrice = item.variations.full;
      return `Half: ₹${halfPrice} / Full: ₹${fullPrice}`;
    }
    return `₹${item.price}`;
  };

  // Function to get category item count
  const getCategoryItemCount = (categoryKey: string) => {
    if (categoryKey === "all") return processedItems.length;
    return processedItems.filter(item => item.category === categoryKey).length;
  };

  // Function to get filtered item count
  const getFilteredItemCount = () => {
    return filteredItems.length;
  };

  // Update cart item quantity
  const updateCartItemQuantity = (itemId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeFromCart(itemId);
    } else {
      setCart(cart.map(cartItem =>
        cartItem.id === itemId
          ? { ...cartItem, quantity: newQuantity }
          : cartItem
      ));
    }
    
    // SAFETY CHECK: If cart becomes empty after quantity update,
    // reset the bill printed state since this indicates a fresh start
    if (cart.length === 1 && newQuantity <= 0) {
      setHasPrintedBill(false);
      // REMOVED: Don't clear the flag here - it might be from a previous session
      // The flag should only be cleared when the table is actually completed/cancelled
    }
  };

  // New function to save order without printing
  const handleSaveOrder = async () => {
    if (cart.length === 0) {
      toast({
        title: "Cart is empty",
        description: "Add items first.",
        variant: "destructive",
      });
      return;
    }

    try {
      // Check if there's an existing KOT for this table
      const existingKOT = kotStorage.getActiveKOTForTable(tableId);
      
      if (!existingKOT) {
        // Create new KOT without printing
        console.log('💾 Creating new KOT (saved only) for table:', tableId);
        
        // Convert cart items to KOT items
        const kotItems: KOTItem[] = cart.map((item: any) => ({
          id: parseInt(item.id) || Date.now() + Math.random(),
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          veg: item.isVeg || item.veg || false,
          spicy: item.spicy || 0,
          image: item.image || "/img/app.png",
          variation: item.variation,
          addedAt: new Date().toISOString()
        }));

        // Create new KOT (saved to storage only)
        const result = kotStorage.createKOT(tableId, kotItems, '', orderType);
        
        toast({
          title: "Order saved",
          description: "Print KOT when ready.",
        });
        
        // Update existing KOT state for UI
        setExistingKOT(result);
        
        // Clear cart after successful order saving
        setCart([]);
        setInitialCartState([]);
        setIsModifyingExistingKOT(false);
        
        // Note: Inventory deduction is only done when printing bills, not when saving orders
        
      } else {
        // Update existing KOT without printing
        console.log('💾 Updating existing KOT (saved only):', existingKOT.kotNumber);
        
        // Get all changes (new, modified, and removed items)
        const changedItems = getNewOrModifiedItems();
        
        if (changedItems.length === 0) {
          toast({
            title: "No changes",
            description: "Cart unchanged.",
            variant: "destructive"
          });
          return;
        }
        
        // Separate new/modified items from removed items
        const newOrModifiedItems = changedItems.filter(item => item.quantity > 0);
        const removedItems = changedItems.filter(item => item.quantity === 0);
        
        // Convert current cart items to KOT items (replace entire KOT with current cart)
        const kotItems: KOTItem[] = cart.map((item: any) => ({
          id: parseInt(item.id) || Date.now() + Math.random(),
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          veg: item.isVeg || item.veg || false,
          spicy: item.spicy || 0,
          image: item.image || "/img/app.png",
          variation: item.variation,
          addedAt: new Date().toISOString()
        }));

        // Replace entire KOT with current cart items
        const updatedKOT = kotStorage.replaceKOTItems(existingKOT.kotNumber, kotItems);
        
        if (!updatedKOT) {
          throw new Error("Failed to update order");
        }
        
        // Show concise success message
        toast({
          title: "Order updated",
          description: "Changes saved.",
        });
        
        // Update existing KOT state for UI
        setExistingKOT(updatedKOT);
        
        // Update initial cart state to current cart for future comparisons
        setInitialCartState([...cart]);
        setIsModifyingExistingKOT(false);
        
        // Note: Inventory deduction is only done when printing bills, not when saving orders
      }
    } catch (error) {
      console.error('Failed to save order:', error);
      toast({
        title: "Save failed",
        description: "Try again.",
        variant: "destructive"
      });
    }
  };

  // Keyboard navigation handlers


  const handlePrintKOT = async () => {
    if (cart.length === 0) {
      toast({
        title: "Cart is empty",
        description: "Add items first.",
        variant: "destructive",
      });
      return;
    }

    setIsPrintingKOT(true);
    try {
      // Determine items to validate for this KOT session
      const itemsForValidation = existingKOT
        ? getNewOrModifiedItems().filter((i) => i.quantity > 0)
        : cart.filter((i) => i.quantity > 0);

    // Map to OrderItem for recipe-based stock validation
    const orderItems: OrderItem[] = itemsForValidation.map((item: any) => ({
      id: parseInt(item.id) || Number(item.id) || Date.now(),
      name: item.name,
      quantity: item.quantity,
      price: item.price,
      category: item.category,
      variation: item.variation,
    }));

    // Validate stock only for items that have recipes
    const stockCheck = validateOrderStock(orderItems);
    if (!stockCheck.canFulfill) {
      const first = stockCheck.missingItems[0];
      const description = stockCheck.missingItems.length === 1
        ? `Insufficient stock: ${first.ingredientName} requires ${first.required} ${first.unit}, available ${first.available} ${first.unit}.`
        : `Insufficient stock for ${stockCheck.missingItems.length} ingredient(s) used in recipes.`;

      toast({
        title: "Low stock",
        description: "Update inventory before printing.",
        variant: "destructive",
      });
      return; // Block KOT printing
    }

    // Proceed with usual KOT flow
    if (existingKOT) {
      await addToExistingKOT();
    } else {
      await createNewKOT();
    }
  } finally {
    setIsPrintingKOT(false);
  }
};

  const createNewKOT = async () => {
    try {
      // Convert cart items to KOT items
      const kotItems: KOTItem[] = cart.map((item: any) => {
        console.log('🔍 DEBUG: Mapping cart item to KOT item:', {
          id: item.id,
          name: item.name,
          variation: item.variation,
          quantity: item.quantity
        });
        
        return {
          id: parseInt(item.id) || Date.now() + Math.random(), // Convert string id to number
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          veg: item.isVeg || item.veg || false, // Handle both isVeg and veg properties
          spicy: item.spicy || 0,
          image: item.image || "/img/app.png",
          variation: item.variation, // Include variation information
          addedAt: new Date().toISOString()
        };
      });

      // Create KOT
      const result = kotStorage.createKOT(tableId, kotItems, "", orderType);

      if (result) {
        // Clear any previous inventory processing flags for this table
        const processedKey = `inventory_processed_${result.kotNumber}`;
        localStorage.removeItem(processedKey);
        console.log('🧹 DEBUG: Cleared inventory processing flag for new KOT:', result.kotNumber);
        // Print the KOT using thermal printer
        const success = await PrintService.printKOT(result, { orderType });

        if (success) {
          // Enable Settle Bill button after KOT printing
          setHasPrintedKOTOrBill(true);
          // Set KOT printed flag for persistence
          setTableKOTPrintedFlag(tableId);
          toast({
            title: "KOT printed",
            description: "Sent to kitchen.",
          });
          
          // Navigate to Table Management after KOT is printed
          setTimeout(() => {
            navigate("/admin/tables");
          }, 1500);
        } else {
          toast({
            title: "KOT created",
            description: "Printer error. Try again.",
            variant: "destructive"
          });
        }

        // Keep cart items after KOT creation - don't clear
        // User can continue adding items to the same order

        // Navigation happens after successful print
      } else {
        throw new Error("Failed to create KOT");
      }
    } catch (error) {
      console.error("Error creating KOT:", error);
      toast({
        title: "Error",
        description: "Failed to create KOT. Please try again.",
        variant: "destructive",
      });
    }
  };

  // Add new items to existing KOT and print ONLY the new items (not the entire order)
  // SMART TRACKING: System tracks what's newly added in current session vs existing KOT
  // KOT prints only new items, final bill shows complete order
  const addToExistingKOT = async () => {
    try {
      // Convert cart items to KOT items
      const kotItems: KOTItem[] = cart.map((item: any) => ({
        id: parseInt(item.id) || Date.now() + Math.random(),
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        veg: item.isVeg || item.veg || false,
        spicy: item.spicy || 0,
        image: item.image || "/img/app.png",
        addedAt: new Date().toISOString()
      }));

      // REPLACE the entire existing KOT with current cart items (not add to existing)
      const updatedKOT = kotStorage.replaceKOTItems(existingKOT.kotNumber, kotItems);

      if (updatedKOT) {
        // Get only the newly added or modified items for KOT printing
        const newOrModifiedItems = getNewOrModifiedItems();
        
        // Create a temporary KOT with ONLY the new/modified items for printing
        // NEW BEHAVIOR: Each KOT session replaces previous items completely
        const tempKOTForPrinting: KOT = {
          kotNumber: `${existingKOT.kotNumber}_ADD_${Date.now()}`, // Unique identifier for this addition
          tableId: existingKOT.tableId,
          items: newOrModifiedItems.map(item => ({
            id: parseInt(item.id) || Date.now() + Math.random(),
            name: item.name,
            price: item.price,
            quantity: item.quantity,
            veg: item.isVeg || false,
            spicy: item.spicy || 0,
            image: item.image || "/img/app.png",
            addedAt: new Date().toISOString()
          })), // Convert CartItem to KOTItem format
          specialInstructions: "",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          totalAmount: newOrModifiedItems.reduce((sum, item) => sum + (item.price * item.quantity), 0), // Only new/modified items total
          status: 'active' as const,
          versions: [],
          orderType: existingKOT.orderType,
          isAddition: true, // Flag to indicate this is an addition
          originalKOTNumber: existingKOT.kotNumber // Reference to original KOT
        };

        // Debug logging to verify the smart tracking
        console.log('🔍 DEBUG: Original KOT items:', existingKOT.items.map(i => i.name));
        console.log('🔍 DEBUG: Initial cart state:', initialCartState.map(i => i.name));
        console.log('🔍 DEBUG: Current cart items:', cart.map(i => i.name));
        console.log('🔍 DEBUG: New/Modified items for KOT:', newOrModifiedItems.map(i => i.name));
        console.log('🔍 DEBUG: Temp KOT for printing items:', tempKOTForPrinting.items.map(i => i.name));
        console.log('🔍 DEBUG: Temp KOT total items:', tempKOTForPrinting.items.length);

        // Print ONLY the new items (not the entire updated KOT)
        const success = await PrintService.printKOT(tempKOTForPrinting, { orderType: existingKOT.orderType });

        if (success) {
          // Enable Settle Bill button after KOT printing
          setHasPrintedKOTOrBill(true);
          // Set KOT printed flag for persistence
          setTableKOTPrintedFlag(tableId);
          toast({
            title: "KOT printed",
            description: "Added items sent.",
          });
          
          // Navigate to Table Management after KOT is printed
          setTimeout(() => {
            navigate("/admin/tables");
          }, 1500);
        } else {
          toast({
            title: "Items added",
            description: "Printer error. Try again.",
            variant: "destructive"
          });
        }

        // Reset cart and tracking state after adding items to existing KOT
        // IMPORTANT: Don't reload existing KOT into cart to prevent duplicate items
        setCart([]); // Clear cart for next session
        setInitialCartState([]); // Reset initial state tracking
        
        // Set modification flag to prevent auto-loading existing KOT items into cart
        // This ensures the cart doesn't get repopulated with existing items
        setIsModifyingExistingKOT(true);
        setHasLoadedExistingKOT(false); // Reset flag to allow fresh loading next time

        // Refresh existing KOT data (but don't auto-load into cart due to modification flag)
        // The modification flag prevents the useEffect from automatically loading the cart
        refreshExistingKOT();

        // Navigation happens after successful print
      } else {
        throw new Error("Failed to add items to existing KOT");
      }
    } catch (error) {
      console.error("Error adding items to existing KOT:", error);
      toast({
        title: "Error",
        description: "Failed to add items to existing KOT. Please try again.",
        variant: "destructive",
      });
    }
  };

  // createNewBill function removed - no longer needed (simplified flow)

  // Keyboard navigation handlers
  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    // Don't handle ANY shortcuts if user is typing in input fields
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) {
      return;
    }

    // Handle Settle Bill dialog shortcuts first
    if (showSettleBillDialog) {
      // Ctrl + C to open customer selection dialog
      if (event.ctrlKey && event.key === 'c') {
        event.preventDefault();
        setShowSettleBillDialog(false);
        setShowCustomerDialog(true);
        return;
      }

      // Number keys for payment method selection (only when not typing in inputs)
      if (event.key >= '1' && event.key <= '4') {
        event.preventDefault();
        const paymentMethods = ['cash', 'card', 'upi', 'online'];
        const selectedIndex = parseInt(event.key) - 1;
        if (selectedIndex < paymentMethods.length) {
          setSelectedPaymentMethod(paymentMethods[selectedIndex] as 'cash' | 'card' | 'upi' | 'online');
        }
        return;
      }

      // Arrow keys for action selection
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        setSettleBillOption(prev => prev === 'print' ? 'leave' : 'print');
        return;
      }

      // Enter to confirm action
      if (event.key === 'Enter') {
        event.preventDefault();
        handleSettleBillPayment(selectedCustomer, selectedPaymentMethod);
        return;
      }

      // Escape to cancel
      if (event.key === 'Escape') {
        event.preventDefault();
        setShowSettleBillDialog(false);
        return;
      }

      // Don't handle other shortcuts in Settle Bill dialog
      return;
    }

    // Don't handle ANY shortcuts if any other dialog is open or user is typing in search
    if (isSearchFocused || isFilterOpen || showDiscountDialog || showCustomerDialog || showVariationDialog || showTransferDialog) {
      return;
    }

    // Ctrl + S to focus search
    if (event.ctrlKey && event.key === 's') {
      event.preventDefault();
      searchInputRef.current?.focus();
      setIsSearchFocused(true);
      return;
    }

    // Ctrl + K to print KOT and go to table management
    if (event.ctrlKey && event.key === 'k') {
      event.preventDefault();
      if (cart.length > 0) {
        handlePrintKOT();
      }
      return;
    }

    // Ctrl + S to save order (when not in search mode)
    if (event.ctrlKey && event.key === 's' && !isSearchFocused) {
      event.preventDefault();
      if (cart.length > 0) {
        handleSaveOrder();
      }
      return;
    }

    // Ctrl + G to toggle GST
    if (event.ctrlKey && event.key === 'g') {
      event.preventDefault();
      handleGSTToggle(!includeGST);
      return;
    }

    // Ctrl + D to apply discount
    if (event.ctrlKey && event.key === 'd') {
      event.preventDefault();
      if (discount > 0) {
        handleRemoveDiscount();
      } else {
        setShowDiscountDialog(true);
      }
      return;
    }

    // Ctrl + R to remove discount
    if (event.ctrlKey && event.key === 'r') {
      event.preventDefault();
      if (discount > 0) {
        handleRemoveDiscount();
      }
      return;
    }

    // Ctrl + P to print bill
    if (event.ctrlKey && event.key === 'p') {
      event.preventDefault();
      if (cart.length > 0) {
        handlePrintBill();
      }
      return;
    }


    // Ctrl + T to transfer table
    if (event.ctrlKey && event.key === 't') {
      event.preventDefault();
      if (existingKOT || cart.length > 0) {
        handleTransferTable();
      }
      return;
    }

    // Ctrl + X to request cancel
    if (event.ctrlKey && event.key === 'x') {
      event.preventDefault();
      handleRequestCancel();
      return;
    }

    // Ctrl + B to settle bill
    if (event.ctrlKey && event.key === 'b') {
      event.preventDefault();
      // CRITICAL FIX: Only allow settling if a bill was actually printed
      if (!hasPrintedBill) {
        toast({
          title: "Bill Not Printed",
          description: "You can only settle a bill after printing it. Please print the bill first.",
          variant: "destructive",
        });
        return;
      }
      if (existingKOT || cart.length > 0) {
        handleSettleBill();
      }
      return;
    }

    // Handle settle bill dialog keyboard navigation
    if (showSettleBillDialog) {
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        handleSettleBillOptionChange('up');
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        handleSettleBillOptionChange('down');
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        handleSettleBillPayment(selectedCustomer, selectedPaymentMethod);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setShowSettleBillDialog(false);
        return;
      }
      return; // Don't handle other keys when dialog is open
    }

    // Arrow key navigation for menu items (without Ctrl)
    if (!event.ctrlKey && event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectedItemIndex(prev => Math.max(0, prev - 3)); // Move up one row (3 items per row)
      return;
    }

    if (!event.ctrlKey && event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectedItemIndex(prev => Math.min(filteredItems.length - 1, prev + 3)); // Move down one row (3 items per row)
      return;
    }

    if (!event.ctrlKey && event.key === 'ArrowLeft') {
      event.preventDefault();
      setSelectedItemIndex(prev => Math.max(0, prev - 1)); // Move left one item
      return;
    }

    if (!event.ctrlKey && event.key === 'ArrowRight') {
      event.preventDefault();
      setSelectedItemIndex(prev => Math.min(filteredItems.length - 1, prev + 1)); // Move right one item
      return;
    }

    // Enter to add selected item to cart
    if (event.key === 'Enter') {
      event.preventDefault();
      if (filteredItems[selectedItemIndex] && selectedItemIndex >= 0) {
        addToCart(filteredItems[selectedItemIndex]);
      }
      return;
    }

    // Ctrl + Right/Left to increase/decrease quantity of selected item
    if (event.ctrlKey && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      event.preventDefault();
      const selectedItem = filteredItems[selectedItemIndex];
      if (selectedItem) {
        const cartItem = cart.find(item => item.id === selectedItem.id);

        if (event.key === 'ArrowRight') {
          // Increase quantity (add to cart if not present)
          if (cartItem) {
            updateCartItemQuantity(selectedItem.id, cartItem.quantity + 1);
          } else {
            // Add item to cart with quantity 1
            addToCart(selectedItem);
          }
        } else if (event.key === 'ArrowLeft') {
          // Decrease quantity
          if (cartItem) {
            if (cartItem.quantity > 1) {
              updateCartItemQuantity(selectedItem.id, cartItem.quantity - 1);
            } else {
              // Remove item if quantity would be 0
              removeFromCart(selectedItem.id);
            }
          }
          // If item not in cart, do nothing for left arrow
        }
      }
      return;
    }
  }, [isSearchFocused, isFilterOpen, cart, selectedItemIndex, filteredItems, includeGST, discount, handleSaveOrder, handlePrintKOT, handleGSTToggle, handleRemoveDiscount, setShowDiscountDialog, handlePrintBill, handleTransferTable, handleRequestCancel, handleSettleBill, addToCart, updateCartItemQuantity, removeFromCart, showSettleBillDialog, showDiscountDialog, selectedCustomer, selectedPaymentMethod, handleSettleBillOptionChange, handleSettleBillPayment, hasPrintedBill]);



  // Keyboard event listeners
  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown]);

  // Reset selected index when filtered items change
  useEffect(() => {
    setSelectedItemIndex(0);
  }, [filteredItems.length, searchQuery, selectedFilters]);

  // Scroll selected item into view when selectedItemIndex changes
  useEffect(() => {
    scrollSelectedItemIntoView();
  }, [selectedItemIndex]);

  // Clear selected item when any dialog opens to prevent background interactions
  useEffect(() => {
    if (showDiscountDialog || showSettleBillDialog || showCustomerDialog || showVariationDialog || showTransferDialog) {
      // Clear selection when any dialog opens
      setSelectedItemIndex(-1);
    } else {
      // Restore selection when all dialogs are closed
      if (filteredItems.length > 0) {
        setSelectedItemIndex(0);
      }
    }
  }, [showDiscountDialog, showSettleBillDialog, showCustomerDialog, showVariationDialog, showTransferDialog, filteredItems.length]);







  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-gradient-primary text-white p-3 sm:p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="text-white hover:bg-white/20 rounded-full"
              onClick={() => navigate("/admin/tables")}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-xl font-bold">Table {tableId}</h1>
              <p className="text-white/80 text-sm">Take Order</p>
            </div>
          </div>

          {/* Search Bar in Header */}
          <div className="flex-1 max-w-md mx-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-white/60 h-4 w-4" />
              <Input
                ref={searchInputRef}
                placeholder="Press Ctrl+S to search... (e.g., 'cb' for Chicken Biryani)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setIsSearchFocused(true)}
                onBlur={() => setIsSearchFocused(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setIsSearchFocused(false);
                    searchInputRef.current?.blur();
                  }
                  // Allow arrow keys to work for navigation when search is focused
                  if (e.key.startsWith('Arrow') && !e.ctrlKey) {
                    e.preventDefault();
                    setIsSearchFocused(false);
                    searchInputRef.current?.blur();
                    // Let the global handler take over
                    document.dispatchEvent(new KeyboardEvent('keydown', {
                      key: e.key,
                      ctrlKey: e.ctrlKey,
                      shiftKey: e.shiftKey,
                      altKey: e.altKey
                    }));
                  }
                }}
                className="pl-10 bg-white/10 border-white/20 text-white placeholder:text-white/60 focus:bg-white/20"
              />
            </div>
          </div>


          {/* Keyboard Shortcuts Help (hidden on mobile) */}
          <div className="hidden md:block text-xs text-white/80 text-right">
            <div>Ctrl+S: Search/Save • Ctrl+K: Print KOT • Ctrl+G: Toggle GST</div>
            <div>Ctrl+D: Discount • Ctrl+B: Settle Bill • Ctrl+P: Print Bill</div>
            <div>Ctrl+C: Complete • Ctrl+T: Transfer • Ctrl+X: Request Cancel (after bill) • Arrows: Navigate • Enter: Add • Esc: Back</div>
          </div>
        </div>
      </div>

      {/* Main Content - 3 Column Layout */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Left Sidebar - Filters */}
        <div className="w-full md:w-64 bg-gradient-to-b from-white to-gray-50 shadow-xl border-r border-gray-200 overflow-y-auto">
          <div className="p-6">
            {/* Header */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-800 mb-2 flex items-center gap-3">
                <div className="p-2 bg-indigo-100 rounded-lg">
                  <Filter className="h-5 w-5 text-indigo-600" />
                </div>
                Filter Categories
              </h3>
              <p className="text-xs text-gray-500">Refine your menu selection</p>
            </div>

            {/* Enhanced Category Filter */}
            <div className="mb-6">
              <Label htmlFor="category" className="text-sm font-semibold text-gray-700 mb-3 block">
                🍽️ Food Category
              </Label>
              <div className="relative">
                <select
                  id="category"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-300 bg-white shadow-sm transition-all duration-200 hover:border-gray-300 appearance-none"
                  style={{
                    backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                    backgroundPosition: 'right 0.75rem center',
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: '1.5em 1.5em',
                    paddingRight: '2.5rem'
                  }}
                >
                  {availableCategories.map((category) => {
                    // Calculate item count for each category
                    const itemCount = category.key === "all" 
                      ? processedItems.length 
                      : processedItems.filter(item => item.category === category.key).length;
                    
                    return (
                      <option key={category.key} value={category.key}>
                        {category.icon} {category.name} ({itemCount})
                      </option>
                    );
                  })}
                </select>
              </div>
              {/* Category Info */}
              <div className="mt-2 text-xs text-gray-500">
                {(() => {
                  const currentCategory = availableCategories.find(cat => cat.key === selectedCategory);
                  const itemCount = selectedCategory === "all" 
                    ? processedItems.length 
                    : processedItems.filter(item => item.category === selectedCategory).length;
                  return `${currentCategory?.icon} ${currentCategory?.name}: ${itemCount} items available`;
                })()}
              </div>
            </div>

            {/* Professional Filter Section removed for compact mobile UI */}


          </div>
        </div>

        {/* Center - Menu Items */}
        <div
          ref={menuContainerRef}
          className="flex-1 overflow-y-auto bg-gray-50 p-4"
          style={{
            scrollBehavior: 'smooth',
            maxHeight: 'calc(100vh - 120px)' // Account for header height
          }}
        >
          {/* Enhanced Items Count Header */}
          <div className="mb-4 p-4 bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-100 rounded-lg">
                  <FileText className="h-5 w-5 text-indigo-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-gray-800">Menu Items</h3>
                  <div className="flex items-center gap-4 text-sm text-gray-600">
                    <span>📊 {filteredItems.length} of {processedItems.length} items available</span>
                    {selectedCategory !== "all" && (
                      <span className="text-indigo-600 font-medium">
                        {(() => {
                          const currentCategory = availableCategories.find(cat => cat.key === selectedCategory);
                          return `${currentCategory?.icon} ${currentCategory?.name}`;
                        })()}
                      </span>
                    )}
                    {searchQuery && (
                      <span className="text-blue-600 font-medium">
                        🔍 Search: "{searchQuery}"
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-indigo-600">{filteredItems.length}</div>
                <div className="text-xs text-gray-500">items shown</div>
                {filteredItems.length === 0 && (
                  <div className="text-xs text-red-500 mt-1">No items found</div>
                )}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
            {filteredItems.map((item, index) => (
              <Card
                key={item.id}
                ref={index === selectedItemIndex ? selectedItemRef : null}
                className={`shadow-lg border-2 bg-white overflow-hidden transition-all duration-200 hover:shadow-xl cursor-pointer ${
                  item.isDisabled
                    ? 'border-red-300 bg-red-50 opacity-60'
                    : index === selectedItemIndex
                    ? 'border-indigo-500 ring-2 ring-indigo-200 bg-indigo-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
                onClick={() => {
                  setSelectedItemIndex(index);
                  if (!item.isDisabled) {
                    addToCart(item);
                  }
                }}
              >
                <CardContent className="p-2">
                  <div className="relative">
                    {/* Selected indicator removed for compact layout */}

                    {/* Disabled indicator */}
                    {item.isDisabled && (
                      <div className="absolute inset-0 bg-red-500/20 flex items-center justify-center">
                        <div className="bg-red-600 text-white px-3 py-1 rounded-lg text-sm font-semibold">
                          UNAVAILABLE
                        </div>
                      </div>
                    )}

                    {/* Veg/Non-veg indicator */}
                    <div className="absolute top-2 left-2">
                      {item.isNonVeg || item.isEgg ? (
                        <div className="w-5 h-5 border-2 border-red-500 bg-white flex items-center justify-center rounded">
                          <div className="w-2.5 h-2.5 bg-red-500 rounded-full"></div>
                        </div>
                      ) : item.isVeg ? (
                        <div className="w-5 h-5 border-2 border-green-500 bg-white flex items-center justify-center rounded">
                          <div className="w-2.5 h-2.5 bg-green-500 rounded-full"></div>
                        </div>
                      ) : (
                        <div className="w-5 h-5 border-2 border-gray-400 bg-white flex items-center justify-center rounded">
                          <div className="w-2.5 h-2.5 bg-gray-400 rounded-full"></div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-4 pt-8">
                    <div className="mb-2">
                      <h3 className="font-semibold text-gray-900 text-base mb-1 line-clamp-2">
                        {item.name}
                      </h3>

                      <div className="flex items-center gap-2 mb-2">
                        {item.isPopular && (
                          <Badge variant="secondary" className="bg-indigo-100 text-indigo-700 text-xs px-2 py-1">
                            🔥 Popular
                          </Badge>
                        )}
                        {item.isBestseller && (
                          <Badge variant="secondary" className="bg-green-100 text-green-700 text-xs px-2 py-1">
                            ⭐ Bestseller
                          </Badge>
                        )}
                      </div>

                      {/* Ratings/time removed for compact layout */}

                      <div className="text-sm font-semibold text-indigo-600 mb-2">
                        {getPriceDisplay(item)}
                      </div>

                      {/* Disabled reason */}
                      {item.isDisabled && item.disabledReason && (
                        <div className="mb-3 p-2 bg-red-100 border border-red-300 rounded-lg">
                          <div className="text-xs text-red-700 font-medium mb-1">
                            Reason: {item.disabledReason}
                          </div>
                          {item.disabledDetails?.customReason && (
                            <div className="text-xs text-red-600">
                              {item.disabledDetails.customReason}
                            </div>
                          )}
                          {/* Countdown timer */}
                          {item.countdown && (
                            <div className="mt-2 p-2 bg-indigo-100 border border-indigo-300 rounded">
                              <div className="text-xs text-indigo-700 font-medium mb-1">
                                ⏰ Auto-enables in:
                              </div>
                              <div className="text-xs text-indigo-600 font-mono">
                                {item.countdown.formatted}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Add to Cart Section */}
                    <div className="flex items-center justify-between">
                      {item.isDisabled ? (
                        <Button
                          variant="default"
                          size="sm"
                          disabled
                          className="w-full bg-red-500 text-white font-medium cursor-not-allowed"
                        >
                          <X className="h-4 w-4 mr-1" />
                          Unavailable
                        </Button>
                      ) : getItemQuantity(item.id) === 0 ? (
                        <Button
                          variant="default"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            addToCart(item);
                          }}
                          className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Add to Cart
                        </Button>
                      ) : (
                        <div className="flex items-center justify-between w-full">
                          <div className="flex items-center gap-2 bg-indigo-600 text-white rounded-lg px-3 py-2">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateCartItemQuantity(item.id, getItemQuantity(item.id) - 1);
                              }}
                              className="h-5 w-5 text-white hover:bg-white/20 rounded"
                            >
                              <Minus className="h-3 w-3" />
                            </Button>
                            <span className="text-xs font-bold min-w-[20px] text-center">
                              {getItemQuantity(item.id)}
                            </span>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation();
                                addToCart(item);
                              }}
                              className="h-5 w-5 text-white hover:bg-white/20 rounded"
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                          </div>

                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {filteredItems.length === 0 && (
            <div className="text-center py-12">
              <div className="text-4xl mb-4">🔍</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">No items found</h3>
              <p className="text-gray-600">Try searching with different keywords or adjust filters</p>
            </div>
          )}
        </div>

        {/* Right Sidebar - Cart */}
        <div className="w-full md:w-96 bg-white shadow-lg border-l border-gray-200 flex flex-col">
          {/* Order Type Buttons */}
          <div className="p-4 border-b border-gray-200 bg-gray-50 flex-shrink-0">
            {/* Collapse toggle above order type (Dine In / Take Away / Delivery) */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setIsCartCollapsed(!isCartCollapsed)}
                className="w-8 h-4 -mt-3 mb-2 bg-gray-700 text-white rounded-t-md rounded-b-none flex items-center justify-center shadow"
                title={isCartCollapsed ? "Show cart" : "Hide cart"}
              >
                {isCartCollapsed ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronUp className="h-3 w-3" />
                )}
              </button>
            </div>
            <div className="flex gap-2 mb-3">
              <Button
                variant={orderType === 'dine-in' ? 'default' : 'outline'}
                size="sm"
                className={`flex-1 text-xs font-semibold ${
                  orderType === 'dine-in' 
                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white' 
                    : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
                onClick={() => setOrderType('dine-in')}
              >
                Dine In
              </Button>
              <Button
                variant={orderType === 'takeaway' ? 'default' : 'outline'}
                size="sm"
                className={`flex-1 text-xs font-semibold ${
                  orderType === 'takeaway' 
                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white' 
                    : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
                onClick={() => setOrderType('takeaway')}
              >
                Take Away
              </Button>
              <Button
                variant={orderType === 'delivery' ? 'default' : 'outline'}
                size="sm"
                className={`flex-1 text-xs font-semibold ${
                  orderType === 'delivery' 
                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white' 
                    : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
                onClick={() => setOrderType('delivery')}
              >
                Delivery
              </Button>
            </div>
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              <ShoppingCart className="h-4 w-4" />
              Cart ({getTotalItems()} items)
            </h3>
          </div>

          {/* Collapsible Cart Content */}
          {isCartCollapsed ? null : (<>
          {/* Cart Items Area - Scrollable - Compact */}
          <div className="flex-1 bg-white min-h-0 max-h-[40vh] md:max-h-64 overflow-y-auto">
            {cart.length === 0 ? (
              <div className="p-2 text-center py-2">
                <ShoppingCart className="h-6 w-6 text-gray-300 mx-auto mb-1" />
                <p className="text-gray-500 text-xs">Your cart is empty</p>
                <p className="text-gray-400 text-xs">Add items to get started</p>
              </div>
            ) : (
              <div className="p-1 space-y-0.5 pb-2">
                {cart.map((item) => (
                  <div key={item.id} className="bg-gray-50 rounded-md p-1 border relative">
                    {/* Remove Item Cross Icon */}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeFromCart(item.id)}
                      className="absolute top-0 right-0 h-3 w-3 p-0 hover:bg-red-100 hover:text-red-600 text-gray-400"
                    >
                      <X className="h-2 w-2" />
                    </Button>
                    <div className="flex items-center justify-between pr-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1 mb-0.5">
                          <h4 className="font-medium text-gray-900 text-xs line-clamp-1">
                            {item.name}
                          </h4>
                          {/* Veg/Non-veg indicator for cart */}
                          {item.isNonVeg || item.isEgg ? (
                            <div className="w-3 h-3 border border-red-500 bg-red-500 rounded-full flex-shrink-0"></div>
                          ) : item.isVeg ? (
                            <div className="w-3 h-3 border border-green-500 bg-green-500 rounded-full flex-shrink-0"></div>
                          ) : (
                            <div className="w-3 h-3 border border-gray-400 bg-gray-400 rounded-full flex-shrink-0"></div>
                          )}
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-indigo-600 font-semibold text-xs">₹{item.price}</span>
                          <div className="flex items-center gap-1 bg-indigo-100 rounded-lg px-1 py-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => updateCartItemQuantity(item.id, item.quantity - 1)}
                              className="h-5 w-5 text-indigo-600 hover:bg-indigo-200 hover:text-indigo-700 rounded-full transition-all duration-200"
                            >
                              <Minus className="h-3 w-3" />
                            </Button>
                            <span className="font-bold text-xs min-w-[16px] text-center text-indigo-700 bg-white rounded-full px-1 py-0.5">
                              {item.quantity}
                            </span>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => addToCart(item)}
                              className="h-5 w-5 text-indigo-600 hover:bg-indigo-200 hover:text-indigo-700 rounded-full transition-all duration-200"
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                        <div className="text-xs text-gray-500">
                          Subtotal: ₹{item.price * item.quantity}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Fixed Bottom Section - Always Visible at bottom of screen */}
          <div className="border-t border-gray-200 bg-white flex-shrink-0">
            <div className="p-4 space-y-4">
              {/* Updated Total Amount Display - Above DISCOUNT Button - Ultra Compact */}
              <div className="border-b border-gray-200 pb-1">
                <div className="space-y-0.5">
                  {/* Basic Totals - Ultra Compact */}
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-gray-600">Total Items:</span>
                    <span className="text-gray-700 font-medium">{getTotalItems()}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-gray-600">Subtotal:</span>
                    <span className="text-gray-700 font-medium">₹{getTotalAmount().toFixed(2)}</span>
                  </div>
                  
                  {/* Discount Display (if applied) - Ultra Compact */}
                  {discount > 0 && (
                    <div className="flex justify-between items-center text-xs text-red-600">
                      <span className="flex items-center gap-1">
                        <Percent className="h-3 w-3" />
                        Discount:
                      </span>
                      <span className="font-semibold">-₹{getDiscountAmount().toFixed(2)}</span>
                    </div>
                  )}
                  
                  {/* GST Display (if enabled) - Ultra Compact */}
                  {includeGST && gstSettings.enabled && (
                    <div className="flex justify-between items-center text-xs text-blue-600">
                      <span>GST ({gstSettings.totalGSTRate}%):</span>
                      <span className="font-semibold">₹{((getTotalAmountWithDiscount() * gstSettings.totalGSTRate / 100).toFixed(2))}</span>
                    </div>
                  )}
                  
                  {/* Debug GST Settings removed for production UI */}
                  
                  {/* Final Total - Ultra Compact */}
                  <div className="flex justify-between items-center text-sm font-bold border-t pt-0.5">
                    <span>Final Total:</span>
                    <span className="text-blue-600">₹{getTotalAmountWithGST().toFixed(2)}</span>
                  </div>
                  
                  {/* GST Toggle - Ultra Compact */}
                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-xs text-gray-500">GST:</span>
                    <div className="flex items-center space-x-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleGSTToggle(!includeGST)}
                        className={`h-4 w-8 rounded-full transition-colors ${
                          includeGST && gstSettings.enabled
                            ? 'bg-blue-500 hover:bg-blue-600'
                            : 'bg-gray-300 hover:bg-gray-400'
                        }`}
                      >
                        <div className={`h-2 w-2 rounded-full bg-white transition-transform ${
                          includeGST && gstSettings.enabled ? 'translate-x-4' : 'translate-x-0'
                        }`} />
                      </Button>
                      <span className="text-xs text-gray-600">
                        {includeGST && gstSettings.enabled ? 'ON' : 'OFF'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons - Ultra Compact */}
              <div className="space-y-1">
                {/* Row 1: DISCOUNT and REQUEST TO CANCEL */}
                <div className="flex gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className={`flex-1 text-xs font-semibold h-8 ${
                      discount > 0 
                        ? 'border-red-300 text-red-700 hover:bg-red-50' 
                        : 'border-indigo-300 text-indigo-700 hover:bg-indigo-50'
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
                    {discount > 0 ? 'REMOVE DISCOUNT' : 'DISCOUNT'}
                  </Button>
                  <div className="flex-1 relative">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full text-xs font-semibold h-8 border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      onClick={handleRequestCancel}
                      disabled={!hasPrintedBill || (cart.length === 0 && !existingKOT)}
                      title={!hasPrintedBill ? "Bill must be printed before requesting cancellation" : "Request cancellation of this order (bill must be printed first)"}
                    >
                      <X className="h-3 w-3 mr-1" />
                      REQUEST TO CANCEL
                    </Button>

                    {/* Debug state output removed for cleaner UI */}
                  </div>
                </div>

                {/* Row 2: PRINT BILL */}
                <div className="flex gap-1">
                  <Button
                    variant="default"
                    size="sm"
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold h-8"
                    onClick={() => handlePrintBill()}
                    disabled={isPrintingBill}
                  >
                    {isPrintingBill ? (
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                    ) : (
                      <FileText className="h-3 w-3 mr-1" />
                    )}
                    PRINT BILL
                  </Button>
                </div>

                              {/* Row 3: Save Order, Print KOT and Settle Bill */}
              <div className="flex gap-1">
                <Button
                  variant="default"
                  size="sm"
                  onClick={handleSaveOrder}
                  className="flex-1 bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 text-white font-semibold text-xs h-8"
                >
                  <CheckCircle className="h-3 w-3 mr-1" />
                  Save Order
                </Button>
                <Button
                  variant="default"
                  size="sm"
                  onClick={handlePrintKOT}
                  className="flex-1 bg-gradient-primary text-white font-semibold text-xs h-8"
                  disabled={isPrintingKOT}
                >
                  {isPrintingKOT ? (
                    <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                  ) : (
                    <FileText className="h-3 w-3 mr-1" />
                  )}
                  Print KOT
                </Button>
                <div className="flex-1 relative">
                  <Button
                    variant="default"
                    size="sm"
                    onClick={handleSettleBill}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold h-8"
                    disabled={!hasPrintedBill && !hasPrintedKOTOrBill} // Enable if bill printed in current session OR if bill was previously printed for this table
                    title={!hasPrintedBill && !hasPrintedKOTOrBill ? "Print bill first before settling" : "Settle the printed bill"}
                  >
                    <DollarSign className="h-4 w-4 mr-1" />
                    Settle Bill
                  </Button>

                  {/* Debug state output removed for cleaner UI */}
                </div>
              </div>


              </div>


            </div>
          </div>
          </>) }
        </div>
      </div>



      {/* KOT Options Dialog - REMOVED (simplified flow) */}



      {/* Enhanced Variation Selection Dialog */}
      <VariationSelectionDialog
        isOpen={showVariationDialog}
        onClose={() => setShowVariationDialog(false)}
        onSelect={handleVariationSelection}
        item={selectedItemForVariation}
      />

      {/* Discount Dialog */}
      <DiscountDialog
        isOpen={showDiscountDialog}
        onClose={() => setShowDiscountDialog(false)}
        onApplyDiscount={handleApplyDiscount}
        currentDiscount={discount}
        currentDiscountType={discountType}
        subtotal={getTotalAmount()}
      />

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
        totalAmount={existingKOT?.totalAmount || 0}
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
          
          <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3">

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
              <div className="text-xs text-gray-500 text-center mt-1">
                Press <kbd className="px-1 py-0.5 bg-gray-100 rounded text-xs">Ctrl + C</kbd> to select customer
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
              <div className="mt-2 space-y-1.5">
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
                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white' 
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
            {/* Settle Bill Options (inside scrollable body) */}
            <div className="space-y-2 pt-3">
              <Label className="text-sm font-medium">Choose Action:</Label>
              <div className="space-y-1.5">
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
              >
                {settleBillOption === 'print' ? 'Print Bill & Complete' : 'Complete Without Printing'}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>



      {/* Table Transfer Dialog */}
      <Dialog open={showTransferDialog} onOpenChange={setShowTransferDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowRightLeft className="h-5 w-5 text-purple-500" />
              Transfer Table Order
            </DialogTitle>
            <DialogDescription>
              Move the current order from Table {tableId} to another available table.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* Current Order Summary */}
            <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                <span className="text-sm font-semibold text-blue-900">Current Order</span>
                {existingKOT && (
                  <Badge variant="secondary" className="bg-blue-200 text-blue-800 text-xs">
                    KOT #{existingKOT.kotNumber}
                  </Badge>
                )}
              </div>
              <div className="text-xs text-blue-700">
                📋 {cart.length} items • 💰 ₹{getTotalAmount().toFixed(2)}
              </div>
              <div className="text-xs text-blue-600 font-medium mt-1">
                Order Type: {orderType.toUpperCase()}
              </div>
            </div>

            {/* Destination Table Selection */}
            <div>
              <Label htmlFor="destination-table" className="text-sm font-semibold text-gray-700 mb-2 block">
                🎯 Select Destination Table
              </Label>
              <div className="relative">
                <select
                  id="destination-table"
                  value={destinationTable}
                  onChange={(e) => setDestinationTable(e.target.value)}
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-300 bg-white shadow-sm transition-all duration-200 hover:border-gray-300 appearance-none"
                  style={{
                    backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                    backgroundPosition: 'right 0.75rem center',
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: '1.5em 1.5em',
                    paddingRight: '2.5rem'
                  }}
                >
                  <option value="">Choose a table...</option>
                  {availableTables.map((table) => (
                    <option key={table.id} value={table.id}>
                      🍽️ Table {table.id} ({table.seats} seats)
                    </option>
                  ))}
                </select>
              </div>
              {availableTables.length === 0 && (
                <div className="mt-2 text-xs text-red-500">
                  ⚠️ No available tables found. All other tables are currently occupied.
                </div>
              )}
            </div>

            {/* Transfer Warning */}
            <div className="bg-yellow-50 p-3 rounded-lg border border-yellow-200">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2 h-2 bg-yellow-500 rounded-full"></div>
                <span className="text-sm font-semibold text-yellow-900">Important Notes</span>
              </div>
              <div className="text-xs text-yellow-700 space-y-1">
                <div>• Current table will be marked as free</div>
                <div>• Order will be moved to the new table</div>
                <div>• KOT number will remain the same</div>
                <div>• Kitchen will be notified of the table change</div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowTransferDialog(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={confirmTransfer}
              disabled={!destinationTable || availableTables.length === 0}
              className="bg-purple-600 hover:bg-purple-700 text-white"
            >
              <ArrowRightLeft className="h-4 w-4 mr-2" />
              Transfer to Table {destinationTable}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Request Cancel Dialog */}
      <Dialog open={showRequestCancelDialog} onOpenChange={setShowRequestCancelDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <X className="h-5 w-5 text-red-500" />
              Request Cancellation
            </DialogTitle>
            <DialogDescription>
              Please provide a reason for cancellation. This will record your request and open the Settle Bill dialog.
              <br /><br />
              <span className="text-sm text-blue-600 font-medium">ℹ️ Note: This option is only available after printing a bill.</span>
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="cancel-reason" className="text-sm font-semibold text-gray-700">
                Cancellation Reason *
              </Label>
              <Textarea
                id="cancel-reason"
                placeholder="Enter your reason for cancellation..."
                value={cancelRequestReason}
                onChange={(e) => setCancelRequestReason(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    e.stopPropagation(); // Prevent event from bubbling up to global keyboard handler
                    if (cancelRequestReason.trim()) {
                      // Record cancellation reason first
                      const cancellationRequest = {
                        id: `cancel_req_${Date.now()}`,
                        tableId: tableId,
                        kotNumber: existingKOT?.kotNumber || `NO_KOT_${Date.now()}`,
                        customerName: existingKOT?.customerName || '',
                        customerPhone: existingKOT?.customerPhone || '',
                        originalItems: existingKOT?.items || cart.map(item => ({
                          name: item.name,
                          quantity: item.quantity,
                          price: item.price,
                          total: item.price * item.quantity
                        })),
                        originalAmount: existingKOT?.totalAmount || getTotalAmount(),
                        requestReason: cancelRequestReason.trim(),
                        requestTime: new Date().toISOString(),
                        status: 'pending',
                        orderType: orderType
                      };

                      // Save cancellation request to localStorage
                      const existingRequests = JSON.parse(localStorage.getItem('cancellationRequests') || '[]');
                      existingRequests.push(cancellationRequest);
                      localStorage.setItem('cancellationRequests', JSON.stringify(existingRequests));

                      // Dispatch event to update dashboard notifications
                      window.dispatchEvent(new CustomEvent('cancellationRequestsChanged'));

                      // Close cancellation dialog
                      setCancelRequestReason('');
                      setShowRequestCancelDialog(false);

                      // Show message about settling bill for cancellation
                      toast({
                        title: "Cancellation Reason Recorded",
                        description: "Settle Bill for Cancellation",
                        variant: "default",
                      });

                      // Automatically open settle bill dialog (default to leave)
                      setSettleBillOption('leave');
                      setShowSettleBillDialog(true);
                    }
                  }
                }}
                className="min-h-[100px]"
                required
              />
              <div className="text-xs text-blue-600 text-center mt-1">
                💡 Press <kbd className="px-1 py-0.5 bg-blue-100 rounded">Enter</kbd> to record reason and open Settle Bill dialog
              </div>
            </div>
            
            {/* Warning Message */}
            <div className="bg-red-50 p-3 rounded-lg border border-red-200">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                <span className="text-sm font-semibold text-red-900">Important</span>
              </div>
              <div className="text-xs text-red-700 space-y-1">
                <div>• Cancellation reason will be recorded for admin review</div>
                <div>• You will be prompted to settle the bill</div>
                <div>• Admin will review your cancellation request</div>
                <div>• Press Enter to proceed or use Confirm button</div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowRequestCancelDialog(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={confirmRequestCancel}
              disabled={!cancelRequestReason.trim()}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              <X className="h-4 w-4 mr-2" />
              Record & Settle Bill
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancellation Reason Modal */}
      <CancellationReasonModal
        isOpen={showCancellationReasonDialog}
        onClose={() => setShowCancellationReasonDialog(false)}
        onConfirm={handleCancellationReasonConfirm}
        tableId={tableId}
        kotNumber={existingKOT?.kotNumber || `NO_KOT_${Date.now()}`}
        customerName={existingKOT?.customerName || selectedCustomer?.name}
      />

      {/* OTP Verification Modal */}
      <OTPVerificationModal
        isOpen={showOTPVerificationDialog}
        onClose={() => setShowOTPVerificationDialog(false)}
        onSuccess={handleOTPVerificationSuccess}
        tableId={tableId}
        kotNumber={existingKOT?.kotNumber || `NO_KOT_${Date.now()}`}
        customerName={existingKOT?.customerName || selectedCustomer?.name}
        otpAlreadySent={true}
      />

      {/* Cancellation Details Modal */}
      <CancellationDetailsModal
        isOpen={showCancellationDetailsDialog}
        onClose={() => setShowCancellationDetailsDialog(false)}
        onConfirm={handleCancellationDetailsConfirm}
        tableId={tableId}
        kotNumber={existingKOT?.kotNumber || `NO_KOT_${Date.now()}`}
        customerName={existingKOT?.customerName || selectedCustomer?.name}
        isLoading={isProcessingCancellation}
      />

    </div>
  );
};

export default AdminOrderTaking;

