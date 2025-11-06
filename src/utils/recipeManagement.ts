// Recipe Management Utility
// Placeholder implementation to prevent import errors

export interface RecipeIngredient {
  ingredientId: string;
  ingredientName: string;
  quantity: number;
  unit: string;
  costPerUnit: number;
}

export interface Recipe {
  id: string;
  menuItemId: number;
  menuItemName: string;
  category: string;
  hasVariations?: boolean;
  ingredients: RecipeIngredient[];
  halfIngredients?: RecipeIngredient[];
  fullIngredients?: RecipeIngredient[];
  totalCost: number;
  createdAt: string;
  updatedAt: string;
}

export interface StockAlert {
  id: string;
  ingredientId: string;
  ingredientName: string;
  currentStock: number;
  minStockLevel: number;
  alertType: 'low_stock' | 'out_of_stock' | 'expiring_soon';
  isActive: boolean;
  createdAt: string;
}

export interface StockPurchase {
  id: string;
  ingredientId: string;
  ingredientName: string;
  quantity: number;
  unit: string;
  costPerUnit: number;
  totalCost: number;
  supplier: string;
  purchaseDate: string;
  purchasedBy: string;
  notes?: string;
}

// Placeholder functions
export const getAllRecipes = (): Recipe[] => {
  try {
    const stored = localStorage.getItem('wok_ka_tadka_recipes');
    return stored ? JSON.parse(stored) : [];
  } catch (error) {
    console.error('Error loading recipes:', error);
    return [];
  }
};

export const createRecipe = (recipeData: Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'>): Recipe => {
  const recipes = getAllRecipes();
  const newRecipe: Recipe = {
    ...recipeData,
    id: `RECIPE_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  
  console.log('🔍 DEBUG: Creating new recipe:', newRecipe);
  
  recipes.push(newRecipe);
  localStorage.setItem('wok_ka_tadka_recipes', JSON.stringify(recipes));
  
  console.log('✅ DEBUG: Recipe saved successfully. Total recipes:', recipes.length);
  
  return newRecipe;
};

export const updateRecipe = (id: string, updates: Partial<Recipe>): boolean => {
  const recipes = getAllRecipes();
  const index = recipes.findIndex(recipe => recipe.id === id);
  
  if (index === -1) return false;
  
  recipes[index] = { ...recipes[index], ...updates, updatedAt: new Date().toISOString() };
  localStorage.setItem('wok_ka_tadka_recipes', JSON.stringify(recipes));
  return true;
};

export const deleteRecipe = (id: string): boolean => {
  const recipes = getAllRecipes();
  const filteredRecipes = recipes.filter(recipe => recipe.id !== id);
  
  if (filteredRecipes.length === recipes.length) return false;
  
  localStorage.setItem('wok_ka_tadka_recipes', JSON.stringify(filteredRecipes));
  return true;
};

export const getAllStockAlerts = (): StockAlert[] => {
  try {
    const stored = localStorage.getItem('wok_ka_tadka_stock_alerts');
    return stored ? JSON.parse(stored) : [];
  } catch (error) {
    console.error('Error loading stock alerts:', error);
    return [];
  }
};

export const getAllStockPurchases = (): StockPurchase[] => {
  try {
    const stored = localStorage.getItem('wok_ka_tadka_stock_purchases');
    return stored ? JSON.parse(stored) : [];
  } catch (error) {
    console.error('Error loading stock purchases:', error);
    return [];
  }
};

export const addStockPurchase = (purchaseData: Omit<StockPurchase, 'id'>): StockPurchase => {
  const purchases = getAllStockPurchases();
  const newPurchase: StockPurchase = {
    ...purchaseData,
    id: `PURCHASE_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`
  };
  
  purchases.push(newPurchase);
  localStorage.setItem('wok_ka_tadka_stock_purchases', JSON.stringify(purchases));
  return newPurchase;
};

export const deleteStockPurchase = (id: string): boolean => {
  const purchases = getAllStockPurchases();
  const filteredPurchases = purchases.filter(purchase => purchase.id !== id);
  
  if (filteredPurchases.length === purchases.length) return false;
  
  localStorage.setItem('wok_ka_tadka_stock_purchases', JSON.stringify(filteredPurchases));
  return true;
};

export const getExpenseReport = (startDate: string, endDate: string): any => {
  const purchases = getAllStockPurchases();
  console.log('🔍 All purchases:', purchases);
  
  const filteredPurchases = purchases.filter(purchase => {
    const purchaseDate = purchase.purchaseDate.split('T')[0]; // Extract date part from ISO string
    return purchaseDate >= startDate && purchaseDate <= endDate;
  });
  console.log('🔍 Filtered purchases:', filteredPurchases);
  
  const totalAmount = filteredPurchases.reduce((sum, purchase) => {
    const cost = purchase.totalCost || 0;
    console.log('🔍 Purchase cost:', { purchase: purchase.ingredientName, totalCost: purchase.totalCost, cost });
    return sum + cost;
  }, 0);
  const purchaseCount = filteredPurchases.length;
  const averagePerPurchase = purchaseCount > 0 ? totalAmount / purchaseCount : 0;
  
  const result = {
    startDate,
    endDate,
    totalAmount: Math.round(totalAmount * 100) / 100, // Round to 2 decimal places
    purchaseCount,
    averagePerPurchase: Math.round(averagePerPurchase * 100) / 100, // Round to 2 decimal places
    purchases: filteredPurchases
  };
  
  console.log('🔍 Expense report result:', result);
  return result;
};

export const checkStockLevels = (): StockAlert[] => {
  // Placeholder implementation
  return [];
};
