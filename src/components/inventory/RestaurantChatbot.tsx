import { useState, useRef, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  MessageCircle, 
  Send, 
  Bot, 
  User, 
  Loader2,
  Sparkles,
  ChefHat,
  TrendingUp,
  Target
} from "lucide-react";
import { openRouterAI } from "@/services/openRouterAI";
import { InventoryItem } from "@/utils/inventoryStorage";

interface ChatMessage {
  id: string;
  type: 'user' | 'ai';
  content: string;
  timestamp: Date;
  isTyping?: boolean;
}

interface RestaurantChatbotProps {
  inventoryItems: InventoryItem[];
  menuData?: any;
  salesData?: any;
  className?: string;
}

export const RestaurantChatbot = ({ inventoryItems, menuData, salesData, className }: RestaurantChatbotProps) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      type: 'ai',
      content: "Hi! I'm your AI restaurant consultant. I can help you with:\n\n• Sales analytics and trends\n• Menu recommendations\n• Pricing strategies\n• Inventory management\n• Cross-platform insights\n• Business optimization\n• Offer suggestions\n• Any restaurant questions\n\nWhat would you like to know?",
      timestamp: new Date()
    }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState("english");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Focus input on component mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSendMessage = async () => {
    if (!inputValue.trim() || isLoading) return;

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      type: 'user',
      content: inputValue.trim(),
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    // Add typing indicator
    const typingMessage: ChatMessage = {
      id: 'typing',
      type: 'ai',
      content: '',
      timestamp: new Date(),
      isTyping: true
    };
    setMessages(prev => [...prev, typingMessage]);

    try {
      // Get language instruction
      const languageInstruction = selectedLanguage === "english" 
        ? "Respond in English." 
        : `Respond in ${languageOptions.find(lang => lang.value === selectedLanguage)?.label || 'English'}.`;

      const response = await openRouterAI.getChatbotResponse(
        `${inputValue.trim()}. ${languageInstruction}`,
        inventoryItems,
        menuData,
        salesData
      );

      // Remove typing indicator and add AI response
      setMessages(prev => {
        const withoutTyping = prev.filter(msg => msg.id !== 'typing');
        const aiMessage: ChatMessage = {
          id: Date.now().toString(),
          type: 'ai',
          content: response,
          timestamp: new Date()
        };
        return [...withoutTyping, aiMessage];
      });
    } catch (error) {
      console.error('Chatbot error:', error);
      setMessages(prev => {
        const withoutTyping = prev.filter(msg => msg.id !== 'typing');
        const errorMessage: ChatMessage = {
          id: Date.now().toString(),
          type: 'ai',
          content: "I apologize, but I'm having trouble processing your request right now. Please try again or rephrase your question.",
          timestamp: new Date()
        };
        return [...withoutTyping, errorMessage];
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const getQuickSuggestions = () => [
    "What dishes should I promote today?",
    "Suggest some profitable offers",
    "How can I reduce food waste?",
    "What's the best pricing strategy?"
  ];

  const handleQuickSuggestion = (suggestion: string) => {
    setInputValue(suggestion);
    inputRef.current?.focus();
  };

  const formatMessage = (content: string) => {
    // Remove markdown formatting and make it simple
    let cleanContent = content
      .replace(/###\s*/g, '') // Remove ### headers
      .replace(/##\s*/g, '') // Remove ## headers
      .replace(/#\s*/g, '') // Remove # headers
      .replace(/\*\*(.*?)\*\*/g, '$1') // Remove **bold**
      .replace(/\*(.*?)\*/g, '$1') // Remove *italic*
      .replace(/•\s*/g, '• ') // Clean bullet points
      .replace(/-\s*/g, '• '); // Convert dashes to bullets

    return cleanContent.split('\n').map((line, index) => {
      if (line.trim() === '') return <br key={index} />;
      
      return (
        <div key={index} className={line.startsWith('•') ? 'ml-4' : ''}>
          {line}
        </div>
      );
    });
  };

  return (
    <Card className={`h-full flex flex-col ${className}`}>
      <div className="h-full flex flex-col">
        <CardHeader className="pb-3 flex-shrink-0">
          <CardTitle className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-purple-600" />
            Restaurant Helper
          </CardTitle>
          <p className="text-sm text-gray-600">
            Ask me anything about your restaurant
          </p>
          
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
        
        <div className="flex-1 overflow-y-auto p-0">
          {/* Messages Area */}
          <div className="px-4 py-4">
            <div className="space-y-3">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {message.type === 'ai' && (
                    <div className="flex-shrink-0">
                      <div className="w-7 h-7 bg-purple-100 rounded-full flex items-center justify-center">
                        {message.isTyping ? (
                          <Loader2 className="h-3 w-3 animate-spin text-purple-600" />
                        ) : (
                          <Bot className="h-3 w-3 text-purple-600" />
                        )}
                      </div>
                    </div>
                  )}
                  
                  <div className={`max-w-[85%] ${message.type === 'user' ? 'order-first' : ''}`}>
                    <div
                      className={`px-3 py-2 rounded-lg text-sm leading-relaxed ${
                        message.type === 'user'
                          ? 'bg-purple-600 text-white'
                          : 'bg-gray-100 text-gray-800'
                      }`}
                    >
                      {message.isTyping ? (
                        <div className="flex items-center gap-2">
                          <div className="flex gap-1">
                            <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"></div>
                            <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{animationDelay: '0.1s'}}></div>
                            <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></div>
                          </div>
                          <span className="text-xs text-gray-500">Thinking...</span>
                        </div>
                      ) : (
                        <div className="whitespace-pre-wrap text-sm">
                          {formatMessage(message.content)}
                        </div>
                      )}
                    </div>
                    <div className={`text-xs text-gray-500 mt-1 ${message.type === 'user' ? 'text-right' : 'text-left'}`}>
                      {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>

                  {message.type === 'user' && (
                    <div className="flex-shrink-0">
                      <div className="w-7 h-7 bg-blue-100 rounded-full flex items-center justify-center">
                        <User className="h-3 w-3 text-blue-600" />
                      </div>
                    </div>
                  )}
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Quick Suggestions */}
          {messages.length === 1 && (
            <div className="px-4 pb-3">
              <div className="text-xs text-gray-500 mb-2">Quick suggestions:</div>
              <div className="flex flex-wrap gap-2">
                {getQuickSuggestions().map((suggestion, index) => (
                  <Button
                    key={index}
                    variant="outline"
                    size="sm"
                    className="text-xs h-7"
                    onClick={() => handleQuickSuggestion(suggestion)}
                  >
                    {suggestion}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {/* Input Area */}
          <div className="p-4 border-t flex-shrink-0">
            <div className="flex gap-2">
            <Input
              ref={inputRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Ask me anything about your restaurant..."
              disabled={isLoading}
              className="flex-1"
            />
            <Button
              onClick={handleSendMessage}
              disabled={!inputValue.trim() || isLoading}
              size="sm"
              className="px-3"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
          <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
            <div className="flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              <span>Powered by AI</span>
            </div>
            <div className="flex items-center gap-1">
              <TrendingUp className="h-3 w-3" />
              <span>Smart Insights</span>
            </div>
          </div>
          </div>
        </div>
      </div>
    </Card>
  );
};
