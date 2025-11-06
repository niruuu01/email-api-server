import React, { useState, useEffect } from 'react';
import { Bell, X, Check, Clock, AlertCircle, CheckCircle, Package, User, Utensils, ShoppingBag, Car, Plus, Printer, Receipt, MoreHorizontal, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { useNavigate } from 'react-router-dom';
import { PrintService } from '@/services/printService';
import { useToast } from '@/components/ui/use-toast';
import { kotStorage } from '@/utils/kotStorage';
import { customerOrderManager } from '@/utils/customerOrdersStorage';
import { getLowStockItems } from '@/utils/inventoryStorage';
import { aiNotificationService, type AINotification } from '@/services/aiNotificationService';
import CustomerSelectionDialog from '@/components/CustomerSelectionDialog';
import type { Customer } from '@/utils/customerStorage';

interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'online_order' | 'dine_in' | 'takeaway' | 'table_order' | 'system' | 'staff' | 'inventory';
  priority: 'low' | 'medium' | 'high';
  timestamp: Date;
  isRead: boolean;
  platform?: string;
  orderId?: string;
  tableNumber?: number;
  tableId?: string;
  customerName?: string;
  orderAmount?: number;
  status?: 'pending' | 'accepted' | 'declined' | 'kot_printed' | 'bill_printed' | 'completed';
  orderItems?: Array<{
    name: string;
    quantity: number;
    price: number;
  }>;
}

interface NotificationPanelProps {
  isVisible: boolean;
  onToggle: () => void;
  onNotificationClick?: (notification: Notification | AINotification) => void;
}


const NotificationPanel: React.FC<NotificationPanelProps> = ({
  isVisible,
  onToggle,
  onNotificationClick
}) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [aiNotifications, setAiNotifications] = useState<AINotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeFilter, setActiveFilter] = useState<string>('all');


  useEffect(() => {
    loadNotifications();
    loadAINotifications();

    // Set up periodic refresh
    const interval = setInterval(() => {
      loadNotifications();
      loadAINotifications();
    }, 30000); // Every 30 seconds

    // Subscribe to AI notification updates
    const unsubscribe = aiNotificationService.subscribe((notifications) => {
      setAiNotifications(notifications);
    });

    return () => {
      clearInterval(interval);
      unsubscribe();
    };
  }, []);

  const loadAINotifications = async () => {
    try {
      await aiNotificationService.generateAINotifications();
    } catch (error) {
      console.error('Error loading AI notifications:', error);
    }
  };

  const loadNotifications = () => {
    // Load real-time notifications from actual data
    const realNotifications: Notification[] = [];
    
    // Add low stock alerts
    const lowStockItems = getLowStockItems();
    lowStockItems.forEach(item => {
      realNotifications.push({
        id: `low_stock_${item.id}`,
        title: 'Low Stock Alert',
        message: `${item.name} stock is running low (${item.currentStock} ${item.unit} remaining)`,
        type: 'inventory',
        priority: item.currentStock <= item.minStockLevel * 0.5 ? 'high' : 'medium',
        timestamp: new Date(),
        isRead: false
      });
    });

    // Add active table notifications
    const allKOTs = kotStorage.getAllKOTs();
    const activeKOTs = allKOTs.filter(kot => kot.status === 'active');
    
    // Group KOTs by table and get the latest one for each table
    const tableMap = new Map<string, any>();
    activeKOTs.forEach(kot => {
      if (!tableMap.has(kot.tableId) || new Date(kot.createdAt) > new Date(tableMap.get(kot.tableId).createdAt)) {
        tableMap.set(kot.tableId, kot);
      }
    });

    // Create table notifications
    Array.from(tableMap.values()).forEach(kot => {
      // Use the same method as table management to get active KOTs for this specific table
      const tableKOTs = kotStorage.getAllActiveKOTsForTable(kot.tableId);
      
      // Use the EXACT same calculation as table management (raw amounts only)
      const totalAmount = tableKOTs.reduce((sum, k) => sum + k.totalAmount, 0);
      
      realNotifications.push({
        id: `table_${kot.tableId}`,
        title: 'Active Table',
        message: `Table ${kot.tableId} - Order in progress (₹${totalAmount})`,
        type: 'table_order',
        priority: 'medium',
        timestamp: new Date(kot.createdAt),
        isRead: false,
        tableId: kot.tableId,
        tableNumber: /^\d+$/.test(kot.tableId) ? parseInt(kot.tableId) : undefined,
        orderAmount: totalAmount,
        status: 'pending'
      });
    });

    setNotifications(realNotifications);
    setUnreadCount(realNotifications.filter(n => !n.isRead).length);
  };


  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'online_order':
        return <Car className="h-4 w-4" />;
      case 'table_order':
        return <Utensils className="h-4 w-4" />;
      case 'takeaway':
        return <ShoppingBag className="h-4 w-4" />;
      case 'dine_in':
        return <User className="h-4 w-4" />;
      case 'staff':
        return <User className="h-4 w-4" />;
      case 'inventory':
        return <AlertCircle className="h-4 w-4" />;
      case 'system':
        return <CheckCircle className="h-4 w-4" />;
      // AI notification types
      case 'sales_milestone':
        return <TrendingUp className="h-4 w-4" />;
      case 'menu_performance':
        return <Utensils className="h-4 w-4" />;
      case 'inventory_alert':
        return <AlertCircle className="h-4 w-4" />;
      case 'cross_platform':
        return <CheckCircle className="h-4 w-4" />;
      case 'ai_insight':
        return <Bell className="h-4 w-4" />;
      default:
        return <Bell className="h-4 w-4" />;
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'border-red-500 bg-red-50';
      case 'medium':
        return 'border-yellow-500 bg-yellow-50';
      case 'low':
        return 'border-green-500 bg-green-50';
      default:
        return 'border-gray-500 bg-gray-50';
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'online_order':
        return 'bg-blue-100 text-blue-800';
      case 'table_order':
        return 'bg-orange-100 text-orange-800';
      case 'takeaway':
        return 'bg-green-100 text-green-800';
      case 'dine_in':
        return 'bg-purple-100 text-purple-800';
      case 'staff':
        return 'bg-purple-100 text-purple-800';
      case 'inventory':
        return 'bg-red-100 text-red-800';
      case 'system':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const formatTime = (timestamp: Date) => {
    const now = new Date();
    const diff = now.getTime() - timestamp.getTime();
    const minutes = Math.floor(diff / (1000 * 60));
    const hours = Math.floor(diff / (1000 * 60 * 60));
    
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return timestamp.toLocaleDateString();
  };

  const handleNotificationClick = (notification: Notification | AINotification) => {
    // Mark as read
    if ('type' in notification && ['sales_milestone', 'menu_performance', 'inventory_alert', 'cross_platform', 'ai_insight'].includes(notification.type)) {
      // AI notification
      aiNotificationService.markAsRead(notification.id);
    } else {
      // Regular notification
      setNotifications(prev => 
        prev.map(n => 
          n.id === notification.id ? { ...n, isRead: true } : n
        )
      );
      setUnreadCount(prev => prev > 0 ? prev - 1 : 0);
    }
    
    // Handle table navigation (support delivery tables like D1)
    if (notification.type === 'table_order') {
      const notif = notification as Notification;
      const tid = notif.tableId;
      if (typeof tid === 'string' && tid.startsWith('D')) {
        navigate(`/admin/take-order?table=${tid}&orderType=delivery`);
        return;
      }
      if (notif.tableNumber !== undefined) {
        navigate(`/admin/take-order?table=${notif.tableNumber}&dine-in=true`);
        return;
      }
    }
    
    if (onNotificationClick) {
      onNotificationClick(notification);
    }
  };

  const handleMarkAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  const handleAcceptOrder = (notification: Notification) => {
    setNotifications(prev =>
      prev.map(n =>
        n.id === notification.id ? { ...n, status: 'accepted' } : n
      )
    );
  };

  const handleDeclineOrder = (notification: Notification) => {
    setNotifications(prev =>
      prev.map(n =>
        n.id === notification.id ? { ...n, status: 'declined', isRead: true } : n
      )
    );
  };

  // Customer selection flow for delivery bill printing
  const [isCustomerDialogOpen, setIsCustomerDialogOpen] = useState(false);
  const [customerDialogNotification, setCustomerDialogNotification] = useState<Notification | null>(null);

  const openCustomerSelectionForDelivery = (notification: Notification) => {
    setCustomerDialogNotification(notification);
    setIsCustomerDialogOpen(true);
  };

  const handleCustomerSelectedForDelivery = async (customer: Customer | null) => {
    setIsCustomerDialogOpen(false);
    const notif = customerDialogNotification;
    if (!notif) return;
    await handlePrintBill(notif, customer);
    setCustomerDialogNotification(null);
  };

  const handlePrintKOT = async (notification: Notification) => {
    try {
      // Create KOT data from notification
      // Map notification items to KOTItem[] shape
      const kotItems = (notification.orderItems || []).map((item, index) => ({
        id: Date.now() + index,
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        veg: true, // Default to veg since we don't have this info in notification
        spicy: 0, // Default spicy level
        image: "/img/app.png", // Default image
        addedAt: new Date().toISOString()
      }));

      // Determine order type as a strict union
      const kotOrderType: 'dine-in' | 'delivery' | 'takeaway' =
        ((typeof notification.tableId === 'string' && notification.tableId.startsWith('D')) || notification.type === 'online_order')
          ? 'delivery'
          : (notification.type === 'takeaway' ? 'takeaway' : 'dine-in');

      const kotData = {
        kotNumber: notification.orderId || notification.id,
        tableId: notification.tableId || notification.tableNumber?.toString() || 'N/A',
        items: kotItems,
        specialInstructions: '',
        totalAmount: (notification.orderAmount || 0),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: 'active' as const,
        versions: [],
        orderType: kotOrderType
      };

      // Print using the unified print service
      const success = await PrintService.printKOT(kotData, { orderType: kotOrderType });

      if (success) {
        // Update notification status
        setNotifications(prev =>
          prev.map(n =>
            n.id === notification.id ? { ...n, status: 'kot_printed' } : n
          )
        );

        // Store KOT in storage for View KOT page
        if (notification.tableId || notification.tableNumber) {
          kotStorage.createKOT(
            notification.tableId || notification.tableNumber!.toString(),
            kotItems,
            '',
            kotOrderType
          );
        }

        toast({
          title: "KOT Printed Successfully!",
          description: `KOT for ${notification.tableId?.startsWith('D') ? `Delivery ${notification.tableId}` : (notification.tableNumber ? `Table ${notification.tableNumber}` : 'Take Away')} printed successfully`,
        });
      } else {
        throw new Error("Print service failed");
      }
    } catch (error) {
      console.error('Error printing KOT:', error);
      toast({
        title: "Print Error",
        description: "Failed to print KOT. Please try again.",
        variant: "destructive"
      });
    }
  };

  const handlePrintBill = async (notification: Notification, selectedCustomer?: Customer | null) => {
    try {
      // Determine order type as a strict union
      const billOrderType: 'dine-in' | 'delivery' | 'takeaway' =
        ((typeof notification.tableId === 'string' && notification.tableId.startsWith('D')) || notification.type === 'online_order')
          ? 'delivery'
          : (notification.type === 'takeaway' ? 'takeaway' : 'dine-in');

      // Create KOT data from notification
      const kotData = {
        kotNumber: notification.orderId || notification.id,
        tableId: notification.tableId || notification.tableNumber?.toString() || 'N/A',
        items: (notification.orderItems || []).map((item, index) => ({
          id: Date.now() + index,
          name: item.name,
          quantity: item.quantity,
          price: item.price,
          veg: true, // Default to veg since we don't have this info in notification
          spicy: 0, // Default spicy level
          image: "/img/app.png", // Default image
          addedAt: new Date().toISOString()
        })),
        specialInstructions: '',
        totalAmount: notification.orderAmount || 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: 'active' as const,
        versions: [],
        orderType: billOrderType
      };

      // Create customer data (in real app, this would come from a dialog)
      // Use existing Customer object or null when none is selected
      const customerData: Customer | null = selectedCustomer ?? null;

      // Print using the unified print service
      const success = await PrintService.printBill(kotData, customerData, {
        includeGST: true,
        paymentMethod: 'cash',
        orderType: billOrderType
      });

      if (success) {
        // Update notification status
        setNotifications(prev =>
          prev.map(n =>
            n.id === notification.id ? { ...n, status: 'bill_printed' } : n
          )
        );

        // Store in customer orders for tracking
        if (notification.orderItems && notification.orderAmount) {
          const orderType = notification.type === 'table_order' ? 'dine-in' as const :
                           notification.type === 'takeaway' ? 'takeaway' as const : 'delivery' as const;

          const customerOrder = {
            id: notification.orderId || notification.id,
            orderNumber: `ORD${Date.now().toString().slice(-6)}`,
            type: orderType,
            status: 'delivered' as const,
            customer: {
              name: selectedCustomer?.name || notification.customerName || 'Walk-in Customer',
              phone: selectedCustomer?.phone || '',
              email: selectedCustomer?.email || ''
            },
            items: notification.orderItems.map((item, index) => ({
              id: (Date.now() + index).toString(),
              name: item.name,
              quantity: item.quantity,
              price: item.price,
              total: item.price * item.quantity,
              customizations: []
            })),
            pricing: {
              subtotal: notification.orderAmount,
              taxes: Math.round(notification.orderAmount * 0.18),
              total: notification.orderAmount
            },
            timestamps: {
              orderPlaced: new Date().toISOString(),
              delivered: new Date().toISOString()
            },
            specialInstructions: '',
            paymentStatus: 'paid' as const,
            paymentMethod: 'Cash',
            // Add type-specific info
            ...(orderType === 'dine-in' && notification.tableNumber && {
              dineInInfo: {
                tableNumber: notification.tableNumber.toString(),
                bookingTime: new Date().toISOString(),
                guestCount: 2
              }
            }),
            ...(orderType === 'takeaway' && {
              takeawayInfo: {
                pickupTime: 'ASAP',
                pickupId: `PU${Date.now().toString().slice(-6)}`
              }
            })
          };

          customerOrderManager.addOrder(customerOrder);
        }

        toast({
          title: "Bill Printed Successfully!",
          description: `Bill for ${notification.tableId?.startsWith('D') ? `Delivery ${notification.tableId}` : (notification.tableNumber ? `Table ${notification.tableNumber}` : 'Take Away')} printed successfully`,
        });
      } else {
        throw new Error("Print service failed");
      }
    } catch (error) {
      console.error('Error printing Bill:', error);
      toast({
        title: "Print Error",
        description: "Failed to print Bill. Please try again.",
        variant: "destructive"
      });
    }
  };

  const handleAddMoreItems = (notification: Notification) => {
    if (notification.tableNumber) {
      navigate(`/delivery/table-order/${notification.tableNumber}`);
    }
  };

  const handleCompleteOrder = (notification: Notification) => {
    setNotifications(prev =>
      prev.map(n =>
        n.id === notification.id ? { ...n, status: 'completed', isRead: true } : n
      )
    );
  };

  const getFilteredNotifications = () => {
    if (activeFilter === 'ai') {
      return aiNotifications;
    }
    if (activeFilter === 'all') {
      return notifications;
    }
    if (activeFilter === 'delivery') {
      return notifications.filter(n => n.type === 'table_order' && typeof n.tableId === 'string' && n.tableId.startsWith('D'));
    }
    return notifications.filter(notification => notification.type === activeFilter);
  };

  const getFilterButtonClass = (filterType: string) => {
    const baseClass = "px-3 py-1.5 text-xs font-medium font-heading rounded-full transition-all duration-200 border";
    if (activeFilter === filterType) {
      return `${baseClass} bg-gradient-to-r from-indigo-800 to-indigo-900 text-white border-indigo-900 shadow-lg transform scale-105`;
    }
    return `${baseClass} bg-white text-gray-700 border-gray-200 hover:bg-gray-50 hover:border-indigo-400 hover:text-indigo-700`;
  };

  const getNotificationCount = (type: string) => {
    if (type === 'all') return notifications.length;
    if (type === 'delivery') return notifications.filter(n => n.type === 'table_order' && typeof n.tableId === 'string' && n.tableId.startsWith('D')).length;
    return notifications.filter(n => n.type === type).length;
  };

  const renderActionButtons = (notification: Notification) => {
    const buttonClass = "text-xs px-3 py-1.5 rounded-full font-medium transition-all duration-200";

    switch (notification.type) {
      case 'online_order':
        if (notification.status === 'pending') {
          return (
            <div className="flex gap-2 mt-3">
              <Button
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAcceptOrder(notification);
                }}
                className={`${buttonClass} bg-green-500 hover:bg-green-600 text-white`}
              >
                <Check className="h-3 w-3 mr-1" />
                Accept
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeclineOrder(notification);
                }}
                className={`${buttonClass} border-red-300 text-red-600 hover:bg-red-50`}
              >
                <X className="h-3 w-3 mr-1" />
                Decline
              </Button>
            </div>
          );
        } else if (notification.status === 'accepted') {
          return (
            <div className="flex gap-2 mt-3">
              <Button
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePrintKOT(notification);
                }}
                className={`${buttonClass} bg-blue-500 hover:bg-blue-600 text-white`}
              >
                <Printer className="h-3 w-3 mr-1" />
                Print KOT
              </Button>
            </div>
          );
        } else if (notification.status === 'kot_printed') {
          return (
            <div className="flex gap-2 mt-3">
              <Button
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  // Online orders typically represent delivery; prompt customer selection
                  openCustomerSelectionForDelivery(notification);
                }}
                className={`${buttonClass} bg-purple-500 hover:bg-purple-600 text-white`}
              >
                <Receipt className="h-3 w-3 mr-1" />
                Print Bill
              </Button>
            </div>
          );
        } else if (notification.status === 'bill_printed') {
          return (
            <div className="flex gap-2 mt-3">
              <Button
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCompleteOrder(notification);
                }}
                className={`${buttonClass} bg-green-500 hover:bg-green-600 text-white`}
              >
                <CheckCircle className="h-3 w-3 mr-1" />
                Done
              </Button>
            </div>
          );
        }
        break;

      case 'table_order':
        if (notification.status === 'pending') {
          return (
            <div className="flex gap-2 mt-3">
              <Button
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePrintKOT(notification);
                }}
                className={`${buttonClass} bg-blue-500 hover:bg-blue-600 text-white`}
              >
                <Printer className="h-3 w-3 mr-1" />
                Print KOT
              </Button>
              <Button
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAddMoreItems(notification);
                }}
                className={`${buttonClass} bg-orange-500 hover:bg-orange-600 text-white`}
              >
                <Plus className="h-3 w-3 mr-1" />
                Add Items
              </Button>
            </div>
          );
        } else if (notification.status === 'kot_printed') {
          return (
            <div className="flex gap-2 mt-3">
              <Button
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  // If this is a delivery table (D*), prompt customer selection first
                  if (typeof notification.tableId === 'string' && notification.tableId.startsWith('D')) {
                    openCustomerSelectionForDelivery(notification);
                  } else {
                    handlePrintBill(notification);
                  }
                }}
                className={`${buttonClass} bg-purple-500 hover:bg-purple-600 text-white`}
              >
                <Receipt className="h-3 w-3 mr-1" />
                Print Bill
              </Button>
              <Button
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAddMoreItems(notification);
                }}
                className={`${buttonClass} bg-orange-500 hover:bg-orange-600 text-white`}
              >
                <Plus className="h-3 w-3 mr-1" />
                Add Items
              </Button>
            </div>
          );
        }
        break;

      case 'takeaway':
      case 'dine_in':
        return (
          <div className="flex gap-2 mt-3">
            <Button
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                handleNotificationClick(notification);
              }}
              className={`${buttonClass} bg-blue-500 hover:bg-blue-600 text-white`}
            >
              <MoreHorizontal className="h-3 w-3 mr-1" />
              View Details
            </Button>
          </div>
        );

      default:
        return null;
    }

    return null;
  };

  return (
    <div className={cn(
      "apk-notification-panel",
      isVisible ? "apk-notification-panel-visible" : "apk-notification-panel-hidden"
    )}>
      {/* Header */}
      <div className="p-6 border-b border-indigo-900 bg-gradient-to-r from-indigo-800 via-indigo-900 to-indigo-950 text-white shadow-lg">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/20 rounded-full">
              <Bell className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold font-heading">Notifications</h2>
              <p className="text-white/80 text-sm">Stay updated with your restaurant</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggle}
            className="text-white hover:bg-white/20 h-10 w-10 rounded-full"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <Badge className="bg-red-500 text-white px-3 py-1 text-sm font-semibold">
                {unreadCount} New
              </Badge>
            )}
            <span className="text-white/80 text-sm">
              {activeFilter === 'all'
                ? `${notifications.length} total notifications`
                : `${getFilteredNotifications().length} ${activeFilter.replace('_', ' ')} notifications`
              }
            </span>
          </div>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleMarkAllAsRead}
              className="text-white hover:bg-white/20 text-sm px-4 py-2 rounded-full"
            >
              <Check className="h-4 w-4 mr-2" />
              Mark all read
            </Button>
          )}
        </div>
      </div>

      {/* Filter Buttons */}
      <div className="border-b bg-gradient-to-r from-gray-50 to-blue-50 p-4 shadow-sm">
        <h3 className="text-sm font-semibold font-heading text-gray-900 mb-3 flex items-center gap-2">
          <Bell className="h-4 w-4 text-indigo-600" />
          Filter Notifications
        </h3>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => setActiveFilter('all')}
            className={getFilterButtonClass('all')}
            variant="ghost"
          >
            All ({getNotificationCount('all')})
          </Button>
          <Button
            size="sm"
            onClick={() => setActiveFilter('table_order')}
            className={getFilterButtonClass('table_order')}
            variant="ghost"
          >
            <Utensils className="h-3 w-3 mr-1" />
            Tables ({getNotificationCount('table_order')})
          </Button>
          <Button
            size="sm"
            onClick={() => setActiveFilter('delivery')}
            className={getFilterButtonClass('delivery')}
            variant="ghost"
          >
            <Car className="h-3 w-3 mr-1" />
            Delivery ({getNotificationCount('delivery')})
          </Button>
          <Button
            size="sm"
            onClick={() => setActiveFilter('inventory')}
            className={getFilterButtonClass('inventory')}
            variant="ghost"
          >
            <AlertCircle className="h-3 w-3 mr-1" />
            Inventory ({getNotificationCount('inventory')})
          </Button>
          <Button
            size="sm"
            onClick={() => setActiveFilter('ai')}
            className={getFilterButtonClass('ai')}
            variant="ghost"
          >
            <Bell className="h-3 w-3 mr-1" />
            AI Insights ({aiNotifications.filter(n => !n.isRead).length})
          </Button>
        </div>
      </div>


      {/* Notifications List */}
      <ScrollArea className="flex-1 scrollbar-thin">
        <div className="p-6 space-y-4">
          {getFilteredNotifications().length === 0 ? (
            <div className="text-center py-8">
              <Bell className="h-12 w-12 mx-auto text-gray-400 mb-4" />
              <h3 className="text-lg font-medium font-heading text-gray-900 mb-2">
                  {activeFilter === 'all' ? 'No Notifications' : `No ${activeFilter.replace('_', ' ')} Notifications`}
                </h3>
              <p className="text-gray-600 text-sm">
                {activeFilter === 'all'
                  ? "You'll see notifications here when they arrive."
                  : `No ${activeFilter.replace('_', ' ')} notifications at the moment.`
                }
              </p>
            </div>
          ) : (
            (activeFilter === 'ai' ? aiNotifications : getFilteredNotifications()).map((notification) => {
              const notif = notification as Notification;
              const isDelivery = typeof notif.tableId === 'string' && notif.tableId.startsWith('D');
              const isD1 = isDelivery && notif.tableId === 'D1';
              return (
                <Card
                  key={notification.id}
                  className={cn(
                    "cursor-pointer transition-all duration-300 hover:shadow-xl hover:scale-[1.02] border-l-4 rounded-xl overflow-hidden",
                    getPriorityColor(notification.priority),
                    !notification.isRead ? 'bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-300 shadow-md' : 'hover:bg-gray-50',
                    isD1 ? 'border-orange-500 bg-orange-50' : (isDelivery ? 'border-cyan-500 bg-cyan-50' : '')
                  )}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <CardContent className="p-3">
                    <div className="flex items-start gap-3">
                      <div className="flex-shrink-0 mt-1">
                        <div className={cn(
                          "p-2 rounded-full",
                          isDelivery ? 'bg-cyan-100 text-cyan-600' : (
                            notification.type === 'online_order' ? 'bg-blue-100 text-blue-600' :
                            notification.type === 'table_order' ? 'bg-orange-100 text-orange-600' :
                            notification.type === 'takeaway' ? 'bg-green-100 text-green-600' :
                            notification.type === 'dine_in' ? 'bg-purple-100 text-purple-600' :
                            notification.type === 'inventory' ? 'bg-red-100 text-red-600' :
                            notification.type === 'staff' ? 'bg-purple-100 text-purple-600' :
                            'bg-gray-100 text-gray-600'
                          )
                        )}>
                          {getNotificationIcon(notification.type)}
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <Badge className={cn("text-xs font-semibold px-2 py-1 rounded-full", isDelivery ? 'bg-cyan-100 text-cyan-800' : getTypeColor(notification.type))}>
                            {isDelivery ? 'DELIVERY' : notification.type.toUpperCase()}
                          </Badge>
                        </div>
                        <h4 className="font-semibold font-heading text-gray-900 text-sm mb-1 leading-tight">
                          {notification.title}
                        </h4>
                        <p className="text-xs text-gray-600 mb-2 leading-relaxed">
                          {notification.message}
                        </p>

                        {(notif.tableId || notif.tableNumber || notification.customerName || notification.orderAmount) && (
                          <div className="bg-gray-50 rounded-lg p-2 mb-2 space-y-1">
                            {(notif.tableId || notif.tableNumber) && (
                              <div className="flex items-center gap-2 text-xs">
                                <Utensils className={cn("h-3 w-3", isDelivery ? 'text-cyan-600' : 'text-orange-600')} />
                                <span className="font-medium">
                                  {isDelivery ? `Delivery ${notif.tableId}` : `Table ${notif.tableNumber ?? notif.tableId}`}
                                </span>
                              </div>
                            )}
                            {notification.customerName && (
                              <div className="flex items-center gap-2 text-xs">
                                <User className="h-3 w-3 text-blue-600" />
                                <span>{notification.customerName}</span>
                              </div>
                            )}
                            {notification.orderAmount && (
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-semibold text-green-600 font-mono tabular-nums whitespace-nowrap leading-none">₹{notification.orderAmount}</span>
                              </div>
                            )}
                          </div>
                        )}

                        {notification.status && notification.status !== 'pending' && (
                          <div className="mb-2">
                            <Badge className={cn(
                              "text-xs px-2 py-1",
                              notification.status === 'accepted' ? 'bg-green-100 text-green-800' :
                              notification.status === 'declined' ? 'bg-red-100 text-red-800' :
                              notification.status === 'kot_printed' ? 'bg-blue-100 text-blue-800' :
                              notification.status === 'bill_printed' ? 'bg-purple-100 text-purple-800' :
                              notification.status === 'completed' ? 'bg-gray-100 text-gray-800' :
                              'bg-yellow-100 text-yellow-800'
                            )}>
                              {notification.status.replace('_', ' ').toUpperCase()}
                            </Badge>
                          </div>
                        )}

                        <div className="flex items-center justify-between mt-2">
                          <span className="text-xs text-gray-500 flex items-center gap-1 bg-gray-100 px-2 py-1 rounded-full">
                            <Clock className="h-3 w-3" />
                            {formatTime(notification.timestamp)}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-xs font-medium px-3 py-1 rounded-full",
                              notification.priority === 'high'
                                ? 'border-red-300 text-red-700 bg-red-50'
                                : notification.priority === 'medium'
                                ? 'border-yellow-300 text-yellow-700 bg-yellow-50'
                                : 'border-green-300 text-green-700 bg-green-50'
                            )}
                          >
                            {notification.priority.toUpperCase()}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </ScrollArea>
      {customerDialogNotification && (
        <CustomerSelectionDialog
          isOpen={isCustomerDialogOpen}
          onClose={() => setIsCustomerDialogOpen(false)}
          onCustomerSelect={handleCustomerSelectedForDelivery}
          title="Select Customer for Delivery Bill"
          description="Choose or add a customer to include details on the bill."
          showEditButtons={true}
          showPhoneNumbers={true}
        />
      )}
    </div>
  );
};

export default NotificationPanel;
