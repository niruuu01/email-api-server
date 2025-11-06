// Customer Management System for Table Orders

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  createdAt: string;
  lastVisit: string;
  totalOrders: number;
  totalSpent: number;
  isRegular: boolean;
}

export interface CustomerOrder {
  customerId: string;
  orderId: string;
  tableId: string;
  kotNumber: string;
  amount: number;
  date: string;
  items: Array<{
    name: string;
    quantity: number;
    price: number;
  }>;
}

// Customer Storage Manager Class
export class CustomerManager {
  private static instance: CustomerManager;
  private customers: Customer[] = [];
  private customerOrders: CustomerOrder[] = [];
  
  // Storage keys
  private readonly CUSTOMERS_STORAGE_KEY = 'restaurant_customers';
  private readonly CUSTOMER_ORDERS_STORAGE_KEY = 'customer_orders';
  
  // Public getters for storage keys (for event listening)
  get customersStorageKey() { return this.CUSTOMERS_STORAGE_KEY; }
  get ordersStorageKey() { return this.CUSTOMER_ORDERS_STORAGE_KEY; }

  private constructor() {
    console.log('🏗️ [customerStorage] Initializing CustomerManager...');
    this.loadFromStorage();
    console.log('✅ [customerStorage] CustomerManager initialized with:', {
      customers: this.customers.length,
      orders: this.customerOrders.length
    });
  }

  static getInstance(): CustomerManager {
    if (!CustomerManager.instance) {
      CustomerManager.instance = new CustomerManager();
    }
    return CustomerManager.instance;
  }

  // Load data from localStorage
  private loadFromStorage(): void {
    try {
      console.log('📂 [customerStorage] Loading data from localStorage...');
      const customersData = localStorage.getItem(this.CUSTOMERS_STORAGE_KEY);
      const ordersData = localStorage.getItem(this.CUSTOMER_ORDERS_STORAGE_KEY);

      console.log('📂 [customerStorage] Raw customers data:', customersData ? 'exists' : 'null');
      console.log('📂 [customerStorage] Raw orders data:', ordersData ? 'exists' : 'null');

      if (customersData) {
        this.customers = JSON.parse(customersData);
        console.log('📥 [customerStorage] Loaded customers:', this.customers.length);
        console.log('📥 [customerStorage] Customer details:', this.customers.map(c => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          totalOrders: c.totalOrders,
          totalSpent: c.totalSpent
        })));
      }
      if (ordersData) {
        this.customerOrders = JSON.parse(ordersData);
        console.log('📥 [customerStorage] Loaded customer orders:', this.customerOrders.length);
        console.log('📥 [customerStorage] Order details:', this.customerOrders.map(o => ({
          id: o.orderId,
          customerId: o.customerId,
          amount: o.amount,
          date: o.date
        })));
      }
    } catch (error) {
      console.error('❌ [customerStorage] Error loading customer data:', error);
      this.customers = [];
      this.customerOrders = [];
    }
  }

  // Save data to localStorage
  private saveToStorage(): void {
    try {
      localStorage.setItem(this.CUSTOMERS_STORAGE_KEY, JSON.stringify(this.customers));
      localStorage.setItem(this.CUSTOMER_ORDERS_STORAGE_KEY, JSON.stringify(this.customerOrders));
      console.log('💾 [customerStorage] Saved to localStorage:', {
        customers: this.customers.length,
        orders: this.customerOrders.length
      });
    } catch (error) {
      console.error('❌ [customerStorage] Error saving customer data:', error);
    }
  }

  // Generate unique customer ID
  private generateCustomerId(): string {
    return `CUST${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  }

  // Add new customer
  addCustomer(customerData: Omit<Customer, 'id' | 'createdAt' | 'lastVisit' | 'totalOrders' | 'totalSpent' | 'isRegular'>): Customer {
    const newCustomer: Customer = {
      ...customerData,
      id: this.generateCustomerId(),
      createdAt: new Date().toISOString(),
      lastVisit: new Date().toISOString(),
      totalOrders: 0,
      totalSpent: 0,
      isRegular: false
    };

    this.customers.push(newCustomer);
    this.saveToStorage();
    return newCustomer;
  }

  // Update existing customer
  updateCustomer(customerId: string, updates: Partial<Customer>): boolean {
    const customerIndex = this.customers.findIndex(c => c.id === customerId);
    if (customerIndex === -1) return false;

    this.customers[customerIndex] = {
      ...this.customers[customerIndex],
      ...updates,
      lastVisit: new Date().toISOString()
    };

    this.saveToStorage();
    return true;
  }

  // Get all customers
  getAllCustomers(): Customer[] {
    return [...this.customers].sort((a, b) => {
      const aTime = a.lastVisit ? new Date(a.lastVisit).getTime() : 0;
      const bTime = b.lastVisit ? new Date(b.lastVisit).getTime() : 0;
      return bTime - aTime;
    });
  }

  // Search customers by name or phone
  searchCustomers(query: string): Customer[] {
    if (!query.trim()) return this.getAllCustomers();

    const searchTerm = query.toLowerCase().trim();
    return this.customers.filter(customer =>
      customer.name.toLowerCase().includes(searchTerm) ||
      (customer.phone && customer.phone.includes(searchTerm)) ||
      (customer.email && customer.email.toLowerCase().includes(searchTerm))
    ).sort((a, b) => 
      new Date(b.lastVisit).getTime() - new Date(a.lastVisit).getTime()
    );
  }

  // Get customer by ID
  getCustomerById(customerId: string): Customer | null {
    return this.customers.find(c => c.id === customerId) || null;
  }

  // Get customer by name (exact match)
  getCustomerByName(name: string): Customer | null {
    return this.customers.find(c => 
      c.name.toLowerCase() === name.toLowerCase().trim()
    ) || null;
  }

  // Get customer by name and phone (for settlement matching)
  getCustomerByNameAndPhone(name: string, phone: string): Customer | null {
    console.log('🔍 [customerStorage] Looking for customer:', { name, phone });
    console.log('🔍 [customerStorage] Available customers:', this.customers.map(c => ({ 
      id: c.id, 
      name: c.name, 
      phone: c.phone 
    })));
    
    const customer = this.customers.find(c => 
      c.name.toLowerCase() === name.toLowerCase().trim() &&
      c.phone === phone
    );
    
    console.log('🔍 [customerStorage] Found customer:', customer);
    return customer || null;
  }

  // Add customer order
  addCustomerOrder(orderData: Omit<CustomerOrder, 'date'>): void {
    try {
      console.log('📝 [customerStorage] Adding customer order:', {
        customerId: orderData.customerId,
        orderId: orderData.orderId,
        amount: orderData.amount,
        items: orderData.items.length
      });
      
      // Validate input data
      if (!orderData.customerId) {
        throw new Error('Customer ID is required');
      }
      if (!orderData.orderId) {
        throw new Error('Order ID is required');
      }
      if (orderData.amount <= 0) {
        throw new Error('Order amount must be greater than 0');
      }
      
      const customerOrder: CustomerOrder = {
        ...orderData,
        date: new Date().toISOString()
      };

      this.customerOrders.push(customerOrder);
      console.log('📋 [customerStorage] Order added to array. Total orders now:', this.customerOrders.length);

      // Update customer statistics
      const customer = this.getCustomerById(orderData.customerId);
      if (customer) {
        console.log('👤 [customerStorage] Updating customer statistics for:', {
          name: customer.name,
          currentOrders: customer.totalOrders,
          currentSpent: customer.totalSpent,
          newOrderAmount: orderData.amount
        });
        
        const oldTotalOrders = customer.totalOrders;
        const oldTotalSpent = customer.totalSpent;
        
        customer.totalOrders += 1;
        customer.totalSpent += orderData.amount;
        customer.lastVisit = new Date().toISOString();
        
        // Mark as regular customer if they have 3+ orders
        if (customer.totalOrders >= 3 && !customer.isRegular) {
          customer.isRegular = true;
          console.log('⭐ [customerStorage] Customer marked as regular:', customer.name);
        }

        this.updateCustomer(customer.id, customer);
        console.log('📊 [customerStorage] Customer stats updated:', {
          orders: `${oldTotalOrders} → ${customer.totalOrders}`,
          spent: `${oldTotalSpent} → ${customer.totalSpent}`
        });
      } else {
        console.error('❌ [customerStorage] Customer not found for ID:', orderData.customerId);
        console.log('🔍 [customerStorage] Available customers:', this.customers.map(c => ({ id: c.id, name: c.name })));
        throw new Error(`Customer with ID ${orderData.customerId} not found`);
      }

      this.saveToStorage();
      console.log('✅ [customerStorage] Customer order saved successfully');
      
      // Dispatch custom event to notify CRM page
      window.dispatchEvent(new CustomEvent('customerOrderAdded', {
        detail: { customerId: orderData.customerId, orderId: orderData.orderId }
      }));
      console.log('📡 [customerStorage] Custom event dispatched');
    } catch (error) {
      console.error('❌ [customerStorage] Error adding customer order:', error);
      throw error;
    }
  }

  // Get customer orders
  getCustomerOrders(customerId: string): CustomerOrder[] {
    return this.customerOrders
      .filter(order => order.customerId === customerId)
      .sort((a, b) => {
        const aTime = a.date ? new Date(a.date).getTime() : 0;
        const bTime = b.date ? new Date(b.date).getTime() : 0;
        return bTime - aTime;
      });
  }

  // Get recent customers (last 10)
  getRecentCustomers(): Customer[] {
    return this.getAllCustomers().slice(0, 10);
  }

  // Get regular customers
  getRegularCustomers(): Customer[] {
    return this.customers.filter(c => c.isRegular)
      .sort((a, b) => b.totalOrders - a.totalOrders);
  }

  // Delete customer
  deleteCustomer(customerId: string): boolean {
    const customerIndex = this.customers.findIndex(c => c.id === customerId);
    if (customerIndex === -1) return false;

    this.customers.splice(customerIndex, 1);
    
    // Also remove customer orders
    this.customerOrders = this.customerOrders.filter(order => order.customerId !== customerId);
    
    this.saveToStorage();
    return true;
  }

  // Get customer statistics
  getCustomerStats(): {
    totalCustomers: number;
    regularCustomers: number;
    newCustomersThisMonth: number;
    averageOrderValue: number;
  } {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const newCustomersThisMonth = this.customers.filter(c => 
      new Date(c.createdAt) >= monthStart
    ).length;

    const totalRevenue = this.customerOrders.reduce((sum, order) => sum + order.amount, 0);
    const averageOrderValue = this.customerOrders.length > 0 
      ? totalRevenue / this.customerOrders.length 
      : 0;

    return {
      totalCustomers: this.customers.length,
      regularCustomers: this.getRegularCustomers().length,
      newCustomersThisMonth,
      averageOrderValue: Math.round(averageOrderValue)
    };
  }

  // Export customer data
  exportCustomers(): string {
    const exportData = {
      customers: this.customers,
      orders: this.customerOrders,
      exportDate: new Date().toISOString()
    };
    return JSON.stringify(exportData, null, 2);
  }

  // Import customer data
  importCustomers(jsonData: string): boolean {
    try {
      const importData = JSON.parse(jsonData);
      if (importData.customers && Array.isArray(importData.customers)) {
        this.customers = importData.customers;
        if (importData.orders && Array.isArray(importData.orders)) {
          this.customerOrders = importData.orders;
        }
        this.saveToStorage();
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error importing customer data:', error);
      return false;
    }
  }

  // Clear all customer data
  clearAllData(): void {
    this.customers = [];
    this.customerOrders = [];
    localStorage.removeItem('restaurant_customers');
    localStorage.removeItem('customer_orders');
  }

  // Debug function to check storage state
  debugStorageState(): void {
    console.log('🔍 [customerStorage] Debug Storage State:');
    console.log('  - Customers in memory:', this.customers.length);
    console.log('  - Orders in memory:', this.customerOrders.length);
    console.log('  - localStorage customers:', localStorage.getItem('restaurant_customers') ? 'EXISTS' : 'NOT FOUND');
    console.log('  - localStorage orders:', localStorage.getItem('customer_orders') ? 'EXISTS' : 'NOT FOUND');
    
    if (this.customers.length > 0) {
      console.log('  - Customer details:', this.customers.map(c => ({
        name: c.name,
        totalOrders: c.totalOrders,
        totalSpent: c.totalSpent
      })));
    }
    
    if (this.customerOrders.length > 0) {
      console.log('  - Order details:', this.customerOrders.map(o => ({
        customerId: o.customerId,
        orderId: o.orderId,
        amount: o.amount
      })));
    }
  }
}

// Export singleton instance
export const customerManager = CustomerManager.getInstance();

// Utility functions
export const formatCustomerName = (customer: Customer): string => {
  return customer.name;
};

export const formatCustomerInfo = (customer: Customer): string => {
  const parts = [customer.name];
  if (customer.phone) parts.push(customer.phone);
  return parts.join(' • ');
};

export const getCustomerDisplayName = (customer: Customer): string => {
  let displayName = customer.name;
  if (customer.isRegular) {
    displayName += ' ⭐';
  }
  return displayName;
};
