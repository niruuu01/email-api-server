import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from './ui/dialog';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { Label } from './ui/label';
import { Switch } from './ui/switch';
import { AlertCircle, X, Package } from 'lucide-react';
import { Alert, AlertDescription } from './ui/alert';

interface CancellationDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string, recipeWasMade: boolean) => void;
  tableId: string;
  kotNumber: string;
  customerName?: string;
  isLoading?: boolean;
}

const CancellationDetailsModal: React.FC<CancellationDetailsModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  tableId,
  kotNumber,
  customerName,
  isLoading = false
}) => {
  const [cancelReason, setCancelReason] = useState('');
  const [recipeWasMade, setRecipeWasMade] = useState(false);
  const [error, setError] = useState('');

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setCancelReason('');
      setRecipeWasMade(false);
      setError('');
    }
  }, [isOpen]);

  const handleConfirm = () => {
    if (!cancelReason.trim()) {
      setError('Please provide a reason for cancellation');
      return;
    }

    onConfirm(cancelReason.trim(), recipeWasMade);
  };

  const handleReasonChange = (value: string) => {
    setCancelReason(value);
    setError('');
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && cancelReason.trim() && !isLoading) {
      handleConfirm();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <X className="h-5 w-5 text-red-600" />
            Cancel Order
          </DialogTitle>
          <DialogDescription>
            Are you sure you want to cancel this order? This will remove the order from sales and prevent any further actions.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Order Info */}
          <div className="bg-gray-50 p-3 rounded-lg">
            <div className="text-sm text-gray-600">
              <div><strong>Table:</strong> {tableId}</div>
              <div><strong>KOT Number:</strong> {kotNumber}</div>
              {customerName && <div><strong>Customer:</strong> {customerName}</div>}
            </div>
          </div>

          {/* Cancellation Reason */}
          <div className="space-y-2">
            <Label htmlFor="cancel-reason" className="text-sm font-medium">
              Reason for Cancellation <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="cancel-reason"
              placeholder="Enter the reason for cancellation (required)"
              value={cancelReason}
              onChange={(e) => handleReasonChange(e.target.value)}
              onKeyPress={handleKeyPress}
              className="min-h-[80px] resize-none"
              disabled={isLoading}
            />
            <p className="text-xs text-gray-500">
              Reason is mandatory and will be stored in Sales Analytics.
            </p>
          </div>

          {/* Inventory Toggle */}
          <div className="space-y-2">
            <Label htmlFor="recipe-made" className="text-sm font-medium">
              Was the recipe already made?
            </Label>
            <div className="flex items-center space-x-3 p-3 bg-gray-50 rounded-lg">
              <Switch
                id="recipe-made"
                checked={recipeWasMade}
                onCheckedChange={setRecipeWasMade}
                disabled={isLoading}
              />
              <div className="flex-1">
                <Label htmlFor="recipe-made" className="text-sm cursor-pointer">
                  {recipeWasMade ? "Yes, recipe was made" : "No, recipe was not made"}
                </Label>
                <div className="flex items-center gap-1 mt-1">
                  <Package className="h-3 w-3 text-gray-400" />
                  <p className="text-xs text-gray-500">
                    {recipeWasMade 
                      ? "Inventory will be restored for the cancelled order." 
                      : "No inventory restoration will be performed."
                    }
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Error State */}
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* Info Alert */}
          <Alert className="border-blue-200 bg-blue-50">
            <AlertCircle className="h-4 w-4 text-blue-600" />
            <AlertDescription className="text-blue-800 text-sm">
              This action cannot be undone. The order will be permanently cancelled and removed from sales records.
            </AlertDescription>
          </Alert>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isLoading}
            className="flex-1"
          >
            No, Keep Order
          </Button>
          <Button
            variant="destructive"
            onClick={handleConfirm}
            disabled={!cancelReason.trim() || isLoading}
            className="flex-1 bg-red-600 hover:bg-red-700"
          >
            {isLoading ? (
              <>
                <div className="h-4 w-4 mr-2 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Cancelling...
              </>
            ) : (
              <>
                <X className="h-4 w-4 mr-2" />
                Yes, Cancel Order
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default CancellationDetailsModal;
