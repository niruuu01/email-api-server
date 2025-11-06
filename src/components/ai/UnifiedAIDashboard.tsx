import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Brain, 
  Lightbulb, 
  AlertTriangle, 
  TrendingUp, 
  Target,
  Sparkles,
  RefreshCw,
  BarChart3,
  ChefHat,
  Package,
  DollarSign,
  Users,
  Clock,
  Zap
} from "lucide-react";
import { openRouterAI, type AIInsight } from "@/services/openRouterAI";
import { getAllInventoryItems } from "@/utils/inventoryStorage";
import { salesManager } from "@/utils/salesStorage";
import { useToast } from "@/hooks/use-toast";

interface UnifiedAIDashboardProps {
  className?: string;
}

export const UnifiedAIDashboard = ({ className }: UnifiedAIDashboardProps) => {
  const [allInsights, setAllInsights] = useState<AIInsight[]>([]);
  const [salesInsights, setSalesInsights] = useState<AIInsight[]>([]);
  const [menuInsights, setMenuInsights] = useState<AIInsight[]>([]);
  const [inventoryInsights, setInventoryInsights] = useState<AIInsight[]>([]);
  const [crossPlatformInsights, setCrossPlatformInsights] = useState<AIInsight[]>([]);
  const [loading, setLoading] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const { toast } = useToast();

  const loadUnifiedInsights = async () => {
    if (loading) return;
    
    setLoading(true);
    try {
      const inventoryItems = getAllInventoryItems();
      const salesData = salesManager.getCurrentSalesData();
      const menuData = localStorage.getItem('wokKaTadkaMenuData');
      const parsedMenuData = menuData ? JSON.parse(menuData) : {};
      
      // Create comprehensive context with proper null checks
      const unifiedContext = {
        sales: {
          todaySales: salesData?.today?.totalSales || 0,
          yesterdaySales: salesData?.yesterday?.totalSales || 0,
          todayOrders: salesData?.today?.totalOrders || 0,
          topItems: salesData?.today?.topItems?.slice(0, 5) || [],
          paymentMethods: salesData?.today?.paymentMethods || {}
        },
        menu: {
          totalCategories: Object.keys(parsedMenuData).length,
          totalItems: Object.values(parsedMenuData).flat().length,
          categories: Object.keys(parsedMenuData)
        },
        inventory: {
          totalItems: inventoryItems.length,
          lowStockItems: inventoryItems.filter(item => item.currentStock <= item.minStockLevel).length,
          expiringItems: inventoryItems.filter(item => {
            if (!item.expiryDate) return false;
            const daysUntilExpiry = Math.ceil((new Date(item.expiryDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
            return daysUntilExpiry <= 3 && daysUntilExpiry > 0;
          }).length
        },
        currentHour: new Date().getHours(),
        currentDay: new Date().toLocaleDateString('en-US', { weekday: 'long' })
      };
      
      // Get insights from all platforms
      const [salesInsightsData, menuInsightsData, inventoryInsightsData, crossPlatformData] = await Promise.all([
        openRouterAI.getSalesAnalyticsInsights(unifiedContext.sales, inventoryItems, parsedMenuData),
        openRouterAI.getMenuManagementInsights(unifiedContext.menu, inventoryItems, parsedMenuData),
        openRouterAI.getInventoryInsights(inventoryItems, {
          totalItems: inventoryItems.length,
          lowStockItems: unifiedContext.inventory.lowStockItems,
          expiringItems: unifiedContext.inventory.expiringItems,
          totalValue: inventoryItems.reduce((sum, item) => sum + (item.currentStock * item.costPerUnit), 0),
          monthlyWaste: 0,
          wastePercentage: 0
        }),
        openRouterAI.getCrossPlatformInsights(inventoryItems, parsedMenuData, unifiedContext.sales)
      ]);
      
      setSalesInsights(salesInsightsData);
      setMenuInsights(menuInsightsData);
      setInventoryInsights(Array.isArray(inventoryInsightsData) ? inventoryInsightsData : []);
      setCrossPlatformInsights(crossPlatformData);
      
      // Combine all insights
      const combinedInsights = [
        ...salesInsightsData,
        ...menuInsightsData,
        ...(Array.isArray(inventoryInsightsData) ? inventoryInsightsData : []),
        ...crossPlatformData
      ];
      
      setAllInsights(combinedInsights);
      setLastUpdate(new Date());
      
      toast({
        title: "Unified AI Dashboard Updated",
        description: `Generated ${combinedInsights.length} insights across all platforms`,
      });
    } catch (error) {
      console.error('Failed to load unified insights:', error);
      toast({
        title: "AI Dashboard Error",
        description: "Failed to generate unified insights. Please try again.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUnifiedInsights();
  }, []);

  const getInsightIcon = (type: AIInsight['type']) => {
    switch (type) {
      case 'warning': return <AlertTriangle className="h-4 w-4 text-red-600" />;
      case 'suggestion': return <Lightbulb className="h-4 w-4 text-yellow-600" />;
      case 'optimization': return <Target className="h-4 w-4 text-blue-600" />;
      case 'forecast': return <TrendingUp className="h-4 w-4 text-green-600" />;
      default: return <Brain className="h-4 w-4 text-purple-600" />;
    }
  };

  const getPriorityColor = (priority: AIInsight['priority']) => {
    switch (priority) {
      case 'high': return 'border-l-red-500 bg-red-50';
      case 'medium': return 'border-l-yellow-500 bg-yellow-50';
      case 'low': return 'border-l-green-500 bg-green-50';
      default: return 'border-l-gray-500 bg-gray-50';
    }
  };

  const renderInsights = (insights: AIInsight[], title: string, icon: React.ReactNode) => (
    <div className="space-y-4">
      <div className="flex items-center gap-2 mb-4">
        {icon}
        <h3 className="text-lg font-semibold">{title}</h3>
        <Badge variant="outline">{insights.length}</Badge>
      </div>
      
      {insights.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <Brain className="h-12 w-12 mx-auto mb-4 text-gray-300" />
          <p>No {title.toLowerCase()} insights available</p>
        </div>
      ) : (
        <div className="space-y-3">
          {insights.map((insight) => (
            <Card key={insight.id} className={`border-l-4 ${getPriorityColor(insight.priority)}`}>
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 mt-1">
                    {getInsightIcon(insight.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-semibold text-gray-900 mb-2">
                      {insight.title}
                    </h4>
                    <p className="text-sm text-gray-700 leading-relaxed">
                      {insight.description}
                    </p>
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
    </div>
  );

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-xl">
              <Brain className="h-6 w-6 text-purple-600" />
              Unified AI Dashboard
            </CardTitle>
            <div className="flex items-center gap-2">
              {lastUpdate && (
                <span className="text-sm text-gray-500">
                  Last updated: {lastUpdate.toLocaleTimeString()}
                </span>
              )}
              <Button
                onClick={loadUnifiedInsights}
                disabled={loading}
                size="sm"
                className="flex items-center gap-2"
              >
                {loading ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Zap className="h-4 w-4" />
                )}
                {loading ? 'Generating...' : 'Refresh All'}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-gray-600 mb-4">
            Comprehensive AI analysis combining sales, menu, and inventory data for complete business insights.
          </p>
          
          {/* Quick Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="text-center p-3 bg-blue-50 rounded-lg">
              <DollarSign className="h-6 w-6 mx-auto mb-2 text-blue-600" />
              <div className="text-lg font-semibold text-blue-900">
                {salesInsights.length}
              </div>
              <div className="text-xs text-blue-700">Sales Insights</div>
            </div>
            <div className="text-center p-3 bg-green-50 rounded-lg">
              <ChefHat className="h-6 w-6 mx-auto mb-2 text-green-600" />
              <div className="text-lg font-semibold text-green-900">
                {menuInsights.length}
              </div>
              <div className="text-xs text-green-700">Menu Insights</div>
            </div>
            <div className="text-center p-3 bg-orange-50 rounded-lg">
              <Package className="h-6 w-6 mx-auto mb-2 text-orange-600" />
              <div className="text-lg font-semibold text-orange-900">
                {inventoryInsights.length}
              </div>
              <div className="text-xs text-orange-700">Inventory Insights</div>
            </div>
            <div className="text-center p-3 bg-purple-50 rounded-lg">
              <Users className="h-6 w-6 mx-auto mb-2 text-purple-600" />
              <div className="text-lg font-semibold text-purple-900">
                {crossPlatformInsights.length}
              </div>
              <div className="text-xs text-purple-700">Cross-Platform</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs for different insight categories */}
      <Tabs defaultValue="all" className="w-full">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="all" className="flex items-center gap-2">
            <Brain className="h-4 w-4" />
            All Insights
          </TabsTrigger>
          <TabsTrigger value="sales" className="flex items-center gap-2">
            <DollarSign className="h-4 w-4" />
            Sales
          </TabsTrigger>
          <TabsTrigger value="menu" className="flex items-center gap-2">
            <ChefHat className="h-4 w-4" />
            Menu
          </TabsTrigger>
          <TabsTrigger value="inventory" className="flex items-center gap-2">
            <Package className="h-4 w-4" />
            Inventory
          </TabsTrigger>
          <TabsTrigger value="cross-platform" className="flex items-center gap-2">
            <Users className="h-4 w-4" />
            Cross-Platform
          </TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="space-y-4">
          {renderInsights(allInsights, "All AI Insights", <Brain className="h-5 w-5 text-purple-600" />)}
        </TabsContent>

        <TabsContent value="sales" className="space-y-4">
          {renderInsights(salesInsights, "Sales Analytics Insights", <DollarSign className="h-5 w-5 text-blue-600" />)}
        </TabsContent>

        <TabsContent value="menu" className="space-y-4">
          {renderInsights(menuInsights, "Menu Management Insights", <ChefHat className="h-5 w-5 text-green-600" />)}
        </TabsContent>

        <TabsContent value="inventory" className="space-y-4">
          {renderInsights(inventoryInsights, "Inventory Management Insights", <Package className="h-5 w-5 text-orange-600" />)}
        </TabsContent>

        <TabsContent value="cross-platform" className="space-y-4">
          {renderInsights(crossPlatformInsights, "Cross-Platform Insights", <Users className="h-5 w-5 text-purple-600" />)}
        </TabsContent>
      </Tabs>
    </div>
  );
};
