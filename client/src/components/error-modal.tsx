import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { OrderItem } from "@shared/schema";

interface ErrorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onManualConfirm: (sku: string) => void;
  barcode: string;
  orderItems: OrderItem[];
}

export default function ErrorModal({ 
  isOpen, 
  onClose, 
  onManualConfirm, 
  barcode, 
  orderItems 
}: ErrorModalProps) {
  const handleProductSelect = (sku: string) => {
    if (sku) {
      onManualConfirm(sku);
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md mx-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-center text-red-600">
            <i className="fas fa-exclamation-triangle mr-2"></i>
            Barcode Not Found
          </DialogTitle>
        </DialogHeader>
        
        <div className="py-6 space-y-6">
          {/* Error Information */}
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
            <div className="flex items-center">
              <i className="fas fa-exclamation-triangle text-red-600 mr-3"></i>
              <div>
                <p className="font-medium text-red-600">Barcode not found in order</p>
                <p className="text-sm text-gray-600 font-mono">{barcode}</p>
              </div>
            </div>
          </div>

          {/* Manual Override */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Select product manually:
            </label>
            <Select onValueChange={handleProductSelect}>
              <SelectTrigger className="w-full border-2 focus:border-red-500 focus:ring-2 focus:ring-red-200">
                <SelectValue placeholder="Choose product..." />
              </SelectTrigger>
              <SelectContent>
                {orderItems.map(item => (
                  <SelectItem key={item.sku} value={item.sku}>
                    {item.name} ({item.sku})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Cancel Button */}
          <div className="text-center pt-4">
            <Button
              onClick={onClose}
              variant="outline"
              className="border-gray-300 hover:border-gray-400 text-gray-700 hover:text-gray-800 px-6 py-2"
            >
              Cancel
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}