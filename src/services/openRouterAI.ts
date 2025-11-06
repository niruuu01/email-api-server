import { InventoryItem, InventoryStats } from '@/utils/inventoryStorage';

// OpenRouter AI Configuration (env-based; secure and configurable)
const OPENROUTER_API_KEY = import.meta.env.VITE_OPENROUTER_API_KEY || '';
const OPENROUTER_API_URL = import.meta.env.VITE_OPENROUTER_API_URL || 'https://api.openrouter.ai/v1/chat/completions';
const OPENROUTER_API_FALLBACK_URL = import.meta.env.VITE_OPENROUTER_API_FALLBACK_URL || 'https://openrouter.ai/api/v1/chat/completions';
const MODEL = import.meta.env.VITE_OPENROUTER_MODEL || 'openai/gpt-oss-20b:free';

// AI provider configuration (switch between OpenRouter and local Ollama)
const AI_PROVIDER = import.meta.env.VITE_AI_PROVIDER || 'openrouter';
const OLLAMA_URL = import.meta.env.VITE_OLLAMA_URL || 'http://localhost:11434/api/chat';
const OLLAMA_MODEL = import.meta.env.VITE_OLLAMA_MODEL || 'llama3.2';

export interface AIInsight {
  id: string;
  type: 'warning' | 'suggestion' | 'optimization' | 'forecast';
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  actionable: boolean;
  relatedItems?: string[];
  estimatedSavings?: number;
  timestamp: string;
}

export interface AIRecommendation {
  category: 'waste_reduction' | 'stock_optimization' | 'menu_planning' | 'cost_saving';
  recommendations: AIInsight[];
  summary: string;
  totalPotentialSavings: number;
}

class OpenRouterAIService {
  private async callOpenRouterAPI(prompt: string): Promise<string> {
    const payload = {
      model: MODEL,
      messages: [
        {
          role: 'system',
          content:
            'You are an AI assistant specialized in restaurant management and optimization. Provide practical, actionable insights for Indian restaurants in clear, professional prose. Avoid Markdown, bullet points, numbered lists, and tables. Emojis are allowed sparingly to emphasize points; do not use asterisks "*" or header "#" characters. Write short paragraphs with complete sentences. Use ₹ for prices. Keep outputs concise and actionable.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.7,
      max_tokens: 300,
      top_p: 0.95,
    };

    // Provider switch: if Ollama is selected, call local server
    if (AI_PROVIDER === 'ollama') {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        const response = await fetch(OLLAMA_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: OLLAMA_MODEL,
            messages: [
              { role: 'system', content: payload.messages[0].content },
              { role: 'user', content: prompt }
            ],
            stream: false
          }),
          signal: controller.signal,
        });
        clearTimeout(timeout);

        const data = await response.json();
        const text = data?.message?.content || '';
        if (!text) {
          return this.sanitizeProfessional(this.generateIntelligentFallback(prompt));
        }
        return this.sanitizeProfessional(text);
      } catch (error) {
        console.warn('Ollama request failed; using intelligent fallback.', error);
        return this.sanitizeProfessional(this.generateIntelligentFallback(prompt));
      }
    }

    // Early guards for OpenRouter only: missing key or offline → intelligent fallback
    if (!OPENROUTER_API_KEY) {
      console.warn('OpenRouter API key missing; using intelligent fallback.');
      return this.sanitizeProfessional(this.generateIntelligentFallback(prompt));
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      console.warn('Network offline; using intelligent fallback.');
      return this.sanitizeProfessional(this.generateIntelligentFallback(prompt));
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://zaika.com',
      'X-Title': 'Zaika Restaurant Management',
    };

    const endpoints = [OPENROUTER_API_URL, OPENROUTER_API_FALLBACK_URL];

    for (const url of endpoints) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        const response = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (!response.ok) {
          console.warn(`OpenRouter API error (${url}): ${response.status} ${response.statusText}`);
          // Try next endpoint on non-OK status
          continue;
        }

        const data = await response.json();
        if (!data?.choices?.[0]?.message?.content) {
          console.warn(`OpenRouter returned unexpected payload from ${url}; trying next endpoint.`);
          continue;
        }

        return this.sanitizeProfessional(data.choices[0].message.content);
      } catch (error: any) {
        const msg = String(error?.message || '');
        const isDnsOrNetwork =
          msg.includes('Failed to fetch') ||
          msg.includes('NAME_NOT_RESOLVED') ||
          msg.includes('ENOTFOUND') ||
          msg.includes('NetworkError');

        console.warn(
          `OpenRouter request failed at ${url}${isDnsOrNetwork ? ' (network/DNS)' : ''}:`,
          error,
        );
        // Try next endpoint
        continue;
      }
    }

    console.warn('All OpenRouter endpoints failed, using intelligent fallback.');
    return this.sanitizeProfessional(this.generateIntelligentFallback(prompt));
  }

  private generateIntelligentFallback(prompt: string): string {
    const p = prompt.toLowerCase();
    if (p.includes('low stock') || p.includes('critical')) {
      return `Critical stock alerts.
Items below minimum threshold need restocking.
Consider supplier lead times.
Prioritize high-demand SKUs.

Recommendations:
Set automated reorder points.
Maintain safety stock for popular items.
Review supplier schedules.`;
    }

    if (p.includes('waste') || p.includes('expiring')) {
      return `Waste reduction.
Create daily specials using items near expiry.
Enforce FIFO rotation.
Offer discounted combos with expiring ingredients.
Train staff on proper storage practices.
Prefer smaller, frequent orders for perishables.`;
    }

    return `Inventory optimization: monitor consumption patterns to predict demand; adjust stock levels for seasonality; use just-in-time ordering for perishables; run regular audits; plan the menu using data-driven insights.`;
  }

  private sanitizeProfessional(text: string): string {
    if (!text) return '';
    let out = text;

    // Strip common Markdown styles and list markers
    out = out.replace(/\*\*([^*]+)\*\*/g, '$1');
    out = out.replace(/\*([^*]+)\*/g, '$1');
    out = out.replace(/^#{1,6}\s*/gm, '');
    out = out.replace(/^\s*[-*•]\s+/gm, '');
    // Remove any stray asterisks or hash characters
    out = out.replace(/[*#]+/g, '');
    // Strip simple tables
    out = out.replace(/^\s*\|.*\|\s*$/gm, '');
    // Normalize whitespace
    out = out.replace(/[ \t]+\n/g, '\n');
    out = out.replace(/\n{3,}/g, '\n\n');
    return out.trim();
  }

  // NEW FEATURE 1: Smart Menu Recommendations
  async getSmartMenuRecommendations(inventoryItems: InventoryItem[], menuData: any): Promise<AIInsight[]> {
    const insights: AIInsight[] = [];
    
    // Find expiring items (within 3 days)
    const expiringItems = inventoryItems.filter(item => {
      if (!item.expiryDate) return false;
      const daysUntilExpiry = Math.ceil((new Date(item.expiryDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
      return daysUntilExpiry <= 3 && daysUntilExpiry > 0;
    });

    expiringItems.forEach((item, index) => {
      const daysLeft = Math.ceil((new Date(item.expiryDate!).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
      const relatedDishes = this.findDishesUsingIngredient(item.name, menuData);
      
      if (relatedDishes.length > 0) {
        const potentialWaste = item.currentStock * item.costPerUnit;
        
        insights.push({
          id: `chef-special-${index}`,
          type: 'suggestion',
          title: `🔥 Chef's Special: ${relatedDishes[0].name}`,
          description: `Create special today using ${item.name} (expires in ${daysLeft} days). Offer 15% discount to move ${item.currentStock} ${item.unit} quickly. This can save ₹${Math.round(potentialWaste * 0.8)} in waste reduction.`,
          priority: 'high',
          actionable: true,
          relatedItems: [item.id],
          estimatedSavings: potentialWaste * 0.8,
          timestamp: new Date().toISOString()
        });
      }
    });

      // Add AI-powered menu suggestions
    if (expiringItems.length === 0) {
      const prompt = `Suggest 3 Indian dishes to promote today. Time is ${new Date().getHours()}:00 on ${new Date().toLocaleDateString('en-US', {weekday: 'long'})}. Use clear, professional language. No symbols like # or **. Just plain text.`;
      
      try {
        const aiResponse = await this.callOpenRouterAPI(prompt);
        insights.push({
          id: 'ai-menu-suggestion',
          type: 'forecast',
          title: 'AI Menu Recommendations',
          description: aiResponse,
          priority: 'medium',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      } catch (error) {
        // Fallback suggestion
        insights.push({
          id: 'fallback-menu-suggestion',
          type: 'forecast',
          title: 'Today\'s Recommended Dishes',
          description: 'Based on current time and inventory, recommend promoting popular lunch items like Biryani, Dal Rice, and Roti with curry. These are high-demand items during current hours.',
          priority: 'medium',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      }
    }

    return insights;
  }

  // NEW FEATURE 2: Dynamic Pricing Suggestions
  async getDynamicPricingSuggestions(inventoryItems: InventoryItem[], menuData: any): Promise<AIInsight[]> {
    const insights: AIInsight[] = [];
    
    // Low stock items - suggest price increase
    const lowStockItems = inventoryItems.filter(item => 
      item.currentStock <= item.minStockLevel * 0.5
    );
    
    lowStockItems.forEach((item, index) => {
      const relatedDishes = this.findDishesUsingIngredient(item.name, menuData);
      
      relatedDishes.forEach((dish, dishIndex) => {
        const newPrice = Math.round(dish.price * 1.1);
        const profitIncrease = dish.price * 0.1;
        
        insights.push({
          id: `price-increase-${index}-${dishIndex}`,
          type: 'optimization',
          title: `💰 Increase ${dish.name} Price by 10%`,
          description: `${item.name} is running low (${item.currentStock} ${item.unit} left). Temporarily increase ${dish.name} price from ₹${dish.price} to ₹${newPrice} to maximize profit while stock lasts. This can increase profit by ₹${profitIncrease} per order.`,
          priority: 'medium',
          actionable: true,
          relatedItems: [item.id],
          estimatedSavings: profitIncrease,
          timestamp: new Date().toISOString()
        });
      });
    });

    // Overstocked items - suggest promotions
    const overstockedItems = inventoryItems.filter(item => 
      item.currentStock >= item.maxStockLevel * 0.9
    );
    
    overstockedItems.forEach((item, index) => {
      const relatedDishes = this.findDishesUsingIngredient(item.name, menuData);
      
      relatedDishes.forEach((dish, dishIndex) => {
        const discountedPrice = Math.round(dish.price * 0.8);
        const potentialSavings = item.currentStock * item.costPerUnit * 0.15;
        
        insights.push({
          id: `promotion-${index}-${dishIndex}`,
          type: 'suggestion',
          title: `🎯 Promote ${dish.name} with 20% Discount`,
          description: `${item.name} is overstocked (${item.currentStock} ${item.unit}). Offer ${dish.name} at ₹${discountedPrice} (was ₹${dish.price}) to move excess inventory quickly. This can save ₹${Math.round(potentialSavings)} in waste reduction.`,
          priority: 'medium',
          actionable: true,
          relatedItems: [item.id],
          estimatedSavings: potentialSavings,
          timestamp: new Date().toISOString()
        });
      });
    });

    return insights;
  }

  // NEW FEATURE 3: Daily Business Insights
  async getDailyBusinessInsights(inventoryItems: InventoryItem[], salesData?: any): Promise<AIInsight[]> {
    const insights: AIInsight[] = [];
    const currentHour = new Date().getHours();
    const currentDay = new Date().getDay();
    const currentDate = new Date().toLocaleDateString('en-US', { weekday: 'long' });
    
    // Time-based recommendations
    if (currentHour >= 11 && currentHour <= 15) {
      insights.push({
        id: 'lunch-prep',
        type: 'forecast',
        title: '🍽️ Lunch Rush Preparation',
        description: `Lunch hours (12-3 PM) approaching. Ensure rice, dal, and roti ingredients are well-stocked. Consider preparing popular lunch items in advance. Current time: ${currentHour}:00.`,
        priority: 'high',
        actionable: true,
        timestamp: new Date().toISOString()
      });
    }
    
    if (currentHour >= 18 && currentHour <= 22) {
      insights.push({
        id: 'dinner-prep',
        type: 'forecast',
        title: '🌙 Dinner Peak Hours',
        description: `Dinner rush (7-10 PM) starting. Premium items like mutton curry, special biryani will be in high demand. Check meat and premium ingredient stocks. Current time: ${currentHour}:00.`,
        priority: 'high',
        actionable: true,
        timestamp: new Date().toISOString()
      });
    }
    
    // Weekend vs weekday insights
    if (currentDay === 0 || currentDay === 6) {
      insights.push({
        id: 'weekend-strategy',
        type: 'optimization',
        title: '📅 Weekend Strategy',
        description: `${currentDate} dining shows higher family orders and premium dish preferences. Ensure adequate stock for family portions and premium items. Consider promoting combo meals.`,
        priority: 'medium',
        actionable: true,
        timestamp: new Date().toISOString()
      });
    } else {
      insights.push({
        id: 'weekday-strategy',
        type: 'optimization',
        title: '📊 Weekday Strategy',
        description: `${currentDate} customers prefer quick, convenient meals. Focus on popular combo items and quick-serve dishes. Lunch specials and quick bites are in high demand.`,
        priority: 'medium',
        actionable: true,
        timestamp: new Date().toISOString()
      });
    }

    // AI-powered business insights
    try {
      const prompt = `Give 2-3 business tips for an Indian restaurant on ${currentDate} at ${currentHour}:00. Use clear, professional language. No symbols like # or **. Just plain text.`;
      
      const aiResponse = await this.callOpenRouterAPI(prompt);
      insights.push({
        id: 'ai-business-insight',
        type: 'forecast',
        title: 'AI Business Insight',
        description: aiResponse,
        priority: 'medium',
        actionable: true,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      // Fallback insight
      insights.push({
        id: 'fallback-business-insight',
        type: 'optimization',
        title: 'Operational Tip',
        description: 'Watch how many customers come in and get ready for busy times. Make popular dishes before rush hour so customers don\'t wait too long.',
        priority: 'low',
        actionable: true,
        timestamp: new Date().toISOString()
      });
    }
    
    return insights;
  }

  // Helper method to find dishes using specific ingredients
  private findDishesUsingIngredient(ingredientName: string, menuData: any): any[] {
    const dishes: any[] = [];
    Object.values(menuData).forEach((categoryItems: any) => {
      if (Array.isArray(categoryItems)) {
        categoryItems.forEach((dish: any) => {
          if (dish.name.toLowerCase().includes(ingredientName.toLowerCase()) || 
              dish.category.toLowerCase().includes(ingredientName.toLowerCase()) ||
              this.isIngredientInDish(ingredientName, dish)) {
            dishes.push(dish);
          }
        });
      }
    });
    return dishes;
  }

  // Helper method to check if ingredient is commonly used in dish
  private isIngredientInDish(ingredientName: string, dish: any): boolean {
    const commonPairings: { [key: string]: string[] } = {
      'chicken': ['biryani', 'curry', 'tikka', 'butter chicken', 'kadai'],
      'rice': ['biryani', 'pulao', 'fried rice', 'jeera rice'],
      'paneer': ['butter masala', 'tikka', 'kadai', 'palak'],
      'mutton': ['curry', 'biryani', 'keema', 'rogan josh'],
      'dal': ['dal', 'dal rice', 'dal makhani', 'dal tadka'],
      'flour': ['roti', 'naan', 'paratha', 'kulcha']
    };

    const ingredient = ingredientName.toLowerCase();
    const dishName = dish.name.toLowerCase();
    
    if (commonPairings[ingredient]) {
      return commonPairings[ingredient].some(keyword => dishName.includes(keyword));
    }
    
    return false;
  }

  // Keep existing methods for backward compatibility
  async getInventoryInsights(
    inventoryItems: InventoryItem[],
    stats: InventoryStats
  ): Promise<AIRecommendation> {
    // Generate comprehensive insights with intelligent analysis
    return this.generateComprehensiveInsights(inventoryItems, stats);
  }

  private generateComprehensiveInsights(
    inventoryItems: InventoryItem[],
    stats: InventoryStats
  ): AIRecommendation {
    const insights: AIInsight[] = [];
    let totalSavings = 0;

    // Analyze low stock items
    const lowStockItems = inventoryItems.filter(item =>
      item.currentStock <= item.minStockLevel
    );

    // Analyze critical stock items (below 50% of minimum)
    const criticalItems = inventoryItems.filter(item =>
      item.currentStock <= item.minStockLevel * 0.5
    );

    // Analyze expiring items
    const expiringItems = inventoryItems.filter(item => {
      if (!item.expiryDate) return false;
      const expiryDate = new Date(item.expiryDate);
      const today = new Date();
      const daysUntilExpiry = Math.ceil((expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      return daysUntilExpiry <= 3 && daysUntilExpiry > 0;
    });

    // Analyze overstocked items
    const overstockedItems = inventoryItems.filter(item =>
      item.currentStock >= item.maxStockLevel * 0.9
    );

    // Generate specific insights
    if (criticalItems.length > 0) {
      criticalItems.forEach(item => {
        insights.push({
          id: `critical-${item.id}`,
          type: 'warning',
          title: `🚨 URGENT: ${item.name} Stock Critical`,
          description: `${item.name} has only ${item.currentStock} ${item.unit} left (minimum: ${item.minStockLevel}). This ingredient is essential for popular dishes. Immediate restocking required to avoid menu disruptions.`,
          priority: 'high',
          actionable: true,
          relatedItems: [item.id],
          timestamp: new Date().toISOString()
        });
      });
    }

    if (expiringItems.length > 0) {
      expiringItems.forEach(item => {
        const expiryDate = new Date(item.expiryDate!);
        const daysLeft = Math.ceil((expiryDate.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
        const potentialWaste = item.currentStock * item.costPerUnit;
        totalSavings += potentialWaste * 0.8;

        insights.push({
          id: `expiring-${item.id}`,
          type: 'suggestion',
          title: `⏰ ${item.name} Expires in ${daysLeft} Day${daysLeft > 1 ? 's' : ''}`,
          description: `Create special dishes or promotions featuring ${item.name}. Consider "Chef's Special" menu items or discounted combos to use ${item.currentStock} ${item.unit} before expiry.`,
          priority: 'high',
          actionable: true,
          relatedItems: [item.id],
          estimatedSavings: potentialWaste * 0.8,
          timestamp: new Date().toISOString()
        });
      });
    }

    // Cost optimization insights
    if (overstockedItems.length > 0) {
      overstockedItems.forEach(item => {
        const excessStock = item.currentStock - item.maxStockLevel;
        const tiedUpCapital = excessStock * item.costPerUnit;

        insights.push({
          id: `overstock-${item.id}`,
          type: 'optimization',
          title: `📦 ${item.name} Overstocked`,
          description: `${item.name} has ${item.currentStock} ${item.unit} (max: ${item.maxStockLevel}). Consider reducing next order or creating promotional dishes to move excess inventory.`,
          priority: 'medium',
          actionable: true,
          relatedItems: [item.id],
          estimatedSavings: tiedUpCapital * 0.1,
          timestamp: new Date().toISOString()
        });
        totalSavings += tiedUpCapital * 0.1;
      });
    }

    return {
      category: 'stock_optimization',
      recommendations: insights,
      summary: `Analyzed ${inventoryItems.length} items: ${criticalItems.length} critical, ${expiringItems.length} expiring soon, ${overstockedItems.length} overstocked`,
      totalPotentialSavings: totalSavings
    };
  }

  async getWasteReductionSuggestions(
    inventoryItems: InventoryItem[]
  ): Promise<AIInsight[]> {
    const expiringItems = inventoryItems.filter(item => {
      if (!item.expiryDate) return false;
      const expiryDate = new Date(item.expiryDate);
      const today = new Date();
      const daysUntilExpiry = Math.ceil((expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      return daysUntilExpiry <= 7 && daysUntilExpiry > 0;
    });

    return this.generateIntelligentWasteSuggestions(expiringItems);
  }

  private generateIntelligentWasteSuggestions(expiringItems: InventoryItem[]): AIInsight[] {
    const insights: AIInsight[] = [];

    expiringItems.forEach((item, index) => {
      const expiryDate = new Date(item.expiryDate!);
      const daysLeft = Math.ceil((expiryDate.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
      const potentialWaste = item.currentStock * item.costPerUnit;

      // Generate specific suggestions based on ingredient type
      let suggestions = '';
      let dishRecommendations = '';

      if (item.category === 'vegetables') {
        suggestions = 'Create vegetable-heavy dishes, soups, or mixed vegetable curry';
        dishRecommendations = 'Mixed Veg Curry, Vegetable Biryani, Fresh Salads';
      } else if (item.category === 'meat') {
        suggestions = 'Prepare meat-based specials, kebabs, or curry dishes';
        dishRecommendations = 'Special Kebabs, Meat Curry, Biryani with extra meat';
      } else if (item.category === 'dairy') {
        suggestions = 'Use in desserts, lassi, or creamy curry preparations';
        dishRecommendations = 'Kulfi, Lassi, Creamy Gravies, Paneer dishes';
      } else if (item.category === 'grains') {
        suggestions = 'Promote rice-based dishes and biryanis';
        dishRecommendations = 'Special Biryani, Fried Rice, Pulao varieties';
      } else {
        suggestions = 'Create special dishes or combo offers';
        dishRecommendations = 'Chef\'s Special, Combo meals';
      }

      insights.push({
        id: `waste-reduction-${index}`,
        type: 'suggestion',
        title: `💡 Use ${item.name} in ${dishRecommendations}`,
        description: `${item.name} expires in ${daysLeft} day${daysLeft > 1 ? 's' : ''}. ${suggestions}. Consider offering 15-20% discount on dishes featuring this ingredient to move ${item.currentStock} ${item.unit} quickly.`,
        priority: daysLeft <= 2 ? 'high' : 'medium',
        actionable: true,
        relatedItems: [item.id],
        estimatedSavings: potentialWaste * 0.8,
        timestamp: new Date().toISOString()
      });
    });

    // Add general waste reduction strategies
    if (expiringItems.length > 0) {
      insights.push({
        id: 'general-waste-strategy',
        type: 'optimization',
        title: '🎯 Implement FIFO Strategy',
        description: 'Use "First In, First Out" rotation for all perishables. Train kitchen staff to use older stock first and label items with purchase dates. This can reduce waste by 25-30%.',
        priority: 'medium',
        actionable: true,
        estimatedSavings: expiringItems.reduce((sum, item) => sum + (item.currentStock * item.costPerUnit * 0.3), 0),
        timestamp: new Date().toISOString()
      });
    }

    return insights;
  }

  async getStockOptimizationAdvice(
    inventoryItems: InventoryItem[]
  ): Promise<AIInsight[]> {
    const lowStockItems = inventoryItems.filter(item =>
      item.currentStock <= item.minStockLevel
    );
    const overstockedItems = inventoryItems.filter(item =>
      item.currentStock >= item.maxStockLevel * 0.9
    );

    return this.generateIntelligentOptimization(lowStockItems, overstockedItems, inventoryItems);
  }

  private generateIntelligentOptimization(
    lowStockItems: InventoryItem[],
    overstockedItems: InventoryItem[],
    allItems: InventoryItem[]
  ): AIInsight[] {
    const insights: AIInsight[] = [];

    // Analyze low stock items with specific recommendations
    lowStockItems.forEach((item, index) => {
      let urgency = 'medium';
      let actionAdvice = '';

      if (item.currentStock <= item.minStockLevel * 0.3) {
        urgency = 'high';
        actionAdvice = 'URGENT: Order immediately to avoid stockout';
      } else if (item.currentStock <= item.minStockLevel * 0.7) {
        urgency = 'high';
        actionAdvice = 'Order within 24 hours to maintain service levels';
      } else {
        actionAdvice = 'Schedule reorder within 2-3 days';
      }

      // Calculate recommended order quantity
      const recommendedOrder = Math.max(
        item.maxStockLevel - item.currentStock,
        item.minStockLevel * 2
      );

      insights.push({
        id: `restock-${index}`,
        type: 'warning',
        title: `📦 Restock ${item.name} - ${urgency.toUpperCase()} Priority`,
        description: `Current: ${item.currentStock} ${item.unit} | Minimum: ${item.minStockLevel} ${item.unit}. ${actionAdvice}. Recommended order: ${recommendedOrder} ${item.unit} from ${item.supplier || 'supplier'}.`,
        priority: urgency as 'high' | 'medium' | 'low',
        actionable: true,
        relatedItems: [item.id],
        timestamp: new Date().toISOString()
      });
    });

    // Analyze overstocked items with cost implications
    overstockedItems.forEach((item, index) => {
      const excessStock = item.currentStock - item.maxStockLevel;
      const tiedUpCapital = excessStock * item.costPerUnit;

      let recommendation = '';
      if (item.category === 'vegetables' || item.category === 'dairy') {
        recommendation = 'Create daily specials or combo offers to move perishable stock quickly';
      } else if (item.category === 'meat') {
        recommendation = 'Promote meat-heavy dishes or create value combos';
      } else if (item.category === 'grains') {
        recommendation = 'Offer larger portions or family meal deals';
      } else {
        recommendation = 'Consider promotional pricing or bundle deals';
      }

      insights.push({
        id: `overstock-${index}`,
        type: 'optimization',
        title: `💰 Optimize ${item.name} - ₹${tiedUpCapital.toFixed(0)} Tied Up`,
        description: `Excess stock: ${excessStock.toFixed(1)} ${item.unit}. ${recommendation}. Reduce next order by 30-40% to normalize inventory levels.`,
        priority: 'medium',
        actionable: true,
        relatedItems: [item.id],
        estimatedSavings: tiedUpCapital * 0.15,
        timestamp: new Date().toISOString()
      });
    });

    return insights;
  }

  // NEW FEATURE 4: Sales Analytics AI Insights
  async getSalesAnalyticsInsights(
    salesContext: any,
    inventoryItems: InventoryItem[],
    menuData?: any
  ): Promise<AIInsight[]> {
    const insights: AIInsight[] = [];
    
    try {
      // Analyze sales performance
      const salesGrowth = salesContext.yesterdaySales > 0 
        ? ((salesContext.todaySales - salesContext.yesterdaySales) / salesContext.yesterdaySales) * 100
        : 0;
      
      // Sales performance insights
      if (salesGrowth > 20) {
        insights.push({
          id: 'sales-growth-excellent',
          type: 'forecast',
          title: '🚀 Excellent Sales Growth!',
          description: `Sales are up ${salesGrowth.toFixed(1)}% from yesterday (₹${salesContext.todaySales} vs ₹${salesContext.yesterdaySales}). This is outstanding performance! Consider promoting your best-selling items to maintain momentum.`,
          priority: 'high',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      } else if (salesGrowth < -10) {
        insights.push({
          id: 'sales-decline-warning',
          type: 'warning',
          title: '⚠️ Sales Decline Alert',
          description: `Sales are down ${Math.abs(salesGrowth).toFixed(1)}% from yesterday (₹${salesContext.todaySales} vs ₹${salesContext.yesterdaySales}). Consider running promotions or checking if popular items are out of stock.`,
          priority: 'high',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      }
      
      // Time-based insights
      const currentHour = salesContext.currentHour;
      if (currentHour >= 11 && currentHour <= 15) {
        insights.push({
          id: 'lunch-rush-insight',
          type: 'forecast',
          title: '🍽️ Lunch Rush Optimization',
          description: `Lunch hours (12-3 PM) are approaching. Your top items are: ${salesContext.topItems.slice(0, 3).map((item: any) => item.name).join(', ') || 'No clear top items yet'}. Ensure these are well-stocked and consider quick-serve combos.`,
          priority: 'high',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      }
      
      if (currentHour >= 18 && currentHour <= 22) {
        insights.push({
          id: 'dinner-rush-insight',
          type: 'forecast',
          title: '🌙 Dinner Peak Strategy',
          description: `Dinner rush (7-10 PM) starting. Focus on premium items and family portions. Current sales: ₹${salesContext.todaySales}. Target ₹${Math.round(salesContext.todaySales * 1.3)} for today.`,
          priority: 'high',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      }
      
      // Inventory-sales correlation insights
      const lowStockItems = inventoryItems.filter(item => item.currentStock <= item.minStockLevel);
      const topSellingItems = salesContext.topItems || [];
      
      // Check if top-selling items are low on stock
      topSellingItems.forEach((topItem: any, index: number) => {
        const relatedInventory = lowStockItems.find(inv => 
          inv.name.toLowerCase().includes(topItem.name.toLowerCase()) ||
          topItem.name.toLowerCase().includes(inv.name.toLowerCase())
        );
        
        if (relatedInventory) {
          insights.push({
            id: `stock-sales-correlation-${index}`,
            type: 'warning',
            title: `🚨 ${topItem.name} Stock Critical`,
            description: `${topItem.name} is your #${index + 1} bestseller but ${relatedInventory.name} is low on stock (${relatedInventory.currentStock} ${relatedInventory.unit}). Restock immediately to avoid lost sales.`,
            priority: 'high',
            actionable: true,
            relatedItems: [relatedInventory.id],
            timestamp: new Date().toISOString()
          });
        }
      });
      
      // AI-powered business insights
      try {
        const prompt = `Analyze this Indian restaurant's sales data and give 2-3 actionable business insights:

SALES DATA:
- Today: ₹${salesContext.todaySales} (${salesContext.todayOrders} orders)
- Yesterday: ₹${salesContext.yesterdaySales} (${salesContext.yesterdayOrders} orders)
- Growth: ${salesGrowth.toFixed(1)}%
- Top items: ${salesContext.topItems.slice(0, 3).map((item: any) => item.name).join(', ') || 'none'}
- Current time: ${currentHour}:00 on ${salesContext.currentDay}
- Payment methods: ${Object.keys(salesContext.paymentMethods).join(', ')}

Give specific, actionable advice. Use clear language, no symbols like # or **.`;
        
        const aiResponse = await this.callOpenRouterAPI(prompt);
        insights.push({
          id: 'ai-sales-analysis',
          type: 'optimization',
          title: '🧠 AI Sales Analysis',
          description: aiResponse,
          priority: 'medium',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      } catch (error) {
        // Fallback insight
        insights.push({
          id: 'fallback-sales-insight',
          type: 'optimization',
          title: 'Sales Optimization Tip',
          description: `Your current sales are ₹${salesContext.todaySales}. Focus on promoting your top items: ${salesContext.topItems.slice(0, 3).map((item: any) => item.name).join(', ') || 'insufficient data'}. Consider creating combo deals to increase average order value.`,
          priority: 'medium',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      }
      
    } catch (error) {
      console.error('Error generating sales insights:', error);
    }
    
    return insights;
  }

  // NEW FEATURE 5: Menu Management AI Insights
  async getMenuManagementInsights(
    menuContext: any,
    inventoryItems: InventoryItem[],
    menuData?: any
  ): Promise<AIInsight[]> {
    const insights: AIInsight[] = [];
    
    try {
      // Analyze menu performance
      const totalItems = menuContext.totalItems;
      const disabledItems = menuContext.disabledItems;
      const disabledPercentage = totalItems > 0 ? (disabledItems / totalItems) * 100 : 0;
      
      // Menu availability insights
      if (disabledPercentage > 30) {
        insights.push({
          id: 'menu-availability-warning',
          type: 'warning',
          title: '⚠️ High Menu Item Disable Rate',
          description: `${disabledItems} out of ${totalItems} menu items are disabled (${disabledPercentage.toFixed(1)}%). This may impact customer satisfaction. Consider reviewing disabled items and enabling popular dishes.`,
          priority: 'high',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      }
      
      // Time-based menu recommendations
      const currentHour = menuContext.currentHour;
      if (currentHour >= 11 && currentHour <= 15) {
        insights.push({
          id: 'lunch-menu-optimization',
          type: 'forecast',
          title: '🍽️ Lunch Menu Optimization',
          description: `Lunch hours (12-3 PM) approaching. Ensure quick-serve items like biryani, dal rice, and roti combos are available. Consider promoting lunch specials and combo deals.`,
          priority: 'high',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      }
      
      if (currentHour >= 18 && currentHour <= 22) {
        insights.push({
          id: 'dinner-menu-strategy',
          type: 'forecast',
          title: '🌙 Dinner Menu Strategy',
          description: `Dinner rush (7-10 PM) starting. Focus on premium items like mutton curry, special biryani, and family portions. Ensure all dinner categories are fully available.`,
          priority: 'high',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      }
      
      // Inventory-menu correlation insights
      const lowStockItems = inventoryItems.filter(item => item.currentStock <= item.minStockLevel);
      
      // Check if low stock items affect menu availability
      lowStockItems.forEach((item, index) => {
        const relatedMenuItems = this.findMenuItemsUsingIngredient(item.name, menuData);
        
        if (relatedMenuItems.length > 0) {
          insights.push({
            id: `menu-stock-correlation-${index}`,
            type: 'warning',
            title: `🚨 ${item.name} Affecting Menu`,
            description: `${item.name} is low on stock (${item.currentStock} ${item.unit}) and is used in: ${relatedMenuItems.slice(0, 3).map((dish: any) => dish.name).join(', ')}. Consider disabling these items or restocking immediately.`,
            priority: 'high',
            actionable: true,
            relatedItems: [item.id],
            timestamp: new Date().toISOString()
          });
        }
      });
      
      // Menu diversity insights
      const categories = menuContext.categories;
      if (categories.length < 5) {
        insights.push({
          id: 'menu-diversity-suggestion',
          type: 'suggestion',
          title: '📋 Expand Menu Categories',
          description: `You have ${categories.length} menu categories. Consider adding more variety like appetizers, desserts, or beverages to increase customer options and average order value.`,
          priority: 'medium',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      }
      
      // AI-powered menu insights
      try {
        const prompt = `Analyze this Indian restaurant's menu management and give 2-3 actionable insights:

MENU DATA:
- Total categories: ${categories.length}
- Total items: ${totalItems}
- Disabled items: ${disabledItems} (${disabledPercentage.toFixed(1)}%)
- Categories: ${categories.join(', ')}
- Current time: ${currentHour}:00 on ${menuContext.currentDay}

Give specific, actionable advice for menu management. Use clear language, no symbols like # or **.`;
        
        const aiResponse = await this.callOpenRouterAPI(prompt);
        insights.push({
          id: 'ai-menu-analysis',
          type: 'optimization',
          title: '🧠 AI Menu Analysis',
          description: aiResponse,
          priority: 'medium',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      } catch (error) {
        // Fallback insight
        insights.push({
          id: 'fallback-menu-insight',
          type: 'optimization',
          title: 'Menu Management Tip',
          description: `Your menu has ${totalItems} items across ${categories.length} categories. ${disabledItems} items are currently disabled. Consider reviewing disabled items regularly and ensuring popular dishes are always available.`,
          priority: 'medium',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      }
      
    } catch (error) {
      console.error('Error generating menu insights:', error);
    }
    
    return insights;
  }

  // Helper method to find menu items using specific ingredients
  private findMenuItemsUsingIngredient(ingredientName: string, menuData: any): any[] {
    const dishes: any[] = [];
    Object.values(menuData).forEach((categoryItems: any) => {
      if (Array.isArray(categoryItems)) {
        categoryItems.forEach((dish: any) => {
          if (dish.name.toLowerCase().includes(ingredientName.toLowerCase()) || 
              dish.category.toLowerCase().includes(ingredientName.toLowerCase()) ||
              this.isIngredientInDish(ingredientName, dish)) {
            dishes.push(dish);
          }
        });
      }
    });
    return dishes;
  }

  // NEW FEATURE 6: Cross-Platform Insights
  async getCrossPlatformInsights(
    inventoryItems: InventoryItem[],
    menuData: any,
    salesData: any
  ): Promise<AIInsight[]> {
    const insights: AIInsight[] = [];
    
    try {
      // Analyze inventory-sales-menu correlation
      const lowStockItems = inventoryItems.filter(item => item.currentStock <= item.minStockLevel);
      const expiringItems = inventoryItems.filter(item => {
        if (!item.expiryDate) return false;
        const daysUntilExpiry = Math.ceil((new Date(item.expiryDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
        return daysUntilExpiry <= 3 && daysUntilExpiry > 0;
      });
      
      // Get top selling items from sales data
      const topSellingItems = salesData?.today?.topItems || [];
      const todaySales = salesData?.today?.totalSales || 0;
      const yesterdaySales = salesData?.yesterday?.totalSales || 0;
      const salesGrowth = yesterdaySales > 0 ? ((todaySales - yesterdaySales) / yesterdaySales) * 100 : 0;
      
      // Cross-platform correlation insights
      if (topSellingItems.length > 0) {
        topSellingItems.forEach((topItem: any, index: number) => {
          const relatedInventory = lowStockItems.find(inv => 
            inv.name.toLowerCase().includes(topItem.name.toLowerCase()) ||
            topItem.name.toLowerCase().includes(inv.name.toLowerCase())
          );
          
          if (relatedInventory) {
            insights.push({
              id: `cross-platform-stock-${index}`,
              type: 'warning',
              title: `🚨 Cross-Platform Alert: ${topItem.name}`,
              description: `${topItem.name} is your #${index + 1} bestseller but ${relatedInventory.name} is low on stock (${relatedInventory.currentStock} ${relatedInventory.unit}). This could impact sales performance. Restock immediately.`,
              priority: 'high',
              actionable: true,
              relatedItems: [relatedInventory.id],
              timestamp: new Date().toISOString()
            });
          }
        });
      }
      
      // Sales-inventory correlation insights
      if (salesGrowth > 20 && lowStockItems.length > 0) {
        insights.push({
          id: 'sales-growth-inventory-warning',
          type: 'warning',
          title: '⚠️ Sales Growth vs Inventory Mismatch',
          description: `Sales are up ${salesGrowth.toFixed(1)}% but you have ${lowStockItems.length} low stock items. High demand may lead to stockouts. Consider increasing stock levels for popular items.`,
          priority: 'high',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      }
      
      // Expiring items with sales correlation
      if (expiringItems.length > 0 && topSellingItems.length > 0) {
        expiringItems.forEach((item, index) => {
          const relatedDishes = this.findDishesUsingIngredient(item.name, menuData);
          const popularDishes = relatedDishes.filter((dish: any) => 
            topSellingItems.some((topItem: any) => topItem.name.toLowerCase().includes(dish.name.toLowerCase()))
          );
          
          if (popularDishes.length > 0) {
            insights.push({
              id: `expiring-popular-${index}`,
              type: 'suggestion',
              title: `🔥 Promote ${popularDishes[0].name} - Expiring Ingredient`,
              description: `${item.name} expires in ${Math.ceil((new Date(item.expiryDate!).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))} days and is used in popular dish ${popularDishes[0].name}. Create special offers to move inventory quickly.`,
              priority: 'high',
              actionable: true,
              relatedItems: [item.id],
              estimatedSavings: item.currentStock * item.costPerUnit * 0.8,
              timestamp: new Date().toISOString()
            });
          }
        });
      }
      
      // AI-powered cross-platform analysis
      try {
        const prompt = `Analyze this restaurant's cross-platform data and give 2-3 actionable insights:

INVENTORY DATA:
- Total items: ${inventoryItems.length}
- Low stock items: ${lowStockItems.length}
- Expiring items: ${expiringItems.length}

SALES DATA:
- Today sales: ₹${todaySales}
- Yesterday sales: ₹${yesterdaySales}
- Sales growth: ${salesGrowth.toFixed(1)}%
- Top selling items: ${topSellingItems.slice(0, 3).map((item: any) => item.name).join(', ')}

MENU DATA:
- Total categories: ${Object.keys(menuData).length}
- Total menu items: ${Object.values(menuData).flat().length}

Give specific, actionable advice for cross-platform optimization. Use clear language, no symbols like # or **.`;
        
        const aiResponse = await this.callOpenRouterAPI(prompt);
        insights.push({
          id: 'ai-cross-platform-analysis',
          type: 'optimization',
          title: '🧠 Cross-Platform AI Analysis',
          description: aiResponse,
          priority: 'medium',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      } catch (error) {
        // Fallback insight
        insights.push({
          id: 'fallback-cross-platform-insight',
          type: 'optimization',
          title: 'Cross-Platform Optimization',
          description: `Your inventory has ${inventoryItems.length} items with ${lowStockItems.length} low stock. Sales are ${salesGrowth > 0 ? 'up' : 'down'} ${Math.abs(salesGrowth).toFixed(1)}%. Focus on maintaining stock for top-selling items to maximize revenue.`,
          priority: 'medium',
          actionable: true,
          timestamp: new Date().toISOString()
        });
      }
      
    } catch (error) {
      console.error('Error generating cross-platform insights:', error);
    }
    
    return insights;
  }

  // NEW FEATURE 7: Restaurant Chatbot
  async getChatbotResponse(
    userQuestion: string,
    inventoryItems: InventoryItem[],
    menuData?: any,
    salesData?: any
  ): Promise<string> {
    try {
      // Create context-aware prompt
      const context = this.buildRestaurantContext(inventoryItems, menuData, salesData);
      
      const prompt = `You are a professional restaurant consultant for "Zaika" Indian restaurant. Provide helpful, clear advice.

CONTEXT:
${context}

USER QUESTION: ${userQuestion}

Give a helpful answer using clear, professional language. Avoid Markdown, bullet points, numbered lists, and tables. Emojis are allowed sparingly; do not use asterisks '*' or header '#' characters. Write short paragraphs with complete sentences. Keep it concise and actionable. Use ₹ for money.`;

      const response = await this.callOpenRouterAPI(prompt);
      return response;
    } catch (error) {
      console.error('Chatbot API error:', error);
      return this.sanitizeProfessional(this.generateChatbotFallback(userQuestion, inventoryItems));
    }
  }

  private buildRestaurantContext(inventoryItems: InventoryItem[], menuData?: any, salesData?: any): string {
    const currentHour = new Date().getHours();
    const currentDay = new Date().toLocaleDateString('en-US', { weekday: 'long' });
    
    // Build inventory context
    const lowStockItems = inventoryItems.filter(item => item.currentStock <= item.minStockLevel);
    const expiringItems = inventoryItems.filter(item => {
      if (!item.expiryDate) return false;
      const daysUntilExpiry = Math.ceil((new Date(item.expiryDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
      return daysUntilExpiry <= 3 && daysUntilExpiry > 0;
    });

    let context = `RESTAURANT CONTEXT:
- Current time: ${currentHour}:00 on ${currentDay}
- Total inventory items: ${inventoryItems.length}
- Low stock items: ${lowStockItems.map(item => `${item.name} (${item.currentStock} ${item.unit})`).join(', ')}
- Expiring soon (≤3 days): ${expiringItems.map(item => `${item.name} (${item.currentStock} ${item.unit})`).join(', ')}
`;

    // Add menu context if available
    if (menuData && Object.keys(menuData).length > 0) {
      const categories = Object.keys(menuData);
      const totalItems = Object.values(menuData).flat().length;
      const categoryDetails = categories.map(category => {
        const items = menuData[category] || [];
        return `${category}: ${items.length} items`;
      }).join(', ');
      
      context += `- Menu: ${totalItems} total items across ${categories.length} categories (${categoryDetails})\n`;
      
      // Add detailed items with prices from each category
      categories.forEach(category => {
        const items = menuData[category] || [];
        if (items.length > 0) {
          const itemsWithPrices = items.map((item: any) => {
            let priceInfo = '';
            if (item.halfPrice && item.fullPrice) {
              priceInfo = ` (Half: ₹${item.halfPrice} / Full: ₹${item.fullPrice})`;
            } else if (item.price) {
              priceInfo = ` (₹${item.price})`;
            }
            return `${item.name}${priceInfo}`;
          }).join(', ');
          context += `- ${category} items: ${itemsWithPrices}\n`;
        }
      });
    }

    // Add sales context if available
    if (salesData) {
      const todaySales = salesData?.today?.totalSales || 0;
      const yesterdaySales = salesData?.yesterday?.totalSales || 0;
      const salesGrowth = yesterdaySales > 0 ? ((todaySales - yesterdaySales) / yesterdaySales) * 100 : 0;
      const topItems = salesData?.today?.topItems?.slice(0, 3) || [];
      
      context += `- Today's sales: ₹${todaySales}\n`;
      context += `- Sales growth: ${salesGrowth > 0 ? '+' : ''}${salesGrowth.toFixed(1)}%\n`;
      context += `- Top selling items: ${topItems.map((item: any) => item.name).join(', ')}\n`;
    }

    return context;
  }

  // CRM Analytics Methods
  async getCRMAnalyticsInsights(customers: any[], customerOrders: any[]): Promise<AIInsight[]> {
    try {
      const insights: AIInsight[] = [];
      
      // Calculate customer metrics
      const totalCustomers = customers.length;
      const activeCustomers = customers.filter(c => c.totalOrders > 0).length;
      const vipCustomers = customers.filter(c => c.totalSpent > 5000).length;
      const newCustomers = customers.filter(c => {
        const daysSinceCreated = Math.ceil((new Date().getTime() - new Date(c.createdAt).getTime()) / (1000 * 60 * 60 * 24));
        return daysSinceCreated <= 30;
      }).length;
      
      const avgOrderValue = customerOrders.length > 0 
        ? customerOrders.reduce((sum, order) => sum + order.amount, 0) / customerOrders.length 
        : 0;
      
      const totalRevenue = customerOrders.reduce((sum, order) => sum + order.amount, 0);
      
      // Customer segmentation insights
      if (vipCustomers > 0) {
        const vipSpending = customers.filter(c => c.totalSpent > 5000).reduce((sum, c) => sum + c.totalSpent, 0);
        const realisticPotential = Math.max(200, Math.min(1000, vipSpending * 0.2));
        
        insights.push({
          id: `crm-vip-${Date.now()}`,
          type: 'optimization',
          title: 'VIP Customer Management',
          description: `You have ${vipCustomers} VIP customers (spent >₹5000). Focus on retaining these high-value customers with personalized offers and priority service.`,
          priority: 'high',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      }
      
      // Customer retention insights
      const inactiveCustomers = customers.filter(c => {
        const daysSinceLastVisit = Math.ceil((new Date().getTime() - new Date(c.lastVisit).getTime()) / (1000 * 60 * 60 * 24));
        return daysSinceLastVisit > 30 && c.totalOrders > 0;
      });
      
      if (inactiveCustomers.length > 0) {
        const inactiveSpending = inactiveCustomers.reduce((sum, c) => sum + c.totalSpent, 0);
        const realisticPotential = Math.max(50, Math.min(400, inactiveSpending * 0.5));
        
        insights.push({
          id: `crm-retention-${Date.now()}`,
          type: 'warning',
          title: 'Customer Retention Alert',
          description: `${inactiveCustomers.length} customers haven't visited in 30+ days. Implement re-engagement campaigns with special offers to win them back.`,
          priority: 'high',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      }
      
      // New customer insights
      if (newCustomers > 0) {
        // Realistic potential based on actual customer spending
        const newCustomerSpending = customers.filter(c => {
          const daysSinceCreated = Math.ceil((new Date().getTime() - new Date(c.createdAt).getTime()) / (1000 * 60 * 60 * 24));
          return daysSinceCreated <= 30;
        }).reduce((sum, c) => sum + c.totalSpent, 0);
        
        const realisticPotential = Math.max(50, Math.min(300, newCustomerSpending * 2));
        
        insights.push({
          id: `crm-new-${Date.now()}`,
          type: 'suggestion',
          title: 'New Customer Onboarding',
          description: `${newCustomers} new customers joined in the last 30 days. Implement welcome offers and loyalty programs to increase their lifetime value.`,
          priority: 'medium',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      }
      
      // Average order value insights
      if (avgOrderValue < 200) {
        // Realistic potential based on current AOV and customer count
        const realisticPotential = Math.max(20, Math.min(200, avgOrderValue * totalCustomers * 0.5));
        
        insights.push({
          id: `crm-aov-${Date.now()}`,
          type: 'suggestion',
          title: 'Increase Average Order Value',
          description: `Current AOV is ₹${avgOrderValue.toFixed(0)}. Suggest combo meals, upsells, and add-ons to increase order value.`,
          priority: 'medium',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      }
      
      // Customer acquisition insights
      const customerGrowthRate = totalCustomers > 0 ? (newCustomers / totalCustomers) * 100 : 0;
      if (customerGrowthRate < 10) {
        // Realistic potential based on current customer base and revenue
        const realisticPotential = Math.max(100, Math.min(1000, totalRevenue * 0.5));
        
        insights.push({
          id: `crm-growth-${Date.now()}`,
          type: 'suggestion',
          title: 'Customer Acquisition Strategy',
          description: `Customer growth rate is ${customerGrowthRate.toFixed(1)}%. Implement referral programs, social media marketing, and local partnerships to attract new customers.`,
          priority: 'medium',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      }
      
      return insights;
    } catch (error) {
      console.error('CRM Analytics error:', error);
      return [];
    }
  }

  async getCustomerRecommendations(customer: any, customerOrders: any[], menuData: any): Promise<AIInsight[]> {
    try {
      const insights: AIInsight[] = [];
      
      // Get customer's order history
      const customerOrderHistory = customerOrders.filter(order => order.customerId === customer.id);
      const totalSpent = customerOrderHistory.reduce((sum, order) => sum + order.amount, 0);
      const avgOrderValue = customerOrderHistory.length > 0 ? totalSpent / customerOrderHistory.length : 0;
      
      // Calculate days since last visit
      const daysSinceLastVisit = Math.ceil((new Date().getTime() - new Date(customer.lastVisit).getTime()) / (1000 * 60 * 60 * 24));
      
      // Customer health score
      let healthScore = 0;
      if (customer.totalOrders >= 5) healthScore += 30;
      if (customer.totalSpent >= 1000) healthScore += 30;
      if (daysSinceLastVisit <= 7) healthScore += 20;
      if (avgOrderValue >= 200) healthScore += 20;
      
      // Generate comprehensive recommendations based on customer profile
      if (healthScore >= 80) {
        // Realistic potential for VIP customers
        const realisticPotential = Math.max(100, Math.min(500, customer.totalSpent * 0.3));
        insights.push({
          id: `customer-vip-${customer.id}`,
          type: 'optimization',
          title: 'VIP Customer - Premium Service',
          description: `${customer.name} is a VIP customer (Health Score: ${healthScore}/100). Offer exclusive items, priority service, and personalized recommendations. Consider creating a VIP loyalty program with special benefits.`,
          priority: 'high',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      } else if (healthScore >= 60) {
        // Realistic potential for regular customers
        const realisticPotential = Math.max(50, Math.min(200, customer.totalSpent * 0.2));
        insights.push({
          id: `customer-regular-${customer.id}`,
          type: 'suggestion',
          title: 'Regular Customer - Loyalty Focus',
          description: `${customer.name} is a regular customer (Health Score: ${healthScore}/100). Implement loyalty rewards and regular promotions to maintain engagement. Consider offering a "Buy 5 Get 1 Free" program.`,
          priority: 'medium',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      } else if (daysSinceLastVisit > 30) {
        // Realistic potential for at-risk customers
        const realisticPotential = Math.max(30, Math.min(150, customer.totalSpent * 0.5));
        insights.push({
          id: `customer-churn-${customer.id}`,
          type: 'warning',
          title: 'At-Risk Customer - Re-engagement Needed',
          description: `${customer.name} hasn't visited in ${daysSinceLastVisit} days (Health Score: ${healthScore}/100). Send special offers and personalized messages to win them back. Consider a "We Miss You" discount campaign.`,
          priority: 'high',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      }
      
      // Order frequency recommendations
      if (customer.totalOrders > 0 && customer.totalOrders < 3) {
        // Realistic potential based on current spending
        const realisticPotential = Math.max(20, Math.min(100, customer.totalSpent * 2));
        insights.push({
          id: `customer-frequency-${customer.id}`,
          type: 'suggestion',
          title: 'Increase Visit Frequency',
          description: `${customer.name} has only ${customer.totalOrders} orders. Send weekly promotions and reminders to increase visit frequency. Consider offering a "First 3 Visits" discount program.`,
          priority: 'medium',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      }
      
      // Low spending recommendations
      if (customer.totalSpent < 100 && customer.totalOrders > 0) {
        // Realistic potential based on current AOV
        const realisticPotential = Math.max(10, Math.min(50, avgOrderValue * 1.5));
        insights.push({
          id: `customer-upsell-${customer.id}`,
          type: 'suggestion',
          title: 'Upselling Opportunity',
          description: `${customer.name} has low average order value (₹${avgOrderValue.toFixed(0)}). Suggest combo meals, add-ons, or premium items to increase spending per visit.`,
          priority: 'medium',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      }
      
      // New customer onboarding
      if (customer.totalOrders === 1) {
        // Realistic potential for new customer
        const realisticPotential = Math.max(15, Math.min(80, customer.totalSpent * 3));
        insights.push({
          id: `customer-onboarding-${customer.id}`,
          type: 'suggestion',
          title: 'New Customer Onboarding',
          description: `${customer.name} is a new customer. Send a welcome message with special offers and introduce them to your best-selling items. Consider a "Second Visit" discount.`,
          priority: 'high',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      }
      
      // Recent customer engagement
      if (daysSinceLastVisit <= 7 && customer.totalOrders >= 2) {
        // Realistic potential based on spending history
        const realisticPotential = Math.max(25, Math.min(120, customer.totalSpent * 1.5));
        insights.push({
          id: `customer-engagement-${customer.id}`,
          type: 'optimization',
          title: 'Active Customer - Maintain Engagement',
          description: `${customer.name} is an active customer (visited ${daysSinceLastVisit} days ago). Keep them engaged with new menu items, seasonal specials, and loyalty rewards.`,
          priority: 'medium',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      }
      
      return insights;
    } catch (error) {
      console.error('Customer recommendations error:', error);
      return [];
    }
  }

  async getCustomerSegmentationInsights(customers: any[]): Promise<AIInsight[]> {
    try {
      const insights: AIInsight[] = [];
      
      // Segment customers
      const vipCustomers = customers.filter(c => c.totalSpent > 5000);
      const regularCustomers = customers.filter(c => c.totalSpent >= 1000 && c.totalSpent <= 5000);
      const newCustomers = customers.filter(c => c.totalSpent < 1000);
      const inactiveCustomers = customers.filter(c => {
        const daysSinceLastVisit = Math.ceil((new Date().getTime() - new Date(c.lastVisit).getTime()) / (1000 * 60 * 60 * 24));
        return daysSinceLastVisit > 30;
      });
      
      // VIP Customer insights
      if (vipCustomers.length > 0) {
        const vipSpending = vipCustomers.reduce((sum, c) => sum + c.totalSpent, 0);
        const realisticPotential = Math.max(200, Math.min(1000, vipSpending * 0.2));
        
        insights.push({
          id: `segment-vip-${Date.now()}`,
          type: 'optimization',
          title: 'VIP Customer Segment',
          description: `${vipCustomers.length} VIP customers (${((vipCustomers.length / customers.length) * 100).toFixed(1)}% of total). Focus on retention with exclusive offers and premium service.`,
          priority: 'high',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      }
      
      // Regular Customer insights
      if (regularCustomers.length > 0) {
        const regularSpending = regularCustomers.reduce((sum, c) => sum + c.totalSpent, 0);
        const realisticPotential = Math.max(100, Math.min(500, regularSpending * 0.3));
        
        insights.push({
          id: `segment-regular-${Date.now()}`,
          type: 'suggestion',
          title: 'Regular Customer Segment',
          description: `${regularCustomers.length} regular customers (${((regularCustomers.length / customers.length) * 100).toFixed(1)}% of total). Implement loyalty programs to upgrade them to VIP status.`,
          priority: 'medium',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      }
      
      // New Customer insights
      if (newCustomers.length > 0) {
        // Realistic potential based on actual new customer spending
        const newCustomerSpending = newCustomers.reduce((sum, c) => sum + c.totalSpent, 0);
        const realisticPotential = Math.max(50, Math.min(300, newCustomerSpending * 2));
        
        insights.push({
          id: `segment-new-${Date.now()}`,
          type: 'suggestion',
          title: 'New Customer Segment',
          description: `${newCustomers.length} new customers (${((newCustomers.length / customers.length) * 100).toFixed(1)}% of total). Focus on onboarding and first-time experience to increase retention.`,
          priority: 'medium',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      }
      
      // Inactive Customer insights
      if (inactiveCustomers.length > 0) {
        const inactiveSpending = inactiveCustomers.reduce((sum, c) => sum + c.totalSpent, 0);
        const realisticPotential = Math.max(50, Math.min(400, inactiveSpending * 0.5));
        
        insights.push({
          id: `segment-inactive-${Date.now()}`,
          type: 'warning',
          title: 'Inactive Customer Segment',
          description: `${inactiveCustomers.length} inactive customers (${((inactiveCustomers.length / customers.length) * 100).toFixed(1)}% of total). Launch re-engagement campaigns to win them back.`,
          priority: 'high',
          actionable: true,
          estimatedSavings: realisticPotential,
          timestamp: new Date().toISOString()
        });
      }
      
      return insights;
    } catch (error) {
      console.error('Customer segmentation error:', error);
      return [];
    }
  }

  private generateChatbotFallback(userQuestion: string, inventoryItems: InventoryItem[]): string {
    const question = userQuestion.toLowerCase();

    if (question.includes('menu') || question.includes('dish') || question.includes('food') || question.includes('batter')) {
      // Batter-based items and top picks
      return `Core batter-based items include Dosa priced around ₹30–35, Uttapam priced around ₹35–40 with variations such as cheese and mushroom, and Vada priced around ₹15–20 served with chutney and sambar. Top picks for the day include Biryani, Dal Rice Combo, Paneer Butter Masala, and Chicken Curry. Tip: promote items aligned with available ingredients and use combo deals to lift average order value.`;
    }

    if (question.includes('price') || question.includes('cost') || question.includes('pricing')) {
      return `Pricing suggestions: set lunch rice combos at ₹150–200; set dinner curries at ₹250–350; create bundled combos with a 15–20% discount; consider a happy hour on appetizers with 10–15% off between 4 pm and 6 pm. Cost control: keep food cost at or below 35% of price, standardize portion sizes, and adjust prices for ingredient cost changes.`;
    }

    if (question.includes('offer') || question.includes('promotion') || question.includes('deal')) {
      return `Promotion ideas: Monday special with 15% off vegetarian dishes; family combo of two curries with rice and naan for ₹399; quick lunch of biryani with raita for ₹199; evening snacks with a buy-two-get-one-free offer. Tips: target slow hours between 2 pm and 5 pm, use “today only” urgency, and promote on social media.`;
    }

    if (question.includes('waste') || question.includes('inventory')) {
      const expiringItems = inventoryItems.filter(item => {
        if (!item.expiryDate) return false;
        const daysUntilExpiry = Math.ceil((new Date(item.expiryDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
        return daysUntilExpiry <= 3 && daysUntilExpiry > 0;
      });

      if (expiringItems.length > 0) {
        return `Urgent items expiring soon include ${expiringItems.map(item => `${item.name} (${item.currentStock} ${item.unit})`).join(', ')}. Immediate actions: create a Chef’s Special using expiring ingredients; offer a 20% discount on affected dishes; build combo meals to move stock; and enforce FIFO rotation. Long-term actions: order smaller quantities more often, improve storage practices, and set automated reorder alerts.`;
      }

      return `Inventory best practices: conduct daily stock audits; enforce strict FIFO rotation; order based on sales patterns; maintain proper storage temperatures; and plan the menu around current inventory.`;
    }

    if (question.includes('operation') || question.includes('management') || question.includes('business')) {
      return `Operations best practices. Daily flow: in the morning audit inventory and plan specials; during lunch between 12 pm and 3 pm focus on quick-serve items; in the evening between 7 pm and 10 pm promote premium dishes; at closing review sales data and plan for the next day. Customer service: greet guests within 30 seconds, recommend popular combos, handle complaints professionally, and keep the dining area clean. Financials: track daily sales and expenses, monitor food cost percentage, analyze margins, and plan for seasonality.`;
    }

    return `I can help with menu and food planning, pricing and offers, and operations. Example questions include: What should I promote today? How can I reduce food waste? Suggest profitable offers. What is the best pricing for biryani?`;
  }
}

export const openRouterAI = new OpenRouterAIService();
