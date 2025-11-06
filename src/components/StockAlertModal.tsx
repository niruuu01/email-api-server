import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, CheckCircle, XCircle } from 'lucide-react';
import { StockAlert } from '@/utils/recipeManagement';

interface StockAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  alerts: StockAlert[];
  onResolve: (alertId: string) => void;
}

const StockAlertModal: React.FC<StockAlertModalProps> = ({
  isOpen,
  onClose,
  alerts,
  onResolve
}) => {
  const getAlertIcon = (alertType: string) => {
    switch (alertType) {
      case 'low_stock':
        return <AlertTriangle className="h-5 w-5 text-yellow-600" />;
      case 'out_of_stock':
        return <XCircle className="h-5 w-5 text-red-600" />;
      case 'expiring_soon':
        return <AlertTriangle className="h-5 w-5 text-orange-600" />;
      default:
        return <AlertTriangle className="h-5 w-5 text-gray-600" />;
    }
  };

  const getAlertColor = (alertType: string) => {
    switch (alertType) {
      case 'low_stock':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'out_of_stock':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'expiring_soon':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getAlertTitle = (alertType: string) => {
    switch (alertType) {
      case 'low_stock':
        return 'Low Stock Alert';
      case 'out_of_stock':
        return 'Out of Stock Alert';
      case 'expiring_soon':
        return 'Expiring Soon Alert';
      default:
        return 'Stock Alert';
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-6 w-6 text-orange-600" />
            Stock Alerts ({alerts.length})
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          {alerts.length === 0 ? (
            <div className="text-center py-8">
              <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-4" />
              <p className="text-gray-600">No active stock alerts</p>
            </div>
          ) : (
            alerts.map((alert) => (
              <div
                key={alert.id}
                className={`p-4 rounded-lg border ${getAlertColor(alert.alertType)}`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    {getAlertIcon(alert.alertType)}
                    <div className="flex-1">
                      <h4 className="font-semibold text-lg mb-1">
                        {alert.ingredientName}
                      </h4>
                      <p className="text-sm mb-2">
                        {getAlertTitle(alert.alertType)}
                      </p>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <span className="font-medium">Current Stock:</span>
                          <span className="ml-2">{alert.currentStock}</span>
                        </div>
                        <div>
                          <span className="font-medium">Min Level:</span>
                          <span className="ml-2">{alert.minStockLevel}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => onResolve(alert.id)}
                    className="px-3 py-1 bg-green-600 text-white rounded-md text-sm hover:bg-green-700 transition-colors"
                  >
                    Resolve
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default StockAlertModal;
