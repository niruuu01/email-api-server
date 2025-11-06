import { useState, useRef, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  MessageCircle, 
  Send, 
  Bot, 
  User, 
  Loader2,
  Sparkles,
  Lightbulb,
  Target,
  TrendingUp,
  ChefHat,
  BarChart3
} from "lucide-react";
import { openRouterAI } from "@/services/openRouterAI";
import { getAllInventoryItems } from "@/utils/inventoryStorage";

interface ChatMessage {
  id: string;
  type: 'user' | 'ai';
  content: string;
  timestamp: Date;
  suggestions?: string[];
}

interface InteractiveChatbotProps {
  context: 'menu' | 'sales' | 'crm';
  currentData: any;
  onSuggestion?: (suggestion: string) => void;
}

export function InteractiveChatbot({ context, currentData, onSuggestion }: InteractiveChatbotProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputMessage, setInputMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState("english");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Sanitize AI text to enforce plain, professional prose
  const sanitizeMessage = (text: string) => {
    if (!text) return '';
    let out = text;
    // Strip markdown bold/italic and list markers
    out = out.replace(/\*\*([^*]+)\*\*/g, '$1');
    out = out.replace(/\*([^*]+)\*/g, '$1');
    out = out.replace(/^#{1,6}\s*/gm, '');
    out = out.replace(/^\s*[-*•]\s+/gm, '');
    // Remove any stray asterisks or hash characters
    out = out.replace(/[*#]+/g, '');
    // Normalize whitespace and collapse excessive newlines
    out = out.replace(/[ \t]+\n/g, '\n');
    out = out.replace(/\n{3,}/g, '\n\n');
    // If there are no line breaks, format sentences point-to-point on new lines
    if (!/\n/.test(out)) {
      out = out
        // Insert line breaks after end-of-sentence punctuation followed by a space and a capital/number/currency
        .replace(/([.!?;:])\s+(?=[A-Z₹0-9])/g, '$1\n')
        // Also break at commas if the sentence is very long
        .replace(/,\s+(?=[A-Z₹0-9])/g, ',\n');
    }
    return out.trim();
  };

  // Language options
  const languageOptions = [
    { value: "english", label: "English", flag: "🇺🇸" },
    { value: "hindi", label: "Hindi", flag: "🇮🇳" },
    { value: "marathi", label: "Marathi", flag: "🇮🇳" },
    { value: "gujarati", label: "Gujarati", flag: "🇮🇳" },
    { value: "punjabi", label: "Punjabi", flag: "🇮🇳" },
    { value: "bengali", label: "Bengali", flag: "🇮🇳" },
    { value: "tamil", label: "Tamil", flag: "🇮🇳" },
    { value: "telugu", label: "Telugu", flag: "🇮🇳" },
    { value: "kannada", label: "Kannada", flag: "🇮🇳" },
    { value: "malayalam", label: "Malayalam", flag: "🇮🇳" }
  ];

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    if (isOpen && messages.length === 0) {
      // Initialize with welcome message
      const getWelcomeMessage = () => {
        const language = languageOptions.find(lang => lang.value === selectedLanguage)?.label || 'English';
        
        if (selectedLanguage === 'hindi') {
          return context === 'menu' 
            ? "नमस्ते! मैं आपका मेनू प्रबंधन AI सहायक हूं। मैं आपके मेनू को अनुकूलित करने, नए आइटम सुझाने, प्रदर्शन का विश्लेषण करने और आपके वर्तमान मेनू डेटा के बारे में सवालों का जवाब देने में मदद कर सकता हूं। आप क्या जानना चाहते हैं?"
            : context === 'crm'
            ? "नमस्ते! मैं आपका ग्राहक संबंध प्रबंधन AI सहायक हूं। मैं आपके ग्राहकों का विश्लेषण करने, ग्राहक प्रतिधारण रणनीतियां सुझाने, व्यक्तिगत ऑफर बनाने और ग्राहक संतुष्टि बढ़ाने में मदद कर सकता हूं। मैं आपके ग्राहकों के बारे में जानकारी और सुझाव दूंगा। आप क्या जानना चाहते हैं?"
            : "नमस्ते! मैं आपका सेल्स एनालिटिक्स AI सहायक हूं। मैं आपके सेल्स ट्रेंड को समझने, सुधार सुझाने, प्रदर्शन मेट्रिक्स का विश्लेषण करने और आपके सेल्स डेटा के बारे में सवालों का जवाब देने में मदद कर सकता हूं। आप क्या एक्सप्लोर करना चाहते हैं?"
        } else if (selectedLanguage === 'marathi') {
          return context === 'menu' 
            ? "नमस्कार! मी तुमचा मेनू व्यवस्थापन AI सहायक आहे. मी तुमच्या मेनूचे अनुकूलन करण्यात, नवीन आयटम सुचवण्यात, कामगिरीचे विश्लेषण करण्यात आणि तुमच्या वर्तमान मेनू डेटाबद्दल प्रश्नांची उत्तरे देण्यात मदत करू शकतो. तुम्हाला काय जाणून घ्यायचे आहे?"
            : context === 'crm'
            ? "नमस्कार! मी तुमचा ग्राहक संबंध व्यवस्थापन AI सहायक आहे. मी तुमच्या ग्राहकांचे विश्लेषण करण्यात, ग्राहक प्रतिधारण रणनीती सुचवण्यात, वैयक्तिक ऑफर तयार करण्यात आणि ग्राहक संतुष्टता वाढवण्यात मदत करू शकतो. मी तुमच्या ग्राहकांबद्दल माहिती आणि सुझाव देईन. तुम्हाला काय जाणून घ्यायचे आहे?"
            : "नमस्कार! मी तुमचा सेल्स एनालिटिक्स AI सहायक आहे. मी तुमच्या सेल्स ट्रेंड समजण्यात, सुधारणा सुचवण्यात, कामगिरी मेट्रिक्सचे विश्लेषण करण्यात आणि तुमच्या सेल्स डेटाबद्दल प्रश्नांची उत्तरे देण्यात मदत करू शकतो. तुम्हाला काय एक्सप्लोर करायचे आहे?";
        } else {
          return context === 'menu' 
            ? "Hi! I'm your Menu Management AI assistant. I can help you optimize your menu, suggest new items, analyze performance, and answer questions about your current menu data. What would you like to know?"
            : context === 'crm'
            ? "Hi! I'm your Customer Relationship Management AI assistant. I can help you analyze customer behavior, suggest retention strategies, create personalized offers, and improve customer satisfaction. I'll provide insights and recommendations about your customers to help you manage them better. What would you like to explore?"
            : "Hi! I'm your Sales Analytics AI assistant. I can help you understand your sales trends, suggest improvements, analyze performance metrics, and answer questions about your sales data. What would you like to explore?";
        }
      };

      const welcomeMessage: ChatMessage = {
        id: Date.now().toString(),
        type: 'ai',
        content: getWelcomeMessage(),
        timestamp: new Date(),
        suggestions: context === 'menu' 
          ? [
              "Suggest new menu items for today",
              "Analyze my current menu prices",
              "What categories need more items?",
              "How can I optimize my pricing strategy?"
            ]
          : context === 'crm'
          ? [
              "Who are my VIP customers?",
              "How can I increase customer retention?",
              "Which customers are at risk of churning?",
              "Suggest personalized offers for customers"
            ]
          : [
              "Analyze today's sales performance",
              "What are my top-selling items?",
              "Suggest ways to increase revenue",
              "Compare with yesterday's performance"
            ]
      };
      setMessages([welcomeMessage]);
    }
  }, [isOpen, context, selectedLanguage]);

  const handleSendMessage = async () => {
    if (!inputMessage.trim() || isLoading) return;

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      type: 'user',
      content: inputMessage,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputMessage("");
    setIsLoading(true);

    try {
      // Get inventory data for context
      const inventoryItems = getAllInventoryItems();
      
      // Get menu data
      const menuData = localStorage.getItem('wokKaTadkaMenuData');
      const parsedMenuData = menuData ? JSON.parse(menuData) : {};

      // Create context-specific prompt
      let contextPrompt = "";
      if (context === 'menu') {
        const menuItemsWithPrices = currentData.menuItems || [];
        const menuDetails = menuItemsWithPrices.map((item: any) => {
          let priceInfo = '';
          if (item.halfPrice && item.fullPrice) {
            priceInfo = `Half: ₹${item.halfPrice} / Full: ₹${item.fullPrice}`;
          } else if (item.price) {
            priceInfo = `₹${item.price}`;
          }
          return `${item.name} (${priceInfo})`;
        }).join(', ');
        
        contextPrompt = `You are a Menu Management AI assistant. Current menu data: ${JSON.stringify({
          categories: currentData.categories || [],
          totalItems: currentData.totalItems || 0,
          menuItems: menuItemsWithPrices,
          menuDetails: menuDetails,
          currentData: currentData
        })}. Inventory items: ${JSON.stringify(inventoryItems.slice(0, 5))}. `;
      } else if (context === 'crm') {
        const selectedCustomer = currentData.selectedCustomer;
        const customerInfo = selectedCustomer ? {
          name: selectedCustomer.name,
          totalOrders: selectedCustomer.totalOrders,
          totalSpent: selectedCustomer.totalSpent,
          lastVisit: selectedCustomer.lastVisit,
          isRegular: selectedCustomer.isRegular
        } : null;
        
        contextPrompt = `You are a Customer Relationship Management AI assistant helping a restaurant owner manage their customers. 

IMPORTANT: You are talking TO the restaurant owner, not TO the customer. When discussing a selected customer, refer to them in third person (e.g., "Anshdeep has visited 1 time" not "You have visited 1 time").

Current CRM data: ${JSON.stringify({
          totalCustomers: currentData.totalCustomers || 0,
          totalOrders: currentData.totalOrders || 0,
          totalRevenue: currentData.totalRevenue || 0,
          avgOrderValue: currentData.avgOrderValue || 0,
          selectedCustomer: customerInfo,
          customers: currentData.customers || [],
          customerOrders: currentData.customerOrders || []
        })}. 

Provide insights and recommendations FOR the restaurant owner ABOUT their customers. `;
      } else {
        contextPrompt = `You are a Sales Analytics AI assistant. Current sales data: ${JSON.stringify(currentData)}. `;
      }

      // Get language instruction
      const languageInstruction = selectedLanguage === "english" 
        ? "Respond in English." 
        : `Respond in ${languageOptions.find(lang => lang.value === selectedLanguage)?.label || 'English'}.`;

      const fullPrompt = `${contextPrompt}User question: "${inputMessage}". ${languageInstruction} Provide a helpful, conversational response with specific suggestions. If the user asks for suggestions, provide actionable recommendations.`;

      const response = await openRouterAI.getChatbotResponse(
        fullPrompt,
        inventoryItems,
        parsedMenuData,
        context === 'sales' ? currentData : undefined
      );

      const aiMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        type: 'ai',
        content: response,
        timestamp: new Date(),
        suggestions: generateSuggestions(inputMessage, response)
      };

      setMessages(prev => [...prev, aiMessage]);
    } catch (error) {
      console.error('Chatbot error:', error);
      const errorMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        type: 'ai',
        content: "I apologize, but I'm having trouble processing your request right now. Please try again or rephrase your question.",
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const generateSuggestions = (userInput: string, aiResponse: string): string[] => {
    const suggestions: string[] = [];
    
    if (context === 'menu') {
      if (userInput.toLowerCase().includes('suggest') || userInput.toLowerCase().includes('new')) {
        suggestions.push("What ingredients do I need for this?", "How should I price this item?", "Which category should this go in?");
      } else if (userInput.toLowerCase().includes('price') || userInput.toLowerCase().includes('pricing')) {
        suggestions.push("Compare my prices with competitors", "Suggest price adjustments", "What's my profit margin?");
      } else if (userInput.toLowerCase().includes('performance') || userInput.toLowerCase().includes('analyze')) {
        suggestions.push("What can I improve?", "Which items should I remove?", "How can I increase sales?");
      } else {
        suggestions.push("Suggest popular items to add", "Analyze my menu prices", "What's missing from my menu?");
      }
    } else if (context === 'crm') {
      if (userInput.toLowerCase().includes('customer') || userInput.toLowerCase().includes('retention')) {
        suggestions.push("Who are my VIP customers?", "How can I reduce churn?", "What retention strategies work?");
      } else if (userInput.toLowerCase().includes('segment') || userInput.toLowerCase().includes('group')) {
        suggestions.push("How should I segment customers?", "What targeting strategies?", "Which segments are most valuable?");
      } else if (userInput.toLowerCase().includes('offer') || userInput.toLowerCase().includes('promotion')) {
        suggestions.push("What personalized offers?", "How to increase order frequency?", "Best discount strategies?");
      } else {
        suggestions.push("Analyze customer lifetime value", "Identify at-risk customers", "Suggest loyalty programs");
      }
    } else {
      if (userInput.toLowerCase().includes('sales') || userInput.toLowerCase().includes('performance')) {
        suggestions.push("Compare with yesterday", "What's driving sales?", "How can I improve?");
      } else if (userInput.toLowerCase().includes('trend') || userInput.toLowerCase().includes('analyze')) {
        suggestions.push("Predict tomorrow's sales", "What factors affect sales?", "Suggest promotions");
      } else {
        suggestions.push("Analyze today's performance", "Compare with last week", "What's my best time?");
      }
    }
    
    return suggestions.slice(0, 3);
  };

  const handleSuggestionClick = (suggestion: string) => {
    setInputMessage(suggestion);
    if (onSuggestion) {
      onSuggestion(suggestion);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const getContextIcon = () => {
    return context === 'menu' ? <ChefHat className="h-4 w-4" /> : <BarChart3 className="h-4 w-4" />;
  };

  const getContextColor = () => {
    return context === 'menu' ? 'bg-purple-500' : 'bg-blue-500';
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <MessageCircle className="h-5 w-5" />
            Interactive AI Assistant
            <Badge variant="secondary" className="ml-auto">
              {context === 'menu' ? 'Menu Expert' : 'Sales Expert'}
            </Badge>
          </CardTitle>
          
          {/* Language Selector */}
          <div className="mt-3">
            <Label className="text-sm font-medium text-gray-700">Response Language:</Label>
            <Select value={selectedLanguage} onValueChange={setSelectedLanguage}>
              <SelectTrigger className="w-full mt-1">
                <SelectValue placeholder="Select language" />
              </SelectTrigger>
              <SelectContent>
                {languageOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    <span className="flex items-center gap-2">
                      <span>{option.flag}</span>
                      <span>{option.label}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {/* Chat Messages */}
            <div className="h-64 border rounded-lg p-4 bg-gray-50">
              <ScrollArea className="h-full">
                <div className="space-y-3">
                  {messages.map((message) => (
                    <div key={message.id} className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`flex items-start gap-2 max-w-[80%] ${message.type === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                          message.type === 'user' ? 'bg-blue-500' : getContextColor()
                        }`}>
                          {message.type === 'user' ? (
                            <User className="h-4 w-4 text-white" />
                          ) : (
                            <Bot className="h-4 w-4 text-white" />
                          )}
                        </div>
                        <div className={`rounded-lg p-3 ${
                          message.type === 'user' 
                            ? 'bg-blue-500 text-white' 
                            : 'bg-white border shadow-sm'
                        }`}>
                          <p className="text-sm whitespace-pre-line break-words">{message.type === 'ai' ? sanitizeMessage(message.content) : message.content}</p>
                          <div className="flex items-center justify-between mt-1">
                            <p className={`text-xs ${
                              message.type === 'user' ? 'text-blue-100' : 'text-gray-500'
                            }`}>
                              {message.timestamp.toLocaleTimeString()}
                            </p>
                            {message.type === 'ai' && selectedLanguage !== 'english' && (
                              <Badge variant="outline" className="text-xs">
                                {languageOptions.find(lang => lang.value === selectedLanguage)?.flag} {languageOptions.find(lang => lang.value === selectedLanguage)?.label}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  {isLoading && (
                    <div className="flex justify-start">
                      <div className="flex items-start gap-2">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${getContextColor()}`}>
                          <Bot className="h-4 w-4 text-white" />
                        </div>
                        <div className="bg-white border shadow-sm rounded-lg p-3">
                          <div className="flex items-center gap-2">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span className="text-sm text-gray-600">AI is thinking...</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              </ScrollArea>
            </div>

            {/* Suggestions */}
            {messages.length > 0 && messages[messages.length - 1].suggestions && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-gray-700">Quick suggestions:</p>
                <div className="flex flex-wrap gap-2">
                  {messages[messages.length - 1].suggestions?.map((suggestion, index) => (
                    <Button
                      key={index}
                      variant="outline"
                      size="sm"
                      onClick={() => handleSuggestionClick(suggestion)}
                      className="text-xs"
                    >
                      <Lightbulb className="h-3 w-3 mr-1" />
                      {suggestion}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {/* Input Area */}
            <div className="flex gap-2">
              <Input
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder={`Ask me anything about ${context === 'menu' ? 'menu management' : 'sales analytics'}...`}
                disabled={isLoading}
                className="flex-1"
              />
              <Button
                onClick={handleSendMessage}
                disabled={!inputMessage.trim() || isLoading}
                size="sm"
                className={getContextColor()}
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleSuggestionClick(context === 'menu' ? 'Analyze my current menu' : 'Analyze today\'s sales')}
                className="text-xs flex-1 min-w-[140px] sm:flex-none"
              >
                <Target className="h-3 w-3 mr-1" />
                Quick Analysis
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleSuggestionClick(context === 'menu' ? 'Suggest improvements' : 'Suggest revenue improvements')}
                className="text-xs flex-1 min-w-[140px] sm:flex-none"
              >
                <TrendingUp className="h-3 w-3 mr-1" />
                Get Suggestions
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setMessages([])}
                className="text-xs sm:flex-none"
              >
                <Sparkles className="h-3 w-3 mr-1" />
                New Chat
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
