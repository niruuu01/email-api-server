// Inventory-Order Integration Utility
// Handles automatic stock deduction and low stock alerts

import { InventoryItem, StockTransaction } from './inventoryStorage';
import { Recipe, RecipeIngredient } from './recipeManagement';
import { getAllInventoryItems, updateInventoryItem, recordTransaction } from './inventoryStorage';
import { getAllRecipes } from './recipeManagement';

export interface OrderItem {
  id: number;
  name: string;
  quantity: number;
  price: number;
  category?: string;
  variation?: string; // 'half' or 'full' for items with variations
}

export interface StockDeductionResult {
  success: boolean;
  deductedItems: Array<{
    inventoryItem: InventoryItem;
    quantityDeducted: number;
    remainingStock: number;
  }>;
  errors: string[];
  lowStockAlerts: Array<{
    item: InventoryItem;
    currentStock: number;
    minStockLevel: number;
  }>;
}

export interface StockRestorationResult {
  success: boolean;
  restoredItems: Array<{
    inventoryItem: InventoryItem;
    quantityRestored: number;
    newStock: number;
  }>;
  errors: string[];
}

// Find inventory item by name (case-insensitive)
export const findInventoryItemByName = (name: string, inventoryItems: InventoryItem[]): InventoryItem | null => {
  const normalizedName = name.toLowerCase().trim();
  return inventoryItems.find(item => 
    item.name.toLowerCase().trim() === normalizedName
  ) || null;
};

// Get recipe for a menu item
export const getRecipeForMenuItem = (menuItemId: number): Recipe | null => {
  const recipes = getAllRecipes();
  console.log('🔍 DEBUG: Looking for recipe with menuItemId:', menuItemId);
  console.log('🔍 DEBUG: Available recipes:', recipes.map(r => ({ id: r.id, menuItemId: r.menuItemId, menuItemName: r.menuItemName })));
  
  const recipe = recipes.find(recipe => recipe.menuItemId === menuItemId) || null;
  console.log('🔍 DEBUG: Found recipe:', recipe);
  return recipe;
};

// Helper function to round to avoid floating point precision issues
const roundToPrecision = (num: number, precision: number = 6): number => {
  return Math.round(num * Math.pow(10, precision)) / Math.pow(10, precision);
};

// Unit conversion utility for inventory deductions
const convertToInventoryUnit = (quantity: number, fromUnit: string, toUnit: string): number => {
  // Convert to base unit first
  let baseQuantity: number;
  switch (fromUnit.toLowerCase()) {
    case 'kg':
      baseQuantity = quantity * 1000; // Convert kg to grams
      break;
    case 'grams':
      baseQuantity = quantity; // Already in grams
      break;
    case 'liters':
      baseQuantity = quantity * 1000; // Convert liters to ml
      break;
    case 'ml':
      baseQuantity = quantity; // Already in ml
      break;
    case 'bottles':
      baseQuantity = quantity; // Keep as is
      break;
    default:
      baseQuantity = quantity;
  }
  
  // Convert from base unit to target unit
  let result: number;
  switch (toUnit.toLowerCase()) {
    case 'kg':
      result = baseQuantity / 1000; // Convert grams to kg
      return roundToPrecision(result, 3); // Round to 3 decimal places for kg
    case 'grams':
      result = baseQuantity; // Already in grams
      return Math.round(result); // Round to whole grams
    case 'liters':
      result = baseQuantity / 1000; // Convert ml to liters
      return roundToPrecision(result, 3); // Round to 3 decimal places for liters
    case 'ml':
      result = baseQuantity; // Already in ml
      return Math.round(result); // Round to whole ml
    case 'bottles':
      result = baseQuantity; // Keep as is
      return Math.round(result); // Round to whole bottles
    default:
      result = baseQuantity;
      return roundToPrecision(result, 3);
  }
};

// Convert recipe ingredients to inventory deductions
export const calculateInventoryDeductions = (
  orderItems: OrderItem[],
  quantityMultiplier: number = 1
): Array<{ inventoryItem: InventoryItem; quantityToDeduct: number }> => {
  const inventoryItems = getAllInventoryItems();
  const deductions: Array<{ inventoryItem: InventoryItem; quantityToDeduct: number }> = [];
  
  console.log('🔍 DEBUG: Starting inventory deduction calculation');
  console.log('🔍 DEBUG: Order items:', orderItems);
  console.log('🔍 DEBUG: Available inventory items:', inventoryItems.map(i => ({ name: i.name, currentStock: i.currentStock, unit: i.unit })));
  
  for (const orderItem of orderItems) {
    console.log(`🔍 DEBUG: Processing order item: ${orderItem.name} (ID: ${orderItem.id})`);

    // Try to find recipe by menuItemId first
    let recipe = getRecipeForMenuItem(orderItem.id);

    // Prepare normalized base name for comparisons
    const normalizedBaseName = orderItem.name
      .replace(/\s*\((half|full)\)\s*$/i, '')
      .trim()
      .toLowerCase();

    // If ID-based recipe was found but name mismatches, prefer name match
    if (recipe && recipe.menuItemName && recipe.menuItemName.trim().toLowerCase() !== normalizedBaseName) {
      const allRecipes = getAllRecipes();
      const recipeByName = allRecipes.find(r =>
        r.menuItemName && r.menuItemName.trim().toLowerCase() === normalizedBaseName
      ) || null;
      if (recipeByName) {
        console.log('🔍 DEBUG: Replacing ID-based recipe with name-matched recipe due to mismatch:', {
          orderItemName: orderItem.name,
          normalizedBaseName,
          idMatched: { id: recipe.id, menuItemId: recipe.menuItemId, menuItemName: recipe.menuItemName },
          nameMatched: { id: recipeByName.id, menuItemId: recipeByName.menuItemId, menuItemName: recipeByName.menuItemName }
        });
        recipe = recipeByName;
      }
    }

    // Fallback: find recipe by normalized item name (strip variation suffixes)
    if (!recipe) {
      const allRecipes = getAllRecipes();
      const recipeByName = allRecipes.find(r =>
        r.menuItemName && r.menuItemName.trim().toLowerCase() === normalizedBaseName
      ) || null;

      if (recipeByName) {
        recipe = recipeByName;
        console.log('🔍 DEBUG: Fallback recipe matched by name:', {
          orderItemName: orderItem.name,
          normalizedBaseName,
          matchedRecipe: { id: recipeByName.id, menuItemId: recipeByName.menuItemId, menuItemName: recipeByName.menuItemName }
        });
      } else {
        console.warn(`❌ No recipe found for menu item: ${orderItem.name} (ID: ${orderItem.id})`);
        console.log('💡 TIP: Create a recipe in Recipe Management page first or ensure item names match.');
        const allRecipesNames = getAllRecipes().map(r => r.menuItemName);
        console.log('🔍 DEBUG: Available recipe names:', allRecipesNames);
        continue;
      }
    }

    // Calculate total quantity needed (order quantity * recipe multiplier)
    const totalQuantityNeeded = orderItem.quantity * quantityMultiplier;

    // Determine variation more robustly for recipes with variations
    const explicitVariation = orderItem.variation && ['half', 'full'].includes(orderItem.variation.toLowerCase())
      ? orderItem.variation.toLowerCase()
      : undefined;
    const nameVarMatch = orderItem.name.match(/\((half|full)\)/i);
    const inferredVariation = nameVarMatch ? nameVarMatch[1].toLowerCase() : undefined;
    const effectiveVariation = explicitVariation || inferredVariation;

    // Process ingredients based on whether the recipe has variations
    if (recipe.hasVariations) {
      // For items with half/full variations, require a clear variation; default to full if none
      const isHalfPortion = effectiveVariation === 'half';
      const ingredientsToProcess = isHalfPortion ? recipe.halfIngredients : recipe.fullIngredients;

      console.log(`🔍 DEBUG: Processing ${isHalfPortion ? 'half' : 'full'} portion ingredients for ${orderItem.name}`);
      console.log(`🔍 DEBUG: Order item variation (explicit/inferred): ${effectiveVariation}`);
      console.log(`🔍 DEBUG: Quantity: ${orderItem.quantity}, totalQuantityNeeded: ${totalQuantityNeeded}`);

      // Process each ingredient in the appropriate portion
      for (const ingredient of ingredientsToProcess) {
        const inventoryItem = findInventoryItemByName(ingredient.ingredientName, inventoryItems);
        if (!inventoryItem) {
          console.warn(`Inventory item not found for ingredient: ${ingredient.ingredientName}`);
          continue;
        }

        // Convert recipe quantity to inventory unit
        const convertedQuantity = convertToInventoryUnit(
          ingredient.quantity,
          ingredient.unit,
          inventoryItem.unit
        );

        // Calculate quantity to deduct (converted recipe quantity * order quantity)
        const quantityToDeduct = roundToPrecision(convertedQuantity * totalQuantityNeeded, 3);

        console.log(`🔍 DEBUG: Unit conversion for ${ingredient.ingredientName} (${isHalfPortion ? 'half' : 'full'} portion):`, {
          recipeQuantity: ingredient.quantity,
          recipeUnit: ingredient.unit,
          inventoryUnit: inventoryItem.unit,
          convertedQuantity: convertedQuantity,
          totalQuantityNeeded: totalQuantityNeeded,
          quantityToDeduct: quantityToDeduct
        });

        // Check if we already have a deduction for this inventory item
        const existingDeduction = deductions.find(d => d.inventoryItem.id === inventoryItem.id);
        if (existingDeduction) {
          existingDeduction.quantityToDeduct += quantityToDeduct;
        } else {
          deductions.push({
            inventoryItem,
            quantityToDeduct
          });
        }
      }
    } else {
      // For regular items without variations, process ingredients normally
      console.log(`🔍 DEBUG: Processing regular ingredients for ${orderItem.name}`);

      for (const ingredient of recipe.ingredients) {
        const inventoryItem = findInventoryItemByName(ingredient.ingredientName, inventoryItems);
        if (!inventoryItem) {
          console.warn(`Inventory item not found for ingredient: ${ingredient.ingredientName}`);
          continue;
        }

        // Convert recipe quantity to inventory unit
        const convertedQuantity = convertToInventoryUnit(
          ingredient.quantity,
          ingredient.unit,
          inventoryItem.unit
        );

        // Calculate quantity to deduct (converted recipe quantity * order quantity)
        const quantityToDeduct = roundToPrecision(convertedQuantity * totalQuantityNeeded, 3);

        console.log(`🔍 DEBUG: Unit conversion for ${ingredient.ingredientName}:`, {
          recipeQuantity: ingredient.quantity,
          recipeUnit: ingredient.unit,
          inventoryUnit: inventoryItem.unit,
          convertedQuantity: convertedQuantity,
          totalQuantityNeeded: totalQuantityNeeded,
          quantityToDeduct: quantityToDeduct
        });

        // Check if we already have a deduction for this inventory item
        const existingDeduction = deductions.find(d => d.inventoryItem.id === inventoryItem.id);
        if (existingDeduction) {
          existingDeduction.quantityToDeduct += quantityToDeduct;
        } else {
          deductions.push({
            inventoryItem,
            quantityToDeduct
          });
        }
      }
    }
  }
  
  return deductions;
};

// Deduct inventory items and return result
export const deductInventoryForOrder = (
  orderItems: OrderItem[],
  performedBy: string = 'system'
): StockDeductionResult => {
  console.log('🔍 DEBUG: ===== DEDUCT INVENTORY FOR ORDER STARTED =====');
  console.log('🔍 DEBUG: Order items:', orderItems);
  console.log('🔍 DEBUG: Performed by:', performedBy);
  
  const result: StockDeductionResult = {
    success: true,
    deductedItems: [],
    errors: [],
    lowStockAlerts: []
  };
  
  try {
    // Calculate all deductions needed
    console.log('🔍 DEBUG: Calculating deductions...');
    const deductions = calculateInventoryDeductions(orderItems);
    console.log('🔍 DEBUG: Calculated deductions:', deductions);
    
    if (deductions.length === 0) {
      console.log('❌ DEBUG: No deductions calculated - no valid recipes found');
      result.errors.push('No valid recipes found for order items');
      result.success = false;
      return result;
    }
    
    // Process each deduction
    console.log('🔍 DEBUG: Processing deductions...');
    for (const deduction of deductions) {
      const { inventoryItem, quantityToDeduct } = deduction;
      console.log(`🔍 DEBUG: Processing deduction for ${inventoryItem.name}: ${quantityToDeduct} ${inventoryItem.unit}`);
      console.log(`🔍 DEBUG: Current stock: ${inventoryItem.currentStock} ${inventoryItem.unit}`);
      
      // Check if sufficient stock
      if (inventoryItem.currentStock < quantityToDeduct) {
        console.log(`❌ DEBUG: Insufficient stock for ${inventoryItem.name}`);
        result.errors.push(
          `Insufficient stock for ${inventoryItem.name}. Required: ${quantityToDeduct} ${inventoryItem.unit}, Available: ${inventoryItem.currentStock} ${inventoryItem.unit}`
        );
        result.success = false;
        continue;
      }
      
      // Deduct stock with proper rounding
      const newStock = roundToPrecision(inventoryItem.currentStock - quantityToDeduct, 3);
      console.log(`🔍 DEBUG: Deducting ${quantityToDeduct} from ${inventoryItem.currentStock} = ${newStock}`);
      updateInventoryItem(inventoryItem.id, { currentStock: newStock });
      console.log(`✅ DEBUG: Stock updated for ${inventoryItem.name}: ${newStock} ${inventoryItem.unit}`);
      
      // Record transaction for tracking (but don't let it update stock again)
      recordTransaction({
        itemId: inventoryItem.id,
        itemName: inventoryItem.name,
        type: 'usage',
        quantity: quantityToDeduct,
        reason: `Order fulfillment - ${orderItems.map(item => item.name).join(', ')}`,
        performedBy
      });
      
      // Track deduction
      result.deductedItems.push({
        inventoryItem: { ...inventoryItem, currentStock: newStock },
        quantityDeducted: quantityToDeduct,
        remainingStock: newStock
      });
      
      // Check for low stock alert
      if (newStock <= inventoryItem.minStockLevel) {
        result.lowStockAlerts.push({
          item: { ...inventoryItem, currentStock: newStock },
          currentStock: newStock,
          minStockLevel: inventoryItem.minStockLevel
        });
      }
    }
    
  } catch (error) {
    console.log('❌ DEBUG: Error in deduction process:', error);
    result.success = false;
    result.errors.push(`Error processing inventory deduction: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
  
  console.log('🔍 DEBUG: ===== DEDUCTION RESULT =====');
  console.log('🔍 DEBUG: Success:', result.success);
  console.log('🔍 DEBUG: Deducted items:', result.deductedItems);
  console.log('🔍 DEBUG: Errors:', result.errors);
  console.log('🔍 DEBUG: Low stock alerts:', result.lowStockAlerts);
  console.log('🔍 DEBUG: ===== DEDUCTION COMPLETE =====');
  
  return result;
};

// Restore inventory items for cancelled orders and return result
export const restoreInventoryForCancelledOrder = (
  orderItems: OrderItem[],
  performedBy: string = 'system'
): StockRestorationResult => {
  console.log('🔍 DEBUG: ===== RESTORE INVENTORY FOR CANCELLED ORDER STARTED =====');
  console.log('🔍 DEBUG: Order items:', orderItems);
  console.log('🔍 DEBUG: Performed by:', performedBy);
  
  const result: StockRestorationResult = {
    success: true,
    restoredItems: [],
    errors: []
  };
  
  try {
    // Calculate all deductions needed (same logic as deduction)
    console.log('🔍 DEBUG: Calculating restoration quantities...');
    const deductions = calculateInventoryDeductions(orderItems);
    console.log('🔍 DEBUG: Calculated restoration quantities:', deductions);
    
    if (deductions.length === 0) {
      console.log('❌ DEBUG: No restoration calculated - no valid recipes found');
      result.errors.push('No valid recipes found for order items');
      result.success = false;
      return result;
    }
    
    // Process each restoration
    console.log('🔍 DEBUG: Processing restorations...');
    for (const deduction of deductions) {
      const { inventoryItem, quantityToDeduct } = deduction;
      const quantityToRestore = quantityToDeduct; // Same quantity that was deducted
      
      console.log(`🔍 DEBUG: Processing restoration for ${inventoryItem.name}: ${quantityToRestore} ${inventoryItem.unit}`);
      console.log(`🔍 DEBUG: Current stock: ${inventoryItem.currentStock} ${inventoryItem.unit}`);
      
      // Restore stock (add back the deducted quantity) with proper rounding
      const newStock = roundToPrecision(inventoryItem.currentStock + quantityToRestore, 3);
      console.log(`🔍 DEBUG: Restoring ${quantityToRestore} to ${inventoryItem.currentStock} = ${newStock}`);
      updateInventoryItem(inventoryItem.id, { currentStock: newStock });
      console.log(`✅ DEBUG: Stock updated for ${inventoryItem.name}: ${newStock} ${inventoryItem.unit}`);
      
      // Record transaction for tracking
      recordTransaction({
        itemId: inventoryItem.id,
        itemName: inventoryItem.name,
        type: 'restoration',
        quantity: quantityToRestore,
        reason: `Order cancelled - recipe was made - ${orderItems.map(item => item.name).join(', ')}`,
        performedBy
      });
      
      // Track restoration
      result.restoredItems.push({
        inventoryItem: { ...inventoryItem, currentStock: newStock },
        quantityRestored: quantityToRestore,
        newStock: newStock
      });
    }
    
  } catch (error) {
    console.log('❌ DEBUG: Error in restoration process:', error);
    result.success = false;
    result.errors.push(`Error processing inventory restoration: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
  
  console.log('🔍 DEBUG: ===== RESTORATION RESULT =====');
  console.log('🔍 DEBUG: Success:', result.success);
  console.log('🔍 DEBUG: Restored items:', result.restoredItems);
  console.log('🔍 DEBUG: Errors:', result.errors);
  console.log('🔍 DEBUG: ===== RESTORATION COMPLETE =====');
  
  return result;
};

// Check for low stock alerts across all inventory
export const checkLowStockAlerts = (): Array<{
  item: InventoryItem;
  currentStock: number;
  minStockLevel: number;
  alertLevel: 'critical' | 'low';
}> => {
  const inventoryItems = getAllInventoryItems();
  const alerts: Array<{
    item: InventoryItem;
    currentStock: number;
    minStockLevel: number;
    alertLevel: 'critical' | 'low';
  }> = [];
  
  for (const item of inventoryItems) {
    if (item.currentStock <= item.minStockLevel) {
      alerts.push({
        item,
        currentStock: item.currentStock,
        minStockLevel: item.minStockLevel,
        alertLevel: item.currentStock === 0 ? 'critical' : 'low'
      });
    }
  }
  
  return alerts;
};

// Validate if order can be fulfilled based on current stock
export const validateOrderStock = (orderItems: OrderItem[]): {
  canFulfill: boolean;
  missingItems: Array<{
    ingredientName: string;
    required: number;
    available: number;
    unit: string;
  }>;
} => {
  const inventoryItems = getAllInventoryItems();
  const missingItems: Array<{
    ingredientName: string;
    required: number;
    available: number;
    unit: string;
  }> = [];
  
  const deductions = calculateInventoryDeductions(orderItems);
  
  for (const deduction of deductions) {
    const { inventoryItem, quantityToDeduct } = deduction;
    
    if (inventoryItem.currentStock < quantityToDeduct) {
      missingItems.push({
        ingredientName: inventoryItem.name,
        required: quantityToDeduct,
        available: inventoryItem.currentStock,
        unit: inventoryItem.unit
      });
    }
  }
  
  return {
    canFulfill: missingItems.length === 0,
    missingItems
  };
};

// Test function to verify integration works
export const testInventoryIntegration = () => {
  console.log('🧪 TESTING: Inventory Integration - COMPREHENSIVE TEST');
  
  // Check if we have inventory items
  const inventoryItems = getAllInventoryItems();
  console.log('📦 Inventory items:', inventoryItems.length);
  console.log('📦 Inventory details:', inventoryItems.map(item => ({
    name: item.name,
    currentStock: item.currentStock,
    minStockLevel: item.minStockLevel,
    unit: item.unit
  })));
  
  // Check if we have recipes
  const recipes = getAllRecipes();
  console.log('📝 Recipes:', recipes.length);
  console.log('📝 Recipe details:', recipes.map(recipe => ({
    id: recipe.id,
    menuItemId: recipe.menuItemId,
    menuItemName: recipe.menuItemName,
    ingredients: recipe.ingredients.map(ing => ({
      name: ing.ingredientName,
      quantity: ing.quantity,
      unit: ing.unit
    }))
  })));
  
  // Test with Chicken Biryani (ID: 29)
  const testOrder = [{
    id: 29,
    name: "Chicken Biryani",
    quantity: 1,
    price: 220,
    category: "biryani"
  }];
  
  console.log('🍽️ Testing with order:', testOrder);
  
  // Test recipe lookup
  const recipe = getRecipeForMenuItem(29);
  console.log('🔍 Recipe lookup result:', recipe);
  
  // Test ingredient matching
  if (recipe) {
    console.log('🔍 Testing ingredient matching:');
    recipe.ingredients.forEach(ingredient => {
      const inventoryItem = findInventoryItemByName(ingredient.ingredientName, inventoryItems);
      console.log(`  - ${ingredient.ingredientName}: ${inventoryItem ? 'FOUND' : 'NOT FOUND'}`, inventoryItem);
    });
  }
  
  const result = deductInventoryForOrder(testOrder, 'test');
  console.log('🔍 Test result:', result);
  
  // Test low stock alerts
  const lowStockAlerts = checkLowStockAlerts();
  console.log('⚠️ Low stock alerts:', lowStockAlerts);
  
  return result;
};
