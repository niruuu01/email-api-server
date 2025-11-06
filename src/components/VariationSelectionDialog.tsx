import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ShoppingCart, ArrowUp, ArrowDown, Check } from "lucide-react";

interface VariationSelectionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (variation: string) => void;
  item: any;
}

const VariationSelectionDialog = ({
  isOpen,
  onClose,
  onSelect,
  item
}: VariationSelectionDialogProps) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const variations = item?.variations ? Object.entries(item.variations) : [];

  useEffect(() => {
    if (isOpen) {
      setSelectedIndex(0);
      // Focus the dialog content when it opens
      setTimeout(() => {
        const dialogContent = document.querySelector('[role="dialog"]');
        if (dialogContent) {
          (dialogContent as HTMLElement).focus();
        }
      }, 100);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      // Log for debugging
      console.log('Key pressed:', e.key, 'isOpen:', isOpen, 'selectedIndex:', selectedIndex);

      switch (e.key) {
        case 'ArrowUp':
          e.preventDefault();
          e.stopPropagation();
          setSelectedIndex(prev => {
            const newIndex = prev > 0 ? prev - 1 : variations.length - 1;
            console.log('ArrowUp: prev=', prev, 'newIndex=', newIndex);
            return newIndex;
          });
          break;
        case 'ArrowDown':
          e.preventDefault();
          e.stopPropagation();
          setSelectedIndex(prev => {
            const newIndex = prev < variations.length - 1 ? prev + 1 : 0;
            console.log('ArrowDown: prev=', prev, 'newIndex=', newIndex);
            return newIndex;
          });
          break;
        case 'Enter':
          e.preventDefault();
          e.stopPropagation();
          if (variations[selectedIndex]) {
            console.log('Enter: selecting', variations[selectedIndex][0]);
            onSelect(variations[selectedIndex][0]);
          }
          break;
        case 'Escape':
          e.preventDefault();
          e.stopPropagation();
          console.log('Escape: closing dialog');
          onClose();
          break;
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown, true);
      return () => document.removeEventListener('keydown', handleKeyDown, true);
    }
  }, [isOpen, selectedIndex, variations, onSelect, onClose]);

  const handleVariationClick = (variation: string) => {
    onSelect(variation);
  };

  if (!item) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent 
        className="sm:max-w-md" 
        tabIndex={-1}
        onKeyDown={(e) => {
          // Additional keyboard handling for the dialog content
          console.log('Dialog keydown:', e.key);
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5 text-orange-500" />
            Select Portion Size
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          {/* Item Info */}
          <div className="bg-gradient-to-r from-orange-50 to-red-50 p-4 rounded-lg border border-orange-200">
            <div className="text-lg font-semibold text-orange-900 mb-1">
              {item.name}
            </div>
            <div className="text-sm text-orange-700">
              Choose your preferred portion size
            </div>
          </div>

          {/* Variation Buttons */}
          <div className="space-y-3">
            {variations.map(([key, price], index) => (
              <Button
                key={key}
                onClick={() => handleVariationClick(key)}
                className={`w-full justify-between h-16 transition-all duration-200 ${
                  selectedIndex === index
                    ? 'bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white ring-2 ring-orange-300 ring-offset-2 shadow-lg scale-105'
                    : 'bg-white hover:bg-orange-50 border-2 border-orange-200 hover:border-orange-300 text-orange-700 hover:shadow-md'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                    selectedIndex === index 
                      ? 'bg-white text-orange-500' 
                      : 'bg-orange-100 text-orange-600'
                  }`}>
                    {selectedIndex === index ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <span className="text-sm font-bold">
                        {key.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="text-left">
                    <div className="font-semibold capitalize">
                      {key === 'half' ? 'Half Portion' : 'Full Portion'}
                    </div>
                    <div className="text-xs opacity-75">
                      {key === 'half' ? 'Perfect for 1-2 people' : 'Great for sharing'}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-lg">₹{price}</div>
                  <div className="text-xs opacity-75">
                    {key === 'half' ? 'Half Size' : 'Full Size'}
                  </div>
                </div>
              </Button>
            ))}
          </div>

          {/* Keyboard Navigation Help */}
          <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
            <div className="text-xs text-gray-600 text-center space-y-1">
              <div className="flex items-center justify-center gap-4">
                <span className="flex items-center gap-1">
                  <ArrowUp className="h-3 w-3" />
                  <ArrowDown className="h-3 w-3" />
                  Navigate
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="px-1 py-0.5 bg-gray-200 rounded text-xs">Enter</kbd>
                  Select
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="px-1 py-0.5 bg-gray-200 rounded text-xs">Esc</kbd>
                  Cancel
                </span>
              </div>
              <div className="text-center mt-2 text-orange-600 font-medium">
                Currently Selected: {selectedIndex === 0 ? 'Half' : 'Full'} (Index: {selectedIndex})
              </div>
            </div>
          </div>

          {/* Cancel Button */}
          <Button
            onClick={onClose}
            variant="ghost"
            className="w-full text-gray-500 hover:bg-gray-100"
          >
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default VariationSelectionDialog; 