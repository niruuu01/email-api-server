import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useNavigate } from 'react-router-dom';
import { getAllInventoryItems, updateInventoryItem, getLowStockItems } from '@/utils/inventoryStorage';
import { checkLowStockAlerts } from '@/utils/inventoryOrderIntegration';
import {
  getAllStockAlerts,
  getAllStockPurchases,
  addStockPurchase,
  deleteStockPurchase,
  getExpenseReport,
  checkStockLevels,
  StockAlert,
  StockPurchase
} from '@/utils/recipeManagement';
import StockAlertModal from '@/components/StockAlertModal';
import {
  Package,
  Plus,
  TrendingUp,
  AlertTriangle,
  DollarSign,
  Calendar,
  Filter,
  Download,
  RefreshCw,
  BarChart3,
  ShoppingCart,
  CheckCircle,
  ArrowLeft,
  Sparkles,
  Clock,
  TrendingDown,
  Activity,
  Trash2
} from 'lucide-react';

// Unit conversion utility functions
const convertToBaseUnit = (quantity: number, unit: string): number => {
  switch (unit.toLowerCase()) {
    case 'kg':
      return quantity * 1000; // Convert kg to grams
    case 'grams':
      return quantity; // Already in grams
    case 'liters':
      return quantity * 1000; // Convert liters to ml
    case 'ml':
      return quantity; // Already in ml
    case 'pieces':
    case 'packets':
    case 'bottles':
      return quantity; // Keep as is
    default:
      return quantity;
  }
};

const convertFromBaseUnit = (quantity: number, fromUnit: string, toUnit: string): number => {
  const baseQuantity = convertToBaseUnit(quantity, fromUnit);
  
  switch (toUnit.toLowerCase()) {
    case 'kg':
      return baseQuantity / 1000; // Convert grams to kg
    case 'grams':
      return baseQuantity; // Already in grams
    case 'liters':
      return baseQuantity / 1000; // Convert ml to liters
    case 'ml':
      return baseQuantity; // Already in ml
    case 'pieces':
    case 'packets':
    case 'bottles':
      return baseQuantity; // Keep as is
    default:
      return baseQuantity;
  }
};

const getBaseUnit = (unit: string): string => {
  switch (unit.toLowerCase()) {
    case 'kg':
    case 'grams':
      return 'kg';
    case 'liters':
    case 'ml':
      return 'liters';
    case 'pieces':
    case 'packets':
    case 'bottles':
      return unit;
    default:
      return unit;
  }
};

const calculateTotalCost = (quantity: number, unit: string, costPerBaseUnit: number): number => {
  const baseUnit = getBaseUnit(unit);
  const quantityInBaseUnit = convertFromBaseUnit(quantity, unit, baseUnit);
  return quantityInBaseUnit * costPerBaseUnit;
};

const StockManagement = () => {
  const [isAlertModalOpen, setIsAlertModalOpen] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();
  
  const [inventoryItems, setInventoryItems] = useState<any[]>([]);
  const [stockAlerts, setStockAlerts] = useState<StockAlert[]>([]);
  const [stockPurchases, setStockPurchases] = useState<StockPurchase[]>([]);
  const [activeAlerts, setActiveAlerts] = useState<StockAlert[]>([]);
  const [expenseReport, setExpenseReport] = useState<any>(null);
  const [lowStockAlerts, setLowStockAlerts] = useState<any[]>([]);
  
  // Form states
  const [showPurchaseForm, setShowPurchaseForm] = useState(false);
  const [purchaseForm, setPurchaseForm] = useState({
    ingredientId: '',
    ingredientName: '',
    quantity: 0,
    unit: 'kg' as const,
    costPerUnit: 0,
    costPerUnitBase: 0, // Cost per base unit (kg for weight, liters for volume)
    supplier: '',
    notes: ''
  });
  
  // Filter states
  const [dateRange, setDateRange] = useState('7d');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Search state for ingredient dropdown
  const [ingredientSearch, setIngredientSearch] = useState('');

  useEffect(() => {
    loadData();
    checkForAlerts();
    
    // Add ESC key listener
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        navigate('/admin/dashboard');
      }
    };
    
    // Listen for inventory changes
    const handleInventoryChange = () => {
      console.log('🔄 Inventory change event received in Stock Management, refreshing data...');
      loadData();
    };
    
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('inventoryChanged', handleInventoryChange);
    
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('inventoryChanged', handleInventoryChange);
    };
  }, [navigate]);

  useEffect(() => {
    loadExpenseReport();
  }, [dateRange, startDate, endDate]);

  const loadData = () => {
    const items = getAllInventoryItems();
    const alerts = getAllStockAlerts();
    const purchases = getAllStockPurchases();
    const lowStockItems = checkLowStockAlerts();
    
    setInventoryItems(items);
    setStockAlerts(alerts);
    setStockPurchases(purchases);
    setActiveAlerts(alerts.filter(alert => alert.isActive));
    setLowStockAlerts(lowStockItems);
  };

  const checkForAlerts = () => {
    const newAlerts = checkStockLevels();
    if (newAlerts.length > 0) {
      setActiveAlerts(prev => [...prev, ...newAlerts]);
      toast({
        title: "Stock Alerts",
        description: `${newAlerts.length} new stock alert(s) detected.`,
      });
    }
  };

  const loadExpenseReport = () => {
    let reportStartDate = '';
    let reportEndDate = '';

    if (dateRange === 'custom' && startDate && endDate) {
      reportStartDate = startDate;
      reportEndDate = endDate;
    } else {
      const today = new Date();
      const days = dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 90;
      const startDate = new Date(today.getTime() - (days * 24 * 60 * 60 * 1000));
      reportStartDate = startDate.toISOString().split('T')[0];
      reportEndDate = today.toISOString().split('T')[0];
    }

    const report = getExpenseReport(reportStartDate, reportEndDate);
    console.log('📊 Expense Report Debug:', {
      dateRange,
      reportStartDate,
      reportEndDate,
      report,
      totalAmount: report?.totalAmount,
      purchaseCount: report?.purchaseCount
    });
    setExpenseReport(report);
  };

  const handleAddPurchase = () => {
    if (!purchaseForm.ingredientId || purchaseForm.quantity <= 0 || purchaseForm.costPerUnit <= 0) {
      toast({
        title: "Invalid Purchase",
        description: "Please fill in all required fields with valid values.",
        variant: "destructive",
      });
      return;
    }

    const ingredient = inventoryItems.find(item => item.id === purchaseForm.ingredientId);
    if (!ingredient) return;

    const purchaseData = {
      ingredientId: purchaseForm.ingredientId,
      ingredientName: ingredient.name,
      quantity: purchaseForm.quantity,
      unit: purchaseForm.unit,
      costPerUnit: purchaseForm.costPerUnitBase, // Use base unit cost
      totalCost: calculateTotalCost(purchaseForm.quantity, purchaseForm.unit, purchaseForm.costPerUnitBase),
      supplier: purchaseForm.supplier,
      purchaseDate: new Date().toISOString(),
      purchasedBy: 'admin',
      notes: purchaseForm.notes
    };

    addStockPurchase(purchaseData);

    // Update inventory stock with proper unit conversion
    const updatedItem = { ...ingredient };
    
    // Convert purchase quantity to match inventory item's unit
    let quantityToAdd = purchaseForm.quantity;
    if (purchaseForm.unit !== ingredient.unit) {
      // Convert purchase unit to inventory unit
      const baseUnit = getBaseUnit(purchaseForm.unit);
      const inventoryBaseUnit = getBaseUnit(ingredient.unit);
      
      if (baseUnit === inventoryBaseUnit) {
        // Same base unit, just convert between sub-units
        quantityToAdd = convertFromBaseUnit(
          convertToBaseUnit(purchaseForm.quantity, purchaseForm.unit),
          purchaseForm.unit,
          ingredient.unit
        );
      } else {
        // Different base units - this shouldn't happen in normal usage
        console.warn(`Unit mismatch: Purchase unit ${purchaseForm.unit} vs Inventory unit ${ingredient.unit}`);
        quantityToAdd = purchaseForm.quantity; // Fallback to direct addition
      }
    }
    
    console.log(`🔍 DEBUG: Adding stock - Purchase: ${purchaseForm.quantity} ${purchaseForm.unit}, Inventory: ${ingredient.currentStock} ${ingredient.unit}, Converted: ${quantityToAdd} ${ingredient.unit}`);
    
    // Round to avoid floating point precision issues
    updatedItem.currentStock = Math.round((updatedItem.currentStock + quantityToAdd) * 1000) / 1000;
    updateInventoryItem(ingredient.id, updatedItem);

    // Dispatch inventory change event for real-time updates
    window.dispatchEvent(new CustomEvent('inventoryChanged'));

    toast({
      title: "Purchase Added",
      description: "Stock purchase has been added successfully.",
    });

    // Reset form
    setPurchaseForm({
      ingredientId: '',
      ingredientName: '',
      quantity: 0,
      unit: 'kg',
      costPerUnit: 0,
      costPerUnitBase: 0,
      supplier: '',
      notes: ''
    });

    setShowPurchaseForm(false);
    loadData();
    loadExpenseReport();
  };

  const handleAlertResolved = (alertId: string) => {
    setActiveAlerts(prev => prev.filter(alert => alert.id !== alertId));
  };

  const handleDeletePurchase = (purchaseId: string) => {
    if (window.confirm('Are you sure you want to delete this purchase? This action cannot be undone.')) {
      const success = deleteStockPurchase(purchaseId);
      if (success) {
        toast({
          title: "Purchase Deleted",
          description: "Stock purchase has been deleted successfully.",
        });
        loadData();
      } else {
        toast({
          title: "Delete Failed",
          description: "Failed to delete the purchase. Please try again.",
          variant: "destructive",
        });
      }
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR'
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-IN');
  };

  const getAlertSummary = (alert: StockAlert) => {
    switch (alert.alertType) {
      case 'low_stock':
        return `Current: ${alert.currentStock} | Min: ${alert.minStockLevel}`;
      case 'out_of_stock':
        return 'Out of stock';
      case 'expiring_soon':
        return 'Expiring soon';
      default:
        return 'Stock alert';
    }
  };

  // Filter ingredients based on search
  const filteredInventoryItems = inventoryItems.filter(item =>
    item.name.toLowerCase().includes(ingredientSearch.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-indigo-50">
      <div className="container mx-auto p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <Button 
              variant="outline" 
              size="icon"
              onClick={() => navigate('/admin/dashboard')}
              className="hover:bg-blue-50 hover:border-blue-200 transition-all duration-200"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-2xl md:text-4xl font-bold text-gray-900 flex items-center gap-2 truncate">
                <Package className="h-8 w-8 text-blue-600" />
                Stock Management
              </h1>
              {/* Removed subtitle for a cleaner, professional header */}
            </div>
          </div>
          <div className="flex gap-2 flex-wrap justify-start md:justify-end md:ml-4 mt-2 md:mt-0">
            <Button 
              onClick={checkForAlerts} 
              variant="outline"
              className="flex items-center gap-2 hover:bg-blue-50 hover:border-blue-200 transition-all duration-200 whitespace-nowrap"
            >
              <RefreshCw className="h-4 w-4" />
              Check Alerts
            </Button>
            <Button 
              onClick={() => setShowPurchaseForm(true)}
              className="flex items-center gap-2 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white shadow-lg hover:shadow-xl transition-all duration-200 transform hover:scale-105 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add Purchase
            </Button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200 hover:shadow-lg transition-all duration-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-blue-600">Total Items</p>
                  <p className="text-2xl font-bold text-blue-900">{inventoryItems.length}</p>
                </div>
                <Package className="h-8 w-8 text-blue-600" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-red-50 to-red-100 border-red-200 hover:shadow-lg transition-all duration-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-red-600">Low Stock Items</p>
                  <p className="text-2xl font-bold text-red-900">{lowStockAlerts.length}</p>
                </div>
                <AlertTriangle className="h-8 w-8 text-red-600" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200 hover:shadow-lg transition-all duration-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-green-600">Total Purchases</p>
                  <p className="text-2xl font-bold text-green-900">{stockPurchases.length}</p>
                </div>
                <ShoppingCart className="h-8 w-8 text-green-600" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200 hover:shadow-lg transition-all duration-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-purple-600">Total Expenses</p>
                  <p className="text-2xl font-bold text-purple-900">
                    {expenseReport ? formatCurrency(expenseReport.totalAmount) : '₹0.00'}
                  </p>
                </div>
                <DollarSign className="h-8 w-8 text-purple-600" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Low Stock Alerts */}
        {lowStockAlerts.length > 0 && (
          <Card className="bg-gradient-to-r from-orange-50 to-red-50 border-orange-200 shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-orange-800">
                <AlertTriangle className="h-5 w-5" />
                Low Stock Alerts ({lowStockAlerts.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {lowStockAlerts.map((alert, index) => (
                  <div key={alert.item.id} className="bg-white p-4 rounded-lg border border-orange-200 shadow-sm hover:shadow-md transition-all duration-200">
                    <div className="flex items-center gap-2 mb-2">
                      <AlertTriangle className={`h-4 w-4 ${alert.alertLevel === 'critical' ? 'text-red-600' : 'text-orange-600'}`} />
                      <span className={`font-medium ${alert.alertLevel === 'critical' ? 'text-red-800' : 'text-orange-800'}`}>
                        {alert.item.name}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="text-sm text-gray-600">
                        <span className="font-medium">Current Stock:</span> {alert.currentStock} {alert.item.unit}
                      </div>
                      <div className="text-sm text-gray-600">
                        <span className="font-medium">Minimum Required:</span> {alert.minStockLevel} {alert.item.unit}
                      </div>
                      <div className={`text-xs font-medium px-2 py-1 rounded-full inline-block ${
                        alert.alertLevel === 'critical' 
                          ? 'text-red-500 bg-red-50' 
                          : 'text-orange-500 bg-orange-50'
                      }`}>
                        {alert.alertLevel === 'critical' ? 'Critical Stock' : 'Low Stock'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Stock Alerts Summary */}
        {activeAlerts.length > 0 && (
          <Card className="bg-gradient-to-r from-red-50 to-red-100 border-red-200 shadow-lg">
            <CardHeader className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-red-800">
                <AlertTriangle className="h-5 w-5" />
                Active Stock Alerts ({activeAlerts.length})
              </CardTitle>
              <Button variant="outline" size="sm" onClick={() => setIsAlertModalOpen(true)} className="border-red-300 text-red-700 hover:bg-red-50">
                View details
              </Button>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {activeAlerts.slice(0, 3).map(alert => (
                  <div key={alert.id} className="bg-white p-4 rounded-lg border border-red-200 shadow-sm hover:shadow-md transition-all duration-200">
                    <div className="flex items-center gap-2 mb-2">
                      <AlertTriangle className="h-4 w-4 text-red-600" />
                      <span className="font-medium text-red-800">{alert.ingredientName}</span>
                    </div>
                    <div className="text-sm text-red-600">{getAlertSummary(alert)}</div>
                  </div>
                ))}
                {activeAlerts.length > 3 && (
                  <div className="bg-white p-4 rounded-lg border border-red-200 flex items-center justify-center shadow-sm">
                    <span className="text-red-600 font-medium">+{activeAlerts.length - 3} more alerts</span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Expense Report */}
          <Card className="bg-white shadow-lg border-0">
            <CardHeader className="bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-blue-100">
              <CardTitle className="flex items-center gap-2 text-blue-800">
                <BarChart3 className="h-5 w-5" />
                Expense Report
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <div className="space-y-4">
                <div>
                  <Label className="text-sm font-medium text-gray-700">Date Range</Label>
                  <Select value={dateRange} onValueChange={setDateRange}>
                    <SelectTrigger className="mt-1 border-gray-300 focus:border-blue-500 focus:ring-blue-500">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="7d">Last 7 days</SelectItem>
                      <SelectItem value="30d">Last 30 days</SelectItem>
                      <SelectItem value="90d">Last 90 days</SelectItem>
                      <SelectItem value="custom">Custom range</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {dateRange === 'custom' && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-sm font-medium text-gray-700">Start Date</Label>
                      <Input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="mt-1 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-700">End Date</Label>
                      <Input
                        type="date"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="mt-1 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                )}

                {expenseReport && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-3 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg">
                      <span className="font-medium text-blue-800">Total Expense:</span>
                      <span className="font-bold text-blue-900 text-lg">{formatCurrency(expenseReport.totalAmount)}</span>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-gradient-to-r from-green-50 to-emerald-50 rounded-lg">
                      <span className="font-medium text-green-800">Purchase Count:</span>
                      <span className="font-bold text-green-900">{expenseReport.purchaseCount}</span>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-gradient-to-r from-purple-50 to-violet-50 rounded-lg">
                      <span className="font-medium text-purple-800">Average per Purchase:</span>
                      <span className="font-bold text-purple-900">{formatCurrency(expenseReport.averagePerPurchase)}</span>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Recent Purchases */}
          <Card className="bg-white shadow-lg border-0">
            <CardHeader className="bg-gradient-to-r from-green-50 to-emerald-50 border-b border-green-100">
              <CardTitle className="flex items-center gap-2 text-green-800">
                <ShoppingCart className="h-5 w-5" />
                Recent Purchases
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <div className="space-y-3">
                {stockPurchases.slice(0, 5).map(purchase => (
                  <div key={purchase.id} className="flex items-center justify-between p-3 bg-gradient-to-r from-green-50 to-emerald-50 rounded-lg border border-green-100 hover:shadow-md transition-all duration-200">
                    <div className="flex-1">
                      <div className="font-medium text-green-800">{purchase.ingredientName}</div>
                      <div className="text-sm text-green-600">
                        {purchase.quantity} {purchase.unit} × ₹{purchase.costPerUnit} = {formatCurrency(purchase.totalCost)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        <div className="text-sm text-green-600">{formatDate(purchase.purchaseDate)}</div>
                        {purchase.supplier && (
                          <div className="text-xs text-green-500">Supplier: {purchase.supplier}</div>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeletePurchase(purchase.id)}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50 ml-2"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
                {stockPurchases.length === 0 && (
                  <div className="text-center py-8">
                    <ShoppingCart className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-600">No purchases yet</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Purchase Form Modal */}
        {showPurchaseForm && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <Card className="bg-white shadow-2xl border-0 w-full max-w-2xl mx-4 animate-in slide-in-from-bottom-4 duration-300">
              <CardHeader className="bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-blue-100">
                <CardTitle className="flex items-center gap-2 text-blue-800">
                  <Plus className="h-5 w-5" />
                  Add Stock Purchase
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label className="text-sm font-medium text-gray-700">Ingredient</Label>
                    <Select 
                      value={purchaseForm.ingredientId} 
                      onValueChange={(value) => {
                        const ingredient = inventoryItems.find(item => item.id === value);
                        if (ingredient) {
                          // Use the ingredient's cost per unit directly
                          // No conversion needed since we're using the same unit system
                          setPurchaseForm(prev => ({
                            ...prev,
                            ingredientId: value,
                            ingredientName: ingredient.name,
                            unit: ingredient.unit, // Set unit to match ingredient
                            costPerUnit: ingredient.costPerUnit,
                            costPerUnitBase: ingredient.costPerUnit // Use the same cost directly
                          }));
                        } else {
                          setPurchaseForm(prev => ({
                            ...prev,
                            ingredientId: value,
                            ingredientName: '',
                            costPerUnit: 0,
                            costPerUnitBase: 0
                          }));
                        }
                      }}
                    >
                      <SelectTrigger className="mt-1 border-gray-300 focus:border-blue-500 focus:ring-blue-500">
                        <SelectValue placeholder="Select ingredient" />
                      </SelectTrigger>
                      <SelectContent>
                        <div className="p-2">
                          <Input
                            placeholder="Search ingredients..."
                            value={ingredientSearch}
                            onChange={(e) => setIngredientSearch(e.target.value)}
                            className="mb-2"
                          />
                        </div>
                        {filteredInventoryItems.map(item => (
                          <SelectItem key={item.id} value={item.id}>
                            <div className="flex items-center justify-between w-full">
                              <span>{item.name}</span>
                              <span className="text-gray-500 text-sm">
                                Current: {item.currentStock} {item.unit}
                              </span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700">Quantity</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={purchaseForm.quantity}
                      onChange={(e) => {
                        const value = e.target.value;
                        const parsedValue = parseFloat(value) || 0;
                        console.log('Quantity input:', { value, parsedValue });
                        setPurchaseForm(prev => ({
                          ...prev,
                          quantity: parsedValue
                        }));
                      }}
                      className="mt-1 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                    />
                    <div className="text-xs text-gray-500 mt-1">
                      Enter quantity in {purchaseForm.unit}
                    </div>
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700">Unit</Label>
                    <Select value={purchaseForm.unit} onValueChange={(value: any) => setPurchaseForm(prev => ({ ...prev, unit: value }))}>
                      <SelectTrigger className="mt-1 border-gray-300 focus:border-blue-500 focus:ring-blue-500">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="kg">kg</SelectItem>
                        <SelectItem value="grams">grams</SelectItem>
                        <SelectItem value="liters">liters</SelectItem>
                        <SelectItem value="ml">ml</SelectItem>
                        <SelectItem value="pieces">pieces</SelectItem>
                        <SelectItem value="packets">packets</SelectItem>
                        <SelectItem value="bottles">bottles</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700">Cost per {getBaseUnit(purchaseForm.unit)} (₹)</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={purchaseForm.costPerUnitBase}
                      onChange={(e) => {
                        const value = e.target.value;
                        const parsedValue = parseFloat(value) || 0;
                        console.log('Cost per base unit input:', { value, parsedValue, baseUnit: getBaseUnit(purchaseForm.unit) });
                        setPurchaseForm(prev => ({
                          ...prev,
                          costPerUnitBase: parsedValue,
                          costPerUnit: parsedValue // Keep for backward compatibility
                        }));
                      }}
                      className="mt-1 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                    />
                    <div className="text-xs text-gray-500 mt-1">
                      Cost per {getBaseUnit(purchaseForm.unit)} (base unit)
                    </div>
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700">Supplier</Label>
                    <Input
                      value={purchaseForm.supplier}
                      onChange={(e) => setPurchaseForm(prev => ({
                        ...prev,
                        supplier: e.target.value
                      }))}
                      placeholder="Optional"
                      className="mt-1 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700">Total Cost</Label>
                    <Input
                      value={formatCurrency(calculateTotalCost(purchaseForm.quantity, purchaseForm.unit, purchaseForm.costPerUnitBase))}
                      readOnly
                      className="mt-1 bg-gray-50 border-gray-300 font-medium"
                    />
                    {/* Debug info - remove this after fixing */}
                    <div className="text-xs text-gray-500 mt-1">
                      Debug: {purchaseForm.quantity} {purchaseForm.unit} = {convertFromBaseUnit(purchaseForm.quantity, purchaseForm.unit, getBaseUnit(purchaseForm.unit))} {getBaseUnit(purchaseForm.unit)} × ₹{purchaseForm.costPerUnitBase} = ₹{calculateTotalCost(purchaseForm.quantity, purchaseForm.unit, purchaseForm.costPerUnitBase)}
                    </div>
                    {/* Warning for unrealistic calculations */}
                    {purchaseForm.quantity > 0 && purchaseForm.costPerUnitBase > 0 && (() => {
                      const baseUnit = getBaseUnit(purchaseForm.unit);
                      const isUnrealistic = (baseUnit === 'kg' && purchaseForm.costPerUnitBase > 500) || 
                                          (baseUnit === 'liters' && purchaseForm.costPerUnitBase > 1000) ||
                                          (baseUnit === 'pieces' && purchaseForm.costPerUnitBase > 1000);
                      
                      if (isUnrealistic) {
                        return (
                          <div className="text-xs text-orange-600 mt-1 bg-orange-50 p-2 rounded">
                            ⚠️ Warning: This cost per {baseUnit} seems unusually high. Please verify the values.
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700">Notes</Label>
                  <Input
                    value={purchaseForm.notes}
                    onChange={(e) => setPurchaseForm(prev => ({
                      ...prev,
                      notes: e.target.value
                    }))}
                    placeholder="Optional notes about this purchase"
                    className="mt-1 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                  />
                </div>
                <div className="flex gap-3 pt-4">
                  <Button 
                    onClick={handleAddPurchase}
                    className="flex items-center gap-2 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white shadow-lg hover:shadow-xl transition-all duration-200 transform hover:scale-105"
                  >
                    <Plus className="h-4 w-4" />
                    Add Purchase
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={() => setShowPurchaseForm(false)}
                    className="border-gray-300 hover:bg-gray-50 transition-all duration-200"
                  >
                    Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Stock Alert Modal */}
        <StockAlertModal 
          isOpen={isAlertModalOpen}
          onClose={() => setIsAlertModalOpen(false)}
          alerts={activeAlerts}
          onResolve={handleAlertResolved}
        />
      </div>
    </div>
  );
};

export default StockManagement;