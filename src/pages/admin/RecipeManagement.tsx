import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useNavigate } from 'react-router-dom';
import { completeMenuItems } from '@/data/completeMenuData';
import { getAllInventoryItems } from '@/utils/inventoryStorage';
import {
  getAllRecipes,
  createRecipe,
  updateRecipe,
  deleteRecipe,
  Recipe,
  RecipeIngredient
} from '@/utils/recipeManagement';
import {
  ChefHat,
  Plus,
  Edit,
  Trash2,
  Save,
  X,
  Search,
  Filter,
  Calculator,
  AlertTriangle,
  ArrowLeft,
  Sparkles,
  Clock,
  DollarSign,
  Package,
  RefreshCw
} from 'lucide-react';

// Unit conversion utility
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
    case 'bottles':
      return baseQuantity; // Keep as is
    default:
      return baseQuantity;
  }
};

const calculateIngredientCost = (quantity: number, unit: string, costPerUnit: number, inventoryUnit: string): number => {
  // Convert recipe quantity to the same unit as inventory cost
  const convertedQuantity = convertFromBaseUnit(quantity, unit, inventoryUnit);
  return convertedQuantity * costPerUnit;
};

const RecipeManagement = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [inventoryItems, setInventoryItems] = useState<any[]>([]);
  const [menuItems, setMenuItems] = useState<any[]>([]);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  
  // Form states
  const [formData, setFormData] = useState({
    menuItemId: '',
    menuItemName: '',
    category: '',
    hasVariations: false,
    ingredients: [] as RecipeIngredient[],
    halfIngredients: [] as RecipeIngredient[],
    fullIngredients: [] as RecipeIngredient[]
  });
  
  // New ingredient form
  const [newIngredient, setNewIngredient] = useState({
    ingredientId: '',
    ingredientName: '',
    quantity: 0,
    unit: 'grams' as const,
    costPerUnit: 0
  });

  // New ingredient forms for half and full portions
  const [newHalfIngredient, setNewHalfIngredient] = useState({
    ingredientId: '',
    ingredientName: '',
    quantity: 0,
    unit: 'grams' as const,
    costPerUnit: 0
  });

  const [newFullIngredient, setNewFullIngredient] = useState({
    ingredientId: '',
    ingredientName: '',
    quantity: 0,
    unit: 'grams' as const,
    costPerUnit: 0
  });

  // Search states for dropdowns
  const [menuItemSearch, setMenuItemSearch] = useState('');
  const [ingredientSearch, setIngredientSearch] = useState('');
  const [debouncedMenuItemSearch, setDebouncedMenuItemSearch] = useState('');
  const [debouncedIngredientSearch, setDebouncedIngredientSearch] = useState('');

  useEffect(() => {
    loadData();
    
    // Add ESC key listener
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        navigate('/admin/dashboard');
      }
    };
    
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  // Debounce search inputs
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedMenuItemSearch(menuItemSearch);
    }, 300);
    return () => clearTimeout(timer);
  }, [menuItemSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedIngredientSearch(ingredientSearch);
    }, 300);
    return () => clearTimeout(timer);
  }, [ingredientSearch]);

  // Listen for menu data changes from Menu Management page
  useEffect(() => {
    const handleMenuDataChange = () => {
      console.log('Menu data changed, refreshing Recipe Management...');
      loadData();
    };

    // Listen for custom events when menu data is updated
    window.addEventListener('menuDataChanged', handleMenuDataChange);
    
    // Also listen for storage changes (when localStorage is updated from other tabs)
    window.addEventListener('storage', (e) => {
      if (e.key === 'wokKaTadkaMenuData') {
        console.log('Menu data changed in another tab, refreshing...');
        loadData();
      }
    });

    return () => {
      window.removeEventListener('menuDataChanged', handleMenuDataChange);
      window.removeEventListener('storage', handleMenuDataChange);
    };
  }, []);

  const loadData = () => {
    const allRecipes = getAllRecipes();
    const allInventoryItems = getAllInventoryItems();
    
    // Load menu items from localStorage (same as Menu Management page)
    let allMenuItems: any[] = [];
    try {
      const savedMenuData = localStorage.getItem('wokKaTadkaMenuData');
      if (savedMenuData) {
        const parsedData = JSON.parse(savedMenuData);
        if (parsedData && typeof parsedData === 'object') {
          // Flatten menu items from all categories in localStorage
          allMenuItems = Object.entries(parsedData).flatMap(([category, items]) =>
            (items as any[]).map(item => ({ ...item, category }))
          );
          console.log('Loaded menu items from localStorage:', allMenuItems.length, 'items');
        }
      }
    } catch (error) {
      console.error('Error loading menu data from localStorage:', error);
    }
    
    // Fallback to static data if localStorage is empty or invalid
    if (allMenuItems.length === 0) {
      console.log('No menu data in localStorage, using static data');
      allMenuItems = Object.entries(completeMenuItems).flatMap(([category, items]) =>
        items.map(item => ({ ...item, category }))
      );
    }
    
    setRecipes(allRecipes);
    setInventoryItems(allInventoryItems);
    setMenuItems(allMenuItems);
  };

  const handleCreateRecipe = () => {
    setSelectedRecipe(null);
    setFormData({
      menuItemId: '',
      menuItemName: '',
      category: '',
      hasVariations: false,
      ingredients: [],
      halfIngredients: [],
      fullIngredients: []
    });
    setIsEditing(true);
  };

  const handleEditRecipe = (recipe: Recipe) => {
    setSelectedRecipe(recipe);
    setFormData({
      menuItemId: recipe.menuItemId.toString(),
      menuItemName: recipe.menuItemName,
      category: recipe.category,
      hasVariations: recipe.hasVariations || false,
      ingredients: recipe.ingredients || [],
      halfIngredients: recipe.halfIngredients || [],
      fullIngredients: recipe.fullIngredients || []
    });
    setIsEditing(true);
  };

  const handleDeleteRecipe = (recipeId: string) => {
    if (window.confirm('Are you sure you want to delete this recipe?')) {
      deleteRecipe(recipeId);
      loadData();
      toast({
        title: "Recipe Deleted",
        description: "Recipe has been deleted successfully.",
      });
    }
  };

  const handleMenuItemSelect = (menuItemId: string) => {
    const menuItem = menuItems.find(item => item.id.toString() === menuItemId);
    if (menuItem) {
      const hasVariations = menuItem.hasVariations && menuItem.variations;
      setFormData(prev => ({
        ...prev,
        menuItemId,
        menuItemName: menuItem.name,
        category: menuItem.category,
        hasVariations: hasVariations || false,
        ingredients: hasVariations ? [] : prev.ingredients, // Clear regular ingredients if has variations
        halfIngredients: hasVariations ? [] : [], // Clear half ingredients if no variations
        fullIngredients: hasVariations ? [] : [] // Clear full ingredients if no variations
      }));
    }
  };

  const handleAddIngredient = () => {
    if (!newIngredient.ingredientId || newIngredient.quantity <= 0) {
      toast({
        title: "Invalid Ingredient",
        description: "Please select an ingredient and enter a valid quantity.",
        variant: "destructive",
      });
      return;
    }

    const ingredient = inventoryItems.find(item => item.id === newIngredient.ingredientId);
    if (!ingredient) return;

    const recipeIngredient: RecipeIngredient = {
      ingredientId: newIngredient.ingredientId,
      ingredientName: ingredient.name,
      quantity: newIngredient.quantity,
      unit: newIngredient.unit,
      costPerUnit: ingredient.costPerUnit || 0
    };

    setFormData(prev => ({
      ...prev,
      ingredients: [...prev.ingredients, recipeIngredient]
    }));

    setNewIngredient({
      ingredientId: '',
      ingredientName: '',
      quantity: 0,
      unit: 'grams',
      costPerUnit: 0
    });
  };

  const handleRemoveIngredient = (index: number) => {
    setFormData(prev => ({
      ...prev,
      ingredients: prev.ingredients.filter((_, i) => i !== index)
    }));
  };

  // Handlers for half portion ingredients
  const handleAddHalfIngredient = () => {
    if (!newHalfIngredient.ingredientId || newHalfIngredient.quantity <= 0) {
      toast({
        title: "Invalid Ingredient",
        description: "Please select an ingredient and enter a valid quantity.",
        variant: "destructive",
      });
      return;
    }

    const ingredientData = {
      ingredientId: newHalfIngredient.ingredientId,
      ingredientName: newHalfIngredient.ingredientName,
      quantity: newHalfIngredient.quantity,
      unit: newHalfIngredient.unit,
      costPerUnit: newHalfIngredient.costPerUnit
    };

    setFormData(prev => ({
      ...prev,
      halfIngredients: [...prev.halfIngredients, ingredientData]
    }));

    setNewHalfIngredient({
      ingredientId: '',
      ingredientName: '',
      quantity: 0,
      unit: 'grams' as const,
      costPerUnit: 0
    });
  };

  const handleRemoveHalfIngredient = (index: number) => {
    setFormData(prev => ({
      ...prev,
      halfIngredients: prev.halfIngredients.filter((_, i) => i !== index)
    }));
  };

  // Handlers for full portion ingredients
  const handleAddFullIngredient = () => {
    if (!newFullIngredient.ingredientId || newFullIngredient.quantity <= 0) {
      toast({
        title: "Invalid Ingredient",
        description: "Please select an ingredient and enter a valid quantity.",
        variant: "destructive",
      });
      return;
    }

    const ingredientData = {
      ingredientId: newFullIngredient.ingredientId,
      ingredientName: newFullIngredient.ingredientName,
      quantity: newFullIngredient.quantity,
      unit: newFullIngredient.unit,
      costPerUnit: newFullIngredient.costPerUnit
    };

    setFormData(prev => ({
      ...prev,
      fullIngredients: [...prev.fullIngredients, ingredientData]
    }));

    setNewFullIngredient({
      ingredientId: '',
      ingredientName: '',
      quantity: 0,
      unit: 'grams' as const,
      costPerUnit: 0
    });
  };

  const handleRemoveFullIngredient = (index: number) => {
    setFormData(prev => ({
      ...prev,
      fullIngredients: prev.fullIngredients.filter((_, i) => i !== index)
    }));
  };

  const handleSaveRecipe = () => {
    // Check if we have the required ingredients based on whether the item has variations
    const hasRequiredIngredients = formData.hasVariations 
      ? (formData.halfIngredients.length > 0 && formData.fullIngredients.length > 0)
      : formData.ingredients.length > 0;

    if (!formData.menuItemId || !hasRequiredIngredients) {
      toast({
        title: "Incomplete Recipe",
        description: formData.hasVariations 
          ? "Please add ingredients for both half and full portions."
          : "Please select a menu item and add at least one ingredient.",
        variant: "destructive",
      });
      return;
    }

    // Calculate total cost based on whether item has variations
    let totalCost = 0;
    
    if (formData.hasVariations) {
      // For items with variations, calculate cost for both half and full portions
      const halfCost = formData.halfIngredients.reduce((sum, ingredient) => {
        const inventoryItem = inventoryItems.find(item => item.id === ingredient.ingredientId);
        const inventoryUnit = inventoryItem?.unit || 'grams';
        return sum + calculateIngredientCost(
          ingredient.quantity, 
          ingredient.unit, 
          ingredient.costPerUnit, 
          inventoryUnit
        );
      }, 0);
      
      const fullCost = formData.fullIngredients.reduce((sum, ingredient) => {
        const inventoryItem = inventoryItems.find(item => item.id === ingredient.ingredientId);
        const inventoryUnit = inventoryItem?.unit || 'grams';
        return sum + calculateIngredientCost(
          ingredient.quantity, 
          ingredient.unit, 
          ingredient.costPerUnit, 
          inventoryUnit
        );
      }, 0);
      
      totalCost = halfCost + fullCost;
    } else {
      // For regular items, calculate cost normally
      totalCost = formData.ingredients.reduce((sum, ingredient) => {
        const inventoryItem = inventoryItems.find(item => item.id === ingredient.ingredientId);
        const inventoryUnit = inventoryItem?.unit || 'grams';
        return sum + calculateIngredientCost(
          ingredient.quantity, 
          ingredient.unit, 
          ingredient.costPerUnit, 
          inventoryUnit
        );
      }, 0);
    }

    const recipeData = {
      menuItemId: parseInt(formData.menuItemId),
      menuItemName: formData.menuItemName,
      category: formData.category,
      hasVariations: formData.hasVariations,
      ingredients: formData.ingredients,
      halfIngredients: formData.halfIngredients,
      fullIngredients: formData.fullIngredients,
      totalCost,
      createdBy: 'admin'
    };

    if (selectedRecipe) {
      updateRecipe(selectedRecipe.id, recipeData);
      toast({
        title: "Recipe Updated",
        description: "Recipe has been updated successfully.",
      });
    } else {
      createRecipe(recipeData);
      toast({
        title: "Recipe Created",
        description: "Recipe has been created successfully.",
      });
    }

    setIsEditing(false);
    loadData();
  };

  const handleCancel = () => {
    setIsEditing(false);
    setSelectedRecipe(null);
  };

  const filteredRecipes = recipes.filter(recipe => {
    const matchesSearch = recipe.menuItemName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === 'all' || recipe.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const categories = Array.from(new Set(menuItems.map(item => item.category)));

  // Filter menu items and ingredients based on search
  const filteredMenuItems = menuItems.filter(item =>
    item.name.toLowerCase().includes(debouncedMenuItemSearch.toLowerCase()) ||
    item.category.toLowerCase().includes(debouncedMenuItemSearch.toLowerCase())
  );

  const filteredInventoryItems = inventoryItems.filter(item =>
    item.name.toLowerCase().includes(debouncedIngredientSearch.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-yellow-50">
      <div className="container mx-auto p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-4 flex-1 min-w-0">
            <Button 
              variant="outline" 
              size="icon"
              onClick={() => navigate('/admin/dashboard')}
              className="hover:bg-orange-50 hover:border-orange-200 transition-all duration-200"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-4xl font-bold text-gray-900 flex items-center gap-2">
                <ChefHat className="h-8 w-8 text-orange-600" />
                Recipe Management
              </h1>
              {/* Removed subtitle for a cleaner, professional header */}
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap shrink-0 whitespace-nowrap">
            <Button 
              onClick={loadData}
              variant="outline"
              className="flex items-center gap-2 hover:bg-blue-50 hover:border-blue-200 transition-all duration-200 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh Menu Items
            </Button>
            <Button 
              onClick={handleCreateRecipe} 
              className="flex items-center gap-2 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white shadow-lg hover:shadow-xl transition-all duration-200 transform hover:scale-105 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Create Recipe
            </Button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200 hover:shadow-lg transition-all duration-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-blue-600">Total Recipes</p>
                  <p className="text-2xl font-bold text-blue-900">{recipes.length}</p>
                </div>
                <ChefHat className="h-8 w-8 text-blue-600" />
              </div>
            </CardContent>
          </Card>
          
          <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200 hover:shadow-lg transition-all duration-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-green-600">Menu Items</p>
                  <p className="text-2xl font-bold text-green-900">{menuItems.length}</p>
                </div>
                <Package className="h-8 w-8 text-green-600" />
              </div>
            </CardContent>
          </Card>
          
          <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200 hover:shadow-lg transition-all duration-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-purple-600">Ingredients</p>
                  <p className="text-2xl font-bold text-purple-900">{inventoryItems.length}</p>
                </div>
                <Package className="h-8 w-8 text-purple-600" />
              </div>
            </CardContent>
          </Card>
          
          <Card className="bg-gradient-to-br from-orange-50 to-orange-100 border-orange-200 hover:shadow-lg transition-all duration-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-orange-600">Categories</p>
                  <p className="text-2xl font-bold text-orange-900">{categories.length}</p>
                </div>
                <Filter className="h-8 w-8 text-orange-600" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card className="bg-white shadow-lg border-0">
          <CardContent className="p-6">
            {/* Wrap on small screens to avoid clipping */}
            <div className="flex flex-wrap items-end gap-4">
              <div className="flex-1 min-w-[220px]">
                <Label htmlFor="search" className="text-sm font-medium text-gray-700">Search Recipes</Label>
                <div className="relative mt-1">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                  <Input
                    id="search"
                    placeholder="Search by menu item name..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-10 border-gray-300 focus:border-orange-500 focus:ring-orange-500"
                  />
                </div>
              </div>
              <div className="w-full md:w-48 min-w-[160px]">
                <Label htmlFor="category" className="text-sm font-medium text-gray-700">Category</Label>
                <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                  <SelectTrigger className="mt-1 w-full border-gray-300 focus:border-orange-500 focus:ring-orange-500">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    {categories.map(category => (
                      <SelectItem key={category} value={category}>
                        {category.replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Recipe Form */}
        {isEditing && (
          <Card className="bg-white shadow-xl border-0 animate-in slide-in-from-bottom-4 duration-300">
            <CardHeader className="bg-gradient-to-r from-orange-50 to-yellow-50 border-b border-orange-100">
              <CardTitle className="flex items-center gap-2 text-orange-800">
                <ChefHat className="h-5 w-5" />
                {selectedRecipe ? 'Edit Recipe' : 'Create New Recipe'}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              {/* Menu Item Selection */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="menuItem" className="text-sm font-medium text-gray-700">Menu Item</Label>
                  <Select value={formData.menuItemId} onValueChange={handleMenuItemSelect}>
                    <SelectTrigger className="mt-1 border-gray-300 focus:border-orange-500 focus:ring-orange-500">
                      <SelectValue placeholder="Select a menu item" />
                    </SelectTrigger>
                    <SelectContent>
                      <div className="p-2">
                        <Input
                          placeholder="Search menu items..."
                          value={menuItemSearch}
                          onChange={(e) => setMenuItemSearch(e.target.value)}
                          onKeyDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          className="mb-2"
                          autoFocus
                        />
                      </div>
                      {filteredMenuItems.map(item => (
                        <SelectItem key={item.id} value={item.id.toString()}>
                          <div className="flex items-center justify-between w-full">
                            <span>{item.name}</span>
                            <span className="text-orange-600 font-medium">₹{item.price}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700">Category</Label>
                  <Input 
                    value={formData.category} 
                    readOnly 
                    className="mt-1 bg-gray-50 border-gray-300"
                  />
                </div>
              </div>

              {/* Ingredients */}
              <div>
                <Label className="text-lg font-medium text-gray-800 flex items-center gap-2">
                  <Package className="h-5 w-5 text-orange-600" />
                  Ingredients
                </Label>
                
                {formData.hasVariations ? (
                  /* Half and Full Portion Ingredient Forms */
                  <div className="space-y-6 mt-3">
                    {/* Half Portion Ingredient Form */}
                    <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-4 rounded-lg border border-blue-200">
                      <Label className="text-md font-medium text-blue-800 mb-3 block">Add Half Portion Ingredient</Label>
                      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                        <div>
                          <Label htmlFor="half-ingredient" className="text-sm font-medium text-gray-700">Ingredient</Label>
                          <Select 
                            value={newHalfIngredient.ingredientId} 
                            onValueChange={(value) => {
                              const ingredient = inventoryItems.find(item => item.id === value);
                              setNewHalfIngredient(prev => ({
                                ...prev,
                                ingredientId: value,
                                ingredientName: ingredient?.name || '',
                                costPerUnit: ingredient?.costPerUnit || 0
                              }));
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
                                  onKeyDown={(e) => e.stopPropagation()}
                                  onClick={(e) => e.stopPropagation()}
                                  className="mb-2"
                                  autoFocus
                                />
                              </div>
                              {filteredInventoryItems.map(item => (
                                <SelectItem key={item.id} value={item.id}>
                                  <div className="flex items-center justify-between w-full">
                                    <span>{item.name}</span>
                                    <span className="text-gray-500 text-sm">
                                      {item.currentStock} {item.unit}
                                    </span>
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label htmlFor="half-quantity" className="text-sm font-medium text-gray-700">Quantity</Label>
                          <Input
                            id="half-quantity"
                            type="number"
                            min="0"
                            step="0.01"
                            value={newHalfIngredient.quantity}
                            onChange={(e) => setNewHalfIngredient(prev => ({
                              ...prev,
                              quantity: parseFloat(e.target.value) || 0
                            }))}
                            className="mt-1 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <Label htmlFor="half-unit" className="text-sm font-medium text-gray-700">Unit</Label>
                          <Select value={newHalfIngredient.unit} onValueChange={(value: any) => setNewHalfIngredient(prev => ({ ...prev, unit: value }))}>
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
                          <Label htmlFor="half-costPerUnit" className="text-sm font-medium text-gray-700">Cost/Unit (₹)</Label>
                          <Input
                            id="half-costPerUnit"
                            type="number"
                            min="0"
                            step="0.01"
                            value={newHalfIngredient.costPerUnit}
                            onChange={(e) => setNewHalfIngredient(prev => ({
                              ...prev,
                              costPerUnit: parseFloat(e.target.value) || 0
                            }))}
                            className="mt-1 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                          />
                        </div>
                        <div className="flex items-end">
                          <Button 
                            onClick={handleAddHalfIngredient} 
                            className="w-full bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white shadow-lg hover:shadow-xl transition-all duration-200 transform hover:scale-105"
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>

                    {/* Full Portion Ingredient Form */}
                    <div className="bg-gradient-to-r from-green-50 to-emerald-50 p-4 rounded-lg border border-green-200">
                      <Label className="text-md font-medium text-green-800 mb-3 block">Add Full Portion Ingredient</Label>
                      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                        <div>
                          <Label htmlFor="full-ingredient" className="text-sm font-medium text-gray-700">Ingredient</Label>
                          <Select 
                            value={newFullIngredient.ingredientId} 
                            onValueChange={(value) => {
                              const ingredient = inventoryItems.find(item => item.id === value);
                              setNewFullIngredient(prev => ({
                                ...prev,
                                ingredientId: value,
                                ingredientName: ingredient?.name || '',
                                costPerUnit: ingredient?.costPerUnit || 0
                              }));
                            }}
                          >
                            <SelectTrigger className="mt-1 border-gray-300 focus:border-green-500 focus:ring-green-500">
                              <SelectValue placeholder="Select ingredient" />
                            </SelectTrigger>
                            <SelectContent>
                              <div className="p-2">
                                <Input
                                  placeholder="Search ingredients..."
                                  value={ingredientSearch}
                                  onChange={(e) => setIngredientSearch(e.target.value)}
                                  onKeyDown={(e) => e.stopPropagation()}
                                  onClick={(e) => e.stopPropagation()}
                                  className="mb-2"
                                  autoFocus
                                />
                              </div>
                              {filteredInventoryItems.map(item => (
                                <SelectItem key={item.id} value={item.id}>
                                  <div className="flex items-center justify-between w-full">
                                    <span>{item.name}</span>
                                    <span className="text-gray-500 text-sm">
                                      {item.currentStock} {item.unit}
                                    </span>
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label htmlFor="full-quantity" className="text-sm font-medium text-gray-700">Quantity</Label>
                          <Input
                            id="full-quantity"
                            type="number"
                            min="0"
                            step="0.01"
                            value={newFullIngredient.quantity}
                            onChange={(e) => setNewFullIngredient(prev => ({
                              ...prev,
                              quantity: parseFloat(e.target.value) || 0
                            }))}
                            className="mt-1 border-gray-300 focus:border-green-500 focus:ring-green-500"
                          />
                        </div>
                        <div>
                          <Label htmlFor="full-unit" className="text-sm font-medium text-gray-700">Unit</Label>
                          <Select value={newFullIngredient.unit} onValueChange={(value: any) => setNewFullIngredient(prev => ({ ...prev, unit: value }))}>
                            <SelectTrigger className="mt-1 border-gray-300 focus:border-green-500 focus:ring-green-500">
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
                          <Label htmlFor="full-costPerUnit" className="text-sm font-medium text-gray-700">Cost/Unit (₹)</Label>
                          <Input
                            id="full-costPerUnit"
                            type="number"
                            min="0"
                            step="0.01"
                            value={newFullIngredient.costPerUnit}
                            onChange={(e) => setNewFullIngredient(prev => ({
                              ...prev,
                              costPerUnit: parseFloat(e.target.value) || 0
                            }))}
                            className="mt-1 border-gray-300 focus:border-green-500 focus:ring-green-500"
                          />
                        </div>
                        <div className="flex items-end">
                          <Button 
                            onClick={handleAddFullIngredient} 
                            className="w-full bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 text-white shadow-lg hover:shadow-xl transition-all duration-200 transform hover:scale-105"
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Regular ingredient form for items without variations */
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-3 mt-3">
                    <div>
                      <Label htmlFor="ingredient" className="text-sm font-medium text-gray-700">Ingredient</Label>
                      <Select 
                        value={newIngredient.ingredientId} 
                        onValueChange={(value) => {
                          const ingredient = inventoryItems.find(item => item.id === value);
                          setNewIngredient(prev => ({
                            ...prev,
                            ingredientId: value,
                            ingredientName: ingredient?.name || '',
                            costPerUnit: ingredient?.costPerUnit || 0
                          }));
                        }}
                      >
                        <SelectTrigger className="mt-1 border-gray-300 focus:border-orange-500 focus:ring-orange-500">
                          <SelectValue placeholder="Select ingredient" />
                        </SelectTrigger>
                        <SelectContent>
                          <div className="p-2">
                            <Input
                              placeholder="Search ingredients..."
                              value={ingredientSearch}
                              onChange={(e) => setIngredientSearch(e.target.value)}
                              onKeyDown={(e) => e.stopPropagation()}
                              onClick={(e) => e.stopPropagation()}
                              className="mb-2"
                              autoFocus
                            />
                          </div>
                          {filteredInventoryItems.map(item => (
                            <SelectItem key={item.id} value={item.id}>
                              <div className="flex items-center justify-between w-full">
                                <span>{item.name}</span>
                                <span className="text-gray-500 text-sm">
                                  {item.currentStock} {item.unit}
                                </span>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="quantity" className="text-sm font-medium text-gray-700">Quantity</Label>
                      <Input
                        id="quantity"
                        type="number"
                        min="0"
                        step="0.01"
                        value={newIngredient.quantity}
                        onChange={(e) => setNewIngredient(prev => ({
                          ...prev,
                          quantity: parseFloat(e.target.value) || 0
                        }))}
                        className="mt-1 border-gray-300 focus:border-orange-500 focus:ring-orange-500"
                      />
                    </div>
                    <div>
                      <Label htmlFor="unit" className="text-sm font-medium text-gray-700">Unit</Label>
                      <Select value={newIngredient.unit} onValueChange={(value: any) => setNewIngredient(prev => ({ ...prev, unit: value }))}>
                        <SelectTrigger className="mt-1 border-gray-300 focus:border-orange-500 focus:ring-orange-500">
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
                      <Label htmlFor="costPerUnit" className="text-sm font-medium text-gray-700">Cost/Unit (₹)</Label>
                      <Input
                        id="costPerUnit"
                        type="number"
                        min="0"
                        step="0.01"
                        value={newIngredient.costPerUnit}
                        onChange={(e) => setNewIngredient(prev => ({
                          ...prev,
                          costPerUnit: parseFloat(e.target.value) || 0
                        }))}
                        className="mt-1 border-gray-300 focus:border-orange-500 focus:ring-orange-500"
                      />
                    </div>
                    <div className="flex items-end">
                      <Button 
                        onClick={handleAddIngredient} 
                        className="w-full bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 text-white shadow-lg hover:shadow-xl transition-all duration-200 transform hover:scale-105"
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Ingredients List */}
              {formData.hasVariations ? (
                /* Half and Full Portion Ingredients */
                <div className="space-y-6">
                  {/* Half Portion Ingredients */}
                  {formData.halfIngredients.length > 0 && (
                    <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-4 rounded-lg border border-blue-200">
                      <Label className="text-sm font-medium text-blue-800 mb-3 block">Half Portion Ingredients</Label>
                      <div className="space-y-2">
                        {formData.halfIngredients.map((ingredient, index) => (
                          <div key={index} className="flex items-center justify-between p-3 bg-white rounded-lg border border-blue-100 shadow-sm hover:shadow-md transition-all duration-200">
                            <div className="flex-1">
                              <span className="font-medium text-gray-800">{ingredient.ingredientName}</span>
                              <span className="text-gray-600 ml-2">
                                {ingredient.quantity} {ingredient.unit} × ₹{ingredient.costPerUnit} = ₹{(() => {
                                  const inventoryItem = inventoryItems.find(item => item.id === ingredient.ingredientId);
                                  const inventoryUnit = inventoryItem?.unit || 'grams';
                                  return calculateIngredientCost(
                                    ingredient.quantity, 
                                    ingredient.unit, 
                                    ingredient.costPerUnit, 
                                    inventoryUnit
                                  ).toFixed(2);
                                })()}
                              </span>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                if (window.confirm(`Are you sure you want to remove ${ingredient.ingredientName} from half portion?`)) {
                                  handleRemoveHalfIngredient(index);
                                }
                              }}
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                      <div className="mt-4 p-3 bg-gradient-to-r from-blue-100 to-indigo-100 rounded-lg border border-blue-200">
                        <span className="font-medium text-blue-800">Half Portion Cost: ₹</span>
                        <span className="font-bold text-blue-900 text-lg">
                          {formData.halfIngredients.reduce((sum, ingredient) => {
                            const inventoryItem = inventoryItems.find(item => item.id === ingredient.ingredientId);
                            const inventoryUnit = inventoryItem?.unit || 'grams';
                            return sum + calculateIngredientCost(
                              ingredient.quantity, 
                              ingredient.unit, 
                              ingredient.costPerUnit, 
                              inventoryUnit
                            );
                          }, 0).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Full Portion Ingredients */}
                  {formData.fullIngredients.length > 0 && (
                    <div className="bg-gradient-to-r from-green-50 to-emerald-50 p-4 rounded-lg border border-green-200">
                      <Label className="text-sm font-medium text-green-800 mb-3 block">Full Portion Ingredients</Label>
                      <div className="space-y-2">
                        {formData.fullIngredients.map((ingredient, index) => (
                          <div key={index} className="flex items-center justify-between p-3 bg-white rounded-lg border border-green-100 shadow-sm hover:shadow-md transition-all duration-200">
                            <div className="flex-1">
                              <span className="font-medium text-gray-800">{ingredient.ingredientName}</span>
                              <span className="text-gray-600 ml-2">
                                {ingredient.quantity} {ingredient.unit} × ₹{ingredient.costPerUnit} = ₹{(() => {
                                  const inventoryItem = inventoryItems.find(item => item.id === ingredient.ingredientId);
                                  const inventoryUnit = inventoryItem?.unit || 'grams';
                                  return calculateIngredientCost(
                                    ingredient.quantity, 
                                    ingredient.unit, 
                                    ingredient.costPerUnit, 
                                    inventoryUnit
                                  ).toFixed(2);
                                })()}
                              </span>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                if (window.confirm(`Are you sure you want to remove ${ingredient.ingredientName} from full portion?`)) {
                                  handleRemoveFullIngredient(index);
                                }
                              }}
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                      <div className="mt-4 p-3 bg-gradient-to-r from-green-100 to-emerald-100 rounded-lg border border-green-200">
                        <span className="font-medium text-green-800">Full Portion Cost: ₹</span>
                        <span className="font-bold text-green-900 text-lg">
                          {formData.fullIngredients.reduce((sum, ingredient) => {
                            const inventoryItem = inventoryItems.find(item => item.id === ingredient.ingredientId);
                            const inventoryUnit = inventoryItem?.unit || 'grams';
                            return sum + calculateIngredientCost(
                              ingredient.quantity, 
                              ingredient.unit, 
                              ingredient.costPerUnit, 
                              inventoryUnit
                            );
                          }, 0).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Total Cost for Both Portions */}
                  {(formData.halfIngredients.length > 0 || formData.fullIngredients.length > 0) && (
                    <div className="mt-4 p-4 bg-gradient-to-r from-orange-100 to-yellow-100 rounded-lg border border-orange-200">
                      <span className="font-medium text-orange-800">Total Recipe Cost (Half + Full): ₹</span>
                      <span className="font-bold text-orange-900 text-xl">
                        {(formData.halfIngredients.reduce((sum, ingredient) => {
                          const inventoryItem = inventoryItems.find(item => item.id === ingredient.ingredientId);
                          const inventoryUnit = inventoryItem?.unit || 'grams';
                          return sum + calculateIngredientCost(
                            ingredient.quantity, 
                            ingredient.unit, 
                            ingredient.costPerUnit, 
                            inventoryUnit
                          );
                        }, 0) + formData.fullIngredients.reduce((sum, ingredient) => {
                          const inventoryItem = inventoryItems.find(item => item.id === ingredient.ingredientId);
                          const inventoryUnit = inventoryItem?.unit || 'grams';
                          return sum + calculateIngredientCost(
                            ingredient.quantity, 
                            ingredient.unit, 
                            ingredient.costPerUnit, 
                            inventoryUnit
                          );
                        }, 0)).toFixed(2)}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                /* Regular ingredients for items without variations */
                formData.ingredients.length > 0 && (
                  <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-4 rounded-lg border border-blue-200">
                    <Label className="text-sm font-medium text-blue-800 mb-3 block">Added Ingredients</Label>
                    <div className="space-y-2">
                      {formData.ingredients.map((ingredient, index) => (
                        <div key={index} className="flex items-center justify-between p-3 bg-white rounded-lg border border-blue-100 shadow-sm hover:shadow-md transition-all duration-200">
                          <div className="flex-1">
                            <span className="font-medium text-gray-800">{ingredient.ingredientName}</span>
                            <span className="text-gray-600 ml-2">
                              {ingredient.quantity} {ingredient.unit} × ₹{ingredient.costPerUnit} = ₹{(() => {
                                const inventoryItem = inventoryItems.find(item => item.id === ingredient.ingredientId);
                                const inventoryUnit = inventoryItem?.unit || 'grams';
                                return calculateIngredientCost(
                                  ingredient.quantity, 
                                  ingredient.unit, 
                                  ingredient.costPerUnit, 
                                  inventoryUnit
                                ).toFixed(2);
                              })()}
                            </span>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              if (window.confirm(`Are you sure you want to remove ${ingredient.ingredientName} from this recipe?`)) {
                                handleRemoveIngredient(index);
                              }
                            }}
                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 p-3 bg-gradient-to-r from-orange-100 to-yellow-100 rounded-lg border border-orange-200">
                      <span className="font-medium text-orange-800">Total Recipe Cost: ₹</span>
                      <span className="font-bold text-orange-900 text-lg">
                        {formData.ingredients.reduce((sum, ingredient) => {
                          const inventoryItem = inventoryItems.find(item => item.id === ingredient.ingredientId);
                          const inventoryUnit = inventoryItem?.unit || 'grams';
                          return sum + calculateIngredientCost(
                            ingredient.quantity, 
                            ingredient.unit, 
                            ingredient.costPerUnit, 
                            inventoryUnit
                          );
                        }, 0).toFixed(2)}
                      </span>
                    </div>
                  </div>
                )
              )}

              {/* Action Buttons */}
              <div className="flex gap-3 pt-4">
                <Button 
                  onClick={handleSaveRecipe} 
                  className="flex items-center gap-2 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white shadow-lg hover:shadow-xl transition-all duration-200 transform hover:scale-105"
                >
                  <Save className="h-4 w-4" />
                  {selectedRecipe ? 'Update Recipe' : 'Save Recipe'}
                </Button>
                <Button 
                  variant="outline" 
                  onClick={handleCancel}
                  className="border-gray-300 hover:bg-gray-50 transition-all duration-200"
                >
                  Cancel
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Recipes List */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredRecipes.map(recipe => (
            <Card key={recipe.id} className="bg-white shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105 border-0 overflow-hidden group">
              <CardHeader className="bg-gradient-to-r from-orange-50 to-yellow-50 border-b border-orange-100">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg text-orange-800 group-hover:text-orange-900 transition-colors duration-200">
                    {recipe.menuItemName}
                  </CardTitle>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleEditRecipe(recipe)}
                      className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteRecipe(recipe.id)}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <p className="text-sm text-orange-600 capitalize">
                  {recipe.category.replace('-', ' ')}
                </p>
              </CardHeader>
              <CardContent className="p-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-700 flex items-center gap-1">
                      <Package className="h-4 w-4 text-blue-600" />
                      Ingredients:
                    </span>
                    <span className="text-sm text-gray-600 bg-blue-100 px-2 py-1 rounded-full">
                      {recipe.ingredients.length} items
                    </span>
                  </div>
                  <div className="space-y-1">
                    {recipe.ingredients.slice(0, 3).map((ingredient, index) => (
                      <div key={index} className="text-sm text-gray-600 flex items-center gap-1">
                        <div className="w-1 h-1 bg-orange-400 rounded-full"></div>
                        {ingredient.ingredientName} ({ingredient.quantity} {ingredient.unit})
                      </div>
                    ))}
                    {recipe.ingredients.length > 3 && (
                      <div className="text-sm text-gray-500 bg-gray-100 px-2 py-1 rounded-full inline-block">
                        +{recipe.ingredients.length - 3} more ingredients
                      </div>
                    )}
                  </div>
                  <div className="pt-3 border-t border-gray-100">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-gray-700 flex items-center gap-1">
                        <DollarSign className="h-4 w-4 text-green-600" />
                        Total Cost:
                      </span>
                      <span className="font-bold text-green-600 text-lg">₹{recipe.totalCost.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {filteredRecipes.length === 0 && (
          <Card className="bg-white shadow-lg border-0">
            <CardContent className="p-12 text-center">
              <div className="flex flex-col items-center gap-4">
                <div className="relative">
                  <ChefHat className="h-16 w-16 text-gray-300" />
                  <Sparkles className="h-6 w-6 text-orange-500 absolute -top-2 -right-2 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-xl font-medium text-gray-900 mb-2">No recipes found</h3>
                  <p className="text-gray-600">
                    {searchTerm || selectedCategory !== 'all' 
                      ? 'Try adjusting your search or filter criteria.'
                      : 'Create your first recipe to get started with ingredient management.'
                    }
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default RecipeManagement;