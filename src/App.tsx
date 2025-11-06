
import React from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Routes, Route } from "react-router-dom";
import { useAndroidBackButton } from "@/hooks/use-android-back-button";
import { useStatusBar } from "@/hooks/use-status-bar";
import BackupInitializer from "@/utils/backupInitializer";
import { salesFirebaseSync } from "@/services/salesFirebaseSync";
import { restaurantSettingsManager } from "@/utils/restaurantSettings";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import { getNativeBluetoothPrinter, isNativeBluetoothAvailable } from "@/services/nativeBluetoothPrinter";
// Admin Components
import AdminLogin from "./pages/admin/Login";
import AdminDashboard from "./pages/admin/Dashboard";
import SalesAnalytics from "./pages/admin/SalesAnalytics";
import OrderDetails from "./pages/admin/OrderDetails";
import InventoryManagement from "./pages/admin/InventoryManagement";
import AdminTableManagement from "./pages/admin/AdminTableManagement";
import AdminTableDetails from "./pages/admin/AdminTableDetails";
import AdminKOTManagement from "./pages/admin/KOTManagement";
import AdminKOTGeneration from "./pages/admin/AdminKOTGeneration";
import StaffManagement from "./pages/admin/StaffManagement";
import AdminOrderTaking from "./pages/admin/AdminOrderTaking";
import MultiPlatformOrders from "./pages/admin/MultiPlatformOrders";
import MultiPlatformOrderDetails from "./pages/admin/MultiPlatformOrderDetails";
import MultiPlatformSettings from "./pages/admin/MultiPlatformSettings";
import StaffAttendanceDetails from "./pages/admin/StaffAttendanceDetails";

import SalaryDetails from "./pages/admin/SalaryDetails";
import MenuManagement from "./pages/admin/MenuManagement";
import SalaryGeneration from "./pages/admin/SalaryGeneration";
import AdvanceManagement from "./pages/admin/AdvanceManagement";
import Settings from "./pages/admin/Settings";
import Backup from "./pages/admin/Backup";
import Notifications from "./pages/admin/Notifications";
import PrintedBillsManagement from "./pages/admin/PrintedBillsManagement";
import EditPrintedBill from "./pages/admin/EditPrintedBill";
import QZTrayTest from "./components/QZTrayTest";
import StockManagement from "./pages/admin/StockManagement";
import RecipeManagement from "./pages/admin/RecipeManagement";
import DuePayments from "./pages/admin/DuePayments";
import CustomerCRM from "./pages/admin/CustomerCRM";
import BluetoothDebugger from "./pages/admin/BluetoothDebugger";

const queryClient = new QueryClient();

// Component that handles Android back button and status bar
const AppWithBackButton = () => {
  useAndroidBackButton();
  useStatusBar();

  // Initialize backup system when app starts
  React.useEffect(() => {
    BackupInitializer.initialize().catch(error => {
      console.error('Failed to initialize backup system:', error);
    });
  }, []);

  // Android: auto-enable Bluetooth and connect to preferred printer on app start
  React.useEffect(() => {
    if (isNativeBluetoothAvailable()) {
      const svc = getNativeBluetoothPrinter();
      (async () => {
        try {
          await svc.ensureEnabled();
          await svc.connectPreferredOrFirst();
        } catch (e) {
          console.warn('Bluetooth auto-connect failed', e);
        }
      })();
    }
  }, []);

  // Initialize Firebase sync when app starts
  React.useEffect(() => {
    const initializeFirebase = async () => {
      try {
        await salesFirebaseSync.initialize();
      } catch (error) {
        console.error('Failed to initialize Firebase sync:', error);
      }
    };

    initializeFirebase();
  }, []);

  // Listen for restaurant settings changes to restart Firebase sync
  React.useEffect(() => {
    const handleSettingsChange = async (event: CustomEvent) => {
      const settings = event.detail;
      if (settings && typeof settings.firebaseEnabled === 'boolean') {
        console.log('🔄 Restaurant settings changed, restarting Firebase sync...');
        try {
          await salesFirebaseSync.restart();
        } catch (error) {
          console.error('Failed to restart Firebase sync:', error);
        }
      }
    };

    window.addEventListener('restaurantSettingsChanged', handleSettingsChange as EventListener);
    
    return () => {
      window.removeEventListener('restaurantSettingsChanged', handleSettingsChange as EventListener);
    };
  }, []);

  return (
    <Routes>
      <Route path="/" element={<Index />} />
      {/* Admin Routes */}
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/admin/dashboard" element={<AdminDashboard />} />
      <Route path="/admin/sales" element={<SalesAnalytics />} />
      <Route path="/admin/order-details/:orderId" element={<OrderDetails />} />
      <Route path="/admin/inventory" element={<InventoryManagement />} />
      <Route path="/admin/tables" element={<AdminTableManagement />} />
      <Route path="/admin/table-details/:tableId" element={<AdminTableDetails />} />
      <Route path="/admin/kot" element={<AdminKOTManagement />} />
      <Route path="/admin/staff" element={<StaffManagement />} />
      <Route path="/admin/take-order" element={<AdminOrderTaking />} />
      <Route path="/admin/kot/:tableId" element={<AdminKOTGeneration />} />
      <Route path="/admin/staff-attendance/:staffId" element={<StaffAttendanceDetails />} />
      
      <Route path="/admin/salary-details/:recordId" element={<SalaryDetails />} />
      <Route path="/admin/menu-management" element={<MenuManagement />} />
      <Route path="/admin/generate-salary" element={<SalaryGeneration />} />
      <Route path="/admin/advance-management" element={<AdvanceManagement />} />
      <Route path="/admin/multi-platform-orders" element={<MultiPlatformOrders />} />
      <Route path="/admin/multi-platform-order/:orderId" element={<MultiPlatformOrderDetails />} />
      <Route path="/admin/multi-platform-settings" element={<MultiPlatformSettings />} />
      <Route path="/admin/notifications" element={<Notifications />} />
      <Route path="/admin/printed-bills" element={<PrintedBillsManagement />} />
      <Route path="/admin/edit-printed-bill" element={<EditPrintedBill />} />
      <Route path="/admin/qz-tray-test" element={<QZTrayTest />} />
      <Route path="/admin/settings" element={<Settings />} />
      <Route path="/admin/backup" element={<Backup />} />
      <Route path="/admin/stock-management" element={<StockManagement />} />
      <Route path="/admin/recipe-management" element={<RecipeManagement />} />
      <Route path="/admin/due-payments" element={<DuePayments />} />
      <Route path="/admin/customer-crm" element={<CustomerCRM />} />
      <Route path="/admin/bluetooth-debugger" element={<BluetoothDebugger />} />
      {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <HashRouter>
        <div className="capacitor-app">
          <AppWithBackButton />
        </div>
      </HashRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
