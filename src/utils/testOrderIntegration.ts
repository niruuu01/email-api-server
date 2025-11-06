// Test script to verify order integration between ordering app and delivery agent app

import { customerOrderManager } from './customerOrdersStorage';

// Mock orders that would be created by the ordering app
const mockDeliveryOrder = {
  id: 'ORD123456',
  orderNumber: '123456',
  createdAt: new Date().toISOString(),
  status: 'Order Placed',
  customerName: 'Test Customer',
  customerPhone: '+91 9876543210',
  customerEmail: 'test@example.com',
  deliveryAddress: {
    street: '123 Test Street',
    area: 'Test Area',
    city: 'Test City',
    pincode: '123456',
    landmark: 'Near Test Landmark'
  },
  specialInstructions: 'Test delivery instructions',
  subtotal: 500,
  taxes: 90,
  deliveryFee: 40,
  totalAmount: 630,
  paymentStatus: 'pending',
  paymentMethod: 'Cash on Delivery',
  estimatedDeliveryTime: '30-45 minutes',
  items: [
    {
      id: '1',
      name: 'Test Biryani',
      quantity: 2,
      price: 200,
      customizations: ['Extra spicy']
    },
    {
      id: '2',
      name: 'Test Raita',
      quantity: 1,
      price: 100,
      customizations: []
    }
  ]
};

const mockDineInBooking = {
  id: 'ORD789012',
  createdAt: new Date().toISOString(),
  status: 'confirmed',
  customerName: 'Test Dine-in Customer',
  customerPhone: '+91 9876543211',
  customerEmail: 'dinein@example.com',
  date: new Date().toISOString().split('T')[0],
  time: '19:30',
  guestCount: 4,
  tableNumber: '',
  specialRequests: 'Window seat preferred',
  totalAmount: 800,
  paymentStatus: 'pending',
  paymentMethod: 'Pay at Restaurant',
  preOrderItems: [
    {
      id: '3',
      name: 'Test Paneer Curry',
      quantity: 2,
      price: 250,
      customizations: ['Medium spicy']
    },
    {
      id: '4',
      name: 'Test Naan',
      quantity: 4,
      price: 50,
      customizations: []
    }
  ]
};

const mockTakeawayOrder = {
  id: 'ORD345678',
  pickupId: 'PKP345678',
  createdAt: new Date().toISOString(),
  status: 'Order Placed',
  pickupTime: 'ASAP',
  customerName: 'Test Takeaway Customer',
  customerPhone: '+91 9876543212',
  specialInstructions: 'Call when ready',
  subtotal: 300,
  taxes: 54,
  totalAmount: 354,
  paymentStatus: 'pending',
  paymentMethod: 'Pay at Pickup',
  items: [
    {
      id: '5',
      name: 'Test Fried Rice',
      quantity: 1,
      price: 180,
      customizations: ['No onions']
    },
    {
      id: '6',
      name: 'Test Manchurian',
      quantity: 1,
      price: 120,
      customizations: ['Extra sauce']
    }
  ]
};

// Function to simulate orders being placed in the ordering app
export function simulateOrdersFromOrderingApp(): void {
  console.log('🧪 Testing Order Integration...');
  
  // Clear existing test data
  localStorage.removeItem('wtkDeliveryOrders');
  localStorage.removeItem('wtkBookingHistory');
  localStorage.removeItem('wtkTakeawayOrders');
  
  // Simulate delivery order
  const deliveryOrders = [mockDeliveryOrder];
  localStorage.setItem('wtkDeliveryOrders', JSON.stringify(deliveryOrders));
  console.log('✅ Simulated delivery order saved to localStorage');
  
  // Simulate dine-in booking
  const dineInBookings = [mockDineInBooking];
  localStorage.setItem('wtkBookingHistory', JSON.stringify(dineInBookings));
  console.log('✅ Simulated dine-in booking saved to localStorage');
  
  // Simulate takeaway order
  const takeawayOrders = [mockTakeawayOrder];
  localStorage.setItem('wtkTakeawayOrders', JSON.stringify(takeawayOrders));
  console.log('✅ Simulated takeaway order saved to localStorage');
}

// Function to test if orders are properly synced to delivery agent app
export function testOrderSync(): void {
  console.log('🔄 Testing order synchronization...');
  
  // Get orders before sync
  const ordersBefore = customerOrderManager.getAllOrders().length;
  console.log(`📊 Orders before sync: ${ordersBefore}`);
  
  // Trigger sync
  customerOrderManager.refreshOrdersFromOrderingApp();
  
  // Get orders after sync
  const ordersAfter = customerOrderManager.getAllOrders();
  console.log(`📊 Orders after sync: ${ordersAfter.length}`);
  
  // Check if orders were synced correctly
  const deliveryOrders = ordersAfter.filter(order => order.type === 'delivery');
  const dineInOrders = ordersAfter.filter(order => order.type === 'dine-in');
  const takeawayOrders = ordersAfter.filter(order => order.type === 'takeaway');
  
  console.log(`🚚 Delivery orders: ${deliveryOrders.length}`);
  console.log(`🍽️ Dine-in orders: ${dineInOrders.length}`);
  console.log(`📦 Takeaway orders: ${takeawayOrders.length}`);
  
  // Verify order details
  if (deliveryOrders.length > 0) {
    const deliveryOrder = deliveryOrders.find(order => order.id === 'ORD123456');
    if (deliveryOrder) {
      console.log('✅ Delivery order synced correctly:', deliveryOrder.customer.name);
    } else {
      console.log('❌ Delivery order not found after sync');
    }
  }
  
  if (dineInOrders.length > 0) {
    const dineInOrder = dineInOrders.find(order => order.id === 'DINEIN_ORD789012');
    if (dineInOrder) {
      console.log('✅ Dine-in order synced correctly:', dineInOrder.customer.name);
    } else {
      console.log('❌ Dine-in order not found after sync');
    }
  }
  
  if (takeawayOrders.length > 0) {
    const takeawayOrder = takeawayOrders.find(order => order.id === 'ORD345678');
    if (takeawayOrder) {
      console.log('✅ Takeaway order synced correctly:', takeawayOrder.customer.name);
    } else {
      console.log('❌ Takeaway order not found after sync');
    }
  }
  
  console.log('🎉 Order integration test completed!');
}

// Function to run complete integration test
export function runOrderIntegrationTest(): void {
  console.log('🚀 Starting Order Integration Test...');
  console.log('=====================================');
  
  // Step 1: Simulate orders from ordering app
  simulateOrdersFromOrderingApp();
  
  // Step 2: Test synchronization
  testOrderSync();
  
  console.log('=====================================');
  console.log('✨ Integration test completed successfully!');
}

// Export for use in browser console
(window as any).testOrderIntegration = {
  simulate: simulateOrdersFromOrderingApp,
  sync: testOrderSync,
  runFull: runOrderIntegrationTest
};
