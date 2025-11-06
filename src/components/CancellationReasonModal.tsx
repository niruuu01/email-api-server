import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { AlertCircle } from 'lucide-react';

interface CancellationReasonModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string, recipeWasMade: boolean) => void;
  tableId: string;
  kotNumber: string;
  customerName?: string;
}

export const CancellationReasonModal: React.FC<CancellationReasonModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  tableId,
  kotNumber,
  customerName
}) => {
  const [reason, setReason] = useState('');
  const [recipeWasMade, setRecipeWasMade] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!reason.trim()) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onConfirm(reason.trim(), recipeWasMade);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      handleSubmit();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-orange-500" />
            Cancel Order Request
          </DialogTitle>
          <DialogDescription>
            Please provide a reason for cancelling this order. This information will be sent to the admin for verification.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="bg-gray-50 p-3 rounded-lg">
            <div className="text-sm text-gray-600">
              <div><strong>Table:</strong> {tableId}</div>
              <div><strong>KOT Number:</strong> {kotNumber}</div>
              {customerName && <div><strong>Customer:</strong> {customerName}</div>}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="cancellation-reason">
              Reason for Cancellation <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="cancellation-reason"
              placeholder="Enter the reason for cancellation (e.g., Customer changed mind, Order mistake, etc.)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              onKeyDown={handleKeyPress}
              className="min-h-[100px]"
              disabled={isSubmitting}
            />
            <p className="text-xs text-gray-500">
              This reason will be included in the OTP email sent to admin for verification.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="recipe-made">Was the recipe already made?</Label>
            <div className="flex items-center space-x-2">
              <Switch
                id="recipe-made"
                checked={recipeWasMade}
                onCheckedChange={setRecipeWasMade}
                disabled={isSubmitting}
              />
              <Label htmlFor="recipe-made" className="text-sm">
                {recipeWasMade ? "Yes, recipe was made" : "No, recipe was not made"}
              </Label>
            </div>
            <p className="text-xs text-gray-500">
              {recipeWasMade 
                ? "Inventory will be restored for the cancelled order." 
                : "No inventory restoration will be performed."
              }
            </p>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!reason.trim() || isSubmitting}
            className="bg-orange-500 hover:bg-orange-600"
          >
            {isSubmitting ? 'Sending OTP...' : 'Send OTP Request'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
