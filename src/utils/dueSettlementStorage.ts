// Due Settlement Storage Utility
// Handles due payments that customers promise to pay later

export interface DueSettlement {
  id: string;
  originalAmount: number;
  customerName: string;
  customerPhone: string;
  dueDate: string;
  notes?: string;
  kotNumber: string;
  tableId?: string;
  items: Array<{
    name: string;
    quantity: number;
    price: number;
  }>;
  createdAt: string;
  status: 'pending' | 'paid';
  paidAmount?: number;
  paymentMethod?: 'cash' | 'card' | 'upi' | 'online';
  paidAt?: string;
  businessDate: string; // YYYY-MM-DD format
}

class DueSettlementManager {
  private static instance: DueSettlementManager;
  private readonly DUE_SETTLEMENTS_KEY = 'wok_ka_tadka_due_settlements';
  
  private dueSettlements: DueSettlement[] = [];
  
  private constructor() {
    this.loadFromStorage();
  }
  
  public static getInstance(): DueSettlementManager {
    if (!DueSettlementManager.instance) {
      DueSettlementManager.instance = new DueSettlementManager();
    }
    return DueSettlementManager.instance;
  }
  
  private loadFromStorage() {
    try {
      const stored = localStorage.getItem(this.DUE_SETTLEMENTS_KEY);
      if (stored) {
        this.dueSettlements = JSON.parse(stored);
      }
    } catch (error) {
      console.error('Error loading due settlements:', error);
      this.dueSettlements = [];
    }
  }
  
  private saveToStorage() {
    try {
      localStorage.setItem(this.DUE_SETTLEMENTS_KEY, JSON.stringify(this.dueSettlements));
    } catch (error) {
      console.error('Error saving due settlements:', error);
    }
  }
  
  // Add a new due settlement
  public addDueSettlement(dueSettlement: Omit<DueSettlement, 'id' | 'businessDate'>): DueSettlement {
    const newDueSettlement: DueSettlement = {
      ...dueSettlement,
      id: `due_${Date.now()}`,
      businessDate: new Date().toISOString().split('T')[0]
    };
    
    this.dueSettlements.push(newDueSettlement);
    this.saveToStorage();
    return newDueSettlement;
  }
  
  // Get all due settlements
  public getAllDueSettlements(): DueSettlement[] {
    return [...this.dueSettlements];
  }
  
  // Get pending due settlements
  public getPendingDueSettlements(): DueSettlement[] {
    return this.dueSettlements.filter(due => due.status === 'pending');
  }
  
  // Get due settlements by business date
  public getDueSettlementsByDate(date: string): DueSettlement[] {
    return this.dueSettlements.filter(due => due.businessDate === date);
  }
  
  // Get due settlement by ID
  public getDueSettlementById(id: string): DueSettlement | undefined {
    return this.dueSettlements.find(due => due.id === id);
  }
  
  // Mark due settlement as paid
  public markAsPaid(
    id: string, 
    paidAmount: number, 
    paymentMethod: 'cash' | 'card' | 'upi' | 'online'
  ): DueSettlement | null {
    const dueIndex = this.dueSettlements.findIndex(due => due.id === id);
    if (dueIndex === -1) return null;
    
    this.dueSettlements[dueIndex] = {
      ...this.dueSettlements[dueIndex],
      status: 'paid',
      paidAmount,
      paymentMethod,
      paidAt: new Date().toISOString()
    };
    
    this.saveToStorage();
    return this.dueSettlements[dueIndex];
  }
  
  // Update due settlement
  public updateDueSettlement(id: string, updates: Partial<DueSettlement>): DueSettlement | null {
    const dueIndex = this.dueSettlements.findIndex(due => due.id === id);
    if (dueIndex === -1) return null;
    
    this.dueSettlements[dueIndex] = {
      ...this.dueSettlements[dueIndex],
      ...updates
    };
    
    this.saveToStorage();
    return this.dueSettlements[dueIndex];
  }
  
  // Delete due settlement
  public deleteDueSettlement(id: string): boolean {
    const dueIndex = this.dueSettlements.findIndex(due => due.id === id);
    if (dueIndex === -1) return false;
    
    this.dueSettlements.splice(dueIndex, 1);
    this.saveToStorage();
    return true;
  }
  
  // Get due settlements by customer phone
  public getDueSettlementsByCustomer(phone: string): DueSettlement[] {
    return this.dueSettlements.filter(due => due.customerPhone === phone);
  }
  
  // Get total pending amount
  public getTotalPendingAmount(): number {
    return this.dueSettlements
      .filter(due => due.status === 'pending')
      .reduce((sum, due) => sum + due.originalAmount, 0);
  }
  
  // Get total paid amount
  public getTotalPaidAmount(): number {
    return this.dueSettlements
      .filter(due => due.status === 'paid')
      .reduce((sum, due) => sum + (due.paidAmount || 0), 0);
  }
  
  // Clear all due settlements (for testing/reset)
  public clearAll(): void {
    this.dueSettlements = [];
    this.saveToStorage();
  }
}

export const dueSettlementManager = DueSettlementManager.getInstance();
