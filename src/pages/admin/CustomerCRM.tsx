import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Search, Edit, Trash2, Phone, Mail, MapPin, User, Calendar, DollarSign, ShoppingBag, Star, Filter, Download, RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { customerManager, Customer, CustomerOrder } from '@/utils/customerStorage';
import { useToast } from '@/hooks/use-toast';
import CRMAIInsights from '@/components/crm/CRMAIInsights';

const CustomerCRM = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [filteredCustomers, setFilteredCustomers] = useState<Customer[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [isDetailsDialogOpen, setIsDetailsDialogOpen] = useState(false);
  const [customerOrders, setCustomerOrders] = useState<CustomerOrder[]>([]);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  
  const [newCustomerData, setNewCustomerData] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    notes: ''
  });

  const [editCustomerData, setEditCustomerData] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    notes: ''
  });

  // Load customers on component mount and when component becomes visible
  useEffect(() => {
    loadCustomers();
    
    // Add event listener for storage changes (when new orders are added)
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === 'restaurant_customers' || event.key === 'customer_orders') {
        console.log('🔄 [CustomerCRM] Storage change detected:', event.key);
        loadCustomers();
        
        // If a customer is selected, refresh their details too
        if (selectedCustomer) {
          const updatedCustomer = customerManager.getCustomerById(selectedCustomer.id);
          if (updatedCustomer) {
            setSelectedCustomer(updatedCustomer);
            const orders = customerManager.getCustomerOrders(updatedCustomer.id);
            setCustomerOrders(orders);
            console.log('✅ [CustomerCRM] Refreshed selected customer after storage change:', updatedCustomer.name);
          }
        }
      }
    };
    
    window.addEventListener('storage', handleStorageChange);
    
    // Also listen for custom events that might indicate new orders
    const handleCustomerOrderAdded = (event: CustomEvent) => {
      console.log('🔄 [CustomerCRM] Customer order added event received:', event.detail);
      loadCustomers();
      
      // If the order was for the currently selected customer, refresh their details
      if (selectedCustomer && event.detail?.customerId === selectedCustomer.id) {
        const updatedCustomer = customerManager.getCustomerById(selectedCustomer.id);
        if (updatedCustomer) {
          setSelectedCustomer(updatedCustomer);
          const orders = customerManager.getCustomerOrders(updatedCustomer.id);
          setCustomerOrders(orders);
          console.log('✅ [CustomerCRM] Refreshed selected customer after order added:', updatedCustomer.name);
        }
      }
    };
    
    window.addEventListener('customerOrderAdded', handleCustomerOrderAdded as EventListener);
    
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('customerOrderAdded', handleCustomerOrderAdded as EventListener);
    };
  }, [selectedCustomer]);

  // Handle ESC key to close dialogs and navigate back
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        console.log('⌨️ [CustomerCRM] ESC key pressed');
        
        // Close any open dialogs first
        if (isAddDialogOpen) {
          setIsAddDialogOpen(false);
          return;
        }
        
        if (isEditDialogOpen) {
          setIsEditDialogOpen(false);
          setEditingCustomer(null);
          return;
        }
        
        // If no dialogs are open, navigate back to dashboard
        console.log('🏠 [CustomerCRM] Navigating back to dashboard');
        navigate('/admin/dashboard');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [navigate, isAddDialogOpen, isEditDialogOpen]);

  // Filter customers based on search and filter criteria
  useEffect(() => {
    let filtered = [...customers];

    // Apply search filter
    if (searchQuery.trim()) {
      filtered = filtered.filter(customer =>
        customer.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        customer.phone?.includes(searchQuery) ||
        customer.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        customer.address?.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    // Apply type filter
    switch (filterType) {
      case 'regular':
        filtered = filtered.filter(customer => customer.isRegular);
        break;
      case 'new':
        filtered = filtered.filter(customer => customer.totalOrders === 0);
        break;
      case 'frequent':
        filtered = filtered.filter(customer => customer.totalOrders >= 5);
        break;
      case 'high-value':
        filtered = filtered.filter(customer => customer.totalSpent >= 1000);
        break;
    }

    // Apply sorting
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name);
        case 'totalSpent':
          return b.totalSpent - a.totalSpent;
        case 'totalOrders':
          return b.totalOrders - a.totalOrders;
        case 'lastVisit':
          return new Date(b.lastVisit).getTime() - new Date(a.lastVisit).getTime();
        default:
          return 0;
      }
    });

    setFilteredCustomers(filtered);
  }, [customers, searchQuery, filterType, sortBy]);

  const loadCustomers = () => {
    console.log('🔄 [CustomerCRM] Loading customers...');
    const allCustomers = customerManager.getAllCustomers();
    console.log('✅ [CustomerCRM] Loaded customers:', allCustomers.length);
    console.log('📊 [CustomerCRM] Customer data:', allCustomers.map(c => ({
      name: c.name,
      totalOrders: c.totalOrders,
      totalSpent: c.totalSpent,
      lastVisit: c.lastVisit
    })));
    setCustomers(allCustomers);
    
    // Load all customer orders for AI analysis
    loadAllCustomerOrders(allCustomers);
  };

  const loadAllCustomerOrders = (customersList: Customer[]) => {
    console.log('🔄 [CustomerCRM] Loading all customer orders...');
    const allOrders: CustomerOrder[] = [];
    
    // Get orders for each customer
    customersList.forEach(customer => {
      const customerOrders = customerManager.getCustomerOrders(customer.id);
      allOrders.push(...customerOrders);
    });
    
    console.log('✅ [CustomerCRM] Loaded all customer orders:', allOrders.length);
    setCustomerOrders(allOrders);
  };

  const forceRefresh = () => {
    console.log('🔄 [CustomerCRM] Force refreshing all data...');
    // Reload customers from storage
    loadCustomers();
    
    // If a customer is selected, refresh their details too
    if (selectedCustomer) {
      const updatedCustomer = customerManager.getCustomerById(selectedCustomer.id);
      if (updatedCustomer) {
        setSelectedCustomer(updatedCustomer);
        const orders = customerManager.getCustomerOrders(updatedCustomer.id);
        setCustomerOrders(orders);
        console.log('✅ [CustomerCRM] Refreshed selected customer:', updatedCustomer.name);
      }
    }
    
    toast({
      title: "Data Refreshed",
      description: "Customer data has been refreshed from storage"
    });
  };





  const handleAddCustomer = () => {
    if (!newCustomerData.name.trim()) {
      toast({
        title: "Error",
        description: "Customer name is required",
        variant: "destructive"
      });
      return;
    }

    // Check if customer already exists
    const existingCustomer = customerManager.getCustomerByName(newCustomerData.name);
    if (existingCustomer) {
      toast({
        title: "Error",
        description: "Customer with this name already exists",
        variant: "destructive"
      });
      return;
    }

    try {
      const newCustomer = customerManager.addCustomer({
        name: newCustomerData.name.trim(),
        phone: newCustomerData.phone.trim() || undefined,
        email: newCustomerData.email.trim() || undefined,
        address: newCustomerData.address.trim() || undefined,
        notes: newCustomerData.notes.trim() || undefined
      });

      toast({
        title: "Success",
        description: "Customer added successfully"
      });

      setNewCustomerData({ name: '', phone: '', email: '', address: '', notes: '' });
      setIsAddDialogOpen(false);
      loadCustomers();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to add customer",
        variant: "destructive"
      });
    }
  };

  const handleEditCustomer = (customer: Customer) => {
    setEditingCustomer(customer);
    setEditCustomerData({
      name: customer.name,
      phone: customer.phone || '',
      email: customer.email || '',
      address: customer.address || '',
      notes: customer.notes || ''
    });
    setIsEditDialogOpen(true);
  };

  const handleUpdateCustomer = () => {
    if (!editingCustomer) return;

    try {
      customerManager.updateCustomer(editingCustomer.id, {
        name: editCustomerData.name.trim(),
        phone: editCustomerData.phone.trim() || undefined,
        email: editCustomerData.email.trim() || undefined,
        address: editCustomerData.address.trim() || undefined,
        notes: editCustomerData.notes.trim() || undefined
      });

      toast({
        title: "Success",
        description: "Customer updated successfully"
      });

      setIsEditDialogOpen(false);
      setEditingCustomer(null);
      loadCustomers();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update customer",
        variant: "destructive"
      });
    }
  };

  const handleDeleteCustomer = (customer: Customer) => {
    if (window.confirm(`Are you sure you want to delete customer "${customer.name}"?`)) {
      try {
        customerManager.deleteCustomer(customer.id);
        toast({
          title: "Success",
          description: "Customer deleted successfully"
        });
        loadCustomers();
      } catch (error) {
        toast({
          title: "Error",
          description: "Failed to delete customer",
          variant: "destructive"
        });
      }
    }
  };

  const handleViewCustomerDetails = (customer: Customer) => {
    console.log('👀 [CustomerCRM] Viewing customer details:', customer.name);
    setSelectedCustomer(customer);
    const orders = customerManager.getCustomerOrders(customer.id);
    console.log('📋 [CustomerCRM] Customer orders:', orders.length, 'orders found');
    setCustomerOrders(orders);
    setIsDetailsDialogOpen(true);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR'
    }).format(amount);
  };

  const exportCustomers = () => {
    const csvContent = [
      ['Name', 'Phone', 'Email', 'Address', 'Total Orders', 'Total Spent', 'Last Visit', 'Regular Customer'],
      ...customers.map(customer => [
        customer.name,
        customer.phone || '',
        customer.email || '',
        customer.address || '',
        customer.totalOrders.toString(),
        customer.totalSpent.toString(),
        formatDate(customer.lastVisit),
        customer.isRegular ? 'Yes' : 'No'
      ])
    ].map(row => row.join(',')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `customers-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);

    toast({
      title: "Success",
      description: "Customers exported successfully"
    });
  };

  const getCustomerStatus = (customer: Customer) => {
    if (customer.isRegular) return { label: 'Regular', color: 'bg-green-100 text-green-800' };
    if (customer.totalOrders >= 5) return { label: 'Frequent', color: 'bg-blue-100 text-blue-800' };
    if (customer.totalSpent >= 1000) return { label: 'High Value', color: 'bg-purple-100 text-purple-800' };
    if (customer.totalOrders === 0) return { label: 'New', color: 'bg-yellow-100 text-yellow-800' };
    return { label: 'Active', color: 'bg-gray-100 text-gray-800' };
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-10">
        <div className="px-4 py-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigate('/admin/dashboard')}
                className="shrink-0 h-10 w-10"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-gray-900 truncate">Customer CRM</h1>
              </div>
            </div>

            <div className="flex items-center gap-2 justify-end shrink-0 overflow-x-auto whitespace-nowrap">
              <Button onClick={exportCustomers} variant="outline" size="sm" className="h-10 px-3 whitespace-nowrap">
                <Download className="h-4 w-4 mr-2" />
                Export
              </Button>
              <Button onClick={forceRefresh} variant="outline" size="sm" className="h-10 px-3 whitespace-nowrap">
                <RefreshCw className="h-4 w-4 mr-2" />
                Refresh
              </Button>
              <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" className="h-10 px-3 whitespace-nowrap">
                    <Plus className="h-4 w-4 mr-2" />
                    Add Customer
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle>Add New Customer</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="name">Name *</Label>
                      <Input
                        id="name"
                        value={newCustomerData.name}
                        onChange={(e) => setNewCustomerData({ ...newCustomerData, name: e.target.value })}
                        placeholder="Enter customer name"
                      />
                    </div>
                    <div>
                      <Label htmlFor="phone">Phone</Label>
                      <Input
                        id="phone"
                        value={newCustomerData.phone}
                        onChange={(e) => setNewCustomerData({ ...newCustomerData, phone: e.target.value })}
                        placeholder="Enter phone number"
                      />
                    </div>
                    <div>
                      <Label htmlFor="email">Email</Label>
                      <Input
                        id="email"
                        type="email"
                        value={newCustomerData.email}
                        onChange={(e) => setNewCustomerData({ ...newCustomerData, email: e.target.value })}
                        placeholder="Enter email address"
                      />
                    </div>
                    <div>
                      <Label htmlFor="address">Address</Label>
                      <Textarea
                        id="address"
                        value={newCustomerData.address}
                        onChange={(e) => setNewCustomerData({ ...newCustomerData, address: e.target.value })}
                        placeholder="Enter address"
                        rows={3}
                      />
                    </div>
                    <div>
                      <Label htmlFor="notes">Notes</Label>
                      <Textarea
                        id="notes"
                        value={newCustomerData.notes}
                        onChange={(e) => setNewCustomerData({ ...newCustomerData, notes: e.target.value })}
                        placeholder="Additional notes"
                        rows={2}
                      />
                    </div>
                    <div className="flex justify-end space-x-2">
                      <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                        Cancel
                      </Button>
                      <Button onClick={handleAddCustomer}>
                        Add Customer
                      </Button>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>
      </div>

      <div className="p-6">
        <Tabs defaultValue="customers" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="customers">Customer Management</TabsTrigger>
            <TabsTrigger value="ai-insights">AI Insights</TabsTrigger>
          </TabsList>
          
          <TabsContent value="customers" className="mt-6">
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              {/* Main Content */}
              <div className="lg:col-span-3">
            {/* Filters and Search */}
            <div className="bg-white rounded-lg shadow-sm p-4 mb-6">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                    <Input
                      placeholder="Search customers by name, phone, email, or address..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Select value={filterType} onValueChange={setFilterType}>
                    <SelectTrigger className="w-40">
                      <Filter className="h-4 w-4 mr-2" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Customers</SelectItem>
                      <SelectItem value="regular">Regular</SelectItem>
                      <SelectItem value="new">New</SelectItem>
                      <SelectItem value="frequent">Frequent</SelectItem>
                      <SelectItem value="high-value">High Value</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={sortBy} onValueChange={setSortBy}>
                    <SelectTrigger className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="name">Sort by Name</SelectItem>
                      <SelectItem value="totalSpent">Sort by Spending</SelectItem>
                      <SelectItem value="totalOrders">Sort by Orders</SelectItem>
                      <SelectItem value="lastVisit">Sort by Last Visit</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* Customer List */}
            <div className="space-y-4">
              {filteredCustomers.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <User className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">No customers found</h3>
                    <p className="text-gray-600">
                      {searchQuery ? 'Try adjusting your search criteria' : 'Add your first customer to get started'}
                    </p>
                  </CardContent>
                </Card>
              ) : (
                filteredCustomers.map((customer) => {
                  const status = getCustomerStatus(customer);
                  return (
                    <Card key={customer.id} className="hover:shadow-md transition-shadow">
                      <CardContent className="p-6">
                        <div className="flex items-center justify-between">
                          <div className="flex-1">
                            <div className="flex items-center space-x-3 mb-2">
                              <h3 className="text-lg font-semibold text-gray-900">{customer.name}</h3>
                              <Badge className={status.color}>{status.label}</Badge>
                              {customer.isRegular && <Star className="h-4 w-4 text-yellow-500 fill-current" />}
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-gray-600">
                              <div className="space-y-1">
                                {customer.phone && (
                                  <div className="flex items-center space-x-2">
                                    <Phone className="h-4 w-4" />
                                    <span>{customer.phone}</span>
                                  </div>
                                )}
                                {customer.email && (
                                  <div className="flex items-center space-x-2">
                                    <Mail className="h-4 w-4" />
                                    <span>{customer.email}</span>
                                  </div>
                                )}
                                {customer.address && (
                                  <div className="flex items-center space-x-2">
                                    <MapPin className="h-4 w-4" />
                                    <span className="truncate">{customer.address}</span>
                                  </div>
                                )}
                              </div>
                              
                              <div className="space-y-1">
                                <div className="flex items-center space-x-2">
                                  <ShoppingBag className="h-4 w-4" />
                                  <span>{customer.totalOrders} orders</span>
                                </div>
                                <div className="flex items-center space-x-2">
                                  <DollarSign className="h-4 w-4" />
                                  <span>{formatCurrency(customer.totalSpent)}</span>
                                </div>
                                <div className="flex items-center space-x-2">
                                  <Calendar className="h-4 w-4" />
                                  <span>Last visit: {formatDate(customer.lastVisit)}</span>
                                </div>
                              </div>
                            </div>
                            
                            {customer.notes && (
                              <div className="mt-3 p-2 bg-gray-50 rounded text-sm text-gray-700">
                                <strong>Notes:</strong> {customer.notes}
                              </div>
                            )}
                          </div>
                          
                          <div className="flex flex-col space-y-2 ml-4">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleViewCustomerDetails(customer)}
                            >
                              View Details
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleEditCustomer(customer)}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleDeleteCustomer(customer)}
                              className="text-red-600 hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </div>
          </div>

          {/* Sidebar - Customer Details */}
          <div className="lg:col-span-1">
            {selectedCustomer ? (
              <Card className="sticky top-6">
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <User className="h-5 w-5" />
                    <span>Customer Details</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <h3 className="font-semibold text-lg">{selectedCustomer.name}</h3>
                    {selectedCustomer.isRegular && (
                      <Badge className="bg-green-100 text-green-800 mt-1">Regular Customer ⭐</Badge>
                    )}
                  </div>
                  
                  <div className="space-y-2 text-sm">
                    {selectedCustomer.phone && (
                      <div className="flex items-center space-x-2">
                        <Phone className="h-4 w-4 text-gray-400" />
                        <span>{selectedCustomer.phone}</span>
                      </div>
                    )}
                    {selectedCustomer.email && (
                      <div className="flex items-center space-x-2">
                        <Mail className="h-4 w-4 text-gray-400" />
                        <span>{selectedCustomer.email}</span>
                      </div>
                    )}
                    {selectedCustomer.address && (
                      <div className="flex items-center space-x-2">
                        <MapPin className="h-4 w-4 text-gray-400" />
                        <span className="text-xs">{selectedCustomer.address}</span>
                      </div>
                    )}
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                    <div className="text-center">
                      <div className="text-2xl font-bold text-blue-600">{selectedCustomer.totalOrders}</div>
                      <div className="text-xs text-gray-600">Total Orders</div>
                    </div>
                    <div className="text-center">
                      <div className="text-2xl font-bold text-green-600">{formatCurrency(selectedCustomer.totalSpent)}</div>
                      <div className="text-xs text-gray-600">Total Spent</div>
                    </div>
                  </div>
                  
                  {selectedCustomer.notes && (
                    <div className="pt-4 border-t">
                      <h4 className="font-medium text-sm mb-2">Notes</h4>
                      <p className="text-sm text-gray-600">{selectedCustomer.notes}</p>
                    </div>
                  )}
                  
                  <div className="pt-4 border-t">
                    <h4 className="font-medium text-sm mb-2">Recent Orders</h4>
                    <div className="space-y-3 max-h-60 overflow-y-auto">
                      {customerOrders.length === 0 ? (
                        <p className="text-sm text-gray-500">No orders yet</p>
                      ) : (
                        customerOrders.slice(0, 5).map((order) => (
                          <div key={order.orderId} className="text-xs bg-gray-50 p-3 rounded border">
                            <div className="flex justify-between items-start mb-2">
                              <div className="font-medium">Order #{order.orderId}</div>
                              <div className="text-gray-600">{formatDate(order.date)}</div>
                            </div>
                            <div className="text-gray-600 mb-2">{formatCurrency(order.amount)}</div>
                            {order.items && order.items.length > 0 && (
                              <div className="space-y-1">
                                <div className="text-gray-500 text-xs font-medium">Items:</div>
                                {order.items.map((item, index) => (
                                  <div key={index} className="text-gray-600 text-xs pl-2">
                                    • {item.name} (Qty: {item.quantity}) - {formatCurrency(item.price)}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="p-6 text-center">
                  <User className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">Select a Customer</h3>
                  <p className="text-gray-600">Click "View Details" on any customer to see their information and order history</p>
                </CardContent>
              </Card>
            )}
              </div>
            </div>
          </TabsContent>
          
          <TabsContent value="ai-insights" className="mt-6">
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              {/* Customer Selection Sidebar */}
              <div className="lg:col-span-1">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Select Customer</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Choose a customer to generate personalized AI insights
                    </p>
                  </CardHeader>
                  <CardContent>
                    {/* Search Input */}
                    <div className="mb-4">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                        <Input
                          placeholder="Search customers..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="pl-10 pr-10"
                        />
                        {searchQuery && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="absolute right-1 top-1/2 transform -translate-y-1/2 h-6 w-6 p-0"
                            onClick={() => setSearchQuery('')}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                      {searchQuery && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {filteredCustomers.length} customer{filteredCustomers.length !== 1 ? 's' : ''} found
                        </p>
                      )}
                    </div>
                    
                    <div className="space-y-2 max-h-80 overflow-y-auto">
                      {filteredCustomers.length === 0 ? (
                        <p className="text-sm text-muted-foreground text-center py-4">
                          {searchQuery ? 'No customers found matching your search.' : 'No customers found. Add customers first.'}
                        </p>
                      ) : (
                        filteredCustomers.map((customer) => {
                          const status = getCustomerStatus(customer);
                          
                          // Highlight search matches in customer name
                          const highlightSearchMatch = (text: string, searchTerm: string) => {
                            if (!searchTerm) return text;
                            const regex = new RegExp(`(${searchTerm})`, 'gi');
                            return text.split(regex).map((part, index) => 
                              regex.test(part) ? (
                                <mark key={index} className="bg-yellow-200 px-1 rounded">
                                  {part}
                                </mark>
                              ) : part
                            );
                          };
                          
                          return (
                            <div
                              key={customer.id}
                              className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                                selectedCustomer?.id === customer.id
                                  ? 'bg-blue-50 border-blue-200'
                                  : 'hover:bg-gray-50'
                              }`}
                              onClick={() => setSelectedCustomer(customer)}
                            >
                              <div className="flex items-center justify-between mb-1">
                                <h4 className="font-medium text-sm">
                                  {highlightSearchMatch(customer.name, searchQuery)}
                                </h4>
                                <Badge className={`text-xs ${status.color}`}>
                                  {status.label}
                                </Badge>
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {customer.totalOrders} orders • {formatCurrency(customer.totalSpent)}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                Last visit: {formatDate(customer.lastVisit)}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
              
              {/* AI Insights Main Content */}
              <div className="lg:col-span-3">
                <CRMAIInsights 
                  customers={customers}
                  customerOrders={customerOrders}
                  selectedCustomer={selectedCustomer}
                  menuData={JSON.parse(localStorage.getItem('wokKaTadkaMenuData') || '{}')}
                />
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Edit Customer Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Customer</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="edit-name">Name *</Label>
              <Input
                id="edit-name"
                value={editCustomerData.name}
                onChange={(e) => setEditCustomerData({ ...editCustomerData, name: e.target.value })}
                placeholder="Enter customer name"
              />
            </div>
            <div>
              <Label htmlFor="edit-phone">Phone</Label>
              <Input
                id="edit-phone"
                value={editCustomerData.phone}
                onChange={(e) => setEditCustomerData({ ...editCustomerData, phone: e.target.value })}
                placeholder="Enter phone number"
              />
            </div>
            <div>
              <Label htmlFor="edit-email">Email</Label>
              <Input
                id="edit-email"
                type="email"
                value={editCustomerData.email}
                onChange={(e) => setEditCustomerData({ ...editCustomerData, email: e.target.value })}
                placeholder="Enter email address"
              />
            </div>
            <div>
              <Label htmlFor="edit-address">Address</Label>
              <Textarea
                id="edit-address"
                value={editCustomerData.address}
                onChange={(e) => setEditCustomerData({ ...editCustomerData, address: e.target.value })}
                placeholder="Enter address"
                rows={3}
              />
            </div>
            <div>
              <Label htmlFor="edit-notes">Notes</Label>
              <Textarea
                id="edit-notes"
                value={editCustomerData.notes}
                onChange={(e) => setEditCustomerData({ ...editCustomerData, notes: e.target.value })}
                placeholder="Additional notes"
                rows={2}
              />
            </div>
            <div className="flex justify-end space-x-2">
              <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleUpdateCustomer}>
                Update Customer
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* View Customer Details Dialog */}
      <Dialog open={isDetailsDialogOpen} onOpenChange={setIsDetailsDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Customer Details</DialogTitle>
          </DialogHeader>
          {selectedCustomer && (
            <div className="space-y-3 text-sm text-gray-700">
              <div className="text-lg font-semibold text-gray-900">{selectedCustomer.name}</div>
              {selectedCustomer.isRegular && (
                <Badge className="bg-green-100 text-green-800">Regular Customer ⭐</Badge>
              )}
              {selectedCustomer.phone && (
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-gray-400" />
                  <span>{selectedCustomer.phone}</span>
                </div>
              )}
              {selectedCustomer.email && (
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-gray-400" />
                  <span>{selectedCustomer.email}</span>
                </div>
              )}
              {selectedCustomer.address && (
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-gray-400" />
                  <span className="truncate">{selectedCustomer.address}</span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4 text-blue-600" />
                  <span className="font-medium">{selectedCustomer.totalOrders} orders</span>
                </div>
                <div className="flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-green-600" />
                  <span className="font-medium">{formatCurrency(selectedCustomer.totalSpent)}</span>
                </div>
              </div>
              {selectedCustomer.notes && (
                <div className="p-3 bg-gray-50 rounded">
                  <strong>Notes:</strong> {selectedCustomer.notes}
                </div>
              )}
              <div className="pt-2 border-t">
                <h4 className="font-medium text-sm mb-2">Recent Orders</h4>
                <div className="space-y-3 max-h-56 overflow-y-auto">
                  {customerOrders.length === 0 ? (
                    <p className="text-sm text-gray-500">No orders yet</p>
                  ) : (
                    customerOrders.slice(0, 5).map((order) => (
                      <div key={order.orderId} className="text-xs bg-gray-50 p-3 rounded border">
                        <div className="flex justify-between items-start mb-2">
                          <div className="font-medium">Order #{order.orderId}</div>
                          <div className="text-gray-600">{formatDate(order.date)}</div>
                        </div>
                        <div className="text-gray-600 mb-2">{formatCurrency(order.amount)}</div>
                        {order.items && order.items.length > 0 && (
                          <div className="space-y-1">
                            <div className="text-gray-500 text-xs font-medium">Items:</div>
                            {order.items.map((item, index) => (
                              <div key={index} className="text-gray-600 text-xs pl-2">
                                • {item.name} (Qty: {item.quantity}) - {formatCurrency(item.price)}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CustomerCRM;
