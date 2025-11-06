// Customer Orders Management System
// Handles orders from the customer ordering app

export type CustomerOrderType = 'delivery' | 'dine-in' | 'takeaway';

export type CustomerOrderStatus = 
  | 'new' 
  | 'accepted' 
  | 'preparing' 
  | 'ready' 
  | 'picked-up' 
  | 'delivered' 
  | 'cancelled';

export interface CustomerOrderItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  total: number;
  customizations?: string[];
}

export interface CustomerInfo {
  name: string;
  phone: string;
  email?: string;
  address?: {
    street: string;
    area: string;
    city: string;
    pincode: string;
    landmark?: string;
  };
}

export interface CustomerOrder {
  id: string;
  orderNumber: string;
  type: CustomerOrderType;
  status: CustomerOrderStatus;
  customer: CustomerInfo;
  items: CustomerOrderItem[];
  pricing: {
    subtotal: number;
    taxes: number;
    deliveryFee?: number;
    discount?: number;
    total: number;
  };
  timestamps: {
    orderPlaced: string;
    accepted?: string;
    preparing?: string;
    ready?: string;
    pickedUp?: string;
    delivered?: string;
    cancelled?: string;
  };
  specialInstructions?: string;
  paymentStatus: 'pending' | 'paid' | 'failed';
  paymentMethod: string;
  
  // Type-specific data
  deliveryInfo?: {
    estimatedTime: string;
    deliveryAddress: string;
    deliveryBoy?: string;
  };
  dineInInfo?: {
    tableNumber?: string;
    bookingTime: string;
    guestCount: number;
  };
  takeawayInfo?: {
    pickupTime: string;
    pickupId: string;
  };
}

class CustomerOrderManager {
  private readonly STORAGE_KEY = 'customer_orders';
  private orders: CustomerOrder[] = [];

  constructor() {
    this.loadFromStorage();
    this.initializeSampleData();
    // Sync orders from ordering app on initialization
    this.syncOrdersFromOrderingApp();
  }

  private loadFromStorage(): void {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      this.orders = stored ? JSON.parse(stored) : [];
    } catch (error) {
      console.error('Error loading customer orders:', error);
      this.orders = [];
    }
  }

  private saveToStorage(): void {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.orders));
    } catch (error) {
      console.error('Error saving customer orders:', error);
    }
  }

  private initializeSampleData(): void {
    if (this.orders.length === 0) {
      this.orders = this.generateSampleOrders();
      this.saveToStorage();
    }
  }

  private generateSampleOrders(): CustomerOrder[] {
    const sampleOrders: CustomerOrder[] = [
      // Delivery Orders
      {
        id: 'CUST_ORD_001',
        orderNumber: 'WKT001',
        type: 'delivery',
        status: 'new',
        customer: {
          name: 'Rajesh Kumar',
          phone: '+91 9876543210',
          email: 'rajesh@email.com',
          address: {
            street: '123 MG Road',
            area: 'Koramangala',
            city: 'Bangalore',
            pincode: '560034',
            landmark: 'Near Metro Station'
          }
        },
        items: [
          {
            id: '1',
            name: 'Chicken Biryani',
            quantity: 2,
            price: 250,
            total: 500
          },
          {
            id: '2',
            name: 'Raita',
            quantity: 2,
            price: 50,
            total: 100
          }
        ],
        pricing: {
          subtotal: 600,
          taxes: 108,
          deliveryFee: 40,
          total: 748
        },
        timestamps: {
          orderPlaced: new Date(Date.now() - 10 * 60000).toISOString()
        },
        specialInstructions: 'Extra spicy, no onions',
        paymentStatus: 'paid',
        paymentMethod: 'Online Payment',
        deliveryInfo: {
          estimatedTime: '25-30 mins',
          deliveryAddress: '123 MG Road, Koramangala, Bangalore - 560034'
        }
      },
      {
        id: 'CUST_ORD_002',
        orderNumber: 'WKT002',
        type: 'delivery',
        status: 'preparing',
        customer: {
          name: 'Priya Sharma',
          phone: '+91 9876543211',
          address: {
            street: '456 Brigade Road',
            area: 'Commercial Street',
            city: 'Bangalore',
            pincode: '560001'
          }
        },
        items: [
          {
            id: '3',
            name: 'Paneer Butter Masala',
            quantity: 1,
            price: 220,
            total: 220
          },
          {
            id: '4',
            name: 'Butter Naan',
            quantity: 3,
            price: 45,
            total: 135
          },
          {
            id: '5',
            name: 'Dal Tadka',
            quantity: 1,
            price: 180,
            total: 180
          }
        ],
        pricing: {
          subtotal: 535,
          taxes: 96.3,
          deliveryFee: 40,
          total: 671.3
        },
        timestamps: {
          orderPlaced: new Date(Date.now() - 20 * 60000).toISOString(),
          accepted: new Date(Date.now() - 18 * 60000).toISOString(),
          preparing: new Date(Date.now() - 15 * 60000).toISOString()
        },
        paymentStatus: 'paid',
        paymentMethod: 'Cash on Delivery',
        deliveryInfo: {
          estimatedTime: '20-25 mins',
          deliveryAddress: '456 Brigade Road, Commercial Street, Bangalore - 560001'
        }
      },

      // Dine-in Orders
      {
        id: 'CUST_ORD_003',
        orderNumber: 'WKT003',
        type: 'dine-in',
        status: 'accepted',
        customer: {
          name: 'Amit Patel',
          phone: '+91 9876543212',
          email: 'amit@email.com'
        },
        items: [
          {
            id: '6',
            name: 'Mutton Curry',
            quantity: 1,
            price: 320,
            total: 320
          },
          {
            id: '7',
            name: 'Jeera Rice',
            quantity: 2,
            price: 120,
            total: 240
          },
          {
            id: '8',
            name: 'Papad',
            quantity: 2,
            price: 25,
            total: 50
          }
        ],
        pricing: {
          subtotal: 610,
          taxes: 109.8,
          total: 719.8
        },
        timestamps: {
          orderPlaced: new Date(Date.now() - 30 * 60000).toISOString(),
          accepted: new Date(Date.now() - 28 * 60000).toISOString()
        },
        specialInstructions: 'Medium spicy, table near window if possible',
        paymentStatus: 'pending',
        paymentMethod: 'Pay at Restaurant',
        dineInInfo: {
          tableNumber: 'T-05',
          bookingTime: new Date(Date.now() + 60 * 60000).toISOString(),
          guestCount: 4
        }
      },
      {
        id: 'CUST_ORD_004',
        orderNumber: 'WKT004',
        type: 'dine-in',
        status: 'ready',
        customer: {
          name: 'Sneha Reddy',
          phone: '+91 9876543213'
        },
        items: [
          {
            id: '9',
            name: 'Veg Thali',
            quantity: 2,
            price: 180,
            total: 360
          },
          {
            id: '10',
            name: 'Lassi',
            quantity: 2,
            price: 60,
            total: 120
          }
        ],
        pricing: {
          subtotal: 480,
          taxes: 86.4,
          total: 566.4
        },
        timestamps: {
          orderPlaced: new Date(Date.now() - 45 * 60000).toISOString(),
          accepted: new Date(Date.now() - 43 * 60000).toISOString(),
          preparing: new Date(Date.now() - 25 * 60000).toISOString(),
          ready: new Date(Date.now() - 5 * 60000).toISOString()
        },
        paymentStatus: 'paid',
        paymentMethod: 'Card Payment',
        dineInInfo: {
          tableNumber: 'T-12',
          bookingTime: new Date(Date.now() - 60 * 60000).toISOString(),
          guestCount: 2
        }
      },

      // Takeaway Orders
      {
        id: 'CUST_ORD_005',
        orderNumber: 'WKT005',
        type: 'takeaway',
        status: 'new',
        customer: {
          name: 'Vikram Singh',
          phone: '+91 9876543214'
        },
        items: [
          {
            id: '11',
            name: 'Chicken Tikka',
            quantity: 1,
            price: 280,
            total: 280
          },
          {
            id: '12',
            name: 'Mint Chutney',
            quantity: 2,
            price: 30,
            total: 60
          }
        ],
        pricing: {
          subtotal: 340,
          taxes: 61.2,
          total: 401.2
        },
        timestamps: {
          orderPlaced: new Date(Date.now() - 5 * 60000).toISOString()
        },
        specialInstructions: 'Pack separately, extra mint chutney',
        paymentStatus: 'paid',
        paymentMethod: 'UPI Payment',
        takeawayInfo: {
          pickupTime: new Date(Date.now() + 20 * 60000).toISOString(),
          pickupId: 'PKP001'
        }
      },
      {
        id: 'CUST_ORD_006',
        orderNumber: 'WKT006',
        type: 'takeaway',
        status: 'preparing',
        customer: {
          name: 'Meera Joshi',
          phone: '+91 9876543215'
        },
        items: [
          {
            id: '13',
            name: 'Fish Curry',
            quantity: 1,
            price: 300,
            total: 300
          },
          {
            id: '14',
            name: 'Steam Rice',
            quantity: 2,
            price: 80,
            total: 160
          },
          {
            id: '15',
            name: 'Pickle',
            quantity: 1,
            price: 40,
            total: 40
          }
        ],
        pricing: {
          subtotal: 500,
          taxes: 90,
          total: 590
        },
        timestamps: {
          orderPlaced: new Date(Date.now() - 25 * 60000).toISOString(),
          accepted: new Date(Date.now() - 23 * 60000).toISOString(),
          preparing: new Date(Date.now() - 20 * 60000).toISOString()
        },
        paymentStatus: 'paid',
        paymentMethod: 'Cash Payment',
        takeawayInfo: {
          pickupTime: new Date(Date.now() + 10 * 60000).toISOString(),
          pickupId: 'PKP002'
        }
      }
    ];

    return sampleOrders;
  }

  // Get all orders
  getAllOrders(): CustomerOrder[] {
    return [...this.orders].sort((a, b) => {
      const aTime = a.timestamps?.orderPlaced ? new Date(a.timestamps.orderPlaced).getTime() : 0;
      const bTime = b.timestamps?.orderPlaced ? new Date(b.timestamps.orderPlaced).getTime() : 0;
      return bTime - aTime;
    });
  }

  // Get orders by type
  getOrdersByType(type: CustomerOrderType): CustomerOrder[] {
    return this.orders.filter(order => order.type === type);
  }

  // Get orders by status
  getOrdersByStatus(status: CustomerOrderStatus): CustomerOrder[] {
    return this.orders.filter(order => order.status === status);
  }

  // Get order by ID
  getOrderById(orderId: string): CustomerOrder | null {
    return this.orders.find(order => order.id === orderId) || null;
  }

  // Update order status
  updateOrderStatus(orderId: string, status: CustomerOrderStatus): boolean {
    const orderIndex = this.orders.findIndex(order => order.id === orderId);
    if (orderIndex === -1) return false;

    const order = this.orders[orderIndex];
    order.status = status;
    order.timestamps[status] = new Date().toISOString();

    this.orders[orderIndex] = order;
    this.saveToStorage();
    return true;
  }

  // Add new order
  addOrder(order: CustomerOrder): void {
    this.orders.unshift(order);
    this.saveToStorage();
  }

  // Get orders count by status
  getOrdersCountByStatus(): Record<CustomerOrderStatus, number> {
    const counts: Record<CustomerOrderStatus, number> = {
      'new': 0,
      'accepted': 0,
      'preparing': 0,
      'ready': 0,
      'picked-up': 0,
      'delivered': 0,
      'cancelled': 0
    };

    this.orders.forEach(order => {
      counts[order.status]++;
    });

    return counts;
  }

  // Get today's orders
  getTodaysOrders(): CustomerOrder[] {
    const today = new Date().toDateString();
    return this.orders.filter(order =>
      order.timestamps?.orderPlaced &&
      new Date(order.timestamps.orderPlaced).toDateString() === today
    );
  }

  // Refresh orders from ordering app
  refreshOrdersFromOrderingApp(): void {
    this.syncOrdersFromOrderingApp();
  }

  // Sync orders from ordering app
  syncOrdersFromOrderingApp(): void {
    try {
      // Check for orders from the ordering app in shared localStorage
      const deliveryOrders = this.getOrdersFromSharedStorage('wtkDeliveryOrders');
      const dineInOrders = this.getOrdersFromSharedStorage('wtkBookingHistory');
      const takeawayOrders = this.getOrdersFromSharedStorage('wtkTakeawayOrders');

      // Convert and add delivery orders
      deliveryOrders.forEach(order => {
        if (!this.orders.find(existing => existing.id === order.id)) {
          const customerOrder = this.convertDeliveryOrderToCustomerOrder(order);
          this.orders.unshift(customerOrder);
        }
      });

      // Convert and add dine-in orders
      dineInOrders.forEach(booking => {
        if (booking.status === 'confirmed' && booking.preOrderItems && booking.preOrderItems.length > 0) {
          const orderId = `DINEIN_${booking.id}`;
          if (!this.orders.find(existing => existing.id === orderId)) {
            const customerOrder = this.convertDineInBookingToCustomerOrder(booking);
            this.orders.unshift(customerOrder);
          }
        }
      });

      // Convert and add takeaway orders
      takeawayOrders.forEach(order => {
        if (!this.orders.find(existing => existing.id === order.id)) {
          const customerOrder = this.convertTakeawayOrderToCustomerOrder(order);
          this.orders.unshift(customerOrder);
        }
      });

      this.saveToStorage();
    } catch (error) {
      console.error('Error syncing orders from ordering app:', error);
    }
  }

  private getOrdersFromSharedStorage(key: string): any[] {
    try {
      const stored = localStorage.getItem(key);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      console.error(`Error loading ${key}:`, error);
      return [];
    }
  }

  private convertDeliveryOrderToCustomerOrder(deliveryOrder: any): CustomerOrder {
    const orderId = deliveryOrder.id || `DEL_${Date.now()}`;
    const orderNumber = deliveryOrder.orderNumber || orderId.slice(-6);

    return {
      id: orderId,
      orderNumber: orderNumber,
      type: 'delivery',
      status: 'new',
      customer: {
        name: deliveryOrder.customerName || 'Unknown Customer',
        phone: deliveryOrder.customerPhone || '',
        email: deliveryOrder.customerEmail || '',
        address: deliveryOrder.deliveryAddress ? {
          street: deliveryOrder.deliveryAddress.street || '',
          area: deliveryOrder.deliveryAddress.area || '',
          city: deliveryOrder.deliveryAddress.city || '',
          pincode: deliveryOrder.deliveryAddress.pincode || '',
          landmark: deliveryOrder.deliveryAddress.landmark || ''
        } : undefined
      },
      items: (deliveryOrder.items || []).map((item: any, index: number) => ({
        id: item.id || index.toString(),
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        total: item.price * item.quantity,
        customizations: item.customizations || []
      })),
      pricing: {
        subtotal: deliveryOrder.subtotal || deliveryOrder.totalAmount || 0,
        taxes: deliveryOrder.taxes || 0,
        deliveryFee: deliveryOrder.deliveryFee || 40,
        discount: deliveryOrder.discount || 0,
        total: deliveryOrder.totalAmount || 0
      },
      timestamps: {
        orderPlaced: deliveryOrder.createdAt || new Date().toISOString()
      },
      specialInstructions: deliveryOrder.specialInstructions || '',
      paymentStatus: deliveryOrder.paymentStatus || 'pending',
      paymentMethod: deliveryOrder.paymentMethod || 'Cash on Delivery',
      deliveryInfo: {
        estimatedTime: deliveryOrder.estimatedDeliveryTime || '30-45 minutes',
        deliveryAddress: deliveryOrder.deliveryAddress ?
          `${deliveryOrder.deliveryAddress.street}, ${deliveryOrder.deliveryAddress.area}, ${deliveryOrder.deliveryAddress.city} - ${deliveryOrder.deliveryAddress.pincode}` :
          'Address not provided'
      }
    };
  }

  private convertDineInBookingToCustomerOrder(booking: any): CustomerOrder {
    const orderId = `DINEIN_${booking.id}`;
    const orderNumber = `DIN${booking.id.slice(-6)}`;

    return {
      id: orderId,
      orderNumber: orderNumber,
      type: 'dine-in',
      status: 'new',
      customer: {
        name: booking.customerName || 'Unknown Customer',
        phone: booking.customerPhone || '',
        email: booking.customerEmail || ''
      },
      items: (booking.preOrderItems || []).map((item: any, index: number) => ({
        id: item.id || index.toString(),
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        total: item.price * item.quantity,
        customizations: item.customizations || []
      })),
      pricing: {
        subtotal: booking.totalAmount || 0,
        taxes: Math.round((booking.totalAmount || 0) * 0.18),
        total: booking.totalAmount || 0
      },
      timestamps: {
        orderPlaced: booking.createdAt || new Date().toISOString()
      },
      specialInstructions: booking.specialRequests || '',
      paymentStatus: 'pending',
      paymentMethod: 'Pay at Restaurant',
      dineInInfo: {
        tableNumber: booking.tableNumber || '',
        bookingTime: booking.date && booking.time ? `${booking.date} ${booking.time}` : new Date().toISOString(),
        guestCount: booking.guestCount || 1
      }
    };
  }

  private convertTakeawayOrderToCustomerOrder(takeawayOrder: any): CustomerOrder {
    const orderId = takeawayOrder.id || `TAK_${Date.now()}`;
    const orderNumber = takeawayOrder.pickupId || orderId.slice(-6);

    return {
      id: orderId,
      orderNumber: orderNumber,
      type: 'takeaway',
      status: 'new',
      customer: {
        name: takeawayOrder.customerName || 'Unknown Customer',
        phone: takeawayOrder.customerPhone || ''
      },
      items: (takeawayOrder.items || []).map((item: any, index: number) => ({
        id: item.id || index.toString(),
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        total: item.price * item.quantity,
        customizations: item.customizations || []
      })),
      pricing: {
        subtotal: takeawayOrder.totalAmount || 0,
        taxes: Math.round((takeawayOrder.totalAmount || 0) * 0.18),
        total: takeawayOrder.totalAmount || 0
      },
      timestamps: {
        orderPlaced: takeawayOrder.createdAt || new Date().toISOString()
      },
      specialInstructions: takeawayOrder.specialInstructions || '',
      paymentStatus: 'pending',
      paymentMethod: 'Pay at Pickup',
      takeawayInfo: {
        pickupTime: takeawayOrder.pickupTime || 'ASAP',
        pickupId: `PU${takeawayOrder.id?.slice(-6) || Math.random().toString(36).substr(2, 6).toUpperCase()}`
      }
    };
  }

}

// Create singleton instance
export const customerOrderManager = new CustomerOrderManager();
