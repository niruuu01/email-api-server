import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogOverlay,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Banknote,
  CreditCard,
  Smartphone,
  Globe,
  QrCode,
  Wallet,
  Split,
  Users,
  Calculator,
  X,
  Plus
} from "lucide-react";

export type EnhancedPaymentMethod = 
  | 'cash' 
  | 'card' 
  | 'upi' 
  | 'online' 
  | 'wallet' 
  | 'split-bill' 
  | 'owner-settlement' 
  | 'due-settlement';

export interface SplitPayment {
  method: 'cash' | 'card' | 'upi' | 'online' | 'wallet';
  amount: number;
}

export interface OwnerSettlement {
  originalAmount: number;
  settledAmount: number;
  reason: string;
}

export interface DueSettlement {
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
}

interface EnhancedPaymentMethodDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (paymentMethod: EnhancedPaymentMethod, splitPayments?: SplitPayment[], ownerSettlement?: OwnerSettlement, dueSettlement?: DueSettlement) => void;
  title?: string;
  totalAmount: number;
}

const EnhancedPaymentMethodDialog: React.FC<EnhancedPaymentMethodDialogProps> = ({
  open,
  onClose,
  onSelect,
  title = "Select Payment Method",
  totalAmount
}) => {
  const [selectedMethod, setSelectedMethod] = useState<EnhancedPaymentMethod>('cash');
  const [showSplitBill, setShowSplitBill] = useState(false);
  const [showOwnerSettlement, setShowOwnerSettlement] = useState(false);
  const [showDueSettlement, setShowDueSettlement] = useState(false);
  const [splitPayments, setSplitPayments] = useState<SplitPayment[]>([
    { method: 'cash', amount: 0 }
  ]);
  const [ownerSettlement, setOwnerSettlement] = useState<OwnerSettlement>({
    originalAmount: 0,
    settledAmount: 0,
    reason: ''
  });

  const [dueSettlement, setDueSettlement] = useState<DueSettlement>({
    originalAmount: 0,
    customerName: '',
    customerPhone: '',
    dueDate: '',
    notes: '',
    kotNumber: '',
    tableId: '',
    items: [],
    createdAt: new Date().toISOString(),
    status: 'pending'
  });

  const basicPaymentMethods = [
    {
      id: 'cash' as EnhancedPaymentMethod,
      label: 'Cash',
      icon: Banknote,
      description: 'Cash payment',
      color: 'bg-green-500 hover:bg-green-600'
    },
    {
      id: 'card' as EnhancedPaymentMethod,
      label: 'Card',
      icon: CreditCard,
      description: 'Credit/Debit Card',
      color: 'bg-blue-500 hover:bg-blue-600'
    },
    {
      id: 'upi' as EnhancedPaymentMethod,
      label: 'UPI',
      icon: Smartphone,
      description: 'UPI Payment',
      color: 'bg-purple-500 hover:bg-purple-600'
    },
    {
      id: 'online' as EnhancedPaymentMethod,
      label: 'Online',
      icon: Globe,
      description: 'Net Banking/Online',
      color: 'bg-orange-500 hover:bg-orange-600'
    },
    {
      id: 'wallet' as EnhancedPaymentMethod,
      label: 'Wallet',
      icon: Wallet,
      description: 'Digital Wallet',
      color: 'bg-indigo-500 hover:bg-indigo-600'
    }
  ];

  const specialPaymentMethods = [
    {
      id: 'split-bill' as EnhancedPaymentMethod,
      label: 'Split Bill',
      icon: Split,
      description: 'Mixed payment methods',
      color: 'bg-yellow-500 hover:bg-yellow-600'
    },
    {
      id: 'due-settlement' as EnhancedPaymentMethod,
      label: 'Due Settlement',
      icon: Users,
      description: 'Customer pays later',
      color: 'bg-red-500 hover:bg-red-600'
    }
  ];

  useEffect(() => {
    if (open) {
      setOwnerSettlement(prev => ({
        ...prev,
        originalAmount: totalAmount,
        settledAmount: totalAmount
      }));
    }
  }, [open, totalAmount]);

  const handleSelect = () => {
    if (selectedMethod === 'split-bill') {
      onSelect(selectedMethod, splitPayments);
    } else if (selectedMethod === 'owner-settlement') {
      onSelect(selectedMethod, undefined, ownerSettlement);
    } else if (selectedMethod === 'due-settlement') {
      onSelect(selectedMethod, undefined, undefined, dueSettlement);
    } else {
      onSelect(selectedMethod);
    }
    onClose();
  };

  const handleMethodClick = (methodId: EnhancedPaymentMethod) => {
    setSelectedMethod(methodId);
    setShowSplitBill(methodId === 'split-bill');
    setShowOwnerSettlement(methodId === 'owner-settlement');
    setShowDueSettlement(methodId === 'due-settlement');
    
    if (methodId === 'split-bill') {
      setSplitPayments([{ method: 'cash', amount: 0 }]);
    } else if (methodId === 'owner-settlement') {
      setOwnerSettlement({
        originalAmount: totalAmount,
        settledAmount: totalAmount,
        reason: ''
      });
    } else if (methodId === 'due-settlement') {
      setDueSettlement(prev => ({
        ...prev,
        originalAmount: totalAmount,
        kotNumber: `KOT_${Date.now()}`,
        createdAt: new Date().toISOString()
      }));
    }
  };

  const addSplitPayment = () => {
    setSplitPayments([...splitPayments, { method: 'cash', amount: 0 }]);
  };

  const removeSplitPayment = (index: number) => {
    if (splitPayments.length > 1) {
      setSplitPayments(splitPayments.filter((_, i) => i !== index));
    }
  };

  const updateSplitPayment = (index: number, field: keyof SplitPayment, value: any) => {
    const updated = [...splitPayments];
    if (field === 'amount') {
      // Handle amount input properly - allow empty string for better UX
      const numValue = value === '' ? 0 : parseFloat(value);
      updated[index] = { ...updated[index], [field]: isNaN(numValue) ? 0 : numValue };
    } else {
      updated[index] = { ...updated[index], [field]: value };
    }
    setSplitPayments(updated);
  };

  const getSplitTotal = () => {
    return splitPayments.reduce((sum, payment) => sum + payment.amount, 0);
  };

  const getSplitDifference = () => {
    return totalAmount - getSplitTotal();
  };

  const isSplitValid = () => {
    const total = getSplitTotal();
    // Allow settling for less than total amount (like owner settlement)
    return total > 0 && total <= totalAmount;
  };

  const isOwnerSettlementValid = () => {
    return ownerSettlement.settledAmount > 0 && 
           ownerSettlement.settledAmount <= ownerSettlement.originalAmount &&
           ownerSettlement.reason.trim().length > 0;
  };

  const isDueSettlementValid = () => {
    return dueSettlement.customerName.trim().length > 0 && 
           dueSettlement.customerPhone.trim().length > 0 &&
           dueSettlement.dueDate.trim().length > 0;
  };

  // Keyboard shortcuts (only for non-conflicting keys)
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      // Don't handle shortcuts if user is typing in input fields
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }

      switch (event.key) {
        case 'Enter':
          event.preventDefault();
          if (selectedMethod === 'split-bill' && isSplitValid()) {
            handleSelect();
          } else if (selectedMethod === 'owner-settlement' && isOwnerSettlementValid()) {
            handleSelect();
          } else if (selectedMethod === 'due-settlement' && isDueSettlementValid()) {
            handleSelect();
          }
          break;
        case 'Escape':
          event.preventDefault();
          onClose();
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, selectedMethod, splitPayments, ownerSettlement, dueSettlement]);

  const canProceed = () => {
    if (selectedMethod === 'split-bill') {
      return isSplitValid();
    } else if (selectedMethod === 'owner-settlement') {
      return isOwnerSettlementValid();
    } else if (selectedMethod === 'due-settlement') {
      return isDueSettlementValid();
    }
    return true;
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogOverlay className="fixed inset-0 z-[10001] bg-black/80" />
      <DialogContent className="sm:max-w-2xl z-[10002] max-h-[90vh] overflow-y-auto" style={{ zIndex: 10002 }}>
        <DialogHeader>
          <DialogTitle className="text-center">{title}</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-6">
          {/* Special Payment Methods Only */}
          <div>
            <Label className="text-sm font-medium text-gray-700 mb-3 block">Payment Options</Label>
            <div className="grid grid-cols-2 gap-3">
              {specialPaymentMethods.map((method, index) => {
                const IconComponent = method.icon;
                const isSelected = selectedMethod === method.id;
                const keyNumber = index + 1;

                return (
                  <button
                    key={method.id}
                    onClick={() => handleMethodClick(method.id)}
                    className={`
                      p-4 rounded-lg border-2 transition-all duration-200 text-left
                      ${isSelected
                        ? 'border-primary bg-primary/10 shadow-md'
                        : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                      }
                    `}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <div className={`
                          p-2 rounded-full text-white
                          ${isSelected ? method.color : 'bg-gray-400'}
                        `}>
                          <IconComponent className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="font-medium text-sm">{method.label}</div>
                          <div className="text-xs text-gray-500">{method.description}</div>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Split Bill Configuration */}
          {showSplitBill && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-4">
                <Split className="h-5 w-5 text-yellow-600" />
                <Label className="text-sm font-medium text-yellow-800">Split Bill Configuration</Label>
              </div>
              
              <div className="space-y-3">
                {splitPayments.map((payment, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <select
                      value={payment.method}
                      onChange={(e) => updateSplitPayment(index, 'method', e.target.value)}
                      className="px-3 py-2 border border-yellow-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500 bg-white min-w-[120px] text-sm"
                    >
                      <option value="cash">Cash</option>
                      <option value="card">Card</option>
                      <option value="upi">UPI</option>
                      <option value="online">Online</option>
                      <option value="wallet">Wallet</option>
                    </select>
                    <input
                      type="number"
                      placeholder="Amount"
                      value={payment.amount === 0 ? '' : payment.amount.toString()}
                      onChange={(e) => updateSplitPayment(index, 'amount', e.target.value)}
                      className="flex-1 px-3 py-2 border border-yellow-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-500 bg-white text-sm"
                      step="0.01"
                      min="0"
                      inputMode="decimal"
                    />
                    {splitPayments.length > 1 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeSplitPayment(index)}
                        className="text-red-600 hover:text-red-700 p-2"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
                
                <Button
                  variant="outline"
                  onClick={addSplitPayment}
                  className="border-yellow-300 text-yellow-700 hover:bg-yellow-100"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Payment Method
                </Button>

                <div className="bg-white border border-yellow-300 rounded-lg p-3 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Total Bill Amount:</span>
                    <span className="font-medium">₹{totalAmount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Split Total:</span>
                    <span className={`font-medium ${getSplitDifference() === 0 ? 'text-green-600' : 'text-orange-600'}`}>
                      ₹{getSplitTotal().toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-medium">
                    <span>Difference:</span>
                    <span className={getSplitDifference() === 0 ? 'text-green-600' : getSplitDifference() > 0 ? 'text-orange-600' : 'text-red-600'}>
                      {getSplitDifference() === 0 ? '✓ Balanced' : 
                       getSplitDifference() > 0 ? `₹${getSplitDifference().toFixed(2)} remaining` : 
                       `₹${Math.abs(getSplitDifference()).toFixed(2)} overpaid`}
                    </span>
                  </div>
                  {getSplitDifference() > 0 && (
                    <div className="text-xs text-orange-600 bg-orange-50 p-2 rounded border border-orange-200">
                      ℹ️ Split bill allows settling for less than total amount. Remaining ₹{getSplitDifference().toFixed(2)} will be recorded as pending.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Owner Settlement Configuration */}
          {showOwnerSettlement && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-4">
                <Users className="h-5 w-5 text-red-600" />
                <Label className="text-sm font-medium text-red-800">Owner Settlement</Label>
              </div>
              
              <div className="space-y-3">
                <div className="bg-white border border-red-300 rounded-lg p-3 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Original Bill Amount:</span>
                    <span className="font-medium">₹{ownerSettlement.originalAmount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Amount to Settle:</span>
                    <span className="font-medium text-red-600">₹{ownerSettlement.settledAmount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-medium">
                    <span>Amount Saved:</span>
                    <span className="text-green-600">
                      ₹{(ownerSettlement.originalAmount - ownerSettlement.settledAmount).toFixed(2)}
                    </span>
                  </div>
                </div>

                <div>
                  <Label htmlFor="settled-amount" className="text-sm font-medium text-red-800">
                    Settlement Amount (₹)
                  </Label>
                  <Input
                    id="settled-amount"
                    type="number"
                    placeholder="Enter amount to settle"
                    value={ownerSettlement.settledAmount === 0 ? '' : ownerSettlement.settledAmount.toString()}
                    onChange={(e) => setOwnerSettlement(prev => ({
                      ...prev,
                      settledAmount: parseFloat(e.target.value) || 0
                    }))}
                    className="mt-1 border-red-300 focus:ring-red-500"
                    step="0.01"
                    min="0"
                    max={ownerSettlement.originalAmount}
                  />
                </div>

                <div>
                  <Label htmlFor="settlement-reason" className="text-sm font-medium text-red-800">
                    Reason for Settlement *
                  </Label>
                  <Textarea
                    id="settlement-reason"
                    placeholder="e.g., Customer short on cash, Owner discount, etc."
                    value={ownerSettlement.reason}
                    onChange={(e) => setOwnerSettlement(prev => ({
                      ...prev,
                      reason: e.target.value
                    }))}
                    className="mt-1 border-red-300 focus:ring-red-500"
                    rows={3}
                  />
                  <p className="text-xs text-red-600 mt-1">
                    Reason is required and will be recorded in sales analytics
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Due Settlement Configuration */}
          {showDueSettlement && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-4">
                <Users className="h-5 w-5 text-blue-600" />
                <Label className="text-sm font-medium text-blue-800">Due Settlement</Label>
              </div>
              
              <div className="space-y-3">
                <div className="bg-white border border-blue-300 rounded-lg p-3 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Original Bill Amount:</span>
                    <span className="font-medium">₹{dueSettlement.originalAmount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Due Amount:</span>
                    <span className="font-medium text-blue-600">₹{dueSettlement.originalAmount.toFixed(2)}</span>
                  </div>
                  <div className="text-xs text-blue-600 bg-blue-50 p-2 rounded border border-blue-200">
                    ℹ️ This bill will be marked as due and can be settled later from the Due Payments page
                  </div>
                </div>

                <div>
                  <Label htmlFor="customer-name" className="text-sm font-medium text-blue-800">
                    Customer Name *
                  </Label>
                  <Input
                    id="customer-name"
                    type="text"
                    placeholder="Enter customer name"
                    value={dueSettlement.customerName}
                    onChange={(e) => setDueSettlement(prev => ({
                      ...prev,
                      customerName: e.target.value
                    }))}
                    className="mt-1 border-blue-300 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <Label htmlFor="customer-phone" className="text-sm font-medium text-blue-800">
                    Customer Phone *
                  </Label>
                  <Input
                    id="customer-phone"
                    type="tel"
                    placeholder="Enter phone number"
                    value={dueSettlement.customerPhone}
                    onChange={(e) => setDueSettlement(prev => ({
                      ...prev,
                      customerPhone: e.target.value
                    }))}
                    className="mt-1 border-blue-300 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <Label htmlFor="due-date" className="text-sm font-medium text-blue-800">
                    Due Date *
                  </Label>
                  <Input
                    id="due-date"
                    type="date"
                    value={dueSettlement.dueDate}
                    onChange={(e) => setDueSettlement(prev => ({
                      ...prev,
                      dueDate: e.target.value
                    }))}
                    className="mt-1 border-blue-300 focus:ring-blue-500"
                    min={new Date().toISOString().split('T')[0]}
                  />
                </div>

                <div>
                  <Label htmlFor="due-notes" className="text-sm font-medium text-blue-800">
                    Additional Notes (Optional)
                  </Label>
                  <Textarea
                    id="due-notes"
                    placeholder="Any additional information about the due payment"
                    value={dueSettlement.notes || ''}
                    onChange={(e) => setDueSettlement(prev => ({
                      ...prev,
                      notes: e.target.value
                    }))}
                    className="mt-1 border-blue-300 focus:ring-blue-500"
                    rows={2}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
            <Button
              variant="outline"
              onClick={onClose}
              className="px-6"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSelect}
              disabled={!canProceed()}
              className={`px-6 ${
                selectedMethod === 'split-bill' 
                  ? 'bg-yellow-600 hover:bg-yellow-700' 
                  : selectedMethod === 'owner-settlement'
                  ? 'bg-red-600 hover:bg-red-700'
                  : selectedMethod === 'due-settlement'
                  ? 'bg-blue-600 hover:bg-blue-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {selectedMethod === 'split-bill' && 'Confirm Split Bill'}
              {selectedMethod === 'owner-settlement' && 'Confirm Settlement'}
              {selectedMethod === 'due-settlement' && 'Confirm Due Settlement'}
              {!['split-bill', 'owner-settlement', 'due-settlement'].includes(selectedMethod) && 'Confirm Payment'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default EnhancedPaymentMethodDialog;
