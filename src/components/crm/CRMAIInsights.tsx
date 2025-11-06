import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { RefreshCw, TrendingUp, Users, AlertTriangle, Lightbulb, Target, BarChart3, MessageSquare } from 'lucide-react';
import { openRouterAI, AIInsight } from '@/services/openRouterAI';
import { InteractiveChatbot } from '@/components/ai/InteractiveChatbot';
import { useToast } from '@/hooks/use-toast';

interface CRMAIInsightsProps {
  customers: any[];
  customerOrders: any[];
  selectedCustomer?: any;
  menuData?: any;
}

const CRMAIInsights: React.FC<CRMAIInsightsProps> = ({ 
  customers, 
  customerOrders, 
  selectedCustomer,
  menuData 
}) => {
  const { toast } = useToast();
  const [aiInsights, setAiInsights] = useState<AIInsight[]>([]);
  const [customerInsights, setCustomerInsights] = useState<AIInsight[]>([]);
  const [segmentationInsights, setSegmentationInsights] = useState<AIInsight[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [lastAiUpdate, setLastAiUpdate] = useState<Date | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState('en');

  const languageOptions = [
    { value: 'en', label: 'English' },
    { value: 'hi', label: 'हिंदी (Hindi)' },
    { value: 'ta', label: 'தமிழ் (Tamil)' },
    { value: 'te', label: 'తెలుగు (Telugu)' },
    { value: 'bn', label: 'বাংলা (Bengali)' },
    { value: 'gu', label: 'ગુજરાતી (Gujarati)' },
    { value: 'mr', label: 'मराठी (Marathi)' },
    { value: 'kn', label: 'ಕನ್ನಡ (Kannada)' },
    { value: 'ml', label: 'മലയാളം (Malayalam)' },
    { value: 'pa', label: 'ਪੰਜਾਬੀ (Punjabi)' }
  ];

  const loadAICRMInsights = async () => {
    if (!customers.length) {
      toast({
        title: "No Customer Data",
        description: "Please add customers first to generate AI insights.",
        variant: "destructive"
      });
      return;
    }

    setAiLoading(true);
    try {
      const insights = await openRouterAI.getCRMAnalyticsInsights(customers, customerOrders);
      setAiInsights(insights);
      setLastAiUpdate(new Date());
      
      toast({
        title: "CRM Insights Generated",
        description: `Generated ${insights.length} AI insights for customer analytics.`,
      });
    } catch (error) {
      console.error('Failed to load CRM insights:', error);
      toast({
        title: "Error",
        description: "Failed to generate CRM insights. Please try again.",
        variant: "destructive"
      });
    } finally {
      setAiLoading(false);
    }
  };

  const loadCustomerInsights = async () => {
    if (!selectedCustomer) {
      toast({
        title: "No Customer Selected",
        description: "Please select a customer to generate personalized insights.",
        variant: "destructive"
      });
      return;
    }

    setCustomerLoading(true);
    try {
      const insights = await openRouterAI.getCustomerRecommendations(selectedCustomer, customerOrders, menuData);
      setCustomerInsights(insights);
      
      toast({
        title: "Customer Insights Generated",
        description: `Generated ${insights.length} personalized insights for ${selectedCustomer.name}.`,
      });
    } catch (error) {
      console.error('Failed to load customer insights:', error);
      toast({
        title: "Error",
        description: "Failed to generate customer insights. Please try again.",
        variant: "destructive"
      });
    } finally {
      setCustomerLoading(false);
    }
  };

  const loadSegmentationInsights = async () => {
    if (!customers.length) {
      toast({
        title: "No Customer Data",
        description: "Please add customers first to generate segmentation insights.",
        variant: "destructive"
      });
      return;
    }

    setAiLoading(true);
    try {
      const insights = await openRouterAI.getCustomerSegmentationInsights(customers);
      setSegmentationInsights(insights);
      
      toast({
        title: "Segmentation Insights Generated",
        description: `Generated ${insights.length} customer segmentation insights.`,
      });
    } catch (error) {
      console.error('Failed to load segmentation insights:', error);
      toast({
        title: "Error",
        description: "Failed to generate segmentation insights. Please try again.",
        variant: "destructive"
      });
    } finally {
      setAiLoading(false);
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'destructive';
      case 'medium': return 'default';
      case 'low': return 'secondary';
      default: return 'default';
    }
  };

  const getPriorityIcon = (priority: string) => {
    switch (priority) {
      case 'high': return <AlertTriangle className="h-4 w-4" />;
      case 'medium': return <Lightbulb className="h-4 w-4" />;
      case 'low': return <Target className="h-4 w-4" />;
      default: return <Lightbulb className="h-4 w-4" />;
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'optimization': return <TrendingUp className="h-4 w-4" />;
      case 'warning': return <AlertTriangle className="h-4 w-4" />;
      case 'suggestion': return <Lightbulb className="h-4 w-4" />;
      default: return <BarChart3 className="h-4 w-4" />;
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              CRM AI Insights
            </CardTitle>
            <div className="flex items-center gap-2">
              <Label htmlFor="language-select">Language:</Label>
              <Select value={selectedLanguage} onValueChange={setSelectedLanguage}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {languageOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="analytics" className="w-full">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="analytics">Analytics</TabsTrigger>
              <TabsTrigger value="customer">Customer</TabsTrigger>
              <TabsTrigger value="segmentation">Segmentation</TabsTrigger>
              <TabsTrigger value="chatbot">AI Chat</TabsTrigger>
            </TabsList>

            <TabsContent value="analytics" className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold">Customer Analytics Insights</h3>
                  <p className="text-sm text-muted-foreground">
                    AI-powered insights for customer behavior and business growth
                  </p>
                </div>
                <Button 
                  onClick={loadAICRMInsights} 
                  disabled={aiLoading}
                  className="flex items-center gap-2"
                >
                  <RefreshCw className={`h-4 w-4 ${aiLoading ? 'animate-spin' : ''}`} />
                  Generate Insights
                </Button>
              </div>

              {lastAiUpdate && (
                <p className="text-sm text-muted-foreground">
                  Last updated: {lastAiUpdate.toLocaleString()}
                </p>
              )}

              <ScrollArea className="h-96">
                <div className="space-y-3">
                  {aiInsights.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <BarChart3 className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>No insights generated yet. Click "Generate Insights" to get AI recommendations.</p>
                    </div>
                  ) : (
                    aiInsights.map((insight) => (
                      <Card key={insight.id} className="border-l-4 border-l-blue-500">
                        <CardContent className="pt-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                {getTypeIcon(insight.type)}
                                <h4 className="font-semibold">{insight.title}</h4>
                                <Badge variant={getPriorityColor(insight.priority)}>
                                  {insight.priority}
                                </Badge>
                              </div>
                              <p className="text-sm text-muted-foreground mb-2">
                                {insight.description}
                              </p>
                              {insight.estimatedSavings > 0 && (
                                <p className="text-sm font-medium text-green-600">
                                  Potential Savings: {formatCurrency(insight.estimatedSavings)}
                                </p>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="customer" className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold">Customer-Specific Insights</h3>
                  <p className="text-sm text-muted-foreground">
                    Personalized recommendations for selected customer
                  </p>
                </div>
                <Button 
                  onClick={loadCustomerInsights} 
                  disabled={customerLoading || !selectedCustomer}
                  className="flex items-center gap-2"
                >
                  <RefreshCw className={`h-4 w-4 ${customerLoading ? 'animate-spin' : ''}`} />
                  Generate Insights
                </Button>
              </div>

              {selectedCustomer ? (
                <div className="bg-blue-50 p-4 rounded-lg">
                  <h4 className="font-semibold text-blue-900">Selected Customer:</h4>
                  <div className="grid grid-cols-2 gap-4 mt-2">
                    <div>
                      <p className="text-blue-800 font-medium">{selectedCustomer.name}</p>
                      <p className="text-blue-700 text-sm">
                        {selectedCustomer.totalOrders} orders • {formatCurrency(selectedCustomer.totalSpent)} total spent
                      </p>
                    </div>
                    <div>
                      <p className="text-blue-700 text-sm">
                        Last visit: {new Date(selectedCustomer.lastVisit).toLocaleDateString('en-IN')}
                      </p>
                      <p className="text-blue-700 text-sm">
                        Customer since: {new Date(selectedCustomer.createdAt).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                  </div>
                  {/* Customer Health Score */}
                  <div className="mt-3 pt-3 border-t border-blue-200">
                    <div className="flex items-center justify-between">
                      <span className="text-blue-800 text-sm font-medium">Health Score:</span>
                      <div className="flex items-center gap-2">
                        <div className="w-20 bg-blue-200 rounded-full h-2">
                          <div 
                            className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                            style={{ 
                              width: `${Math.min(100, Math.max(0, 
                                (selectedCustomer.totalOrders >= 5 ? 30 : 0) +
                                (selectedCustomer.totalSpent >= 1000 ? 30 : 0) +
                                (new Date().getTime() - new Date(selectedCustomer.lastVisit).getTime() <= 7 * 24 * 60 * 60 * 1000 ? 20 : 0) +
                                (selectedCustomer.totalOrders > 0 ? (selectedCustomer.totalSpent / selectedCustomer.totalOrders) >= 200 ? 20 : 0 : 0)
                              ))}%` 
                            }}
                          ></div>
                        </div>
                        <span className="text-blue-800 text-sm font-bold">
                          {Math.min(100, Math.max(0, 
                            (selectedCustomer.totalOrders >= 5 ? 30 : 0) +
                            (selectedCustomer.totalSpent >= 1000 ? 30 : 0) +
                            (new Date().getTime() - new Date(selectedCustomer.lastVisit).getTime() <= 7 * 24 * 60 * 60 * 1000 ? 20 : 0) +
                            (selectedCustomer.totalOrders > 0 ? (selectedCustomer.totalSpent / selectedCustomer.totalOrders) >= 200 ? 20 : 0 : 0)
                          ))}/100
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-yellow-50 p-4 rounded-lg">
                  <p className="text-yellow-800">
                    Please select a customer from the list to generate personalized insights.
                  </p>
                </div>
              )}

              <ScrollArea className="h-96">
                <div className="space-y-3">
                  {customerInsights.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>No customer insights generated yet. Select a customer and click "Generate Insights".</p>
                    </div>
                  ) : (
                    customerInsights.map((insight) => (
                      <Card key={insight.id} className="border-l-4 border-l-green-500">
                        <CardContent className="pt-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                {getTypeIcon(insight.type)}
                                <h4 className="font-semibold">{insight.title}</h4>
                                <Badge variant={getPriorityColor(insight.priority)}>
                                  {insight.priority}
                                </Badge>
                              </div>
                              <p className="text-sm text-muted-foreground mb-2">
                                {insight.description}
                              </p>
                              {insight.estimatedSavings > 0 && (
                                <p className="text-sm font-medium text-green-600">
                                  Potential Value: {formatCurrency(insight.estimatedSavings)}
                                </p>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="segmentation" className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold">Customer Segmentation</h3>
                  <p className="text-sm text-muted-foreground">
                    AI-powered customer segmentation and targeting strategies
                  </p>
                </div>
                <Button 
                  onClick={loadSegmentationInsights} 
                  disabled={aiLoading}
                  className="flex items-center gap-2"
                >
                  <RefreshCw className={`h-4 w-4 ${aiLoading ? 'animate-spin' : ''}`} />
                  Generate Insights
                </Button>
              </div>

              <ScrollArea className="h-96">
                <div className="space-y-3">
                  {segmentationInsights.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <Target className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>No segmentation insights generated yet. Click "Generate Insights" to analyze customer segments.</p>
                    </div>
                  ) : (
                    segmentationInsights.map((insight) => (
                      <Card key={insight.id} className="border-l-4 border-l-purple-500">
                        <CardContent className="pt-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                {getTypeIcon(insight.type)}
                                <h4 className="font-semibold">{insight.title}</h4>
                                <Badge variant={getPriorityColor(insight.priority)}>
                                  {insight.priority}
                                </Badge>
                              </div>
                              <p className="text-sm text-muted-foreground mb-2">
                                {insight.description}
                              </p>
                              {insight.estimatedSavings > 0 && (
                                <p className="text-sm font-medium text-green-600">
                                  Potential Revenue: {formatCurrency(insight.estimatedSavings)}
                                </p>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="chatbot" className="space-y-4">
              <div className="flex items-center gap-2 mb-4">
                <MessageSquare className="h-5 w-5" />
                <h3 className="text-lg font-semibold">AI Customer Assistant</h3>
              </div>
              
              <InteractiveChatbot
                context="crm"
                currentData={{
                  customers,
                  customerOrders,
                  selectedCustomer,
                  menuData,
                  totalCustomers: customers.length,
                  totalOrders: customerOrders.length,
                  totalRevenue: customerOrders.reduce((sum, order) => sum + order.amount, 0),
                  avgOrderValue: customerOrders.length > 0 
                    ? customerOrders.reduce((sum, order) => sum + order.amount, 0) / customerOrders.length 
                    : 0
                }}
                selectedLanguage={selectedLanguage}
                onLanguageChange={setSelectedLanguage}
              />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};

export default CRMAIInsights;
