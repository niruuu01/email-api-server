import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Percent, DollarSign, X } from "lucide-react";

interface DiscountDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyDiscount: (discount: number, discountType: 'percentage' | 'fixed') => void;
  currentDiscount?: number;
  currentDiscountType?: 'percentage' | 'fixed';
  subtotal: number;
}

const DiscountDialog = ({
  isOpen,
  onClose,
  onApplyDiscount,
  currentDiscount = 0,
  currentDiscountType = 'percentage',
  subtotal
}: DiscountDialogProps) => {
  const [discountValue, setDiscountValue] = useState(currentDiscount.toString());
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>(currentDiscountType);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setDiscountValue(currentDiscount.toString());
      setDiscountType(currentDiscountType);
      setError('');
    }
  }, [isOpen, currentDiscount, currentDiscountType]);

  const calculateDiscountAmount = () => {
    const value = parseFloat(discountValue) || 0;
    if (discountType === 'percentage') {
      return (subtotal * value) / 100;
    }
    return value;
  };

  const calculateFinalAmount = () => {
    const discountAmount = calculateDiscountAmount();
    return subtotal - discountAmount;
  };

  const handleApply = () => {
    const value = parseFloat(discountValue);
    
    if (isNaN(value) || value < 0) {
      setError('Please enter a valid discount value');
      return;
    }

    if (discountType === 'percentage' && value > 100) {
      setError('Discount percentage cannot exceed 100%');
      return;
    }

    if (discountType === 'fixed' && value > subtotal) {
      setError('Discount amount cannot exceed subtotal');
      return;
    }

    onApplyDiscount(value, discountType);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleApply();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const discountAmount = calculateDiscountAmount();
  const finalAmount = calculateFinalAmount();

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Percent className="h-5 w-5 text-blue-600" />
            Apply Discount
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          {/* Subtotal Display */}
          <div className="bg-gray-50 p-3 rounded-lg">
            <p className="text-sm text-gray-600">Subtotal</p>
            <p className="text-lg font-semibold text-gray-900">₹{subtotal.toFixed(2)}</p>
          </div>

          {/* Discount Type Selection */}
          <div className="space-y-2">
            <Label htmlFor="discount-type">Discount Type</Label>
            <Select value={discountType} onValueChange={(value: 'percentage' | 'amount') => setDiscountType(value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="percentage">
                  <div className="flex items-center gap-2">
                    <Percent className="h-4 w-4" />
                    Percentage (%)
                  </div>
                </SelectItem>
                <SelectItem value="fixed">
                  <div className="flex items-center gap-2">
                    <DollarSign className="h-4 w-4" />
                    Amount (₹)
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Discount Value Input */}
          <div className="space-y-2">
            <Label htmlFor="discount-value">
              Discount {discountType === 'percentage' ? '(%)' : '(₹)'}
            </Label>
            <Input
              id="discount-value"
              type="number"
              placeholder={discountType === 'percentage' ? 'Enter percentage' : 'Enter amount'}
              value={discountValue}
              onChange={(e) => {
                setDiscountValue(e.target.value);
                setError('');
              }}
              onKeyDown={handleKeyDown}
              className="text-lg"
              autoFocus
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
          </div>

          {/* Preview */}
          {discountValue && !error && (
            <div className="bg-blue-50 p-3 rounded-lg space-y-2">
              <div className="flex justify-between text-sm">
                <span>Discount Amount:</span>
                <span className="font-semibold text-red-600">-₹{discountAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Final Amount:</span>
                <span className="font-semibold text-green-600">₹{finalAmount.toFixed(2)}</span>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-2 pt-2">
            <Button
              variant="outline"
              onClick={onClose}
              className="flex-1"
            >
              <X className="h-4 w-4 mr-2" />
              Cancel
            </Button>
            <Button
              onClick={handleApply}
              className="flex-1"
              disabled={!discountValue || !!error}
            >
              Apply Discount
            </Button>
          </div>

          {/* Keyboard Shortcuts Help */}
          <div className="text-xs text-gray-500 text-center pt-2 border-t">
            <p>Press <kbd className="px-1 py-0.5 bg-gray-200 rounded text-xs">Enter</kbd> to apply • <kbd className="px-1 py-0.5 bg-gray-200 rounded text-xs">Esc</kbd> to cancel</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default DiscountDialog; 