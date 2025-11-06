import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import SimpleBackup from "@/utils/simpleBackup";
import { businessDateManager } from "@/utils/businessDateUtils";
import BackupInitializer from "@/utils/backupInitializer";
import BackupSystemTest from "@/utils/backupSystemTest";
import ComprehensiveBackup from "@/utils/comprehensiveBackup";
import {
  ArrowLeft,
  Download,
  Upload,
  Database,
  Calendar,
  Clock,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Trash2,
  HardDrive,
  FolderOpen,
  Settings,
  Play,
  Pause,
  FileText,
  Info,
  Shield,
  Zap,
  Archive,
  RotateCcw
} from "lucide-react";
import { Logo } from "@/components/ui/logo";

const Backup = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  // Global Escape key handler for back navigation
  useEscapeKey('/admin/dashboard');

  // State management
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [showRestoreDialog, setShowRestoreDialog] = useState(false);
  const [restorePreview, setRestorePreview] = useState<any>(null);
  const [backupInfo, setBackupInfo] = useState(SimpleBackup.getBackupInfo());
  const [comprehensiveBackupInfo, setComprehensiveBackupInfo] = useState(ComprehensiveBackup.getComprehensiveBackupInfo());
  const [isScheduledBackupRunning, setIsScheduledBackupRunning] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isTesting, setIsTesting] = useState(false);
  const [backupType, setBackupType] = useState<'simple' | 'comprehensive'>('comprehensive');

  // Load initial data
  useEffect(() => {
    const initializeAndLoad = async () => {
      try {
        // Ensure backup system is initialized
        await BackupInitializer.initialize();
        loadBackupData();
      } catch (error) {
        console.error('Failed to initialize backup system:', error);
        toast({
          title: "Backup System Error",
          description: "Failed to initialize backup system. Some features may not work properly.",
          variant: "destructive"
        });
      }
    };

    initializeAndLoad();
    const interval = setInterval(loadBackupData, 30000); // Refresh every 30 seconds
    
    // Listen for backup imported events
    const handleBackupImported = (event: CustomEvent) => {
      console.log('🔄 Backup imported event received:', event.detail);
      // Refresh data after a short delay to ensure localStorage is updated
      setTimeout(() => {
        loadBackupData();
        setRefreshKey(prev => prev + 1);
      }, 100);
    };
    
    window.addEventListener('backupImported', handleBackupImported as EventListener);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('backupImported', handleBackupImported as EventListener);
    };
  }, [refreshKey]);

  // Load backup data
  const loadBackupData = () => {
    try {
      setBackupInfo(SimpleBackup.getBackupInfo());
      setComprehensiveBackupInfo(ComprehensiveBackup.getComprehensiveBackupInfo());
    } catch (error) {
      console.error('Failed to load backup data:', error);
    }
  };

  // Create manual backup
  const handleCreateBackup = async () => {
    setIsBackingUp(true);
    
    try {
      if (backupType === 'comprehensive') {
        ComprehensiveBackup.exportComprehensiveBackup();
        
        toast({
          title: "Comprehensive Backup Created!",
          description: "All dashboard data has been backed up and downloaded successfully.",
        });
      } else {
        SimpleBackup.exportBackup();
        
        toast({
          title: "Simple Backup Created!",
          description: "Your data has been backed up and downloaded successfully.",
        });
      }
      
      loadBackupData();
    } catch (error) {
      toast({
        title: "Backup Failed",
        description: error instanceof Error ? error.message : "Unknown error occurred",
        variant: "destructive"
      });
    } finally {
      setIsBackingUp(false);
    }
  };

  // Start scheduled backup
  const handleStartScheduledBackup = () => {
    try {
      SimpleBackup.startScheduledBackup();
      setIsScheduledBackupRunning(true);
      
      toast({
        title: "Scheduled Backup Started!",
        description: "Your data will be automatically backed up every 30 minutes.",
      });
      
    } catch (error) {
      toast({
        title: "Failed to Start Scheduled Backup",
        description: error instanceof Error ? error.message : "Unknown error occurred",
        variant: "destructive"
      });
    }
  };

  // Stop scheduled backup
  const handleStopScheduledBackup = () => {
    try {
      SimpleBackup.stopScheduledBackup();
      setIsScheduledBackupRunning(false);
      
      toast({
        title: "Scheduled Backup Stopped!",
        description: "Automatic backups have been disabled.",
      });
      
    } catch (error) {
      toast({
        title: "Failed to Stop Scheduled Backup",
        description: error instanceof Error ? error.message : "Unknown error occurred",
        variant: "destructive"
      });
    }
  };

  // Handle file import
  const handleFileImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsRestoring(true);
    
    console.log('🔄 Starting backup import for file:', file.name);
    
    // Try comprehensive backup first, fallback to simple backup
    ComprehensiveBackup.importComprehensiveBackup(file)
      .then(() => {
        console.log('✅ Comprehensive backup import completed successfully');
        
        toast({
          title: "Comprehensive Backup Imported Successfully!",
          description: `All dashboard data from ${file.name} has been restored. The page will refresh to show the imported data.`,
        });
        
        // Force refresh after import
        setTimeout(() => {
          loadBackupData();
          setRefreshKey(prev => prev + 1);
        }, 500);
        
        setShowRestoreDialog(false);
      })
      .catch((comprehensiveError) => {
        console.log('⚠️ Comprehensive backup import failed, trying simple backup:', comprehensiveError);
        
        // Fallback to simple backup
        SimpleBackup.importBackup(file)
          .then(() => {
            console.log('✅ Simple backup import completed successfully');
            
            toast({
              title: "Backup Imported Successfully!",
              description: `Data from ${file.name} has been restored. The page will refresh to show the imported data.`,
            });
            
            // Force refresh after import
            setTimeout(() => {
              loadBackupData();
              setRefreshKey(prev => prev + 1);
            }, 500);
            
            setShowRestoreDialog(false);
          })
          .catch((simpleError) => {
            console.error('❌ Both backup imports failed:', simpleError);
            
            toast({
              title: "Import Failed",
              description: "Failed to import backup file. Please check if the file is a valid backup.",
              variant: "destructive"
            });
          })
          .finally(() => {
            setIsRestoring(false);
            // Clear the file input
            event.target.value = '';
          });
      })
      .finally(() => {
        setIsRestoring(false);
        // Clear the file input
        event.target.value = '';
      });
  };

  // Run comprehensive test
  const handleRunTest = async () => {
    setIsTesting(true);
    
    try {
      await BackupSystemTest.runFullTest();
      
      toast({
        title: "Test Completed Successfully!",
        description: "All backup system tests passed. Check console for details.",
      });
      
    } catch (error) {
      toast({
        title: "Test Failed",
        description: error instanceof Error ? error.message : "Unknown error occurred",
        variant: "destructive"
      });
    } finally {
      setIsTesting(false);
    }
  };

  // Quick health check
  const handleHealthCheck = async () => {
    try {
      const isHealthy = await BackupSystemTest.quickHealthCheck();
      
      if (isHealthy) {
        toast({
          title: "System Healthy!",
          description: "All backup system components are working properly.",
        });
      } else {
        toast({
          title: "System Issues Detected",
          description: "Some backup system components have issues. Check console for details.",
          variant: "destructive"
        });
      }
      
    } catch (error) {
      toast({
        title: "Health Check Failed",
        description: error instanceof Error ? error.message : "Unknown error occurred",
        variant: "destructive"
      });
    }
  };

  // Format date
  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'Never';
    return new Date(dateString).toLocaleString();
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap justify-between items-center gap-3 py-4">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <button
                onClick={() => navigate('/admin/dashboard')}
                className="flex items-center text-gray-600 hover:text-gray-900"
              >
                <ArrowLeft className="h-5 w-5 mr-2" />
                Back
              </button>
              <Logo />
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-gray-900 truncate">Backup & Restore</h1>
              </div>
            </div>
            <Button
              onClick={() => {
                setRefreshKey(prev => prev + 1);
                loadBackupData();
              }}
              variant="outline"
              size="sm"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          
          {/* Backup Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Download className="h-5 w-5 mr-2" />
                Create Backup
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 bg-blue-50 rounded-lg">
                <p className="text-sm text-blue-800">
                  Create a complete backup of all your restaurant data including dashboard stats, orders, KOTs, inventory, staff, and customers.
                </p>
              </div>
              
              {/* Backup Type Selection */}
              <div className="space-y-2">
                <Label htmlFor="backup-type">Backup Type</Label>
                <Select value={backupType} onValueChange={(value: 'simple' | 'comprehensive') => setBackupType(value)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select backup type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="comprehensive">Comprehensive (All Dashboard Data)</SelectItem>
                    <SelectItem value="simple">Simple (Basic Data Only)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <Button
                onClick={handleCreateBackup}
                disabled={isBackingUp}
                className="w-full"
                size="lg"
                variant="delivery"
              >
                {isBackingUp ? (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    Creating {backupType === 'comprehensive' ? 'Comprehensive' : 'Simple'} Backup...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4 mr-2" />
                    Create {backupType === 'comprehensive' ? 'Comprehensive' : 'Simple'} Backup
                  </>
                )}
              </Button>
              
              <div className="text-center">
                <p className="text-sm text-gray-600">
                  Last backup: {formatDate(comprehensiveBackupInfo.lastBackup || backupInfo.lastBackup)}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Scheduled Backup Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Clock className="h-5 w-5 mr-2" />
                Scheduled Backup
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 bg-green-50 rounded-lg">
                <p className="text-sm text-green-800">
                  Enable automatic backups every 30 minutes to ensure your data is always protected.
                </p>
              </div>
              
              {isScheduledBackupRunning ? (
                <Button
                  onClick={handleStopScheduledBackup}
                  variant="destructive"
                  className="w-full"
                  size="lg"
                >
                  <Pause className="h-4 w-4 mr-2" />
                  Stop Scheduled Backup
                </Button>
              ) : (
                <Button
                  onClick={handleStartScheduledBackup}
                  className="w-full"
                  size="lg"
                  variant="success"
                >
                  <Play className="h-4 w-4 mr-2" />
                  Start Scheduled Backup
                </Button>
              )}
              
              <div className="text-center">
                <p className="text-sm text-gray-600">
                  Status: {isScheduledBackupRunning ? 'Running' : 'Stopped'}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Restore Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Upload className="h-5 w-5 mr-2" />
                Restore Data
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 bg-yellow-50 rounded-lg">
                <p className="text-sm text-yellow-800">
                  Import a backup file to restore your restaurant data. This will overwrite current data.
                </p>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="backup-file">Select Backup File</Label>
                <Input
                  id="backup-file"
                  type="file"
                  accept=".json"
                  onChange={handleFileImport}
                  disabled={isRestoring}
                />
              </div>
              
              {isRestoring && (
                <div className="text-center">
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin inline" />
                  Restoring data...
                </div>
              )}
            </CardContent>
          </Card>

          {/* Data Overview Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Database className="h-5 w-5 mr-2" />
                Dashboard Data Overview
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Dashboard Stats */}
              <div className="p-3 bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg">
                <h4 className="font-semibold text-gray-800 mb-2">Dashboard Statistics</h4>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>Today's Sales: <span className="font-bold text-green-600">₹{comprehensiveBackupInfo.dashboardStats?.todaySales || 0}</span></div>
                  <div>Total Orders: <span className="font-bold text-blue-600">{comprehensiveBackupInfo.dashboardStats?.totalOrders || 0}</span></div>
                  <div>Avg Order Value: <span className="font-bold text-purple-600">₹{comprehensiveBackupInfo.dashboardStats?.avgOrderValue || 0}</span></div>
                  <div>Active Tables: <span className="font-bold text-orange-600">{comprehensiveBackupInfo.dashboardStats?.activeTables || 0}/8</span></div>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <p className="text-2xl font-bold text-blue-600">{comprehensiveBackupInfo.totalSales || 0}</p>
                  <p className="text-sm text-gray-600">Sales Records</p>
                </div>
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <p className="text-2xl font-bold text-green-600">{comprehensiveBackupInfo.totalKOTs || 0}</p>
                  <p className="text-sm text-gray-600">Total KOTs</p>
                </div>
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <p className="text-2xl font-bold text-purple-600">{comprehensiveBackupInfo.totalInventory || 0}</p>
                  <p className="text-sm text-gray-600">Inventory Items</p>
                </div>
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <p className="text-2xl font-bold text-orange-600">{comprehensiveBackupInfo.totalStaff || 0}</p>
                  <p className="text-sm text-gray-600">Staff Members</p>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <p className="text-2xl font-bold text-red-600">{comprehensiveBackupInfo.lowStockAlerts || 0}</p>
                  <p className="text-sm text-gray-600">Low Stock Alerts</p>
                </div>
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <p className="text-2xl font-bold text-yellow-600">{comprehensiveBackupInfo.unreadNotifications || 0}</p>
                  <p className="text-sm text-gray-600">Unread Notifications</p>
                </div>
              </div>
              
              <div className="text-center">
                <p className="text-sm text-gray-600">
                  Total Customers: {comprehensiveBackupInfo.totalCustomers || 0}
                </p>
              </div>
              
              {/* Debug Section */}
              <div className="border-t pt-4 space-y-2">
                <Button
                  onClick={() => {
                    SimpleBackup.debugLocalStorage();
                    toast({
                      title: "Debug Info Sent to Console",
                      description: "Check browser console (F12) to see all available data",
                    });
                  }}
                  variant="outline"
                  size="sm"
                  className="w-full"
                >
                  <Info className="h-4 w-4 mr-2" />
                  Debug: Check Available Data
                </Button>
                
                <Button
                  onClick={handleHealthCheck}
                  variant="outline"
                  size="sm"
                  className="w-full"
                >
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Quick Health Check
                </Button>
                
                <Button
                  onClick={handleRunTest}
                  disabled={isTesting}
                  variant="outline"
                  size="sm"
                  className="w-full"
                >
                  {isTesting ? (
                    <>
                      <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                      Running Tests...
                    </>
                  ) : (
                    <>
                      <Zap className="h-4 w-4 mr-2" />
                      Run Full Test Suite
                    </>
                  )}
                </Button>
                
                <Button
                  onClick={() => {
                    SimpleBackup.createTestBackup();
                    toast({
                      title: "Test Backup Created!",
                      description: "A test backup file with sample data has been downloaded. You can use this to test the import functionality.",
                    });
                  }}
                  variant="outline"
                  size="sm"
                  className="w-full"
                >
                  <FileText className="h-4 w-4 mr-2" />
                  Create Simple Test Backup
                </Button>
                
                <Button
                  onClick={() => {
                    try {
                      const testBackup = ComprehensiveBackup.createComprehensiveBackup();
                      const dataStr = JSON.stringify(testBackup, null, 2);
                      const dataBlob = new Blob([dataStr], { type: 'application/json' });
                      
                      const link = document.createElement('a');
                      link.href = URL.createObjectURL(dataBlob);
                      link.download = `comprehensive-test-backup-${new Date().toISOString().split('T')[0]}.json`;
                      
                      document.body.appendChild(link);
                      link.click();
                      document.body.removeChild(link);
                      
                      toast({
                        title: "Comprehensive Test Backup Created!",
                        description: "A comprehensive test backup with all dashboard data has been downloaded.",
                      });
                    } catch (error) {
                      toast({
                        title: "Test Backup Failed",
                        description: error instanceof Error ? error.message : "Unknown error occurred",
                        variant: "destructive"
                      });
                    }
                  }}
                  variant="outline"
                  size="sm"
                  className="w-full"
                >
                  <Database className="h-4 w-4 mr-2" />
                  Create Comprehensive Test Backup
                </Button>
                
                <p className="text-xs text-gray-500 text-center mt-2">
                  Use these tools to diagnose and test the backup system
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Backup;
