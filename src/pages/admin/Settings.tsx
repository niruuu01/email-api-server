import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { gstSettingsManager, GSTSettings } from "@/utils/gstSettings";
import { restaurantSettingsManager, RestaurantSettings } from "@/utils/restaurantSettings";
import { businessDateManager, BusinessDaySettings } from "@/utils/businessDateUtils";
import { staffModeManager } from "@/utils/staffModeManager";
import { emailService } from "@/services/emailService";
import { adminEmailConfig } from "@/utils/adminEmailConfig";
import PrintService from "@/services/printService";
import {
  ArrowLeft,
  Settings as SettingsIcon,
  Bluetooth,
  Save,
  RefreshCw,
  Bell,
  Shield,
  Palette,
  Globe,
  Clock,
  Calculator,
  Percent,
  Users,
  Timer,
  AlertTriangle,
  User,
  Lock,
  Eye,
  EyeOff,
  Database,
  Wifi,
  WifiOff,
  Mail,
  Plus,
  Edit,
  Trash2,
  CheckCircle,
  AlertCircle,
  Send
} from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { useMemo } from "react";

const Settings = () => {
  // Email API base (for web/mobile fallback)
  const initialEmailApiBase = useMemo(() => {
    try {
      return (
        localStorage.getItem('emailApiBase') ||
        (import.meta as any)?.env?.VITE_EMAIL_API_BASE ||
        'http://localhost:3001'
      );
    } catch {
      return 'http://localhost:3001';
    }
  }, []);
  const [emailApiBase, setEmailApiBase] = useState<string>(initialEmailApiBase);

  const handleSaveEmailApiBase = () => {
    try {
      localStorage.setItem('emailApiBase', emailApiBase.trim());
      toast({
        title: 'Email API Base saved',
        description: `Using ${emailApiBase.trim()} for test/OTP emails on web/mobile`,
      });
    } catch (err) {
      toast({
        title: 'Failed to save API base',
        description: 'Could not persist setting to localStorage',
        variant: 'destructive'
      });
    }
  };
  const navigate = useNavigate();
  const { toast } = useToast();

  // Global Escape key handler for back navigation
  useEscapeKey('/admin/dashboard');

  // Check if user is in staff mode - redirect to table management if so
  useEffect(() => {
    if (staffModeManager.isStaffMode()) {
      toast({
        title: "Staff Mode Active",
        description: "You are currently in staff mode. Redirecting to table management.",
      });
      navigate('/admin/tables');
      return;
    }
  }, [navigate, toast]);


  // Restaurant Settings - Load from restaurantSettingsManager
  const [restaurantSettings, setRestaurantSettings] = useState<RestaurantSettings>(
    restaurantSettingsManager.getRestaurantSettings()
  );

  // GST Settings
  const [gstSettings, setGSTSettings] = useState<GSTSettings>(
    gstSettingsManager.getGSTSettings()
  );


  // Business Day Settings
  const [businessDaySettings, setBusinessDaySettings] = useState<BusinessDaySettings>(
    businessDateManager.getBusinessDaySettings()
  );

  // Notification Settings
  const [notifications, setNotifications] = useState({
    orderAlerts: true,
    lowStockAlerts: true,
    dailyReports: true,
    emailNotifications: false,
    smsNotifications: true
  });

  // Admin Credentials Settings
  const [adminCredentials, setAdminCredentials] = useState({
    username: localStorage.getItem('admin_username') || 'admin',
    password: '',
    confirmPassword: '',
    currentPassword: ''
  });
  const [showPasswords, setShowPasswords] = useState({
    password: false,
    confirmPassword: false,
    currentPassword: false
  });
  const [isChangingCredentials, setIsChangingCredentials] = useState(false);

  // System Reset Confirmation
  const [showResetConfirmation, setShowResetConfirmation] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  // Email Settings
  const [emailConfig, setEmailConfig] = useState({
    user: '',
    pass: ''
  });
  const [isEmailConfigured, setIsEmailConfigured] = useState(false);
  const [adminEmails, setAdminEmails] = useState<any[]>([]);
  const [showAddEmailDialog, setShowAddEmailDialog] = useState(false);
  const [showEditEmailDialog, setShowEditEmailDialog] = useState(false);
  const [editingEmail, setEditingEmail] = useState<any>(null);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [isEmailLoading, setIsEmailLoading] = useState(false);
  const [showAppPassword, setShowAppPassword] = useState(false);
  const [isSendingTestEmail, setIsSendingTestEmail] = useState(false);


  // Listen for GST settings changes
  useEffect(() => {
    const handleGSTSettingsChange = (event: CustomEvent<GSTSettings>) => {
      setGSTSettings(event.detail);
    };

    window.addEventListener('gstSettingsChanged', handleGSTSettingsChange as EventListener);
    
    return () => {
      window.removeEventListener('gstSettingsChanged', handleGSTSettingsChange as EventListener);
    };
  }, []);

  // Load email settings on component mount
  useEffect(() => {
    loadEmailSettings();
  }, []);

  const loadEmailSettings = () => {
    const config = emailService.getConfig();
    if (config) {
      setEmailConfig({
        user: config.auth.user,
        pass: '' // Don't load the actual password for security
      });
      setIsEmailConfigured(true);
    } else {
      setEmailConfig({
        user: '',
        pass: ''
      });
      setIsEmailConfigured(false);
    }
    setAdminEmails(adminEmailConfig.getAllAdminEmails());
  };

  // Load current admin credentials
  useEffect(() => {
    const currentUsername = localStorage.getItem('admin_username') || 'admin';
    setAdminCredentials(prev => ({
      ...prev,
      username: currentUsername
    }));
  }, []);

  const handleSaveSettings = () => {
    // Save restaurant settings using the manager
    restaurantSettingsManager.saveRestaurantSettings(restaurantSettings);

    // Save business day settings
    businessDateManager.saveBusinessDaySettings(businessDaySettings);

    // Save other settings to localStorage
    localStorage.setItem('notificationSettings', JSON.stringify(notifications));

    // GST settings are automatically saved when changed via gstSettingsManager

    toast({
      title: "Settings Saved!",
      description: "All settings including GST configuration have been saved successfully.",
    });
  };

  // GST Settings Handlers
  const handleGSTRateChange = (field: 'cgstRate' | 'sgstRate', value: string) => {
    const numValue = parseFloat(value) || 0;
    if (numValue < 0 || numValue > 50) return;

    try {
      if (field === 'cgstRate') {
        gstSettingsManager.updateGSTRates(numValue, gstSettings.sgstRate);
      } else {
        gstSettingsManager.updateGSTRates(gstSettings.cgstRate, numValue);
      }

      toast({
        title: "GST Rate Updated!",
        description: `${field === 'cgstRate' ? 'CGST' : 'SGST'} rate updated to ${numValue}%`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update GST rate",
        variant: "destructive",
      });
    }
  };

  const handleTotalGSTRateChange = (value: string) => {
    const numValue = parseFloat(value) || 0;
    if (numValue < 0 || numValue > 100) return;

    try {
      gstSettingsManager.setTotalGSTRate(numValue);
      toast({
        title: "GST Rate Updated!",
        description: `Total GST rate updated to ${numValue}% (CGST: ${numValue/2}%, SGST: ${numValue/2}%)`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update GST rate",
        variant: "destructive",
      });
    }
  };

  // Admin Credentials Handlers
  const handleCredentialsChange = async () => {
    // Validate current password
    const currentStoredPassword = localStorage.getItem('admin_password') || '0000';
    if (adminCredentials.currentPassword !== currentStoredPassword) {
      toast({
        title: "Invalid Current Password",
        description: "Please enter your current password correctly",
        variant: "destructive",
      });
      return;
    }

    // Validate new password
    if (adminCredentials.password.length < 4) {
      toast({
        title: "Password Too Short",
        description: "Password must be at least 4 characters long",
        variant: "destructive",
      });
      return;
    }

    // Validate password confirmation
    if (adminCredentials.password !== adminCredentials.confirmPassword) {
      toast({
        title: "Passwords Don't Match",
        description: "New password and confirmation password must be identical",
        variant: "destructive",
      });
      return;
    }

    // Validate username
    if (adminCredentials.username.trim().length < 3) {
      toast({
        title: "Username Too Short",
        description: "Username must be at least 3 characters long",
        variant: "destructive",
      });
      return;
    }

    setIsChangingCredentials(true);

    try {
      // Save new credentials to localStorage
      localStorage.setItem('admin_username', adminCredentials.username.trim());
      localStorage.setItem('admin_password', adminCredentials.password);

      // Clear form
      setAdminCredentials(prev => ({
        ...prev,
        password: '',
        confirmPassword: '',
        currentPassword: ''
      }));

      toast({
        title: "Credentials Updated!",
        description: "Admin username and password have been updated successfully. You will need to login again.",
      });

      // Redirect to login page after a short delay
      setTimeout(() => {
        navigate('/admin/login');
      }, 2000);

    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update credentials. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsChangingCredentials(false);
    }
  };

  const resetCredentialsToDefault = () => {
    localStorage.removeItem('admin_username');
    localStorage.removeItem('admin_password');
    setAdminCredentials(prev => ({
      ...prev,
      username: 'admin',
      password: '',
      confirmPassword: '',
      currentPassword: ''
    }));
    toast({
      title: "Credentials Reset!",
      description: "Admin credentials have been reset to default (admin/0000)",
    });
  };


  const handleResetSettings = () => {
    // Reset restaurant settings using the manager
    restaurantSettingsManager.resetToDefaults();
    setRestaurantSettings(restaurantSettingsManager.getRestaurantSettings());

    // Reset GST settings
    gstSettingsManager.resetToDefaults();

    // Reset working hours settings

    toast({
      title: "Settings Reset!",
      description: "All settings including GST configuration have been reset to default values.",
    });
  };

  const handleClearPrintQueue = async () => {
    try {
      await PrintService.clearAllPrintQueues();
      toast({
        title: "Print Queue Cleared!",
        description: "All print queues have been cleared to prevent automatic printing.",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to clear print queue. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleSystemReset = () => {
    setShowResetConfirmation(true);
  };

  const confirmSystemReset = async () => {
    setIsResetting(true);
    try {
      // Clear business data while preserving settings
      const keysToRemove = [
        // Sales and Analytics
        'wok_ka_taka_sales_data',
        'wok_ka_tadka_current_sales',
        'wok_ka_tadka_daily_sales',
        'wok_ka_tadka_monthly_sales',
        'wok_ka_tadka_sale_adjustments',
        'backup_dashboard_stats',
        'salesAnalytics',
        'analyticsData',
        
        // KOT Management
        'kot_data',
        'active_kots',
        'completed_kots',
        'restaurant_kots',
        
        // Printed Bills
        'printedBillsData',
        'archivedBillsData',
        'printedBills',
        'lastBusinessDateForBills',
        
        // Staff Management
        'staff_data',
        'staff_attendance',
        'wok_ka_tadka_staff_data',
        'wok_ka_tadka_attendance',
        'wok_ka_tadka_salary_records',
        'wok_ka_tadka_salary_payments',
        'wok_ka_tadka_staff_pins',
        
        // Table Management
        'restaurant_tables',
        'table_status',
        'tableData',
        
        // Order Management
        'order_data',
        'customer_orders',
        'restaurant_customers',
        'customer_orders',
        'multi_platform_orders',
        
        // Due Payments
        'wok_ka_tadka_due_settlements',
        'due_payment_history',
        
        // Reports and Analytics
        'analytics_data',
        'report_cache',
        
        // Business Day Data
        'business_day_data',
        'daily_stats',
        'lastBusinessDateForBills',
        
        // Inventory
        'wok_ka_tadka_inventory',
        'wok_ka_tadka_inventory_waste',
        'wok_ka_tadka_inventory_transactions',
        'wok_ka_tadka_stock_alerts',
        'wok_ka_tadka_stock_purchases',
        
        // Recipes
        'wok_ka_tadka_recipes',
        
        // Menu Data
        'wokKaTadkaMenuData',
        'menuData',
        
        // Notifications
        'cancellationRequests',
        'notifications',
        
        // Other business data
        'lastCleanupTime',
        'inventory_processed_',
        'printedBills'
      ];

      // Remove business data keys
      keysToRemove.forEach(key => {
        localStorage.removeItem(key);
      });

      // Clear any other keys that might contain business data
      const allKeys = Object.keys(localStorage);
      allKeys.forEach(key => {
        if (key.includes('kot') || 
            key.includes('sale') || 
            key.includes('bill') || 
            key.includes('order') || 
            key.includes('staff') || 
            key.includes('table') || 
            key.includes('analytics') ||
            key.includes('report') ||
            key.includes('business') ||
            key.includes('daily') ||
            key.includes('monthly') ||
            key.includes('weekly') ||
            key.includes('inventory') ||
            key.includes('recipe') ||
            key.includes('menu') ||
            key.includes('customer') ||
            key.includes('due') ||
            key.includes('payment') ||
            key.includes('notification') ||
            key.includes('cancellation') ||
            key.includes('backup') ||
            key.includes('wok_ka_tadka')) {
          localStorage.removeItem(key);
        }
      });

      // Clear all manager instances to force reload
      try {
        // Clear sales manager with comprehensive reset
        const { salesManager } = await import('@/utils/salesStorage');
        salesManager.resetSystem();
        
        // Clear due settlement manager
        const { dueSettlementManager } = await import('@/utils/dueSettlementStorage');
        dueSettlementManager.clearAll();
        
        // Clear customer manager
        const { customerManager } = await import('@/utils/customerStorage');
        customerManager.clearAllData();
        
        // Clear KOT storage
        const { kotStorage } = await import('@/utils/kotStorage');
        kotStorage.clearAllKOTs();
        
        console.log('✅ All managers cleared successfully');
      } catch (error) {
        console.warn('⚠️ Some managers could not be cleared:', error);
      }

      // Dispatch events to refresh all components
      window.dispatchEvent(new CustomEvent('salesDataChanged'));
      window.dispatchEvent(new CustomEvent('menuDataRestored'));
      window.dispatchEvent(new CustomEvent('inventoryChanged'));
      window.dispatchEvent(new CustomEvent('notificationsChanged'));

      setShowResetConfirmation(false);
      setIsResetting(false);

      toast({
        title: "✅ System Reset Complete!",
        description: "All business data has been cleared. Your settings have been preserved.",
      });

      // Reload the page after a short delay to ensure clean state
      setTimeout(() => {
        window.location.reload();
      }, 1500);

    } catch (error) {
      console.error('Error during system reset:', error);
      setIsResetting(false);
      toast({
        title: "❌ Reset Failed",
        description: "An error occurred during the reset. Please try again.",
        variant: "destructive",
      });
    }
  };

  // Email Settings Handlers
  const handleEmailConfigSave = async () => {
    if (!emailConfig.user.trim() || !emailConfig.pass.trim()) {
      toast({
        title: "Missing Information",
        description: "Please fill in all email configuration fields",
        variant: "destructive",
      });
      return;
    }

    setIsEmailLoading(true);
    try {
      // Save email configuration
      emailService.setConfig({
        host: 'smtp.gmail.com',
        port: 587,
        secure: false,
        auth: {
          user: emailConfig.user.trim(),
          pass: emailConfig.pass.trim()
        }
      });

      // Send confirmation email
      toast({
        title: "Sending Confirmation Email",
        description: "Please wait while we send a test email to verify your configuration...",
      });

      const testEmailResult = await emailService.sendTestEmailFallback(emailConfig.user.trim());
      
      if (testEmailResult.success) {
        toast({
          title: "✅ Email Configuration Saved & Tested!",
          description: `Gmail SMTP settings saved successfully. A confirmation email has been sent to ${emailConfig.user.trim()}. Please check your inbox.`,
        });
      } else {
        toast({
          title: "⚠️ Configuration Saved, Test Email Failed",
          description: `Gmail SMTP settings saved, but test email failed: ${testEmailResult.error}. Please check your email configuration and try again.`,
          variant: "destructive",
        });
      }
      
      setIsEmailConfigured(true);
      loadEmailSettings();
    } catch (error) {
      console.error('Error saving email config:', error);
      toast({
        title: "Configuration Error",
        description: "Failed to save email configuration",
        variant: "destructive",
      });
    } finally {
      setIsEmailLoading(false);
    }
  };

  const handleSendTestEmail = async () => {
    if (!emailConfig.user.trim()) {
      toast({
        title: "No Email Address",
        description: "Please enter a Gmail address first",
        variant: "destructive",
      });
      return;
    }

    setIsSendingTestEmail(true);
    try {
      toast({
        title: "Sending Test Email",
        description: `Sending test email to ${emailConfig.user.trim()}...`,
      });

      // Pre-check API reachability for Android/browser
      const base = (import.meta as any)?.env?.VITE_EMAIL_API_BASE || localStorage.getItem('emailApiBase') || 'http://localhost:3001';
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
        const res = await fetch(`${base}/health`, { cache: 'no-store', signal: controller.signal });
        clearTimeout(timeout);
        if (!res.ok) {
          throw new Error('health-not-ok');
        }
      } catch (e) {
        toast({
          title: "Email API Not Reachable",
          description: `Could not reach ${base}. On Android, set Settings → Email API Base to your PC IP (e.g., http://192.168.X.X:3001) and start the server: npm run server:start`,
          variant: "destructive",
        });
        // Continue to attempt send so desktop/electron still works
      }

      const testEmailResult = await emailService.sendTestEmailFallback(emailConfig.user.trim());
      
      if (testEmailResult.success) {
        toast({
          title: "✅ Test Email Sent!",
          description: `Test email has been sent to ${emailConfig.user.trim()}. Please check your inbox.`,
        });
      } else {
        toast({
          title: "❌ Test Email Failed",
          description: `Failed to send test email: ${testEmailResult.error}. Ensure Email API Base is set and server is running.`,
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Error sending test email:', error);
      toast({
        title: "Test Email Error",
        description: "Failed to send test email",
        variant: "destructive",
      });
    } finally {
      setIsSendingTestEmail(false);
    }
  };

  const handleAddEmail = async () => {
    if (!newEmail.trim() || !newName.trim()) {
      toast({
        title: "Missing Information",
        description: "Please fill in all fields",
        variant: "destructive",
      });
      return;
    }

    setIsEmailLoading(true);
    try {
      const result = adminEmailConfig.addAdminEmail(newEmail.trim(), newName.trim());
      
      if (result.success) {
        toast({
          title: "Admin Email Added",
          description: "Admin email has been added successfully",
        });
        setNewEmail('');
        setNewName('');
        setShowAddEmailDialog(false);
        loadEmailSettings();
      } else {
        toast({
          title: "Error",
          description: result.error || "Failed to add admin email",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Error adding admin email:', error);
      toast({
        title: "Error",
        description: "Failed to add admin email",
        variant: "destructive",
      });
    } finally {
      setIsEmailLoading(false);
    }
  };

  const handleEditEmail = async () => {
    if (!editingEmail || !newEmail.trim() || !newName.trim()) {
      toast({
        title: "Missing Information",
        description: "Please fill in all fields",
        variant: "destructive",
      });
      return;
    }

    setIsEmailLoading(true);
    try {
      const result = adminEmailConfig.updateAdminEmail(editingEmail.id, newEmail.trim(), newName.trim());
      
      if (result.success) {
        toast({
          title: "Admin Email Updated",
          description: "Admin email has been updated successfully",
        });
        setNewEmail('');
        setNewName('');
        setEditingEmail(null);
        setShowEditEmailDialog(false);
        loadEmailSettings();
      } else {
        toast({
          title: "Error",
          description: result.error || "Failed to update admin email",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Error updating admin email:', error);
      toast({
        title: "Error",
        description: "Failed to update admin email",
        variant: "destructive",
      });
    } finally {
      setIsEmailLoading(false);
    }
  };

  const handleDeleteEmail = async (id: string) => {
    if (!confirm('Are you sure you want to delete this admin email?')) {
      return;
    }

    setIsEmailLoading(true);
    try {
      const result = adminEmailConfig.removeAdminEmail(id);
      
      if (result.success) {
        toast({
          title: "Admin Email Deleted",
          description: "Admin email has been deleted successfully",
        });
        loadEmailSettings();
      } else {
        toast({
          title: "Error",
          description: result.error || "Failed to delete admin email",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Error deleting admin email:', error);
      toast({
        title: "Error",
        description: "Failed to delete admin email",
        variant: "destructive",
      });
    } finally {
      setIsEmailLoading(false);
    }
  };

  const handleToggleEmailStatus = async (id: string) => {
    setIsEmailLoading(true);
    try {
      const result = adminEmailConfig.toggleAdminEmailStatus(id);
      
      if (result.success) {
        toast({
          title: "Email Status Updated",
          description: "Admin email status has been updated successfully",
        });
        loadEmailSettings();
      } else {
        toast({
          title: "Error",
          description: result.error || "Failed to update email status",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Error toggling email status:', error);
      toast({
        title: "Error",
        description: "Failed to update email status",
        variant: "destructive",
      });
    } finally {
      setIsEmailLoading(false);
    }
  };

  const openAddEmailDialog = () => {
    setNewEmail('');
    setNewName('');
    setShowAddEmailDialog(true);
  };

  const openEditEmailDialog = (email: any) => {
    setEditingEmail(email);
    setNewEmail(email.email);
    setNewName(email.name);
    setShowEditEmailDialog(true);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate("/admin/dashboard")}
                className="flex items-center gap-1 sm:gap-2 shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Back</span>
              </Button>
              <Logo className="h-6 sm:h-8 shrink-0" />
              <div className="min-w-0 flex-1 max-w-full sm:max-w-md">
                <h1 className="text-lg sm:text-xl font-bold text-gray-900 truncate">Settings</h1>
                <p className="text-xs sm:text-sm text-gray-600 truncate">Configure restaurant settings</p>
              </div>
            </div>
            <div className="flex gap-1 sm:gap-2 shrink-0 overflow-x-auto sm:overflow-visible w-full sm:w-auto mt-2 sm:mt-0">
              <Button 
                variant="outline" 
                onClick={handleClearPrintQueue} 
                className="text-xs sm:text-sm border-red-200 text-red-600 hover:bg-red-50 whitespace-nowrap"
              >
                <AlertTriangle className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                <span className="hidden sm:inline">Clear Print Queue</span>
                <span className="sm:hidden">Clear Queue</span>
              </Button>
              <Button variant="outline" onClick={handleResetSettings} className="text-xs sm:text-sm whitespace-nowrap">
                <RefreshCw className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                <span className="hidden sm:inline">Reset</span>
              </Button>
              <Button onClick={handleSaveSettings} className="text-xs sm:text-sm whitespace-nowrap">
                <Save className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                <span className="hidden sm:inline">Save Settings</span>
                <span className="sm:hidden">Save</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-3 sm:p-4 space-y-4 sm:space-y-6">
        {/* Printer Tools */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Bluetooth className="h-4 w-4 sm:h-5 sm:w-5" />
              Printer Tools
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs sm:text-sm text-gray-600">
              Manage Bluetooth printer pairing and test native printing.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => navigate('/admin/bluetooth-debugger')}>
                <Bluetooth className="h-4 w-4 mr-2" />
                Bluetooth Debugger
              </Button>
              <Button variant="outline" onClick={() => navigate('/admin/qz-tray-test')}>
                <SettingsIcon className="h-4 w-4 mr-2" />
                QZ Tray Test
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Restaurant Information */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Globe className="h-4 w-4 sm:h-5 sm:w-5" />
              Restaurant Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="restaurantName" className="text-sm sm:text-base">Restaurant Name</Label>
                <Input
                  id="restaurantName"
                  value={restaurantSettings.name}
                  onChange={(e) => {
                    const newSettings = {...restaurantSettings, name: e.target.value};
                    setRestaurantSettings(newSettings);
                    restaurantSettingsManager.saveRestaurantSettings(newSettings);
                  }}
                  className="mt-1 text-sm sm:text-base"
                />
              </div>
              <div>
                <Label htmlFor="phone" className="text-sm sm:text-base">Phone Number</Label>
                <Input
                  id="phone"
                  value={restaurantSettings.phone}
                  onChange={(e) => {
                    const newSettings = {...restaurantSettings, phone: e.target.value};
                    setRestaurantSettings(newSettings);
                    restaurantSettingsManager.saveRestaurantSettings(newSettings);
                  }}
                  className="mt-1 text-sm sm:text-base"
                />
              </div>
              <div>
                <Label htmlFor="email" className="text-sm sm:text-base">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  value={restaurantSettings.email}
                  onChange={(e) => {
                    const newSettings = {...restaurantSettings, email: e.target.value};
                    setRestaurantSettings(newSettings);
                    restaurantSettingsManager.saveRestaurantSettings(newSettings);
                  }}
                  className="mt-1 text-sm sm:text-base"
                />
              </div>
              <div>
                <Label htmlFor="gst" className="text-sm sm:text-base">GST Number</Label>
                <Input
                  id="gst"
                  value={restaurantSettings.gst}
                  onChange={(e) => {
                    const newSettings = {...restaurantSettings, gst: e.target.value};
                    setRestaurantSettings(newSettings);
                    restaurantSettingsManager.saveRestaurantSettings(newSettings);
                  }}
                  className="mt-1 text-sm sm:text-base"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="address" className="text-sm sm:text-base">Address</Label>
              <Textarea
                id="address"
                value={restaurantSettings.address}
                onChange={(e) => {
                  const newSettings = {...restaurantSettings, address: e.target.value};
                  setRestaurantSettings(newSettings);
                  restaurantSettingsManager.saveRestaurantSettings(newSettings);
                }}
                className="mt-1 text-sm sm:text-base"
                rows={3}
              />
            </div>
          </CardContent>
        </Card>

        {/* Notification Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5" />
              Notification Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="orderAlerts">Order Alerts</Label>
                <p className="text-sm text-gray-600">Get notified when new orders arrive</p>
              </div>
              <Switch
                id="orderAlerts"
                checked={notifications.orderAlerts}
                onCheckedChange={(checked) => setNotifications({...notifications, orderAlerts: checked})}
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="lowStockAlerts">Low Stock Alerts</Label>
                <p className="text-sm text-gray-600">Get notified when inventory is low</p>
              </div>
              <Switch
                id="lowStockAlerts"
                checked={notifications.lowStockAlerts}
                onCheckedChange={(checked) => setNotifications({...notifications, lowStockAlerts: checked})}
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="dailyReports">Daily Reports</Label>
                <p className="text-sm text-gray-600">Receive daily sales and performance reports</p>
              </div>
              <Switch
                id="dailyReports"
                checked={notifications.dailyReports}
                onCheckedChange={(checked) => setNotifications({...notifications, dailyReports: checked})}
              />
            </div>
          </CardContent>
        </Card>

        {/* Firebase Integration Settings */}
        <Card className="border-indigo-200 bg-indigo-50/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-indigo-800">
              <Database className="h-5 w-5" />
              Firebase Integration
            </CardTitle>
            <p className="text-sm text-indigo-700">
              Enable or disable Firebase cloud synchronization for real-time data access and web dashboard.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <Label htmlFor="firebaseEnabled" className="text-base font-medium">
                    Firebase Cloud Sync
                  </Label>
                  {restaurantSettings.firebaseEnabled ? (
                    <Wifi className="h-4 w-4 text-green-600" />
                  ) : (
                    <WifiOff className="h-4 w-4 text-gray-400" />
                  )}
                </div>
                <p className="text-sm text-gray-600">
                  {restaurantSettings.firebaseEnabled 
                    ? "Sales data is being synced to Firebase cloud. Web dashboard is available."
                    : "Firebase sync is disabled. Data is stored locally only."
                  }
                </p>
                {restaurantSettings.firebaseEnabled && (
                  <div className="mt-2 p-2 bg-green-100 rounded text-xs text-green-800">
                    <strong>Web Dashboard:</strong> http://localhost:3000 (when server is running)
                  </div>
                )}
              </div>
              <Switch
                id="firebaseEnabled"
                checked={restaurantSettings.firebaseEnabled}
                onCheckedChange={(checked) => {
                  const newSettings = {...restaurantSettings, firebaseEnabled: checked};
                  setRestaurantSettings(newSettings);
                  restaurantSettingsManager.saveRestaurantSettings(newSettings);
                  
                  toast({
                    title: checked ? "Firebase Sync Enabled" : "Firebase Sync Disabled",
                    description: checked 
                      ? "Sales data will now sync to Firebase cloud. Web dashboard will be available."
                      : "Firebase sync has been disabled. Data will be stored locally only.",
                  });
                }}
              />
            </div>
            
            {restaurantSettings.firebaseEnabled && (
              <div className="mt-4 p-3 bg-blue-50 rounded-lg border border-blue-200">
                <h4 className="text-sm font-medium text-blue-800 mb-2">Firebase Features:</h4>
                <ul className="text-xs text-blue-700 space-y-1">
                  <li>• Real-time sales data synchronization</li>
                  <li>• Web dashboard for remote monitoring</li>
                  <li>• Automatic data backup to cloud</li>
                  <li>• Multi-device access to sales reports</li>
                </ul>
              </div>
            )}
          </CardContent>
        </Card>



        {/* Business Day Settings */}
        <Card className="border-purple-200 bg-purple-50/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-purple-800">
              <Clock className="h-5 w-5" />
              Business Day Configuration
            </CardTitle>
            <p className="text-sm text-purple-700">
              Configure when your business day ends. Orders placed after midnight will show the previous date on KOT and bills.
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Business Day Toggle */}
            <div className="flex items-center justify-between p-4 bg-white rounded-lg border border-purple-200">
              <div>
                <Label htmlFor="businessDayEnabled" className="font-semibold">Enable Business Day Logic</Label>
                <p className="text-sm text-gray-600 mt-1">
                  When enabled, orders placed between midnight and the set end time will use the previous calendar date
                </p>
              </div>
              <Switch
                id="businessDayEnabled"
                checked={businessDaySettings.enabled}
                onCheckedChange={(checked) => setBusinessDaySettings({...businessDaySettings, enabled: checked})}
              />
            </div>

            {/* Business Day End Time */}
            {businessDaySettings.enabled && (
              <div className="bg-white p-4 rounded-lg border border-purple-200">
                <div className="flex items-center gap-2 mb-4">
                  <Timer className="h-4 w-4 text-purple-600" />
                  <Label className="font-semibold">Business Day End Time</Label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="businessEndTime">End Time (24-hour format)</Label>
                    <Input
                      id="businessEndTime"
                      type="time"
                      value={businessDaySettings.endTime}
                      onChange={(e) => setBusinessDaySettings({...businessDaySettings, endTime: e.target.value})}
                      className="mt-1"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Orders placed between 00:00 and this time will use the previous date
                    </p>
                  </div>
                  <div className="flex items-center">
                    <div className="bg-purple-50 p-3 rounded-lg border border-purple-200 w-full">
                      <h4 className="font-medium text-purple-800 text-sm">Current Status</h4>
                      <p className="text-sm text-purple-700 mt-1">
                        {businessDateManager.getBusinessDaySummary()}
                      </p>
                      <p className="text-xs text-purple-600 mt-2">
                        Business Date: {businessDateManager.getFormattedBusinessDate()}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Example Explanation */}
            <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
              <h4 className="font-medium text-blue-800 mb-2">How it works:</h4>
              <ul className="text-sm text-blue-700 space-y-1">
                <li>• <strong>Example:</strong> If business day ends at 2:00 AM</li>
                <li>• Order placed at 1:30 AM on Aug 1st → Shows July 31st on KOT/Bill</li>
                <li>• Order placed at 2:30 AM on Aug 1st → Shows Aug 1st on KOT/Bill</li>
                <li>• This applies to all KOTs, bills, and reports</li>
                <li>• Useful for restaurants that operate past midnight</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* GST Settings */}
        <Card className="border-yellow-200 bg-yellow-50/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-yellow-800">
              <Calculator className="h-5 w-5" />
              GST Configuration
            </CardTitle>
            <p className="text-sm text-yellow-700">
              Configure GST rates that will be applied across all billing components
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Quick Total GST Rate */}
            <div className="bg-white p-4 rounded-lg border border-yellow-200">
              <div className="flex items-center gap-2 mb-3">
                <Percent className="h-4 w-4 text-yellow-600" />
                <Label className="font-semibold">Total GST Rate</Label>
              </div>
              <div className="flex items-center gap-3">
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={gstSettings.totalGSTRate}
                  onChange={(e) => handleTotalGSTRateChange(e.target.value)}
                  className="w-24"
                />
                <span className="text-sm text-gray-600">
                  % (Auto-splits into CGST: {gstSettings.cgstRate}% + SGST: {gstSettings.sgstRate}%)
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-2">
                This will automatically update CGST and SGST rates equally
              </p>
            </div>

            {/* Individual GST Rates */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="cgstRate">CGST Rate (%)</Label>
                <Input
                  id="cgstRate"
                  type="number"
                  min="0"
                  max="50"
                  step="0.1"
                  value={gstSettings.cgstRate}
                  onChange={(e) => handleGSTRateChange('cgstRate', e.target.value)}
                  className="mt-1"
                />
                <p className="text-xs text-gray-500 mt-1">Central Goods and Services Tax</p>
              </div>
              <div>
                <Label htmlFor="sgstRate">SGST Rate (%)</Label>
                <Input
                  id="sgstRate"
                  type="number"
                  min="0"
                  max="50"
                  step="0.1"
                  value={gstSettings.sgstRate}
                  onChange={(e) => handleGSTRateChange('sgstRate', e.target.value)}
                  className="mt-1"
                />
                <p className="text-xs text-gray-500 mt-1">State Goods and Services Tax</p>
              </div>
            </div>

            {/* GST Status */}
            <div className="bg-green-50 p-4 rounded-lg border border-green-200">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-green-800">GST Status</h4>
                  <p className="text-sm text-green-700">
                    Current GST rate: {gstSettings.totalGSTRate}%
                    (CGST: {gstSettings.cgstRate}% + SGST: {gstSettings.sgstRate}%)
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-sm text-green-600 font-medium">
                    {gstSettings.enabled ? 'Enabled by Default' : 'Disabled by Default'}
                  </div>
                  <Switch
                    checked={gstSettings.enabled}
                    onCheckedChange={(checked) => gstSettingsManager.toggleGSTEnabled(checked)}
                    className="mt-1"
                  />
                </div>
              </div>
            </div>

            {/* Info Note */}
            <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
              <h4 className="font-medium text-blue-800 mb-2">Important Notes:</h4>
              <ul className="text-sm text-blue-700 space-y-1">
                <li>• Changes will automatically apply to all billing components</li>
                <li>• Users can still toggle GST on/off for individual bills</li>
                <li>• GST rates are saved locally and persist across app restarts</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* Email Settings */}
        <Card className="border-blue-200 bg-blue-50/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-blue-800">
              <Mail className="h-5 w-5" />
              Email Settings for OTP Verification
            </CardTitle>
            <p className="text-sm text-blue-700">
              Configure Gmail SMTP and admin emails for OTP verification when staff cancels orders.
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Email Configuration */}
            <div className="bg-white p-4 rounded-lg border border-blue-200">
              <div className="flex items-center gap-2 mb-4">
                <Mail className="h-4 w-4 text-blue-600" />
                <Label className="font-semibold text-blue-800">Gmail SMTP Configuration</Label>
              </div>
              
              {isEmailConfigured ? (
                <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-green-600" />
                    <span className="text-sm text-green-800 font-medium">Email service is configured and ready</span>
                  </div>
                  <p className="text-xs text-green-700 mt-1">
                    To update the password, enter the new app password below and click save. You can also send a test email to verify the configuration.
                  </p>
                </div>
              ) : (
                <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-yellow-600" />
                    <span className="text-sm text-yellow-800 font-medium">Email service not configured</span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="email-user">Gmail Address</Label>
                  <Input
                    id="email-user"
                    type="email"
                    value={emailConfig.user}
                    onChange={(e) => setEmailConfig(prev => ({ ...prev, user: e.target.value }))}
                    placeholder="your-email@gmail.com"
                    disabled={isEmailLoading}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email-pass">App Password</Label>
                  <div className="relative">
                    <Input
                      id="email-pass"
                      type={showAppPassword ? "text" : "password"}
                      value={emailConfig.pass}
                      onChange={(e) => setEmailConfig(prev => ({ ...prev, pass: e.target.value }))}
                      placeholder={isEmailConfigured ? "Enter new app password to update" : "16-character app password"}
                      disabled={isEmailLoading}
                      className="pr-10"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                      onClick={() => setShowAppPassword(!showAppPassword)}
                      disabled={isEmailLoading}
                    >
                      {showAppPassword ? (
                        <EyeOff className="h-4 w-4 text-gray-400" />
                      ) : (
                        <Eye className="h-4 w-4 text-gray-400" />
                      )}
                    </Button>
                  </div>
                </div>
              </div>

              <div className="mt-4 text-xs text-gray-500">
                <p className="font-medium mb-2">To use Gmail SMTP:</p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>Enable 2-factor authentication on your Gmail account</li>
                  <li>Generate an App Password for this application</li>
                  <li>Use the App Password (not your regular password) above</li>
                </ol>
              </div>

              {/* Advanced: Email API Base for web/mobile fallback */}
              <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <Label htmlFor="email-api-base" className="text-blue-800 font-medium">Email API Base (web/mobile)</Label>
                <p className="text-xs text-blue-700 mt-1">
                  When using Android or browser, emails are sent via the server at this URL.
                  Set it to your computer&apos;s LAN IP, e.g. <code>http://192.168.1.50:3001</code>.
                </p>
                <div className="flex flex-wrap items-center gap-3 mt-2">
                  <Input
                    id="email-api-base"
                    value={emailApiBase}
                    onChange={(e) => setEmailApiBase(e.target.value)}
                    placeholder="http://<your-ip>:3001"
                    className="w-full sm:flex-1"
                  />
                  <Button
                    type="button"
                    onClick={handleSaveEmailApiBase}
                    variant="secondary"
                    className="w-full sm:w-auto"
                  >
                    Save API Base
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 mt-4">
                <Button
                  onClick={handleEmailConfigSave}
                  disabled={isEmailLoading || !emailConfig.user.trim() || !emailConfig.pass.trim()}
                  className="w-full sm:flex-1 bg-blue-600 hover:bg-blue-700"
                >
                  {isEmailLoading ? 'Saving...' : (isEmailConfigured ? 'Update Email Configuration' : 'Save Email Configuration')}
                </Button>
                
                {isEmailConfigured && (
                  <Button
                    onClick={handleSendTestEmail}
                    disabled={isSendingTestEmail || !emailConfig.user.trim()}
                    variant="outline"
                    className="w-full sm:w-auto bg-green-50 border-green-200 text-green-700 hover:bg-green-100"
                  >
                    <Send className="h-4 w-4 mr-2" />
                    {isSendingTestEmail ? 'Sending...' : 'Send Test Email'}
                  </Button>
                )}
              </div>
            </div>

            {/* Admin Emails Management */}
            <div className="bg-white p-4 rounded-lg border border-blue-200">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-blue-600" />
                  <Label className="font-semibold text-blue-800">Admin Emails</Label>
                </div>
                <Button onClick={openAddEmailDialog} size="sm" className="bg-blue-600 hover:bg-blue-700">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Admin Email
                </Button>
              </div>

              {adminEmails.length === 0 ? (
                <div className="text-center py-6 text-gray-500">
                  <Mail className="h-8 w-8 mx-auto mb-2 text-gray-300" />
                  <p>No admin emails configured</p>
                  <p className="text-sm">Add admin emails to receive OTP notifications</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {adminEmails.map((email) => (
                    <div key={email.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{email.name}</span>
                          <span className={`px-2 py-1 text-xs rounded-full ${
                            email.isActive 
                              ? 'bg-green-100 text-green-800' 
                              : 'bg-gray-100 text-gray-800'
                          }`}>
                            {email.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <p className="text-sm text-gray-600">{email.email}</p>
                        <p className="text-xs text-gray-400">
                          Added: {new Date(email.addedAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={email.isActive}
                          onCheckedChange={() => handleToggleEmailStatus(email.id)}
                          disabled={isEmailLoading}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditEmailDialog(email)}
                          disabled={isEmailLoading}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteEmail(email.id)}
                          disabled={isEmailLoading}
                          className="text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* System Reset */}
        <Card className="border-orange-200 bg-orange-50/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-orange-800">
              <AlertTriangle className="h-5 w-5" />
              System Reset
            </CardTitle>
            <p className="text-sm text-orange-700">
              Reset all business data to start fresh. This will clear all sales, KOTs, bills, and staff records but preserve your settings.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-white p-4 rounded-lg border border-orange-200">
              <div className="flex items-center gap-2 mb-3">
                <AlertTriangle className="h-4 w-4 text-orange-600" />
                <Label className="font-semibold text-orange-800">⚠️ Warning: This action cannot be undone!</Label>
              </div>
              <p className="text-sm text-gray-700 mb-4">
                Clicking the reset button will permanently delete all business data including:
              </p>
              <ul className="text-sm text-gray-700 space-y-1 mb-4">
                <li>• All sales records and analytics data</li>
                <li>• All KOT (Kitchen Order Ticket) data</li>
                <li>• All printed bills and payment records</li>
                <li>• All staff management records</li>
                <li>• All reports and analytics data</li>
              </ul>
              <p className="text-sm text-gray-700 mb-4">
                <strong>Your settings will be preserved:</strong> restaurant info, GST settings, etc.
              </p>
              <Button
                onClick={handleSystemReset}
                className="w-full bg-orange-600 hover:bg-orange-700 text-white"
                variant="destructive"
              >
                <AlertTriangle className="h-4 w-4 mr-2" />
                Reset All Business Data
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Admin Credentials */}
        <Card className="border-red-200 bg-red-50/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-red-800">
              <Shield className="h-5 w-5" />
              Admin Credentials
            </CardTitle>
            <p className="text-sm text-red-700">
              Change your admin login username and password. You will be logged out after making changes.
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Current Credentials Display */}
            <div className="bg-white p-4 rounded-lg border border-red-200">
              <div className="flex items-center gap-2 mb-3">
                <User className="h-4 w-4 text-red-600" />
                <Label className="font-semibold">Current Credentials</Label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm text-gray-600">Username</Label>
                  <p className="font-mono bg-gray-100 px-2 py-1 rounded text-sm">
                    {adminCredentials.username}
                  </p>
                </div>
                <div>
                  <Label className="text-sm text-gray-600">Password</Label>
                  <p className="font-mono bg-gray-100 px-2 py-1 rounded text-sm">
                    {localStorage.getItem('admin_password') ? '••••••••' : '0000 (default)'}
                  </p>
                </div>
              </div>
            </div>

            {/* Change Credentials Form */}
            <div className="bg-white p-4 rounded-lg border border-red-200">
              <div className="flex items-center gap-2 mb-3">
                <Lock className="h-4 w-4 text-red-600" />
                <Label className="font-semibold">Change Credentials</Label>
              </div>
              
              <div className="space-y-4">
                {/* Current Password */}
                <div>
                  <Label htmlFor="currentPassword">Current Password</Label>
                  <div className="relative">
                    <Input
                      id="currentPassword"
                      type={showPasswords.currentPassword ? "text" : "password"}
                      placeholder="Enter current password"
                      value={adminCredentials.currentPassword}
                      onChange={(e) => setAdminCredentials(prev => ({...prev, currentPassword: e.target.value}))}
                      className="mt-1 pr-10"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full px-3 hover:bg-gray-100"
                      onClick={() => setShowPasswords(prev => ({...prev, currentPassword: !prev.currentPassword}))}
                    >
                      {showPasswords.currentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                {/* New Username */}
                <div>
                  <Label htmlFor="newUsername">New Username</Label>
                  <Input
                    id="newUsername"
                    placeholder="Enter new username (min 3 characters)"
                    value={adminCredentials.username}
                    onChange={(e) => setAdminCredentials(prev => ({...prev, username: e.target.value}))}
                    className="mt-1"
                  />
                </div>

                {/* New Password */}
                <div>
                  <Label htmlFor="newPassword">New Password</Label>
                  <div className="relative">
                    <Input
                      id="newPassword"
                      type={showPasswords.password ? "text" : "password"}
                      placeholder="Enter new password (min 4 characters)"
                      value={adminCredentials.password}
                      onChange={(e) => setAdminCredentials(prev => ({...prev, password: e.target.value}))}
                      className="mt-1 pr-10"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full px-3 hover:bg-gray-100"
                      onClick={() => setShowPasswords(prev => ({...prev, password: !prev.password}))}
                    >
                      {showPasswords.password ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                {/* Confirm Password */}
                <div>
                  <Label htmlFor="confirmPassword">Confirm New Password</Label>
                  <div className="relative">
                    <Input
                      id="confirmPassword"
                      type={showPasswords.confirmPassword ? "text" : "password"}
                      placeholder="Confirm new password"
                      value={adminCredentials.confirmPassword}
                      onChange={(e) => setAdminCredentials(prev => ({...prev, confirmPassword: e.target.value}))}
                      className="mt-1 pr-10"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full px-3 hover:bg-gray-100"
                      onClick={() => setShowPasswords(prev => ({...prev, confirmPassword: !prev.confirmPassword}))}
                    >
                      {showPasswords.confirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <Button
                    onClick={handleCredentialsChange}
                    disabled={isChangingCredentials || !adminCredentials.currentPassword || !adminCredentials.password || !adminCredentials.confirmPassword}
                    className="bg-red-600 hover:bg-red-700 text-white flex-1 sm:flex-none"
                  >
                    {isChangingCredentials ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                        Updating...
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4 mr-2" />
                        Update Credentials
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={resetCredentialsToDefault}
                    className="border-red-300 text-red-700 hover:bg-red-50 flex-1 sm:flex-none"
                  >
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Reset to Default
                  </Button>
                </div>
              </div>
            </div>

            {/* Security Note */}
            <div className="bg-orange-50 p-4 rounded-lg border border-orange-200">
              <h4 className="font-medium text-orange-800 mb-2">Security Notes:</h4>
              <ul className="text-sm text-orange-700 space-y-1">
                <li>• Use a strong password with at least 4 characters</li>
                <li>• You will be automatically logged out after changing credentials</li>
                <li>• Default credentials are: username: "admin", password: "0000"</li>
                <li>• Credentials are stored locally in your browser</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Add Email Dialog */}
      {showAddEmailDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                <Plus className="h-6 w-6 text-blue-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Add Admin Email</h3>
                <p className="text-sm text-gray-600">Add a new admin email for OTP notifications</p>
              </div>
            </div>
            
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="add-name">Name</Label>
                <Input
                  id="add-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Admin Name"
                  disabled={isEmailLoading}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="add-email">Email</Label>
                <Input
                  id="add-email"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="admin@example.com"
                  disabled={isEmailLoading}
                />
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <Button
                variant="outline"
                onClick={() => setShowAddEmailDialog(false)}
                disabled={isEmailLoading}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                onClick={handleAddEmail}
                disabled={isEmailLoading || !newEmail.trim() || !newName.trim()}
                className="flex-1 bg-blue-600 hover:bg-blue-700"
              >
                {isEmailLoading ? 'Adding...' : 'Add Email'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Email Dialog */}
      {showEditEmailDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                <Edit className="h-6 w-6 text-blue-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Edit Admin Email</h3>
                <p className="text-sm text-gray-600">Update admin email information</p>
              </div>
            </div>
            
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Name</Label>
                <Input
                  id="edit-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Admin Name"
                  disabled={isEmailLoading}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-email">Email</Label>
                <Input
                  id="edit-email"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="admin@example.com"
                  disabled={isEmailLoading}
                />
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <Button
                variant="outline"
                onClick={() => setShowEditEmailDialog(false)}
                disabled={isEmailLoading}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                onClick={handleEditEmail}
                disabled={isEmailLoading || !newEmail.trim() || !newName.trim()}
                className="flex-1 bg-blue-600 hover:bg-blue-700"
              >
                {isEmailLoading ? 'Updating...' : 'Update Email'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* System Reset Confirmation Dialog */}
      {showResetConfirmation && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                <AlertTriangle className="h-6 w-6 text-red-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">⚠️ System Reset Warning</h3>
                <p className="text-sm text-gray-600">This action cannot be undone!</p>
              </div>
            </div>
            
            <div className="mb-6">
              <p className="text-sm text-gray-700 mb-3">
                You are about to permanently delete <strong>ALL business data</strong> including:
              </p>
              <ul className="text-sm text-gray-700 space-y-1 mb-3">
                <li>• All sales records and analytics data</li>
                <li>• All KOT (Kitchen Order Ticket) data</li>
                <li>• All printed bills and payment records</li>
                <li>• All staff management records</li>
                <li>• All reports and analytics data</li>
              </ul>
              <p className="text-sm text-gray-700">
                <strong className="text-green-600">✅ Your settings will be preserved:</strong> restaurant info, GST settings, etc.
              </p>
            </div>

            <div className="flex gap-3">
              <Button
                onClick={() => setShowResetConfirmation(false)}
                variant="outline"
                className="flex-1"
                disabled={isResetting}
              >
                Cancel
              </Button>
              <Button
                onClick={confirmSystemReset}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white"
                disabled={isResetting}
              >
                {isResetting ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                    Resetting...
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-4 w-4 mr-2" />
                    Yes, Reset Everything
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Settings;
