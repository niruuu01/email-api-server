import { useState, useEffect, useCallback } from "react";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  ArrowLeft,
  Settings,
  Search,
  Filter,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Clock,
  Calendar,
  AlertTriangle,
  CheckCircle,
  Users,
  Smartphone,
  RotateCcw,
  RefreshCw,
  Brain,
  Lightbulb,
  Target,
  Sparkles,
  TrendingUp,
  ChefHat
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Logo } from "@/components/ui/logo";
import { useToast } from "@/hooks/use-toast";
import { completeMenuItems as originalMenuItems } from "@/data/completeMenuData";
import { menuStatusManager, MenuItemStatus, CategoryStatus } from "@/utils/menuStatusManager";
import { searchMenuItems } from "@/utils/shortcodeSearch";
import { openRouterAI, type AIInsight } from "@/services/openRouterAI";
import { getAllInventoryItems } from "@/utils/inventoryStorage";
import { InteractiveChatbot } from "@/components/ai/InteractiveChatbot";

// Enhanced categories with icons and proper naming
const baseCategories = [
  { key: "all", name: "All Categories", icon: "🍽️" },
  { key: "tandoori-breads", name: "Tandoori Breads", icon: "🫓" },
  { key: "papad-salad", name: "Papad & Salad", icon: "🥗" },
  { key: "extras", name: "Extras", icon: "➕" },
  { key: "biryani", name: "Biryani", icon: "🍚" },
  { key: "bulk-order", name: "Bulk Order", icon: "📦" },
  { key: "tandoori-veg", name: "Tandoori Veg", icon: "🥬" },
  { key: "tandoori-chicken", name: "Tandoori Chicken", icon: "🍗" },
  { key: "soup-veg", name: "Soup (Veg)", icon: "🥣" },
  { key: "soup-nonveg", name: "Soup (Non-Veg)", icon: "🍲" },
  { key: "starters-veg", name: "Starters (Veg)", icon: "🥘" },
  { key: "starters-nonveg", name: "Starters (Non-Veg)", icon: "🍖" },
  { key: "noodles-veg", name: "Noodles (Veg)", icon: "🍜" },
  { key: "noodles-nonveg", name: "Noodles (Non-Veg)", icon: "🍝" },
  { key: "rice-veg", name: "Rice (Veg)", icon: "🍚" },
  { key: "rice-nonveg", name: "Rice (Non-Veg)", icon: "🍛" },
  { key: "chinese-gravy", name: "Chinese Gravy", icon: "🥘" },
  { key: "indian-punjabi-veg", name: "Indian & Punjabi (Veg)", icon: "🍛" },
  { key: "chicken-gravy", name: "Chicken Gravy", icon: "🍗" },
  { key: "egg-dishes", name: "Egg Dishes", icon: "🥚" }
];

const DISABLE_REASONS = [
  "Chef Absent",
  "Out of Stock", 
  "Equipment Issue",
  "Maintenance",
  "Ingredient Shortage",
  "Quality Issue",
  "Other"
];

const MenuManagement = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  // State for available categories (base + user-added)
  const [availableCategories, setAvailableCategories] = useState(baseCategories);

  // Global Escape key handler for back navigation
  useEscapeKey("/admin/dashboard");

  // Auto-enable expired items and update countdown timers
  useEffect(() => {
    // Check for expired items and categories on component mount
    const enabledItemsCount = menuStatusManager.checkAndAutoEnableExpiredItems();
    const enabledCategoriesCount = menuStatusManager.checkAndAutoEnableExpiredCategories();
    const totalEnabled = enabledItemsCount + enabledCategoriesCount;
    
    if (totalEnabled > 0) {
      toast({
        title: "Items/Categories Auto-Enabled",
        description: `${totalEnabled} scheduled disabled items/categories have been automatically enabled.`,
        variant: "default"
      });
      // Refresh menu statuses after auto-enabling
      refreshMenuStatuses();
    }

    // Set up interval to check for expired items and categories every minute
    const interval = setInterval(() => {
      const enabledItemsCount = menuStatusManager.checkAndAutoEnableExpiredItems();
      const enabledCategoriesCount = menuStatusManager.checkAndAutoEnableExpiredCategories();
      const totalEnabled = enabledItemsCount + enabledCategoriesCount;
      
      if (totalEnabled > 0) {
        toast({
          title: "Items/Categories Auto-Enabled",
          description: `${totalEnabled} scheduled disabled items/categories have been automatically enabled.`,
          variant: "default"
        });
        // Refresh menu statuses after auto-enabling
        refreshMenuStatuses();
      }
    }, 60000); // Check every minute

    return () => clearInterval(interval);
  }, []);

  // Listen for menu data restoration events
  useEffect(() => {
    const handleMenuDataRestored = () => {
      console.log('Menu data restored, refreshing menu data...');
      // Reload menu data from localStorage
      const savedMenuData = localStorage.getItem('wokKaTadkaMenuData');
      if (savedMenuData) {
        try {
          const parsedData = JSON.parse(savedMenuData);
          if (parsedData && typeof parsedData === 'object') {
            setMenuData(parsedData);
            toast({
              title: "Menu Data Restored",
              description: "Menu data has been successfully restored from backup.",
              variant: "default"
            });
          }
        } catch (error) {
          console.error('Error parsing restored menu data:', error);
        }
      }
    };

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'wokKaTadkaMenuData' && e.newValue) {
        console.log('Menu data changed in localStorage, refreshing...');
        try {
          const parsedData = JSON.parse(e.newValue);
          if (parsedData && typeof parsedData === 'object') {
            setMenuData(parsedData);
          }
        } catch (error) {
          console.error('Error parsing updated menu data:', error);
        }
      }
    };

    // Listen for custom restoration events
    window.addEventListener('menuDataRestored', handleMenuDataRestored);
    // Listen for localStorage changes
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('menuDataRestored', handleMenuDataRestored);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  // Update countdown every second
  useEffect(() => {
    const interval = setInterval(() => {
      setCountdownTime(Date.now());
    }, 1000);

    return () => clearInterval(interval);
  }, []);
  
  // State management
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all"); // all, disabled, enabled
  const [appFilter, setAppFilter] = useState("all"); // all, waiter-app
  const [expandedCategories, setExpandedCategories] = useState<string[]>([]);
  
  // Menu status data
  const [menuItemStatuses, setMenuItemStatuses] = useState<MenuItemStatus[]>([]);
  const [categoryStatuses, setCategoryStatuses] = useState<CategoryStatus[]>([]);
  
  // Countdown timer state
  const [countdownTime, setCountdownTime] = useState(Date.now());
  
  // Dialog states
  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false);
  const [isAddItemDialogOpen, setIsAddItemDialogOpen] = useState(false);
  const [isEditItemDialogOpen, setIsEditItemDialogOpen] = useState(false);
  const [isAddCategoryDialogOpen, setIsAddCategoryDialogOpen] = useState(false);
  const [isDeleteCategoryDialogOpen, setIsDeleteCategoryDialogOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [selectedCategoryName, setSelectedCategoryName] = useState("");
  const [categoryToDelete, setCategoryToDelete] = useState<string>("");

  // Menu item form states
  const [itemForm, setItemForm] = useState({
    name: "",
    price: "",
    category: "",
    veg: true,
    popular: false,
    bestseller: false,
    egg: false,
    nonVeg: false,
    preparationTime: "15",
    hasVariations: false,
    variations: {
      half: "",
      full: ""
    }
  });

  // Separate form state for dialog to prevent conflicts
  const [dialogForm, setDialogForm] = useState({
    name: "",
    price: "",
    category: "",
    veg: true,
    popular: false,
    bestseller: false,
    egg: false,
    nonVeg: false,
    preparationTime: "15",
    hasVariations: false,
    variations: {
      half: "",
      full: ""
    }
  });

  // Mutable menu data state
  const [menuData, setMenuData] = useState<Record<string, any[]>>(() => {
    // Try to get menu data from localStorage
    const savedMenuData = localStorage.getItem('wokKaTadkaMenuData');
    if (savedMenuData) {
      try {
        const parsedData = JSON.parse(savedMenuData);
        // Accept empty object as valid - user might have cleared all data
        if (parsedData && typeof parsedData === 'object') {
          const categoryCount = Object.keys(parsedData).length;
          console.log('Successfully loaded menu data from localStorage:', categoryCount, 'categories');
          return parsedData;
        } else {
          console.warn('Invalid menu data structure in localStorage, starting with empty data');
          return {};
        }
      } catch (e) {
        console.error('Error parsing menu data from localStorage:', e);
        console.log('Starting with empty menu data due to parse error');
        return {};
      }
    }
    
    // If no saved data, start with empty data (user can add categories)
    console.log('No saved menu data found, starting with empty menu data');
    return {};
  });

  // Helper function to merge original menu data with user additions
  const mergeMenuData = (original: any, userData: any) => {
    try {
      const merged = { ...original };
      
      // If we have user data, merge it with original data
      if (userData && typeof userData === 'object') {
        Object.keys(userData).forEach(category => {
          if (userData[category] && Array.isArray(userData[category])) {
            if (!merged[category]) {
              merged[category] = [];
            }
            
            // Merge items, avoiding duplicates by ID
            const existingIds = new Set(Array.isArray(merged[category]) ? merged[category].map((item: any) => item.id) : []);
            userData[category].forEach((item: any) => {
              if (!existingIds.has(item.id)) {
                merged[category].push(item);
                existingIds.add(item.id);
              }
            });
          }
        });
      }
      
      return merged;
    } catch (error) {
      console.error('Error merging menu data:', error);
      return JSON.parse(JSON.stringify(original));
    }
  };

  // Function to recover menu data from backup if main storage fails
  const recoverMenuData = () => {
    try {
      const backupData = localStorage.getItem('wokKaTadkaMenuData_backup');
      if (backupData) {
        const backupParsed = JSON.parse(backupData);
        if (backupParsed && typeof backupParsed === 'object' && Object.keys(backupParsed).length > 0) {
          console.log('Recovering menu data from backup localStorage');
          setMenuData(backupParsed);
          // Restore the main storage with the recovered data
          localStorage.setItem('wokKaTadkaMenuData', JSON.stringify(backupParsed));
          toast({
            title: "Data Recovered",
            description: "Menu data has been recovered from backup.",
          });
          return true;
        }
      }
      return false;
    } catch (error) {
      console.error('Failed to recover menu data from backup:', error);
      return false;
    }
  };

  // Function to validate and repair menu data structure
  const validateAndRepairMenuData = (data: any) => {
    try {
      if (!data || typeof data !== 'object') {
        return false;
      }
      
      // Check if data has categories with arrays
      const hasValidStructure = Object.keys(data).some(category => 
        Array.isArray(data[category]) && data[category].length > 0
      );
      
      if (!hasValidStructure) {
        console.warn('Menu data structure is invalid, attempting repair');
        return false;
      }
      
      return true;
    } catch (error) {
      console.error('Error validating menu data structure:', error);
      return false;
    }
  };

  // Save menu data to localStorage whenever it changes
  useEffect(() => {
    try {
      localStorage.setItem('wokKaTadkaMenuData', JSON.stringify(menuData));
      console.log('Menu data saved to localStorage:', Object.keys(menuData).length, 'categories');
      
      // Dispatch custom event to notify other pages about menu data changes
      window.dispatchEvent(new CustomEvent('menuDataChanged'));
    } catch (error) {
      console.error('Error saving menu data to localStorage:', error);
      // Try to save with a backup key if the main one fails
      try {
        localStorage.setItem('wokKaTadkaMenuData_backup', JSON.stringify(menuData));
        console.log('Menu data saved to backup localStorage key');
        
        // Dispatch event even for backup save
        window.dispatchEvent(new CustomEvent('menuDataChanged'));
      } catch (backupError) {
        console.error('Failed to save to backup localStorage key:', backupError);
      }
    }
    
    // Save to localStorage when menu data changes
  }, [menuData]);

  // Category form states
  const [categoryForm, setCategoryForm] = useState({
    key: "",
    name: "",
    icon: "🍽️"
  });
  
  // Form states
  const [disableScope, setDisableScope] = useState<'waiter-app'>('waiter-app');
  const [disableReason, setDisableReason] = useState("");
  const [customReason, setCustomReason] = useState("");
  const [useSchedule, setUseSchedule] = useState(false);
  const [scheduleFromDate, setScheduleFromDate] = useState("");
  const [scheduleFromTime, setScheduleFromTime] = useState("");
  const [scheduleToDate, setScheduleToDate] = useState("");
  const [scheduleToTime, setScheduleToTime] = useState("");

  // AI Insights state
  const [aiInsights, setAiInsights] = useState<AIInsight[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [lastAiUpdate, setLastAiUpdate] = useState<Date | null>(null);

  // Initialize data
  useEffect(() => {
    initializeMenuStatuses();
    
    // Check data integrity on component load
    checkDataIntegrity();
  }, []);

  // Load AI insights on component mount
  useEffect(() => {
    loadAIMenuInsights();
  }, []);

  // Re-initialize category statuses when menuData changes
  useEffect(() => {
    if (menuData && typeof menuData === 'object') {
      updateCategoryStatuses();
    }
  }, [menuData]);

  // Function to check data integrity and repair if needed
  const checkDataIntegrity = () => {
    try {
      const savedMenuData = localStorage.getItem('wokKaTadkaMenuData');
      if (savedMenuData) {
        const parsedData = JSON.parse(savedMenuData);
        
        // Check if data structure is valid
        if (!validateAndRepairMenuData(parsedData)) {
          console.warn('Menu data integrity check failed, attempting recovery');
          
          // Try to recover from backup
          if (recoverMenuData()) {
            console.log('Data integrity restored from backup');
          } else {
            console.error('Failed to restore data integrity');
            // Show warning to user
            toast({
              title: "Data Integrity Warning",
              description: "Menu data may be corrupted. Use 'Recover Data' button if items are missing.",
              variant: "destructive",
            });
          }
        } else {
          console.log('Menu data integrity check passed');
        }
      }
    } catch (error) {
      console.error('Error during data integrity check:', error);
    }
  };

  // Reset dialog form when add item dialog opens
  useEffect(() => {
    if (isAddItemDialogOpen) {
      resetDialogForm();
    }
  }, [isAddItemDialogOpen]);

  const initializeMenuStatuses = () => {
    try {
      // Load statuses from the manager
      const statuses = menuStatusManager.getAllStatuses();
      setMenuItemStatuses(statuses);

      // Always try to calculate category statuses - even for empty menu data
      if (menuData && typeof menuData === 'object') {
        updateCategoryStatuses();
      } else {
        console.warn('Menu data not ready, skipping category status initialization');
        setCategoryStatuses([]);
      }
    } catch (error) {
      console.error('Error in initializeMenuStatuses:', error);
      setMenuItemStatuses([]);
      setCategoryStatuses([]);
    }
  };

  const updateCategoryStatuses = () => {
    try {
      // Ensure menuData is properly initialized
      if (!menuData || typeof menuData !== 'object') {
        console.warn('Menu data is not properly initialized, skipping category status update');
        setCategoryStatuses([]);
        return;
      }

      const categories = Object.keys(menuData);
      // Accept empty categories array - this is valid when user has no categories yet
      if (!categories) {
        console.warn('Categories array is null/undefined');
        setCategoryStatuses([]);
        return;
      }

      // If no categories, that's fine - user can add them
      if (categories.length === 0) {
        console.log('No categories found in menu data - this is normal for empty menu');
        setCategoryStatuses([]);
        return;
      }

      const categoryStats: CategoryStatus[] = categories.map(categoryName => {
        const categoryItems = menuData[categoryName];
        
        // Ensure categoryItems is an array
        if (!Array.isArray(categoryItems)) {
          console.warn(`Category ${categoryName} does not contain an array of items`);
          return {
            categoryName,
            isDisabled: false,
            disabledOn: 'waiter-app' as const,
            reason: '',
            disabledItemsCount: 0,
            totalItemsCount: 0
          };
        }

        const disabledItems = menuItemStatuses.filter(
          status => status.category === categoryName && status.isDisabled
        );

        const categoryStatus: CategoryStatus = {
          categoryName,
          isDisabled: disabledItems.length === categoryItems.length,
          disabledOn: 'waiter-app',
          reason: '',
          disabledItemsCount: disabledItems.length,
          totalItemsCount: categoryItems.length
        };

        // Debug logging for categories with disabled items
        if (disabledItems.length > 0) {
          console.log(`Category ${categoryName}: ${disabledItems.length}/${categoryItems.length} items disabled`);
        }

        return categoryStatus;
      });

      setCategoryStatuses(categoryStats);
      console.log('Updated category statuses:', categoryStats.length, 'categories');
    } catch (error) {
      console.error('Error in updateCategoryStatuses:', error);
      setCategoryStatuses([]);
    }
  };

  // Refresh statuses from manager
  const refreshMenuStatuses = () => {
    try {
      const statuses = menuStatusManager.getAllStatuses();
      console.log('Refreshing menu statuses:', statuses.length, 'items');
      setMenuItemStatuses(statuses);
      updateCategoryStatuses();
    } catch (error) {
      console.error('Error refreshing menu statuses:', error);
    }
  };

  // Toggle category expansion
  const toggleCategory = (categoryName: string) => {
    setExpandedCategories(prev => 
      prev.includes(categoryName) 
        ? prev.filter(cat => cat !== categoryName)
        : [...prev, categoryName]
    );
  };

  // Get item status
  const getItemStatus = (itemId: string) => {
    return menuStatusManager.getItemStatus(itemId);
  };

  // Handle item disable/enable
  const handleItemToggle = (item: any, categoryName: string) => {
    const currentStatus = getItemStatus(item.id.toString());

    if (currentStatus?.isDisabled) {
      // Enable item
      const success = menuStatusManager.enableItem(item.id.toString());
      if (success) {
        refreshMenuStatuses();
        toast({
          title: "Item Enabled",
          description: `${item.name} is now available`,
        });
      }
    } else {
      // Open disable dialog
      setSelectedItem({ ...item, categoryName });
      setIsItemDialogOpen(true);
    }
  };

  // Handle category disable/enable
  const handleCategoryToggle = (categoryName: string) => {
    const categoryItems = menuData[categoryName];
    const disabledItems = menuItemStatuses.filter(
      status => status.category === categoryName && status.isDisabled
    );

    if (disabledItems.length === categoryItems.length) {
      // Enable entire category
      const success = menuStatusManager.enableCategory(categoryName);
      if (success) {
        refreshMenuStatuses();
        toast({
          title: "Category Enabled",
          description: `All items in ${categoryName} are now available`,
        });
      }
    } else {
      // Open category disable dialog
      setSelectedCategoryName(categoryName);
      setIsCategoryDialogOpen(true);
    }
  };

  // Apply item disable
  const applyItemDisable = () => {
    if (!selectedItem || !disableReason) return;

    const scheduleFromDateTime = useSchedule && scheduleFromDate && scheduleFromTime
      ? `${scheduleFromDate}T${scheduleFromTime}:00`
      : undefined;
    const scheduleToDateTime = useSchedule && scheduleToDate && scheduleToTime
      ? `${scheduleToDate}T${scheduleToTime}:00`
      : undefined;

    const success = menuStatusManager.disableItem(
      selectedItem.id.toString(),
      selectedItem.name,
      selectedItem.categoryName,
      disableScope,
      disableReason === "Other" ? customReason : disableReason,
      scheduleFromDateTime,
      scheduleToDateTime,
      disableReason === "Other" ? customReason : undefined
    );

    if (success) {
      refreshMenuStatuses();

      // Reset form
      resetForm();
      setIsItemDialogOpen(false);

      toast({
        title: "Item Disabled",
        description: `${selectedItem.name} has been disabled`,
      });
    }
  };

  // Apply category disable
  const applyCategoryDisable = () => {
    if (!selectedCategoryName || !disableReason) return;

    const scheduleFromDateTime = useSchedule && scheduleFromDate && scheduleFromTime
      ? `${scheduleFromDate}T${scheduleFromTime}:00`
      : undefined;
    const scheduleToDateTime = useSchedule && scheduleToDate && scheduleToTime
      ? `${scheduleToDate}T${scheduleToTime}:00`
      : undefined;

    const categoryItems = menuData[selectedCategoryName];
    const success = menuStatusManager.disableCategory(
      selectedCategoryName,
      categoryItems,
      disableScope,
      disableReason === "Other" ? customReason : disableReason,
      scheduleFromDateTime,
      scheduleToDateTime,
      disableReason === "Other" ? customReason : undefined
    );

    if (success) {
      refreshMenuStatuses();

      // Reset form
      resetForm();
      setIsCategoryDialogOpen(false);

      toast({
        title: "Category Disabled",
        description: `All items in ${selectedCategoryName} have been disabled`,
      });
    }
  };

  const resetForm = () => {
    setDisableScope('waiter-app');
    setDisableReason("");
    setCustomReason("");
    setUseSchedule(false);
    setScheduleFromDate("");
    setScheduleFromTime("");
    setScheduleToDate("");
    setScheduleToTime("");
  };

  const resetItemForm = () => {
    setItemForm({
      name: "",
      price: "",
      category: "",
      veg: true,
      popular: false,
      bestseller: false,
      egg: false,
      nonVeg: false,
      preparationTime: "15",
      hasVariations: false,
      variations: {
        half: "",
        full: ""
      }
    });
  };

  const resetDialogForm = () => {
    setDialogForm({
      name: "",
      price: "",
      category: "",
      veg: true,
      popular: false,
      bestseller: false,
      egg: false,
      nonVeg: false,
      preparationTime: "15",
      hasVariations: false,
      variations: {
        half: "",
        full: ""
      }
    });
  };

  // Add new menu item
  const handleAddItem = () => {
    setSelectedCategoryName("");
    resetDialogForm();
    setIsAddItemDialogOpen(true);
  };

  // Add new category
  const handleAddCategory = () => {
    resetCategoryForm();
    setIsAddCategoryDialogOpen(true);
  };

  const resetCategoryForm = () => {
    setCategoryForm({
      key: "",
      name: "",
      icon: "🍽️"
    });
  };

  const handleSaveCategory = () => {
    if (!categoryForm.key || !categoryForm.name) {
      toast({
        title: "Error",
        description: "Please fill in all required fields.",
        variant: "destructive",
      });
      return;
    }

    // Check if category key already exists
    const existingCategory = availableCategories.find(cat => cat.key === categoryForm.key);
    if (existingCategory) {
      toast({
        title: "Error",
        description: "Category key already exists. Please use a different key.",
        variant: "destructive",
      });
      return;
    }

    // Create new category object
    const newCategory = {
      key: categoryForm.key,
      name: categoryForm.name,
      icon: categoryForm.icon
    };

    // Save category info to localStorage for other pages
    localStorage.setItem(`category_${categoryForm.key}`, JSON.stringify(newCategory));

    // Initialize the category in menuData
    if (!menuData[categoryForm.key]) {
      setMenuData(prev => {
        const newMenuData = {
          ...prev,
          [categoryForm.key]: []
        };
        
        // Immediately save to localStorage to ensure persistence
        try {
          localStorage.setItem('wokKaTadkaMenuData', JSON.stringify(newMenuData));
          console.log('Menu data immediately saved to localStorage after adding category');
        } catch (error) {
          console.error('Failed to immediately save menu data:', error);
          // Try backup storage
          try {
            localStorage.setItem('wokKaTadkaMenuData_backup', JSON.stringify(newMenuData));
            console.log('Menu data saved to backup localStorage');
          } catch (backupError) {
            console.error('Failed to save to backup localStorage:', backupError);
          }
        }
        
        return newMenuData;
      });
    }

    toast({
      title: "Category Added",
      description: `${categoryForm.name} has been added successfully.`,
    });

    setIsAddCategoryDialogOpen(false);
    resetCategoryForm();
    initializeMenuStatuses();
    
    // Refresh available categories to show the new category immediately
    refreshAvailableCategories();
  };

  // Edit existing menu item
  const handleEditItem = (item: any, categoryName: string) => {
    setSelectedItem(item);
    setSelectedCategoryName(categoryName);
    
    // Handle variations properly
    const hasVariations = item.hasVariations || false;
    let price = item.price.toString();
    let variations = { half: "", full: "" };
    
    if (hasVariations && item.variations) {
      variations = {
        half: item.variations.half?.toString() || "",
        full: item.variations.full?.toString() || ""
      };
      // Use half price as the main price for display
      price = item.variations.half?.toString() || item.price.toString();
    }
    
    setItemForm({
      name: item.name,
      price: price,
      category: categoryName,
      veg: item.veg || false,
      popular: item.popular || false,
      bestseller: item.bestseller || false,
      egg: item.egg || false,
      nonVeg: item.nonVeg || false,
      preparationTime: item.preparationTime?.toString() || "15",
      hasVariations: hasVariations,
      variations: variations
    });
    setIsEditItemDialogOpen(true);
  };

  // Delete menu item
  const handleDeleteItem = (item: any, categoryName: string) => {
    if (confirm(`Are you sure you want to delete "${item.name}"?`)) {
      // Remove the item from the menu data
      setMenuData(prev => {
        const newMenuData = { ...prev };
        if (newMenuData[categoryName]) {
          newMenuData[categoryName] = newMenuData[categoryName].filter(
            (menuItem: any) => menuItem.id !== item.id
          );
        }
        
        // Immediately save to localStorage to ensure persistence
        try {
          localStorage.setItem('wokKaTadkaMenuData', JSON.stringify(newMenuData));
          console.log('Menu data immediately saved to localStorage after deleting item');
        } catch (error) {
          console.error('Failed to immediately save menu data:', error);
          // Try backup storage
          try {
            localStorage.setItem('wokKaTadkaMenuData_backup', JSON.stringify(newMenuData));
            console.log('Menu data saved to backup localStorage');
          } catch (backupError) {
            console.error('Failed to save to backup localStorage:', backupError);
          }
        }
        
        return newMenuData;
      });
      
      toast({
        title: "Item Deleted",
        description: `${item.name} has been deleted successfully.`,
      });
      // Refresh the menu statuses
      initializeMenuStatuses();
      
      // Refresh available categories to update the UI immediately
      refreshAvailableCategories();
    }
  };

  // Delete entire category
  const handleDeleteCategory = (categoryName: string) => {
    setCategoryToDelete(categoryName);
    setIsDeleteCategoryDialogOpen(true);
  };

  // Confirm category deletion
  const confirmDeleteCategory = () => {
    if (!categoryToDelete) return;

    // Remove the entire category from menu data
    setMenuData(prev => {
      const newMenuData = { ...prev };
      delete newMenuData[categoryToDelete];
      
      // Immediately save to localStorage to ensure persistence
      try {
        localStorage.setItem('wokKaTadkaMenuData', JSON.stringify(newMenuData));
        console.log('Menu data immediately saved to localStorage after deleting category');
      } catch (error) {
        console.error('Failed to immediately save menu data:', error);
        // Try backup storage
        try {
          localStorage.setItem('wokKaTadkaMenuData_backup', JSON.stringify(newMenuData));
          console.log('Menu data saved to backup localStorage');
        } catch (backupError) {
          console.error('Failed to save to backup localStorage:', backupError);
        }
      }
      
      return newMenuData;
    });

    // Remove category from localStorage
    localStorage.removeItem(`category_${categoryToDelete}`);

    // Remove category from expanded categories
    setExpandedCategories(prev => prev.filter(cat => cat !== categoryToDelete));

    // Close dialog and reset
    setIsDeleteCategoryDialogOpen(false);
    setCategoryToDelete("");

    toast({
      title: "Category Deleted",
      description: `${categoryToDelete} and all its items have been deleted successfully.`,
    });

    // Refresh the menu statuses
    initializeMenuStatuses();
    
    // Refresh available categories to remove the deleted category immediately
    refreshAvailableCategories();
  };

  // Save menu item (add or edit)
  const handleSaveItem = () => {
    // Use dialog form for add, item form for edit
    const formData = isAddItemDialogOpen ? dialogForm : itemForm;
    
    console.log('handleSaveItem called:', { isAddItemDialogOpen, formData });
    
    // Validate required fields based on price type
    if (!formData.name || !formData.category) {
      toast({
        title: "Error",
        description: "Please fill in all required fields.",
        variant: "destructive",
      });
      return;
    }

    // Validate price fields
    if (!formData.hasVariations) {
      if (!formData.price) {
        toast({
          title: "Error",
          description: "Please enter the price.",
          variant: "destructive",
        });
        return;
      }
    } else {
      if (!formData.variations.half || !formData.variations.full) {
        toast({
          title: "Error",
          description: "Please enter both half and full prices.",
          variant: "destructive",
        });
        return;
      }
    }

    // Generate a unique ID for the new item
    const allItems = Object.values(menuData).flat();
    const maxId = Math.max(...(Array.isArray(allItems) ? allItems.map((item: any) => item.id) : []), 0);
    const newId = maxId + 1;

    const itemData = {
      id: newId,
      name: formData.name,
      price: formData.hasVariations ? parseFloat(formData.variations.half) : parseFloat(formData.price),
      rating: 4.5, // Default rating
      time: `${formData.preparationTime} mins`,
      veg: formData.veg,
      popular: formData.popular,
      bestseller: formData.bestseller,
      egg: formData.egg,
      nonVeg: formData.nonVeg,
      category: formData.category,
      preparationTime: parseInt(formData.preparationTime),
      hasVariations: formData.hasVariations,
      variations: formData.hasVariations ? {
        half: parseFloat(formData.variations.half),
        full: parseFloat(formData.variations.full)
      } : undefined
    };

    if (isEditItemDialogOpen) {
      // Edit existing item
      setMenuData(prev => {
        const newMenuData = { ...prev };
        
        // Remove the item from its original category
        if (selectedItem && selectedCategoryName) {
          newMenuData[selectedCategoryName] = newMenuData[selectedCategoryName].filter(
            (item: any) => item.id !== selectedItem.id
          );
        }
        
        // Add the updated item to the new category (or same category if unchanged)
        if (!newMenuData[itemForm.category]) {
          newMenuData[itemForm.category] = [];
        }
        
        // Use the original item's ID for editing
        const updatedItemData = {
          ...itemData,
          id: selectedItem?.id || itemData.id
        };
        
        newMenuData[itemForm.category].push(updatedItemData);
        
        // Immediately save to localStorage to ensure persistence
        try {
          localStorage.setItem('wokKaTadkaMenuData', JSON.stringify(newMenuData));
          console.log('Menu data immediately saved to localStorage after editing item');
        } catch (error) {
          console.error('Failed to immediately save menu data:', error);
          // Try backup storage
          try {
            localStorage.setItem('wokKaTadkaMenuData_backup', JSON.stringify(newMenuData));
            console.log('Menu data saved to backup localStorage');
          } catch (backupError) {
            console.error('Failed to save to backup localStorage:', backupError);
          }
        }
        
        return newMenuData;
      });
      
      toast({
        title: "Item Updated",
        description: `${itemForm.name} has been updated successfully.`,
      });
      
      // Refresh available categories to show any new categories immediately
      refreshAvailableCategories();
    } else {
      // Add new item to the menu data
      console.log('Adding new item:', itemData);
      setMenuData(prev => {
        const newMenuData = { ...prev };
        if (!newMenuData[formData.category]) {
          newMenuData[formData.category] = [];
        }
        newMenuData[formData.category].push(itemData);
        console.log('Updated menuData:', newMenuData);
        
        // Immediately save to localStorage to ensure persistence
        try {
          localStorage.setItem('wokKaTadkaMenuData', JSON.stringify(newMenuData));
          console.log('Menu data immediately saved to localStorage after adding item');
        } catch (error) {
          console.error('Failed to immediately save menu data:', error);
          // Try backup storage
          try {
            localStorage.setItem('wokKaTadkaMenuData_backup', JSON.stringify(newMenuData));
            console.log('Menu data saved to backup localStorage');
          } catch (backupError) {
            console.error('Failed to save to backup localStorage:', backupError);
          }
        }
        
        return newMenuData;
      });
      
      toast({
        title: "Item Added",
        description: `${formData.name} has been added successfully to ${formData.category}.`,
      });
    }

    // Close dialogs and reset form
    setIsAddItemDialogOpen(false);
    setIsEditItemDialogOpen(false);
    
    // Reset forms after a small delay to ensure dialog is closed
    setTimeout(() => {
      resetItemForm();
      resetDialogForm();
    }, 100);
    
    initializeMenuStatuses();
    
    // Refresh available categories to show any new categories immediately
    refreshAvailableCategories();
  };

  // Set default date/time values when schedule is enabled
  useEffect(() => {
    if (useSchedule && !scheduleFromDate) {
      const now = new Date();
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60000);

      setScheduleFromDate(now.toISOString().split('T')[0]);
      setScheduleFromTime(now.toTimeString().slice(0, 5));
      setScheduleToDate(tomorrow.toISOString().split('T')[0]);
      setScheduleToTime(tomorrow.toTimeString().slice(0, 5));
    }
  }, [useSchedule]);

  // Filter menu data
  const getFilteredCategories = () => {
    // Ensure availableCategories is an array
    if (!availableCategories || !Array.isArray(availableCategories)) {
      return [];
    }

    // Get categories that actually exist in menuData
    const menuDataCategories = Object.keys(menuData || {});
    
    // Filter available categories to only include those that exist in menuData
    let filteredCategories = availableCategories
      .filter(cat => cat.key !== "all" && menuDataCategories.includes(cat.key))
      .map(cat => cat.key);

    if (selectedCategory !== "all") {
      filteredCategories = filteredCategories.filter(cat => cat === selectedCategory);
    }

    return filteredCategories;
  };

  const getFilteredItems = (categoryName: string) => {
    // Ensure menuData and category exist
    if (!menuData || !menuData[categoryName] || !Array.isArray(menuData[categoryName])) {
      return [];
    }

    let items = menuData[categoryName];

    if (searchTerm) {
      // Use shortcode search for better matching
      items = searchMenuItems(items, searchTerm, 'name');
    }
    
    // Ensure items is still an array after search
    if (!Array.isArray(items)) {
      return [];
    }
    
    if (statusFilter !== "all") {
      items = items.filter(item => {
        const status = getItemStatus(item.id.toString());
        if (statusFilter === "disabled") {
          return status?.isDisabled;
        } else {
          return !status?.isDisabled;
        }
      });
    }
    
    if (appFilter !== "all") {
      items = items.filter(item => {
        const status = getItemStatus(item.id.toString());
        return status?.disabledOn === 'waiter-app';
      });
    }

    // Add countdown information to items
    items = items.map(item => {
      const status = getItemStatus(item.id.toString());
      
      // Calculate real-time countdown
      let countdown = null;
      if (status?.scheduledTo) {
        const endTime = new Date(status.scheduledTo);
        const timeLeft = endTime.getTime() - countdownTime;
        
        if (timeLeft > 0) {
          const seconds = Math.floor(timeLeft / 1000);
          const minutes = Math.floor(seconds / 60);
          const hours = Math.floor(minutes / 60);
          const days = Math.floor(hours / 24);

          let formatted = '';
          if (days > 0) {
            formatted = `${days}d ${hours % 24}h ${minutes % 60}m`;
          } else if (hours > 0) {
            formatted = `${hours}h ${minutes % 60}m`;
          } else if (minutes > 0) {
            formatted = `${minutes}m ${seconds % 60}s`;
          } else {
            formatted = `${seconds}s`;
          }

          countdown = {
            endTime: status.scheduledTo,
            timeLeft: timeLeft,
            formatted: formatted
          };
        }
      }
      
      return {
        ...item,
        countdown: countdown
      };
    });
    
    return items;
  };

  const getAppIcon = (scope: string) => {
    return <Users className="h-4 w-4" />;
  };

  const getAppBadgeColor = (scope: string) => {
    return 'bg-green-100 text-green-700';
  };

  // Function to load available categories from localStorage
  const loadAvailableCategories = () => {
    try {
      // Ensure baseCategories is properly defined
      if (!baseCategories || !Array.isArray(baseCategories)) {
        console.error('baseCategories is not properly defined');
        setAvailableCategories([]);
        return;
      }

      // Get all keys from menuData to find user-added categories
      const menuData = localStorage.getItem('wokKaTadkaMenuData');
      if (menuData) {
        const parsedData = JSON.parse(menuData);
        
        // Ensure parsedData is an object
        if (!parsedData || typeof parsedData !== 'object') {
          console.warn('Invalid menu data structure, using base categories only');
          setAvailableCategories(baseCategories);
          return;
        }

        const userCategoryKeys = Object.keys(parsedData);
        
        // Create a set of existing keys for quick lookup
        const existingKeys = new Set(baseCategories.map(cat => cat.key));
        
        // Find user-added categories that aren't in base categories
        const userCategories = userCategoryKeys
          .filter(key => !existingKeys.has(key))
          .map(key => {
            // Try to get category info from localStorage
            const categoryInfo = localStorage.getItem(`category_${key}`);
            if (categoryInfo) {
              try {
                const info = JSON.parse(categoryInfo);
                return { key, name: info.name || key, icon: info.icon || "🍽️" };
              } catch (e) {
                console.warn(`Failed to parse category info for ${key}:`, e);
                return { key, name: key.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()), icon: "🍽️" };
              }
            }
            return { key, name: key.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()), icon: "🍽️" };
          });
        
        // Combine base categories with user categories
        setAvailableCategories([...baseCategories, ...userCategories]);
        console.log('Loaded available categories:', [...baseCategories, ...userCategories].length, 'categories');
      } else {
        setAvailableCategories(baseCategories);
        console.log('No menu data found, using base categories only');
      }
    } catch (error) {
      console.error('Error loading available categories:', error);
      setAvailableCategories(baseCategories || []);
    }
  };

  // Function to refresh available categories
  const refreshAvailableCategories = () => {
    // Load categories from localStorage
    loadAvailableCategories();
  };

  // Load available categories when component initializes
  useEffect(() => {
    loadAvailableCategories();
  }, []);

  // Listen for storage changes to update categories
  useEffect(() => {
    const handleStorageChange = () => {
      loadAvailableCategories();
    };
    
    window.addEventListener('storage', handleStorageChange);
    
    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  // Refresh available categories when component receives focus
  useEffect(() => {
    const handleFocus = () => {
      loadAvailableCategories();
    };
    
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, []);

  // Refresh available categories when component becomes visible
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            loadAvailableCategories();
          }
        });
      },
      { threshold: 0.1 }
    );
    
    const element = document.getElementById('menu-management-container');
    if (element) {
      observer.observe(element);
    }
    
    return () => {
      if (element) {
        observer.unobserve(element);
      }
    };
  }, []);

  // Refresh available categories when menu data changes
  useEffect(() => {
    loadAvailableCategories();
  }, [menuData]);

  // Load AI insights for menu management
  const loadAIMenuInsights = async () => {
    if (aiLoading) return;
    
    setAiLoading(true);
    try {
      const inventoryItems = getAllInventoryItems();
      
      // Create menu context for AI analysis with proper null checks and filtering
      const validCategories = Object.keys(menuData || {}).filter(category => 
        category && category.trim() !== '' && menuData[category] && Array.isArray(menuData[category])
      );
      const validItems = validCategories.flatMap(category => menuData[category] || []);
      
      const menuContext = {
        totalCategories: validCategories.length,
        totalItems: validItems.length,
        disabledItems: menuItemStatuses.filter(status => status.isDisabled).length,
        categories: validCategories,
        menuItems: validItems.map(item => ({
          name: item.name,
          price: item.price,
          category: item.category,
          shortcode: item.shortcode
        })),
        currentHour: new Date().getHours(),
        currentDay: new Date().toLocaleDateString('en-US', { weekday: 'long' })
      };
      
      // Generate AI insights based on menu data
      const insights = await openRouterAI.getMenuManagementInsights(menuContext, inventoryItems, menuData);
      setAiInsights(insights);
      setLastAiUpdate(new Date());
      
      toast({
        title: "AI Menu Insights Updated",
        description: "Fresh menu management insights generated successfully",
      });
    } catch (error) {
      console.error('Failed to load AI menu insights:', error);
      toast({
        title: "AI Insights Error",
        description: "Failed to generate AI insights. Please try again.",
        variant: "destructive"
      });
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div id="menu-management-container" className="apk-page-container bg-gray-50" style={{paddingTop: '70px'}}>
      {/* Header */}
      <div className="bg-gradient-primary text-white shadow-lg apk-header-fixed" style={{zIndex: 1000}}>
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/admin/dashboard")}
              className="text-white hover:bg-white/20 transition-all duration-200 shrink-0"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg sm:text-xl font-bold text-white truncate">Menu Management</h1>
              <p className="text-white/80 text-xs sm:text-sm truncate">Control menu availability across apps</p>
            </div>
          </div>
          <Logo size="sm" variant="white" />
        </div>
      </div>

      <div className="p-4 space-y-4" style={{paddingTop: '1rem'}}>
        {/* Add New Buttons */}
        <div className="flex justify-end gap-2 mb-4">
          <Button
            onClick={handleAddCategory}
            variant="delivery"
            className="flex items-center gap-2 apk-button-safe"
          >
            <span className="text-lg">📁</span>
            Add New Category
          </Button>
          <Button
            onClick={handleAddItem}
            variant="delivery"
            className="flex items-center gap-2 apk-button-safe"
          >
            <span className="text-lg">+</span>
            Add New Item
          </Button>
        </div>

        {/* AI Insights Tab */}
        <Tabs defaultValue="menu" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="menu" className="flex items-center gap-2">
              <ChefHat className="h-4 w-4" />
              Menu Management
            </TabsTrigger>
            <TabsTrigger value="ai-insights" className="flex items-center gap-2">
              <Brain className="h-4 w-4" />
              AI Insights
            </TabsTrigger>
          </TabsList>

          <TabsContent value="menu" className="space-y-4">
            {/* Filters and Search */}
        <Card>
          <CardContent className="p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
              <div>
                <Label htmlFor="search">Search Items</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                  <Input
                    id="search"
                    placeholder="Search menu items... (e.g., 'cb' for Chicken Biryani)"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              
              <div>
                <Label>Category</Label>
                <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                  <SelectTrigger>
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent 
                    style={{maxHeight: '200px', overflowY: 'auto'}}
                    className="max-h-[200px] overflow-y-auto"
                  >
                    {availableCategories.map((category) => {
                      // Calculate item count for each category
                      const itemCount = category.key === "all" 
                        ? Object.values(menuData).flat().length
                        : menuData[category.key]?.length || 0;
                      
                      return (
                        <SelectItem key={category.key} value={category.key}>
                          {category.icon} {category.name} ({itemCount})
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
              
              <div>
                <Label>Status</Label>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="All Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Items</SelectItem>
                    <SelectItem value="enabled">Available</SelectItem>
                    <SelectItem value="disabled">Disabled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div>
                <Label>App Scope</Label>
                <Select value={appFilter} onValueChange={setAppFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="All Apps" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Apps</SelectItem>
                    <SelectItem value="waiter-app">This App</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div className="flex items-end">
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchTerm("");
                    setSelectedCategory("all");
                    setStatusFilter("all");
                    setAppFilter("all");
                  }}
                  className="w-full"
                >
                  <RotateCcw className="h-4 w-4 mr-2" />
                  Reset
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Menu Categories */}
        <div className="space-y-4">
          {getFilteredCategories().length === 0 ? (
            // Empty state when no categories exist
            <Card className="text-center py-12">
              <CardContent>
                <div className="flex flex-col items-center gap-4">
                  <div className="text-6xl">🍽️</div>
                  <div>
                    <h3 className="text-xl font-semibold text-gray-900 mb-2">No Menu Categories Found</h3>
                    <p className="text-gray-600 mb-4">
                      Your menu is currently empty. Start by adding your first category and menu items.
                    </p>
                    <div className="flex gap-3 justify-center">
                      <Button 
                        onClick={() => setIsAddCategoryDialogOpen(true)}
                        className="bg-orange-600 hover:bg-orange-700 text-white"
                      >
                        <Settings className="h-4 w-4 mr-2" />
                        Add Category
                      </Button>
                      <Button 
                        onClick={() => setIsAddItemDialogOpen(true)}
                        variant="outline"
                        className="border-orange-200 text-orange-600 hover:bg-orange-50"
                      >
                        Add Menu Item
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            getFilteredCategories().map(categoryName => {
              const categoryStatus = categoryStatuses.find(cat => cat.categoryName === categoryName);
              const filteredItems = getFilteredItems(categoryName);
              const isExpanded = expandedCategories.includes(categoryName);

              if (filteredItems.length === 0) return null;

              return (
              <Card key={categoryName} className="overflow-hidden">
                <Collapsible open={isExpanded} onOpenChange={() => toggleCategory(categoryName)}>
                  <CollapsibleTrigger asChild>
                    <CardHeader className="cursor-pointer hover:bg-gray-50 transition-colors">
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center gap-3">
                          {isExpanded ? (
                            <ChevronDown className="h-5 w-5 text-gray-500" />
                          ) : (
                            <ChevronRight className="h-5 w-5 text-gray-500" />
                          )}
                          <CardTitle className="text-lg">
                            {(() => {
                              const category = availableCategories.find(cat => cat.key === categoryName);
                              return category ? `${category.icon} ${category.name}` : categoryName;
                            })()}
                          </CardTitle>
                          <Badge variant="outline" className="text-xs">
                            {filteredItems.length} items
                          </Badge>
                          {categoryStatus && categoryStatus.disabledItemsCount > 0 && (
                            <Badge className="bg-red-100 text-red-700 text-xs">
                              {categoryStatus.disabledItemsCount} disabled
                            </Badge>
                          )}
                        </div>

                        <div className="flex justify-end gap-2">
                          <Button
                            variant={categoryStatus?.isDisabled ? "success" : "warning"}
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCategoryToggle(categoryName);
                            }}
                          >
                            {categoryStatus?.isDisabled ? (
                              <>
                                <CheckCircle className="h-4 w-4 mr-1" />
                                Enable Category
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-4 w-4 mr-1" />
                                Disable Category
                              </>
                            )}
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteCategory(categoryName);
                            }}
                            className="text-xs"
                          >
                            <span>🗑️</span>
                            Delete
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                  </CollapsibleTrigger>

                  <CollapsibleContent>
                    <CardContent className="pt-0">
                      <div className="space-y-2">
                        {filteredItems.map(item => {
                          const itemStatus = getItemStatus(item.id.toString());
                          const isDisabled = itemStatus?.isDisabled || false;

                          return (
                            <div key={item.id} className={`p-3 rounded-lg border ${isDisabled ? 'bg-red-50 border-red-200' : 'bg-white border-gray-200'}`}>
                              <div className="flex flex-col gap-2">
                                <div className="flex items-center justify-between">
                                  <div>
                                    <h4 className={`font-medium text-sm ${isDisabled ? 'text-red-700' : 'text-gray-900'}`}>
                                      {item.name}
                                    </h4>
                                    <p className="text-xs text-gray-600">
                                      {item.hasVariations && item.variations 
                                        ? `Half: ₹${item.variations.half} / Full: ₹${item.variations.full}`
                                        : `₹${item.price}`
                                      }
                                    </p>
                                  </div>
                                </div>

                                {isDisabled && itemStatus && (
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-1">
                                      {getAppIcon(itemStatus.disabledOn)}
                                      <Badge className={`text-xs ${getAppBadgeColor(itemStatus.disabledOn)}`}>
                                        This App
                                      </Badge>
                                    </div>
                                    <p className="text-xs text-red-600">
                                      <AlertTriangle className="h-3 w-3 inline mr-1" />
                                      {itemStatus.reason}
                                    </p>
                                    {itemStatus.scheduledFrom && itemStatus.scheduledTo && (
                                      <div className="space-y-1">
                                        <p className="text-xs text-orange-600">
                                          <Clock className="h-3 w-3 inline mr-1" />
                                          Until {new Date(itemStatus.scheduledTo).toLocaleString()}
                                        </p>
                                        {/* Countdown timer */}
                                        {item.countdown && (
                                          <div className="p-2 bg-orange-100 border border-orange-300 rounded">
                                            <div className="text-xs text-orange-700 font-medium mb-1">
                                              ⏰ Auto-enables in:
                                            </div>
                                            <div className="text-xs text-orange-600 font-mono">
                                              {item.countdown.formatted}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                )}

                                <div className="flex justify-between items-center">
                                  <div className="flex gap-2">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="text-xs"
                                      onClick={() => handleEditItem(item, categoryName)}
                                    >
                                      <span className="text-blue-600">✏️</span>
                                      Edit
                                    </Button>
                                    <Button
                                      variant="destructive"
                                      size="sm"
                                      className="text-xs"
                                      onClick={() => handleDeleteItem(item, categoryName)}
                                    >
                                      <span>🗑️</span>
                                      Delete
                                    </Button>
                                  </div>
                                  <Button
                                    variant={isDisabled ? "success" : "warning"}
                                    size="sm"
                                    className="text-xs"
                                    onClick={() => handleItemToggle(item, categoryName)}
                                  >
                                    {isDisabled ? (
                                      <>
                                        <Eye className="h-3 w-3 mr-1" />
                                        Enable
                                      </>
                                    ) : (
                                      <>
                                        <EyeOff className="h-3 w-3 mr-1" />
                                        Disable
                                      </>
                                    )}
                                  </Button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </CardContent>
                  </CollapsibleContent>
                </Collapsible>
              </Card>
            );
          })
          )}
        </div>

        {/* Item Disable Dialog */}
        <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
          <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto" style={{zIndex: 9999}}>
            <DialogHeader>
              <DialogTitle>Disable Menu Item</DialogTitle>
              <DialogDescription>
                Configure how to disable "{selectedItem?.name}"
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div>
                <Label>Disable On</Label>
                <Select value={disableScope} onValueChange={(value: any) => setDisableScope(value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent style={{zIndex: 10000}}>
                    <SelectItem value="waiter-app">This App Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Reason</Label>
                <Select value={disableReason} onValueChange={setDisableReason}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select reason" />
                  </SelectTrigger>
                  <SelectContent style={{zIndex: 10000}}>
                    {DISABLE_REASONS.map(reason => (
                      <SelectItem key={reason} value={reason}>{reason}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {disableReason === "Other" && (
                <div>
                  <Label>Custom Reason</Label>
                  <Input
                    placeholder="Enter custom reason"
                    value={customReason}
                    onChange={(e) => setCustomReason(e.target.value)}
                  />
                </div>
              )}

              <div className="flex items-center space-x-2">
                <Switch
                  id="schedule"
                  checked={useSchedule}
                  onCheckedChange={setUseSchedule}
                />
                <Label htmlFor="schedule">Schedule disable period</Label>
              </div>

              {useSchedule && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>From Date</Label>
                      <div className="relative">
                        <Input
                          type="date"
                          value={scheduleFromDate}
                          onChange={(e) => setScheduleFromDate(e.target.value)}
                          className="w-full"
                          style={{paddingRight: '3rem'}}
                        />
                      </div>
                    </div>
                    <div>
                      <Label>From Time</Label>
                      <div className="relative">
                        <Input
                          type="time"
                          value={scheduleFromTime}
                          onChange={(e) => setScheduleFromTime(e.target.value)}
                          className="w-full"
                          style={{paddingRight: '3rem'}}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>To Date</Label>
                      <div className="relative">
                        <Input
                          type="date"
                          value={scheduleToDate}
                          onChange={(e) => setScheduleToDate(e.target.value)}
                          className="w-full"
                          style={{paddingRight: '3rem'}}
                        />
                      </div>
                    </div>
                    <div>
                      <Label>To Time</Label>
                      <div className="relative">
                        <Input
                          type="time"
                          value={scheduleToTime}
                          onChange={(e) => setScheduleToTime(e.target.value)}
                          className="w-full"
                          style={{paddingRight: '3rem'}}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setIsItemDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="warning"
                onClick={applyItemDisable}
                disabled={!disableReason || (disableReason === "Other" && !customReason)}
              >
                Disable Item
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Category Disable Dialog */}
        <Dialog open={isCategoryDialogOpen} onOpenChange={setIsCategoryDialogOpen}>
          <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto" style={{zIndex: 9999}}>
            <DialogHeader>
              <DialogTitle>Disable Category</DialogTitle>
              <DialogDescription>
                Configure how to disable all items in "{selectedCategoryName}"
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div>
                <Label>Disable On</Label>
                <Select value={disableScope} onValueChange={(value: any) => setDisableScope(value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent style={{zIndex: 10000}}>
                    <SelectItem value="waiter-app">This App Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Reason</Label>
                <Select value={disableReason} onValueChange={setDisableReason}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select reason" />
                  </SelectTrigger>
                  <SelectContent style={{zIndex: 10000}}>
                    {DISABLE_REASONS.map(reason => (
                      <SelectItem key={reason} value={reason}>{reason}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {disableReason === "Other" && (
                <div>
                  <Label>Custom Reason</Label>
                  <Input
                    placeholder="Enter custom reason"
                    value={customReason}
                    onChange={(e) => setCustomReason(e.target.value)}
                  />
                </div>
              )}

              <div className="flex items-center space-x-2">
                <Switch
                  id="category-schedule"
                  checked={useSchedule}
                  onCheckedChange={setUseSchedule}
                />
                <Label htmlFor="category-schedule">Schedule disable period</Label>
              </div>

              {useSchedule && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>From Date</Label>
                      <div className="relative">
                        <Input
                          type="date"
                          value={scheduleFromDate}
                          onChange={(e) => setScheduleFromDate(e.target.value)}
                          className="w-full"
                          style={{paddingRight: '3rem'}}
                        />
                      </div>
                    </div>
                    <div>
                      <Label>From Time</Label>
                      <div className="relative">
                        <Input
                          type="time"
                          value={scheduleFromTime}
                          onChange={(e) => setScheduleFromTime(e.target.value)}
                          className="w-full"
                          style={{paddingRight: '3rem'}}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>To Date</Label>
                      <div className="relative">
                        <Input
                          type="date"
                          value={scheduleToDate}
                          onChange={(e) => setScheduleToDate(e.target.value)}
                          className="w-full"
                          style={{paddingRight: '3rem'}}
                        />
                      </div>
                    </div>
                    <div>
                      <Label>To Time</Label>
                      <div className="relative">
                        <Input
                          type="time"
                          value={scheduleToTime}
                          onChange={(e) => setScheduleToTime(e.target.value)}
                          className="w-full"
                          style={{paddingRight: '3rem'}}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setIsCategoryDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="warning"
                onClick={applyCategoryDisable}
                disabled={!disableReason || (disableReason === "Other" && !customReason)}
              >
                Disable Category
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Add Item Dialog */}
        <Dialog 
          key={`add-item-${isAddItemDialogOpen}`}
          open={isAddItemDialogOpen} 
          onOpenChange={(open) => {
            if (!open) {
              // Reset dialog form when dialog is closed
              resetDialogForm();
            }
            setIsAddItemDialogOpen(open);
          }}
        >
          <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto" style={{zIndex: 9999}}>
            <DialogHeader>
              <DialogTitle>Add New Menu Item</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Item Name *</Label>
                <Input
                  key={`add-item-name-${isAddItemDialogOpen}`}
                  value={dialogForm.name}
                  onChange={(e) => setDialogForm({...dialogForm, name: e.target.value})}
                  placeholder="Enter item name"
                  autoFocus
                />
              </div>

              <div>
                <Label>Price Type</Label>
                <div className="flex items-center space-x-4 mb-2">
                  <div className="flex items-center space-x-2">
                    <input
                      type="radio"
                      id="singlePrice"
                      name="priceType"
                      checked={!dialogForm.hasVariations}
                      onChange={() => setDialogForm({...dialogForm, hasVariations: false})}
                    />
                    <Label htmlFor="singlePrice">Single Price</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="radio"
                      id="variationPrice"
                      name="priceType"
                      checked={dialogForm.hasVariations}
                      onChange={() => setDialogForm({...dialogForm, hasVariations: true})}
                    />
                    <Label htmlFor="variationPrice">Half/Full Variations</Label>
                  </div>
                </div>
                
                {!dialogForm.hasVariations ? (
                  <div>
                    <Label>Price *</Label>
                    <Input
                      type="number"
                      value={dialogForm.price}
                      onChange={(e) => setDialogForm({...dialogForm, price: e.target.value})}
                      placeholder="Enter price"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Half Price *</Label>
                      <Input
                        type="number"
                        value={dialogForm.variations.half}
                        onChange={(e) => setDialogForm({
                          ...dialogForm, 
                          variations: {...dialogForm.variations, half: e.target.value}
                        })}
                        placeholder="Enter half price"
                      />
                    </div>
                    <div>
                      <Label>Full Price *</Label>
                      <Input
                        type="number"
                        value={dialogForm.variations.full}
                        onChange={(e) => setDialogForm({
                          ...dialogForm, 
                          variations: {...dialogForm.variations, full: e.target.value}
                        })}
                        placeholder="Enter full price"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <Label>Category *</Label>
                <Select value={dialogForm.category} onValueChange={(value) => setDialogForm({...dialogForm, category: value})}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent 
                    style={{zIndex: 10000, maxHeight: '200px', overflowY: 'auto'}}
                    className="max-h-[200px] overflow-y-auto"
                  >
                    {availableCategories.filter(cat => cat.key !== "all").map(category => (
                      <SelectItem key={category.key} value={category.key}>
                        {category.icon} {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="veg"
                    checked={dialogForm.veg}
                    onChange={(e) => setDialogForm({...dialogForm, veg: e.target.checked})}
                  />
                  <Label htmlFor="veg">Vegetarian</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="nonVeg"
                    checked={dialogForm.nonVeg}
                    onChange={(e) => setDialogForm({...dialogForm, nonVeg: e.target.checked})}
                  />
                  <Label htmlFor="nonVeg">Non-Vegetarian</Label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="egg"
                    checked={dialogForm.egg}
                    onChange={(e) => setDialogForm({...dialogForm, egg: e.target.checked})}
                  />
                  <Label htmlFor="egg">Contains Egg</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="popular"
                    checked={dialogForm.popular}
                    onChange={(e) => setDialogForm({...dialogForm, popular: e.target.checked})}
                  />
                  <Label htmlFor="popular">Popular</Label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="bestseller"
                    checked={dialogForm.bestseller}
                    onChange={(e) => setDialogForm({...dialogForm, bestseller: e.target.checked})}
                  />
                  <Label htmlFor="bestseller">Bestseller</Label>
                </div>
              </div>


              <div>
                <Label>Preparation Time (minutes)</Label>
                <Input
                  type="number"
                  value={dialogForm.preparationTime}
                  onChange={(e) => setDialogForm({...dialogForm, preparationTime: e.target.value})}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <Button variant="outline" onClick={() => setIsAddItemDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleSaveItem}>
                Add Item
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Edit Item Dialog */}
        <Dialog open={isEditItemDialogOpen} onOpenChange={setIsEditItemDialogOpen}>
          <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto" style={{zIndex: 9999}}>
            <DialogHeader>
              <DialogTitle>Edit Menu Item</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Item Name *</Label>
                <Input
                  value={itemForm.name}
                  onChange={(e) => setItemForm({...itemForm, name: e.target.value})}
                  placeholder="Enter item name"
                />
              </div>

              <div>
                <Label>Price Type</Label>
                <div className="space-y-2">
                  <div className="flex items-center space-x-2">
                    <input
                      type="radio"
                      id="singlePrice"
                      name="priceType"
                      checked={!itemForm.hasVariations}
                      onChange={() => setItemForm({...itemForm, hasVariations: false})}
                    />
                    <Label htmlFor="singlePrice">Single Price</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="radio"
                      id="variationPrice"
                      name="priceType"
                      checked={itemForm.hasVariations}
                      onChange={() => setItemForm({...itemForm, hasVariations: true})}
                    />
                    <Label htmlFor="variationPrice">Half/Full Variations</Label>
                  </div>
                </div>
                
                {!itemForm.hasVariations ? (
                  <div>
                    <Label>Price *</Label>
                    <Input
                      type="number"
                      value={itemForm.price}
                      onChange={(e) => setItemForm({...itemForm, price: e.target.value})}
                      placeholder="Enter price"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Half Price *</Label>
                      <Input
                        type="number"
                        value={itemForm.variations.half}
                        onChange={(e) => setItemForm({
                          ...itemForm, 
                          variations: {...itemForm.variations, half: e.target.value}
                        })}
                        placeholder="Enter half price"
                      />
                    </div>
                    <div>
                      <Label>Full Price *</Label>
                      <Input
                        type="number"
                        value={itemForm.variations.full}
                        onChange={(e) => setItemForm({
                          ...itemForm, 
                          variations: {...itemForm.variations, full: e.target.value}
                        })}
                        placeholder="Enter full price"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <Label>Category *</Label>
                <Select value={itemForm.category} onValueChange={(value) => setItemForm({...itemForm, category: value})}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent 
                    style={{zIndex: 10000, maxHeight: '200px', overflowY: 'auto'}}
                    className="max-h-[200px] overflow-y-auto"
                  >
                    {Object.keys(menuData).map(category => (
                      <SelectItem key={category} value={category}>{category}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="edit-veg"
                    checked={itemForm.veg}
                    onChange={(e) => setItemForm({...itemForm, veg: e.target.checked})}
                  />
                  <Label htmlFor="edit-veg">Vegetarian</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="edit-nonVeg"
                    checked={itemForm.nonVeg}
                    onChange={(e) => setItemForm({...itemForm, nonVeg: e.target.checked})}
                  />
                  <Label htmlFor="edit-nonVeg">Non-Vegetarian</Label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="edit-egg"
                    checked={itemForm.egg}
                    onChange={(e) => setItemForm({...itemForm, egg: e.target.checked})}
                  />
                  <Label htmlFor="edit-egg">Contains Egg</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="edit-popular"
                    checked={itemForm.popular}
                    onChange={(e) => setItemForm({...itemForm, popular: e.target.checked})}
                  />
                  <Label htmlFor="edit-popular">Popular</Label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="edit-bestseller"
                    checked={itemForm.bestseller}
                    onChange={(e) => setItemForm({...itemForm, bestseller: e.target.checked})}
                  />
                  <Label htmlFor="edit-bestseller">Bestseller</Label>
                </div>
              </div>


              <div>
                <Label>Preparation Time (minutes)</Label>
                <Input
                  type="number"
                  value={itemForm.preparationTime}
                  onChange={(e) => setItemForm({...itemForm, preparationTime: e.target.value})}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <Button variant="outline" onClick={() => setIsEditItemDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleSaveItem}>
                Update Item
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Add Category Dialog */}
        <Dialog open={isAddCategoryDialogOpen} onOpenChange={setIsAddCategoryDialogOpen}>
          <DialogContent className="max-w-md" style={{zIndex: 9999}}>
            <DialogHeader>
              <DialogTitle>Add New Category</DialogTitle>
              <DialogDescription>
                Create a new menu category. The category key should be unique and URL-friendly (e.g., "new-category").
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Category Key *</Label>
                <Input
                  value={categoryForm.key}
                  onChange={(e) => setCategoryForm({...categoryForm, key: e.target.value})}
                  placeholder="e.g., new-category"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Use lowercase letters, numbers, and hyphens only
                </p>
              </div>

              <div>
                <Label>Category Name *</Label>
                <Input
                  value={categoryForm.name}
                  onChange={(e) => setCategoryForm({...categoryForm, name: e.target.value})}
                  placeholder="e.g., New Category"
                />
              </div>

              <div>
                <Label>Category Icon</Label>
                <Select value={categoryForm.icon} onValueChange={(value) => setCategoryForm({...categoryForm, icon: value})}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select an icon" />
                  </SelectTrigger>
                  <SelectContent 
                    style={{maxHeight: '200px', overflowY: 'auto'}}
                    className="max-h-[200px] overflow-y-auto"
                  >
                    <SelectItem value="🍽️">🍽️ Food</SelectItem>
                    <SelectItem value="🫓">🫓 Bread</SelectItem>
                    <SelectItem value="🥗">🥗 Salad</SelectItem>
                    <SelectItem value="➕">➕ Extras</SelectItem>
                    <SelectItem value="🍚">🍚 Rice</SelectItem>
                    <SelectItem value="📦">📦 Bulk</SelectItem>
                    <SelectItem value="🥬">🥬 Veg</SelectItem>
                    <SelectItem value="🍗">🍗 Chicken</SelectItem>
                    <SelectItem value="🥣">🥣 Soup</SelectItem>
                    <SelectItem value="🍲">🍲 Non-Veg Soup</SelectItem>
                    <SelectItem value="🥘">🥘 Starters</SelectItem>
                    <SelectItem value="🍖">🍖 Non-Veg Starters</SelectItem>
                    <SelectItem value="🍜">🍜 Noodles</SelectItem>
                    <SelectItem value="🍝">🍝 Non-Veg Noodles</SelectItem>
                    <SelectItem value="🍛">🍛 Gravy</SelectItem>
                    <SelectItem value="🥚">🥚 Egg</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <Button variant="outline" onClick={() => setIsAddCategoryDialogOpen(false)}>
                Cancel
              </Button>
              <Button variant="delivery" onClick={handleSaveCategory}>
                Add Category
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Category Confirmation Dialog */}
        <Dialog open={isDeleteCategoryDialogOpen} onOpenChange={setIsDeleteCategoryDialogOpen}>
          <DialogContent className="max-w-md" style={{zIndex: 9999}}>
            <DialogHeader>
              <DialogTitle>Delete Category</DialogTitle>
              <DialogDescription>
                Are you sure you want to delete the entire category "{categoryToDelete}"? This action will permanently remove the category and all its menu items.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                <div className="flex items-center gap-2 text-red-700">
                  <AlertTriangle className="h-5 w-5" />
                  <span className="font-medium">Warning</span>
                </div>
                <p className="text-sm text-red-600 mt-2">
                  This action cannot be undone. All items in the "{categoryToDelete}" category will be permanently deleted.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <Button variant="outline" onClick={() => setIsDeleteCategoryDialogOpen(false)}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={confirmDeleteCategory}>
                Delete Category
              </Button>
            </div>
          </DialogContent>
        </Dialog>
          </TabsContent>

          <TabsContent value="ai-insights" className="space-y-4">
            {/* AI Insights Header */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <Brain className="h-4 w-4 sm:h-5 sm:w-5 text-purple-600" />
                    AI Menu Insights
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    {lastAiUpdate && (
                      <span className="text-xs text-gray-500">
                        Last updated: {lastAiUpdate.toLocaleTimeString()}
                      </span>
                    )}
                    <Button
                      onClick={loadAIMenuInsights}
                      disabled={aiLoading}
                      size="sm"
                      className="flex items-center gap-2"
                    >
                      {aiLoading ? (
                        <RefreshCw className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      {aiLoading ? 'Generating...' : 'Generate Insights'}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-600 mb-4">
                  AI-powered analysis of your menu management with actionable recommendations for optimization.
                </p>
                
                {aiInsights.length === 0 ? (
                  <div className="text-center py-8">
                    <Brain className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">No AI Insights Yet</h3>
                    <p className="text-gray-600 mb-4">
                      Click "Generate Insights" to get AI-powered analysis of your menu management.
                    </p>
                    <Button onClick={loadAIMenuInsights} disabled={aiLoading}>
                      <Sparkles className="h-4 w-4 mr-2" />
                      Generate AI Insights
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {aiInsights.map((insight) => (
                      <Card key={insight.id} className={`border-l-4 ${
                        insight.priority === 'high' ? 'border-l-red-500 bg-red-50' :
                        insight.priority === 'medium' ? 'border-l-yellow-500 bg-yellow-50' :
                        'border-l-green-500 bg-green-50'
                      }`}>
                        <CardContent className="p-4">
                          <div className="flex items-start gap-3">
                            <div className="flex-shrink-0 mt-1">
                              {insight.type === 'warning' ? (
                                <AlertTriangle className="h-5 w-5 text-red-600" />
                              ) : insight.type === 'suggestion' ? (
                                <Lightbulb className="h-5 w-5 text-yellow-600" />
                              ) : insight.type === 'optimization' ? (
                                <Target className="h-5 w-5 text-blue-600" />
                              ) : (
                                <TrendingUp className="h-5 w-5 text-green-600" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <h4 className="font-semibold text-gray-900 mb-2">
                                {insight.title}
                              </h4>
                              {insight.description && insight.description.length > 140 ? (
                                <ul className="text-sm text-gray-700 list-disc pl-5 space-y-1">
                                  {insight.description
                                    .split(/\.|\n/)
                                    .map(s => s.trim())
                                    .filter(Boolean)
                                    .slice(0, 3)
                                    .map((line, i) => (
                                      <li key={i}>{line}</li>
                                    ))}
                                </ul>
                              ) : (
                                <p className="text-sm text-gray-700 leading-relaxed">
                                  {insight.description}
                                </p>
                              )}
                              {insight.estimatedSavings && (
                                <div className="mt-2 flex items-center gap-2">
                                  <Badge variant="outline" className="text-green-700 border-green-300">
                                    Potential Savings: ₹{Math.round(insight.estimatedSavings)}
                                  </Badge>
                                </div>
                              )}
                              <div className="mt-2 text-xs text-gray-500">
                                {new Date(insight.timestamp).toLocaleString()}
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Interactive Chatbot */}
            <InteractiveChatbot 
              context="menu"
              currentData={{
                categories: Object.keys(menuData || {}).filter(category => 
                  category && category.trim() !== '' && menuData[category] && Array.isArray(menuData[category])
                ),
                totalItems: Object.values(menuData || {}).flat().length,
                disabledItems: menuItemStatuses.filter(status => status.isDisabled).length,
                menuItemStatuses: menuItemStatuses,
                menuItems: Object.values(menuData || {}).flat().map(item => ({
                  name: item.name,
                  price: item.price,
                  halfPrice: item.halfPrice,
                  fullPrice: item.fullPrice,
                  category: item.category,
                  shortcode: item.shortcode
                }))
              }}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default MenuManagement;
