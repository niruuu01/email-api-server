import React, { useState, useEffect, useRef } from 'react';
import { Search, Plus, User, Phone, Star, X, Edit } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogOverlay,
} from '@/components/ui/dialog';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import { Customer, customerManager, getCustomerDisplayName } from '@/utils/customerStorage';

interface CustomerSelectionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onCustomerSelect: (customer: Customer | null) => void;
  title?: string;
  description?: string;
  showEditButtons?: boolean;
  showPhoneNumbers?: boolean;
}

const CustomerSelectionDialog: React.FC<CustomerSelectionDialogProps> = ({
  isOpen,
  onClose,
  onCustomerSelect,
  title = "Select Customer",
  description = "Choose an existing customer or add a new one for this order",
  showEditButtons = true,
  showPhoneNumbers = true
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [filteredCustomers, setFilteredCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [isEditingCustomer, setIsEditingCustomer] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [newCustomerData, setNewCustomerData] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    notes: ''
  });
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [activeTab, setActiveTab] = useState('all');
  const [focusedElement, setFocusedElement] = useState<'tabs' | 'search' | 'customers'>('search');
  const [editFormFocusedField, setEditFormFocusedField] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const formFieldRefs = {
    name: useRef<HTMLInputElement>(null),
    phone: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    address: useRef<HTMLInputElement>(null),
    notes: useRef<HTMLInputElement>(null)
  };

  useEffect(() => {
    if (isOpen) {
      loadCustomers();
      setSearchQuery('');
      setSelectedCustomer(null);
      setIsAddingNew(false);
      setNewCustomerData({ name: '', phone: '', email: '', address: '', notes: '' });
    }
  }, [isOpen]);

  useEffect(() => {
    if (searchQuery.trim()) {
      const filtered = customerManager.searchCustomers(searchQuery);
      setFilteredCustomers(filtered);
    } else {
      setFilteredCustomers(customers);
    }
  }, [searchQuery, customers]);

  const loadCustomers = () => {
    const allCustomers = customerManager.getAllCustomers();
    setCustomers(allCustomers);
    setFilteredCustomers(allCustomers);
  };

  const handleCustomerSelect = (customer: Customer) => {
    console.log('🎯 [CustomerSelectionDialog] Customer selected:', {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      totalOrders: customer.totalOrders,
      totalSpent: customer.totalSpent
    });
    setSelectedCustomer(customer);
  };

  const handleConfirmSelection = () => {
    console.log('✅ [CustomerSelectionDialog] Confirming selection:', {
      selectedCustomer: selectedCustomer ? {
        id: selectedCustomer.id,
        name: selectedCustomer.name,
        phone: selectedCustomer.phone,
        email: selectedCustomer.email,
        totalOrders: selectedCustomer.totalOrders,
        totalSpent: selectedCustomer.totalSpent
      } : null
    });
    onCustomerSelect(selectedCustomer);
    onClose();
  };

  const handleSkipCustomer = () => {
    console.log('⏭️ [CustomerSelectionDialog] Skipping customer selection');
    onCustomerSelect(null);
    onClose();
  };

  // Separate keyboard handler for form states to prevent event bubbling issues
  useEffect(() => {
    if (!isOpen || (!isAddingNew && !isEditingCustomer)) return;

    const handleFormKeyDown = (event: KeyboardEvent) => {
      console.log('Form keydown:', event.key, 'isAddingNew:', isAddingNew, 'isEditingCustomer:', isEditingCustomer);
      
      // Handle Tab+Enter for Add/Update Customer button
      if (event.key === 'Tab' && event.shiftKey === false) {
        // Tab pressed - focus will move to next field
        return;
      }
      
      // Handle Enter key for form submission
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        console.log('Enter key pressed in form');
        
        if (isEditingCustomer) {
          console.log('Calling handleUpdateCustomer');
          handleUpdateCustomer();
        } else if (isAddingNew) {
          console.log('Calling handleAddNewCustomer');
          handleAddNewCustomer();
        }
        return;
      }

      // Handle Ctrl+S for Add/Update Customer button (Save)
      if (event.ctrlKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        event.stopPropagation();
        console.log('Ctrl+S pressed in form');
        
        if (isEditingCustomer) {
          console.log('Calling handleUpdateCustomer');
          handleUpdateCustomer();
        } else if (isAddingNew) {
          console.log('Calling handleAddNewCustomer');
          handleAddNewCustomer();
        }
        return;
      }

      // Handle arrow keys for navigation
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        event.stopPropagation();
        
        const formFields = ['name', 'phone', 'email', 'address', 'notes'];
        
        if (event.key === 'ArrowUp') {
          setEditFormFocusedField(prev => Math.max(0, prev - 1));
        } else {
          setEditFormFocusedField(prev => Math.min(formFields.length - 1, prev + 1));
        }
        return;
      }

      // Handle Escape key
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        console.log('Escape pressed, closing form');
        
        setIsAddingNew(false);
        setIsEditingCustomer(false);
        setEditingCustomer(null);
        setFocusedElement('search');
        setTimeout(() => searchInputRef.current?.focus(), 100);
        return;
      }
    };

    // Add event listener with capture phase to intercept before Dialog component
    document.addEventListener('keydown', handleFormKeyDown, true);
    return () => document.removeEventListener('keydown', handleFormKeyDown, true);
  }, [isOpen, isAddingNew, isEditingCustomer, editFormFocusedField]);

  // Enhanced keyboard shortcuts for main dialog
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      // --- Handle global shortcuts first, regardless of focus/form state ---
      if (event.ctrlKey && event.key.toLowerCase() === 'i') {
        event.preventDefault();
        // If a form is open, close it first to ensure clean state
        if (isAddingNew || isEditingCustomer) {
          setIsAddingNew(false);
          setIsEditingCustomer(false);
          setEditingCustomer(null);
          setFocusedElement('search');
          setTimeout(() => searchInputRef.current?.focus(), 100);
        }
        handleSkipCustomer();
        return;
      }

      if (event.altKey && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        // If a form is open, close it first to ensure clean state
        if (isAddingNew || isEditingCustomer) {
          setIsAddingNew(false);
          setIsEditingCustomer(false);
          setEditingCustomer(null);
          setFocusedElement('search');
          setTimeout(() => searchInputRef.current?.focus(), 100);
        }
        setIsAddingNew(true);
        setEditFormFocusedField(0);
        return;
      }

      // --- Remaining logic for dialog navigation, only if not in an input and not in add/edit form ---

      // Don't handle navigation if forms are active (unless handled by global shortcuts above)
      if (isAddingNew || isEditingCustomer) {
        return;
      }

      // Auto-focus search when typing (if not already in an input)
      if (!event.ctrlKey && !event.altKey && event.key.length === 1 &&
          !(event.target instanceof HTMLInputElement)) {
        searchInputRef.current?.focus();
        return;
      }

      // Don't handle navigation when typing in other inputs
      if (event.target instanceof HTMLInputElement && event.target !== searchInputRef.current) {
        return;
      }

      // Handle navigation when in search input
      if (event.target instanceof HTMLInputElement && event.target === searchInputRef.current) {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setFocusedElement('customers');
          setSelectedIndex(0);
          if (filteredCustomers[0]) {
            setSelectedCustomer(filteredCustomers[0]);
          }
          searchInputRef.current?.blur();
          return;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          setFocusedElement('tabs');
          searchInputRef.current?.blur();
          return;
        }
        // Don't handle other keys when typing in search
        return;
      }

      switch (event.key) {
        case 'ArrowUp':
          event.preventDefault();
          if (focusedElement === 'customers') {
            setFocusedElement('tabs');
          } else if (focusedElement === 'search') {
            setFocusedElement('tabs');
          }
          break;
        case 'ArrowDown':
          event.preventDefault();
          if (focusedElement === 'tabs') {
            setFocusedElement('search');
            searchInputRef.current?.focus();
          } else if (focusedElement === 'search') {
            setFocusedElement('customers');
            setSelectedIndex(0);
            if (filteredCustomers[0]) {
              setSelectedCustomer(filteredCustomers[0]);
            }
          } else if (focusedElement === 'customers') {
            setSelectedIndex(prev => {
              const newIndex = Math.min(prev + 1, filteredCustomers.length - 1);
              if (filteredCustomers[newIndex]) {
                setSelectedCustomer(filteredCustomers[newIndex]);
              }
              return newIndex;
            });
          }
          break;
        case 'ArrowLeft':
          if (focusedElement === 'tabs') {
            event.preventDefault();
            const tabs = ['all', 'recent', 'regular'];
            const currentIndex = tabs.indexOf(activeTab);
            const newIndex = currentIndex > 0 ? currentIndex - 1 : tabs.length - 1;
            setActiveTab(tabs[newIndex]);
          }
          break;
        case 'ArrowRight':
          if (focusedElement === 'tabs') {
            event.preventDefault();
            const tabs = ['all', 'recent', 'regular'];
            const currentIndex = tabs.indexOf(activeTab);
            const newIndex = currentIndex < tabs.length - 1 ? currentIndex + 1 : 0;
            setActiveTab(tabs[newIndex]);
          }
          break;
        case 'Enter':
          event.preventDefault();
          if (focusedElement === 'customers' && selectedCustomer) {
            handleConfirmSelection();
          }
          break;
        case 'Escape':
          event.preventDefault();
          // If forms are open, go back one step instead of closing dialog
          if (isAddingNew || isEditingCustomer) {
            setIsAddingNew(false);
            setIsEditingCustomer(false);
            setEditingCustomer(null);
            setFocusedElement('search');
            setTimeout(() => searchInputRef.current?.focus(), 100);
          } else {
            // Only close dialog if no forms are open
            onClose();
          }
          break;
      }

      if (event.ctrlKey) {
        switch (event.key.toLowerCase()) {
          case 'e':
            event.preventDefault();
            if (focusedElement === 'customers' && selectedCustomer) {
              if (!isAddingNew && !isEditingCustomer) {
                handleEditCustomer(selectedCustomer);
                setEditFormFocusedField(0);
              }
            }
            break;
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredCustomers, selectedCustomer, selectedIndex, focusedElement, activeTab, isAddingNew, isEditingCustomer, editFormFocusedField]);

  // Update selectedIndex when filteredCustomers change
  useEffect(() => {
    setSelectedIndex(0);
    if (filteredCustomers.length > 0) {
      setSelectedCustomer(filteredCustomers[0]);
    }
  }, [filteredCustomers]);

  // Focus form field based on editFormFocusedField
  useEffect(() => {
    if (isAddingNew || isEditingCustomer) {
      const formFields = ['name', 'phone', 'email', 'address', 'notes'] as const;
      const fieldName = formFields[editFormFocusedField];
      if (fieldName && formFieldRefs[fieldName].current) {
        formFieldRefs[fieldName].current.focus();
      }
    } else if (focusedElement === 'search') {
      // Focus search when returning to main dialog
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
    }
  }, [editFormFocusedField, isAddingNew, isEditingCustomer, focusedElement]);

  const handleAddNewCustomer = () => {
    console.log('handleAddNewCustomer called with data:', newCustomerData);
    if (!newCustomerData.name.trim()) {
      console.log('Name is empty, returning');
      return;
    }

    // Check if customer with same name already exists
    const existingCustomer = customerManager.getCustomerByName(newCustomerData.name);
    if (existingCustomer) {
      console.log('Customer with same name exists, selecting existing');
      setSelectedCustomer(existingCustomer);
      setIsAddingNew(false);
      return;
    }

    console.log('Adding new customer');
    const newCustomer = customerManager.addCustomer({
      name: newCustomerData.name.trim(),
      phone: newCustomerData.phone.trim() || undefined,
      email: newCustomerData.email.trim() || undefined,
      address: newCustomerData.address.trim() || undefined,
      notes: newCustomerData.notes.trim() || undefined
    });

    setSelectedCustomer(newCustomer);
    setIsAddingNew(false);
    loadCustomers();
  };

  const handleNewCustomerInputChange = (field: string, value: string) => {
    setNewCustomerData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleEditCustomer = (customer: Customer, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    setEditingCustomer(customer);
    setNewCustomerData({
      name: customer.name,
      phone: customer.phone,
      email: customer.email || '',
      address: customer.address || '',
      notes: customer.notes || ''
    });
    setIsEditingCustomer(true);
  };

  const handleUpdateCustomer = () => {
    console.log('handleUpdateCustomer called with data:', newCustomerData);
    if (!editingCustomer || !newCustomerData.name.trim() || !newCustomerData.phone.trim()) {
      console.log('Update conditions not met, returning');
      return;
    }

    const updates = {
      name: newCustomerData.name.trim(),
      phone: newCustomerData.phone.trim(),
      email: newCustomerData.email.trim() || undefined,
      address: newCustomerData.address.trim() || undefined,
      notes: newCustomerData.notes.trim() || undefined,
      updatedAt: new Date().toISOString()
    };

    customerManager.updateCustomer(editingCustomer.id, updates);
    loadCustomers();
    setIsEditingCustomer(false);
    setEditingCustomer(null);
    setNewCustomerData({ name: '', phone: '', email: '', address: '', notes: '' });
  };

  const getRecentCustomers = () => {
    return customerManager.getRecentCustomers();
  };

  const getRegularCustomers = () => {
    return customerManager.getRegularCustomers();
  };

  const handleDialogOpenChange = (open: boolean) => {
    // If we're in form mode and trying to close, just return to main dialog instead
    if (!open && (isAddingNew || isEditingCustomer)) {
      setIsAddingNew(false);
      setIsEditingCustomer(false);
      setEditingCustomer(null);
      setFocusedElement('search');
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
      return;
    }
    // Otherwise, close normally
    if (!open) {
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleDialogOpenChange}>
      <DialogOverlay className="fixed inset-0 z-[10001] bg-black/80" />
      <DialogContent className="w-[95vw] max-w-2xl max-h-[95vh] p-0 gap-0 flex flex-col mx-auto z-[10002]" style={{ zIndex: 10002 }}>
        <DialogHeader className="p-4 sm:p-6 pb-2 sm:pb-4 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl">
            <User className="h-5 w-5" />
            {title}
          </DialogTitle>
          <DialogDescription className="text-sm sm:text-base mt-1">
            {description}
          </DialogDescription>
        </DialogHeader>

        <div className="px-4 sm:px-6 flex-1 overflow-hidden flex flex-col">
          <div className="flex-1 overflow-y-auto space-y-4 pb-4">
            {!isAddingNew && !isEditingCustomer ? (
            <>
              {/* Search Bar */}
              <div className="space-y-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    ref={searchInputRef}
                    placeholder="Search customers by name or phone..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10 h-10 sm:h-11"
                  />
                </div>
                <div className="text-xs text-gray-500 px-1">
                  ↑ for tabs, ↓ for customers, ←→ to switch tabs, Enter to select, Ctrl+E to edit, Alt+N to add, Ctrl+I to skip
                </div>
              </div>

              {/* Customer Tabs */}
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className={`grid w-full grid-cols-3 h-9 sm:h-10 ${
                  focusedElement === 'tabs' ? 'ring-2 ring-blue-500' : ''
                }`}>
                  <TabsTrigger value="all" className="text-xs sm:text-sm">All Customers</TabsTrigger>
                  <TabsTrigger value="recent" className="text-xs sm:text-sm">Recent</TabsTrigger>
                  <TabsTrigger value="regular" className="text-xs sm:text-sm">Regular</TabsTrigger>
                </TabsList>

                <TabsContent value="all" className="mt-3 sm:mt-4">
                  <ScrollArea className="h-48 sm:h-64">
                    <div className="space-y-2 pr-2">
                      {filteredCustomers.length === 0 ? (
                        <div className="text-center py-6 sm:py-8 text-gray-500">
                          <User className="h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-2 text-gray-300" />
                          <p className="text-sm sm:text-base">No customers found</p>
                          {searchQuery && (
                            <p className="text-xs sm:text-sm mt-1">Try a different search term</p>
                          )}
                        </div>
                      ) : (
                        filteredCustomers.map((customer) => (
                          <div
                            key={customer.id}
                            className={`p-3 sm:p-4 border rounded-lg cursor-pointer transition-colors ${
                              selectedCustomer?.id === customer.id
                                ? 'border-blue-500 bg-blue-50'
                                : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                            }`}
                            onClick={() => handleCustomerSelect(customer)}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                  <h4 className="font-medium text-sm sm:text-base truncate">{customer.name}</h4>
                                </div>
                                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-xs sm:text-sm text-gray-600">
                                  {showPhoneNumbers && customer.phone && (
                                    <span className="flex items-center gap-1">
                                      <Phone className="h-3 w-3 shrink-0" />
                                      <span className="truncate">{customer.phone}</span>
                                    </span>
                                  )}
                                  <div className="flex items-center gap-3 sm:gap-4">
                                    <span>{customer.totalOrders} orders</span>
                                    <span>₹{customer.totalSpent} spent</span>
                                  </div>
                                </div>
                              </div>
                              {showEditButtons && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => handleEditCustomer(customer, e)}
                                  className="ml-2 h-8 w-8 p-0 shrink-0"
                                >
                                  <Edit className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </ScrollArea>
                </TabsContent>

                <TabsContent value="recent" className="mt-3 sm:mt-4">
                  <ScrollArea className="h-48 sm:h-64">
                    <div className="space-y-2 pr-2">
                      {getRecentCustomers().length === 0 ? (
                        <div className="text-center py-6 sm:py-8 text-gray-500">
                          <User className="h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-2 text-gray-300" />
                          <p className="text-sm sm:text-base">No recent customers</p>
                          <p className="text-xs sm:text-sm mt-1">Recent customers will appear here</p>
                        </div>
                      ) : (
                        getRecentCustomers().map((customer) => (
                        <div
                          key={customer.id}
                          className={`p-3 sm:p-4 border rounded-lg cursor-pointer transition-colors ${
                            selectedCustomer?.id === customer.id
                              ? 'border-blue-500 bg-blue-50'
                              : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                          }`}
                          onClick={() => handleCustomerSelect(customer)}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex-1 min-w-0">
                              <h4 className="font-medium text-sm sm:text-base truncate">{getCustomerDisplayName(customer)}</h4>
                              <p className="text-xs sm:text-sm text-gray-600 mt-1">
                                Last visit: {new Date(customer.lastVisit).toLocaleDateString()}
                              </p>
                            </div>
                            {showEditButtons && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => handleEditCustomer(customer, e)}
                                className="ml-2 h-8 w-8 p-0 shrink-0"
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </div>
                        ))
                      )}
                    </div>
                  </ScrollArea>
                </TabsContent>

                <TabsContent value="regular" className="mt-3 sm:mt-4">
                  <ScrollArea className="h-48 sm:h-64">
                    <div className="space-y-2 pr-2">
                      {getRegularCustomers().length === 0 ? (
                        <div className="text-center py-6 sm:py-8 text-gray-500">
                          <Star className="h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-2 text-gray-300" />
                          <p className="text-sm sm:text-base">No regular customers yet</p>
                          <p className="text-xs sm:text-sm mt-1">Customers with 3+ orders become regular</p>
                        </div>
                      ) : (
                        getRegularCustomers().map((customer) => (
                        <div
                          key={customer.id}
                          className={`p-3 sm:p-4 border rounded-lg cursor-pointer transition-colors ${
                            selectedCustomer?.id === customer.id
                              ? 'border-blue-500 bg-blue-50'
                              : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                          }`}
                          onClick={() => handleCustomerSelect(customer)}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1">
                                <h4 className="font-medium text-sm sm:text-base truncate">{customer.name}</h4>
                              </div>
                              <p className="text-xs sm:text-sm text-gray-600">
                                {customer.totalOrders} orders • ₹{customer.totalSpent} total
                              </p>
                            </div>
                            {showEditButtons && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => handleEditCustomer(customer, e)}
                                className="ml-2 h-8 w-8 p-0 shrink-0"
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </div>
                        ))
                      )}
                    </div>
                  </ScrollArea>
                </TabsContent>
              </Tabs>
            </>
          ) : (
            /* Add New Customer or Edit Customer Form */
            <div className="relative">
              {/* Form backdrop for visual separation */}
              <div className="absolute inset-0 bg-white/95 backdrop-blur-sm rounded-lg border-2 border-blue-200"></div>

              <div className="relative space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base sm:text-lg font-medium text-blue-900">
                    {isEditingCustomer ? 'Edit Customer' : 'Add New Customer'}
                  </h3>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setIsAddingNew(false);
                      setIsEditingCustomer(false);
                      setEditingCustomer(null);
                      setNewCustomerData({ name: '', phone: '', email: '', address: '', notes: '' });
                    }}
                    className="h-8 w-8 p-0 hover:bg-blue-100"
                    title="Close form (Esc)"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>

              <div className="space-y-3">
                <div className="text-xs text-gray-500 text-center mb-4">
                  Use ↑↓ arrows to navigate fields, Enter or Ctrl+S to save, Esc to return to customer list
                </div>
                <div>
                  <Label htmlFor="customer-name" className="text-sm font-medium">Name *</Label>
                  <Input
                    ref={formFieldRefs.name}
                    id="customer-name"
                    placeholder="Customer name"
                    value={newCustomerData.name}
                    onChange={(e) => handleNewCustomerInputChange('name', e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        console.log('Input Enter key pressed for name field');
                        e.preventDefault();
                        if (isEditingCustomer) {
                          handleUpdateCustomer();
                        } else if (isAddingNew) {
                          handleAddNewCustomer();
                        }
                      }
                    }}
                    className={`mt-1 h-9 sm:h-10 ${editFormFocusedField === 0 ? 'ring-2 ring-blue-500' : ''}`}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="customer-phone" className="text-sm font-medium">Phone</Label>
                    <Input
                      ref={formFieldRefs.phone}
                      id="customer-phone"
                      placeholder="Phone number"
                      value={newCustomerData.phone}
                      onChange={(e) => handleNewCustomerInputChange('phone', e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          console.log('Input Enter key pressed for phone field');
                          e.preventDefault();
                          if (isEditingCustomer) {
                            handleUpdateCustomer();
                          } else if (isAddingNew) {
                            handleAddNewCustomer();
                          }
                        }
                      }}
                      className={`mt-1 h-9 sm:h-10 ${editFormFocusedField === 1 ? 'ring-2 ring-blue-500' : ''}`}
                    />
                  </div>
                  <div>
                    <Label htmlFor="customer-email" className="text-sm font-medium">Email</Label>
                    <Input
                      ref={formFieldRefs.email}
                      id="customer-email"
                      type="email"
                      placeholder="Email address"
                      value={newCustomerData.email}
                      onChange={(e) => handleNewCustomerInputChange('email', e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          console.log('Input Enter key pressed for email field');
                          e.preventDefault();
                          if (isEditingCustomer) {
                            handleUpdateCustomer();
                          } else if (isAddingNew) {
                            handleAddNewCustomer();
                          }
                        }
                      }}
                      className={`mt-1 h-9 sm:h-10 ${editFormFocusedField === 2 ? 'ring-2 ring-blue-500' : ''}`}
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="customer-address" className="text-sm font-medium">Address</Label>
                  <Input
                    ref={formFieldRefs.address}
                    id="customer-address"
                    placeholder="Customer address"
                    value={newCustomerData.address}
                    onChange={(e) => handleNewCustomerInputChange('address', e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        console.log('Input Enter key pressed for address field');
                        e.preventDefault();
                        if (isEditingCustomer) {
                          handleUpdateCustomer();
                        } else if (isAddingNew) {
                          handleAddNewCustomer();
                        }
                      }
                    }}
                    className={`mt-1 h-9 sm:h-10 ${editFormFocusedField === 3 ? 'ring-2 ring-blue-500' : ''}`}
                  />
                </div>

                <div>
                  <Label htmlFor="customer-notes" className="text-sm font-medium">Notes</Label>
                  <Input
                    ref={formFieldRefs.notes}
                    id="customer-notes"
                    placeholder="Any special notes"
                    value={newCustomerData.notes}
                    onChange={(e) => handleNewCustomerInputChange('notes', e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        console.log('Input Enter key pressed for notes field');
                        e.preventDefault();
                        if (isEditingCustomer) {
                          handleUpdateCustomer();
                        } else if (isAddingNew) {
                          handleAddNewCustomer();
                        }
                      }
                    }}
                    className={`mt-1 h-9 sm:h-10 ${editFormFocusedField === 4 ? 'ring-2 ring-blue-500' : ''}`}
                  />
                </div>
              </div>
            </div>
            </div>
            )}
          </div>

          {/* Fixed Action Buttons Footer */}
          <div className="shrink-0 p-4 sm:p-6 pt-3 border-t bg-white space-y-3">
            {/* Top row - Skip and Add New buttons */}
            <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
              <Button
                variant="outline"
                onClick={handleSkipCustomer}
                className="flex-1 h-10 sm:h-11 text-sm"
                title="Ctrl+I"
              >
                Skip Customer
                <span className="text-xs opacity-60 ml-2">(Ctrl+I)</span>
              </Button>
              {!isAddingNew && !isEditingCustomer && (
                <Button
                  variant="outline"
                  onClick={() => setIsAddingNew(true)}
                  className="flex-1 h-10 sm:h-11 text-sm"
                  title="Alt+N"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add New
                  <span className="text-xs opacity-60 ml-2">(Alt+N)</span>
                </Button>
              )}
            </div>

            {/* Bottom row - Cancel and Action buttons */}
            <div className="flex gap-2 sm:gap-3">
              <Button
                variant="outline"
                onClick={onClose}
                className="flex-1 h-10 sm:h-11 text-sm"
                title="Escape"
              >
                Cancel
                <span className="text-xs opacity-60 ml-2">(Esc)</span>
              </Button>
              {isAddingNew ? (
                <Button
                  onClick={handleAddNewCustomer}
                  disabled={!newCustomerData.name.trim()}
                  className="flex-1 h-10 sm:h-11 text-sm"
                  title="Enter or Ctrl+S"
                >
                  Add Customer
                  <span className="text-xs opacity-60 ml-2">(Enter/Ctrl+S)</span>
                </Button>
              ) : isEditingCustomer ? (
                <Button
                  onClick={handleUpdateCustomer}
                  disabled={!newCustomerData.name.trim()}
                  className="flex-1 h-10 sm:h-11 text-sm"
                  title="Enter or Ctrl+S"
                >
                  Update Customer
                  <span className="text-xs opacity-60 ml-2">(Enter/Ctrl+S)</span>
                </Button>
              ) : (
                <Button
                  onClick={handleConfirmSelection}
                  disabled={!selectedCustomer}
                  className="flex-1 h-10 sm:h-11 text-sm"
                  title="Enter"
                >
                  Select Customer
                  <span className="text-xs opacity-60 ml-2">(Enter)</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CustomerSelectionDialog;
