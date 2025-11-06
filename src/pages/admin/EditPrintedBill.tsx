import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  ArrowLeft,
  Plus,
  Minus,
  ShoppingCart,
  Search,
  Filter,
  Save,
  Star,
  RotateCcw
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Logo } from "@/components/ui/logo";
import { completeMenuItems as originalMenuItems } from "@/data/completeMenuData";
import { useToast } from "@/hooks/use-toast";
import { searchMenuItems } from "@/utils/shortcodeSearch";
import { menuStatusManager } from "@/utils/menuStatusManager";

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
}

interface PrintedBillItem {
  name: string;
  quantity: number;
  price: number;
  total: number;
}

const EditPrintedBill = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();

  const billId = searchParams.get('billId') || '';
  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [originalBill, setOriginalBill] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedItemIndex, setSelectedItemIndex] = useState(0);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [selectedFilters, setSelectedFilters] = useState({
    allItems: true,
    popular: false,
    bestseller: false,
    veg: false,
    nonVeg: false,
    egg: false,
  });

  const [selectedCategory, setSelectedCategory] = useState("all");
  const [menuData, setMenuData] = useState(() => {
    const savedMenuData = localStorage.getItem('wokKaTadkaMenuData');
    if (savedMenuData) {
      try {
        const parsedData = JSON.parse(savedMenuData);
        // Validate that the parsed data has the expected structure
        if (parsedData && typeof parsedData === 'object' && Object.keys(parsedData).length > 0) {
          console.log('EditPrintedBill: Successfully loaded menu data from localStorage:', Object.keys(parsedData).length, 'categories');
          return parsedData;
        } else {
          console.warn('EditPrintedBill: Invalid menu data structure in localStorage, using original data');
          return JSON.parse(JSON.stringify(originalMenuItems));
        }
      } catch (e) {
        console.error('EditPrintedBill: Error parsing menu data from localStorage:', e);
        // Try to recover from backup if available
        const backupData = localStorage.getItem('wokKaTadkaMenuData_backup');
        if (backupData) {
          try {
            const backupParsed = JSON.parse(backupData);
            if (backupParsed && typeof backupParsed === 'object' && Object.keys(backupParsed).length > 0) {
              console.log('EditPrintedBill: Recovered menu data from backup localStorage');
              return backupParsed;
            }
          } catch (backupError) {
            console.error('EditPrintedBill: Failed to parse backup data:', backupError);
          }
        }
        return JSON.parse(JSON.stringify(originalMenuItems));
      }
    }
    
    // If no saved data, start with original data
    console.log('EditPrintedBill: No saved menu data found, starting with original menu items');
    return JSON.parse(JSON.stringify(originalMenuItems));
  });

  // Load the original bill data
  useEffect(() => {
    const loadOriginalBill = () => {
      try {
        const storedBills = localStorage.getItem('printedBillsData');
        if (storedBills) {
          const bills = JSON.parse(storedBills);
          const bill = bills.find((b: any) => b.id === billId);
          if (bill) {
            setOriginalBill(bill);
            const existingItems = bill.modifiedItems || bill.originalItems;
            const cartItems: CartItem[] = existingItems.map((item: PrintedBillItem) => {
              const menuItem = findMenuItemByName(item.name);
              return {
                id: menuItem?.id || `custom_${Date.now()}_${Math.random()}`,
                name: item.name,
                price: item.price,
                quantity: item.quantity,
                image: menuItem?.image || 'img/app.png',
                category: menuItem?.category || 'other',
                isVeg: menuItem?.isVeg || false,
                isEgg: menuItem?.isEgg || false,
                isPopular: menuItem?.isPopular || false,
                isBestseller: menuItem?.isBestseller || false,
                spicy: menuItem?.spicy || 0
              };
            });
            setCart(cartItems);
          } else {
            toast({
              title: "Error",
              description: "Bill not found",
              variant: "destructive"
            });
            navigate("/admin/printed-bills");
          }
        }
      } catch (error) {
        console.error('Error loading bill:', error);
        toast({
          title: "Error",
          description: "Failed to load bill data",
          variant: "destructive"
        });
        navigate("/admin/printed-bills");
      } finally {
        setIsLoading(false);
      }
    };

    if (billId) {
      loadOriginalBill();
    }
  }, [billId, navigate, toast]);

  const findMenuItemByName = (name: string) => {
    if (!menuData || typeof menuData !== 'object') {
      return null;
    }
    
    for (const [categoryKey, items] of Object.entries(menuData)) {
      if (Array.isArray(items)) {
        for (const item of items) {
          if (item && item.name && item.name.toLowerCase() === name.toLowerCase()) {
            return item;
          }
        }
      }
    }
    return null;
  };

  useEscapeKey('/admin/printed-bills');

  const processedItems = useMemo(() => {
    // Handle menuData as an object with category keys (like completeMenuItems)
    if (!menuData || typeof menuData !== 'object') {
      console.warn('menuData is not valid:', menuData);
      return [];
    }
    
    // Convert object structure to flat array of items
    return Object.entries(menuData).flatMap(([categoryKey, items]) => {
      if (!Array.isArray(items)) {
        console.warn('Items for category', categoryKey, 'is not an array:', items);
        return [];
      }
      
      return items.map(item => ({
        ...item,
        id: item.id || `${categoryKey}-${item.name.replace(/\s+/g, '-').toLowerCase()}`,
        category: categoryKey,
        categoryName: categoryKey.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
        isVeg: item.veg !== undefined ? item.veg : true,
        isEgg: item.egg || false,
        isNonVeg: item.nonVeg || false,
        isPopular: item.popular || false,
        isBestseller: item.bestseller || false,
        spicy: item.spicy || 0,
        isDisabled: false, // Simplified for edit mode
        disabledReason: '',
        disabledDetails: null,
        countdown: null
      }));
    });
  }, [menuData]);

  const filteredItems = useMemo(() => {
    let items = processedItems;

    if (searchQuery.trim()) {
      const searchResults = searchMenuItems(searchQuery, processedItems as any[]);
      items = searchResults;
    }

    if (selectedCategory !== "all") {
      items = items.filter(item => item.category === selectedCategory);
    }

    if (selectedFilters.popular) {
      items = items.filter(item => item.isPopular);
    } else if (selectedFilters.bestseller) {
      items = items.filter(item => item.isBestseller);
    } else if (selectedFilters.veg) {
      items = items.filter(item => item.isVeg);
    } else if (selectedFilters.nonVeg) {
      items = items.filter(item => !item.isVeg && !item.isEgg);
    } else if (selectedFilters.egg) {
      items = items.filter(item => item.isEgg);
    }

    items = items.filter(item => !item.isDisabled);
    return items;
  }, [processedItems, searchQuery, selectedCategory, selectedFilters]);

  const availableCategories = useMemo(() => {
    const categories = [
      { key: "all", name: "All Categories", icon: "🍽️" }
    ];
    
    // Handle menuData as an object with category keys
    if (menuData && typeof menuData === 'object') {
      const categoryOptions = Object.keys(menuData).map(categoryKey => ({
        key: categoryKey,
        name: categoryKey.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
        icon: "🍽️"
      }));
      categories.push(...categoryOptions);
    }
    
    return categories;
  }, [menuData]);

  const addToCart = (item: any) => {
    setCart(prevCart => {
      const existingItem = prevCart.find(cartItem => cartItem.id === item.id);
      if (existingItem) {
        return prevCart.map(cartItem =>
          cartItem.id === item.id
            ? { ...cartItem, quantity: cartItem.quantity + 1 }
            : cartItem
        );
      } else {
        return [...prevCart, { ...item, quantity: 1 }];
      }
    });
  };

  const removeFromCart = (itemId: string) => {
    setCart(prevCart => prevCart.filter(item => item.id !== itemId));
  };

  const getItemQuantity = (itemId: string) => {
    const item = cart.find(item => item.id === itemId);
    return item ? item.quantity : 0;
  };

  const getTotalItems = () => {
    return cart.reduce((total, item) => total + item.quantity, 0);
  };

  const getTotalAmount = () => {
    const total = cart.reduce((total, item) => total + (item.price * item.quantity), 0);
    console.log('🔍 getTotalAmount Debug:', {
      cart: cart.map(item => ({ name: item.name, price: item.price, quantity: item.quantity, subtotal: item.price * item.quantity })),
      total
    });
    return total;
  };

  const updateCartItemQuantity = (itemId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeFromCart(itemId);
    } else {
      setCart(prevCart =>
        prevCart.map(item =>
          item.id === itemId ? { ...item, quantity: newQuantity } : item
        )
      );
    }
  };

  const handleSaveChanges = async () => {
    if (!originalBill) return;

    try {
      const modifiedItems = cart.map(item => ({
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        total: item.price * item.quantity
      }));

      const totalAmount = getTotalAmount();
      const hasChanges = JSON.stringify(modifiedItems) !== JSON.stringify(originalBill.originalItems);
      
      // Debug logging
      console.log('🔍 Edit Bill Debug:', {
        billId: originalBill.kotNumber,
        originalAmount: originalBill.originalAmount,
        newTotalAmount: totalAmount,
        hasChanges,
        originalItems: originalBill.originalItems,
        modifiedItems,
        cart: cart
      });
      
      if (!hasChanges) {
        toast({
          title: "No Changes",
          description: "No changes were made to the bill",
        });
        navigate("/admin/printed-bills");
        return;
      }

      const modifications = [...originalBill.modifications];
      
              const originalItemsMap = new Map(originalBill.originalItems.map((item: PrintedBillItem) => [item.name, item]));
        const newItemsMap = new Map(modifiedItems.map(item => [item.name, item]));

        originalItemsMap.forEach((originalItem, itemName) => {
          if (!newItemsMap.has(itemName)) {
            modifications.push({
              type: 'removed' as const,
              itemName: itemName as string,
              oldQuantity: originalItem.quantity,
              timestamp: new Date().toISOString()
            });
          }
        });

        newItemsMap.forEach((newItem, itemName) => {
          const originalItem = originalItemsMap.get(itemName);
          if (!originalItem) {
            modifications.push({
              type: 'added' as const,
              itemName: itemName as string,
              newQuantity: (newItem as any).quantity,
              timestamp: new Date().toISOString()
            });
          } else if (originalItem.quantity !== (newItem as any).quantity) {
            modifications.push({
              type: 'quantity_changed' as const,
              itemName: itemName as string,
              oldQuantity: originalItem.quantity,
              newQuantity: (newItem as any).quantity,
              timestamp: new Date().toISOString()
            });
          }
        });

      const updatedBill = {
        ...originalBill,
        modifiedItems,
        modifiedAmount: totalAmount,
        lastModified: new Date().toISOString(),
        modifications
      };

      const storedBills = localStorage.getItem('printedBillsData');
      if (storedBills) {
        const bills = JSON.parse(storedBills);
        const updatedBills = bills.map((bill: any) => 
          bill.id === originalBill.id ? updatedBill : bill
        );
        localStorage.setItem('printedBillsData', JSON.stringify(updatedBills));
      }

      // Note: Sales adjustment will be recorded only when reprint is clicked
      // This ensures the adjustment is only applied when the bill is actually reprinted

      toast({
        title: "Changes Saved",
        description: `Bill ${originalBill.kotNumber} has been updated successfully`,
      });

      navigate("/admin/printed-bills");
    } catch (error) {
      console.error('Error saving changes:', error);
      toast({
        title: "Error",
        description: "Failed to save changes",
        variant: "destructive"
      });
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
    setSearchQuery("");
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading bill data...</p>
        </div>
      </div>
    );
  }

  if (!originalBill) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600">Bill not found</p>
          <Button onClick={() => navigate("/admin/printed-bills")} className="mt-4">
            Back to Printed Bills
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-gradient-to-r from-orange-500 via-red-500 to-pink-500 text-white p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="text-white hover:bg-white/20 rounded-full"
              onClick={() => navigate("/admin/printed-bills")}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-xl font-bold">Edit Bill #{originalBill.kotNumber}</h1>
              <p className="text-white/80 text-sm">Table {originalBill.tableId} • {originalBill.customerName || 'Walk-in'}</p>
            </div>
          </div>

          <div className="flex-1 max-w-md mx-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-white/60 h-4 w-4" />
              <Input
                ref={searchInputRef}
                placeholder="Search menu items..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setIsSearchFocused(true)}
                onBlur={() => setIsSearchFocused(false)}
                className="pl-10 bg-white/10 border-white/20 text-white placeholder:text-white/60 focus:bg-white/20"
              />
            </div>
          </div>

          <div className="text-xs text-white/80 text-right">
            <div>Ctrl+S: Search • Ctrl+Enter: Save</div>
            <div>Arrows: Navigate • Enter: Add • Esc: Back</div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar - Filters */}
        <div className="w-64 bg-gradient-to-b from-white to-gray-50 shadow-xl border-r border-gray-200 overflow-y-auto">
          <div className="p-6">
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-800 mb-2 flex items-center gap-3">
                <div className="p-2 bg-orange-100 rounded-lg">
                  <Filter className="h-5 w-5 text-orange-600" />
                </div>
                Filter Categories
              </h3>
            </div>

            <div className="mb-6">
              <Label htmlFor="category" className="text-sm font-semibold text-gray-700 mb-3 block">
                🍽️ Food Category
              </Label>
              <select
                id="category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-300 bg-white shadow-sm"
              >
                {availableCategories.map((category) => (
                  <option key={category.key} value={category.key}>
                    {category.icon} {category.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-4">
              <div className="text-sm font-semibold text-gray-700 mb-3">🎯 Quick Filters</div>
              <div className="flex items-center space-x-3 p-3 rounded-lg hover:bg-orange-50 cursor-pointer">
                <Checkbox
                  id="allItems"
                  checked={selectedFilters.allItems}
                  onCheckedChange={(checked) => setSelectedFilters({
                    ...selectedFilters,
                    allItems: checked as boolean,
                    popular: false,
                    bestseller: false,
                    veg: false,
                    nonVeg: false,
                    egg: false,
                  })}
                />
                <Label htmlFor="allItems" className="text-sm font-medium text-gray-700 cursor-pointer">
                  📋 All Items
                </Label>
              </div>

              <div className="flex items-center space-x-3 p-3 rounded-lg hover:bg-orange-50 cursor-pointer">
                <Checkbox
                  id="popular"
                  checked={selectedFilters.popular}
                  onCheckedChange={(checked) => setSelectedFilters({
                    ...selectedFilters,
                    allItems: false,
                    popular: checked as boolean
                  })}
                />
                <Label htmlFor="popular" className="text-sm font-medium text-gray-700 cursor-pointer">
                  🔥 Popular Items
                </Label>
              </div>

              <div className="flex items-center space-x-3 p-3 rounded-lg hover:bg-orange-50 cursor-pointer">
                <Checkbox
                  id="veg"
                  checked={selectedFilters.veg}
                  onCheckedChange={(checked) => setSelectedFilters({
                    ...selectedFilters,
                    allItems: false,
                    veg: checked as boolean
                  })}
                />
                <Label htmlFor="veg" className="text-sm font-medium text-gray-700 cursor-pointer">
                  🥬 Vegetarian
                </Label>
              </div>

              <div className="flex items-center space-x-3 p-3 rounded-lg hover:bg-orange-50 cursor-pointer">
                <Checkbox
                  id="nonVeg"
                  checked={selectedFilters.nonVeg}
                  onCheckedChange={(checked) => setSelectedFilters({
                    ...selectedFilters,
                    allItems: false,
                    nonVeg: checked as boolean
                  })}
                />
                <Label htmlFor="nonVeg" className="text-sm font-medium text-gray-700 cursor-pointer">
                  🍗 Non-Vegetarian
                </Label>
              </div>
            </div>

            <div className="mt-6">
              <Button
                variant="outline"
                size="sm"
                onClick={clearAllFilters}
                className="w-full text-gray-600 hover:text-gray-800"
              >
                <RotateCcw className="h-4 w-4 mr-2" />
                Clear All Filters
              </Button>
            </div>
          </div>
        </div>

        {/* Center - Menu Items */}
        <div className="flex-1 bg-white overflow-y-auto">
          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredItems.map((item, index) => (
                <Card
                  key={item.id}
                  className={`cursor-pointer transition-all duration-200 hover:shadow-lg ${
                    getItemQuantity(item.id) > 0 ? 'border-orange-300 bg-orange-50' : ''
                  }`}
                  onClick={() => addToCart(item)}
                >
                  <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between mb-2">
                          <h3 className="font-semibold text-gray-900 text-sm line-clamp-2 leading-tight">
                            {item.name}
                          </h3>
                          <div className="flex items-center gap-1 ml-2">
                            {item.isPopular && <Star className="h-3 w-3 text-yellow-500 fill-current" />}
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-orange-600 font-bold">₹{item.price}</span>
                          {item.isNonVeg || item.isEgg ? (
                            <div className="w-4 h-4 border-2 border-red-500 flex items-center justify-center rounded-sm">
                              <div className="w-2 h-2 bg-red-500 rounded-sm"></div>
                            </div>
                          ) : item.isVeg ? (
                            <div className="w-4 h-4 border-2 border-green-500 flex items-center justify-center rounded-sm">
                              <div className="w-2 h-2 bg-green-500 rounded-sm"></div>
                            </div>
                          ) : (
                            <div className="w-4 h-4 border-2 border-gray-400 flex items-center justify-center rounded-sm">
                              <div className="w-2 h-2 bg-gray-400 rounded-sm"></div>
                            </div>
                          )}
                        </div>

                        {getItemQuantity(item.id) > 0 && (
                          <div className="flex items-center gap-2 mb-2">
                            <Badge className="bg-orange-100 text-orange-800 text-xs">
                              In Cart: {getItemQuantity(item.id)}
                            </Badge>
                          </div>
                        )}

                        <div className="flex items-center justify-between">
                          {getItemQuantity(item.id) === 0 ? (
                            <Button
                              variant="default"
                              size="sm"
                              className="w-full bg-orange-500 hover:bg-orange-600 text-white font-medium"
                            >
                              <Plus className="h-4 w-4 mr-1" />
                              Add to Cart
                            </Button>
                          ) : (
                            <div className="flex items-center justify-between w-full">
                              <div className="flex items-center gap-2 bg-orange-500 text-white rounded-lg px-3 py-2">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateCartItemQuantity(item.id, getItemQuantity(item.id) - 1);
                                  }}
                                  className="h-6 w-6 text-white hover:bg-white/20 rounded"
                                >
                                  <Minus className="h-3 w-3" />
                                </Button>
                                <span className="text-sm font-bold min-w-[24px] text-center">
                                  {getItemQuantity(item.id)}
                                </span>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    addToCart(item);
                                  }}
                                  className="h-6 w-6 text-white hover:bg-white/20 rounded"
                                >
                                  <Plus className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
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
        </div>

        {/* Right Sidebar - Cart */}
        <div className="w-80 bg-white shadow-lg border-l border-gray-200 overflow-y-auto">
          <div className="p-4">
            <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <ShoppingCart className="h-4 w-4" />
              Cart ({getTotalItems()} items)
            </h3>

            {cart.length === 0 ? (
              <div className="text-center py-8">
                <ShoppingCart className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500 text-sm">Your cart is empty</p>
                <p className="text-gray-400 text-xs mt-1">Add items to get started</p>
              </div>
            ) : (
              <>
                <div className="space-y-3 mb-4">
                  {cart.map((item) => (
                    <div key={item.id} className="bg-gray-50 rounded-lg p-3 border">
                      <div className="flex items-start gap-3">
                        <img
                          src={item.image}
                          alt={item.name}
                          className="w-12 h-12 object-cover rounded-lg"
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            target.src = 'img/app.png';
                          }}
                        />
                        <div className="flex-1 min-w-0">
                          <h4 className="font-medium text-gray-900 text-sm line-clamp-2 mb-1">
                            {item.name}
                          </h4>
                          <div className="flex items-center justify-between">
                            <span className="text-orange-600 font-semibold">₹{item.price}</span>
                            <div className="flex items-center gap-2">
                              <Button
                                variant="outline"
                                size="icon"
                                onClick={() => updateCartItemQuantity(item.id, item.quantity - 1)}
                                className="h-6 w-6 border-gray-300"
                              >
                                <Minus className="h-3 w-3" />
                              </Button>
                              <span className="font-medium text-sm min-w-[20px] text-center">
                                {item.quantity}
                              </span>
                              <Button
                                variant="outline"
                                size="icon"
                                onClick={() => addToCart(item)}
                                className="h-6 w-6 border-gray-300"
                              >
                                <Plus className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            Subtotal: ₹{item.price * item.quantity}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="border-t pt-4">
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-medium text-gray-700">Total Items:</span>
                    <span className="font-semibold">{getTotalItems()}</span>
                  </div>
                  <div className="flex justify-between items-center mb-4">
                    <span className="font-medium text-gray-700">Total Amount:</span>
                    <span className="font-bold text-xl text-orange-600">₹{getTotalAmount()}</span>
                  </div>

                  {originalBill && getTotalAmount() !== originalBill.originalAmount && (
                    <div className="mb-4 p-3 bg-orange-50 border border-orange-200 rounded-lg">
                      <div className="text-sm text-orange-800">
                        <div className="font-semibold mb-1">Amount Change:</div>
                        <div>Original: ₹{originalBill.originalAmount}</div>
                        <div>Modified: ₹{getTotalAmount()}</div>
                        <div className="font-bold">
                          Difference: ₹{getTotalAmount() - originalBill.originalAmount}
                        </div>
                      </div>
                    </div>
                  )}

                  <Button
                    variant="default"
                    size="lg"
                    onClick={handleSaveChanges}
                    className="w-full bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 text-white font-semibold py-3"
                  >
                    <Save className="h-4 w-4 mr-2" />
                    Save Changes
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default EditPrintedBill;
