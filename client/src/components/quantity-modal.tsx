import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface QuantityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (quantity: number) => void;
  productName: string;
  productSku: string;
  requiredQuantity: number;
  currentScannedQuantity?: number;
}

export default function QuantityModal({ 
  isOpen, 
  onClose, 
  onSubmit, 
  productName, 
  productSku, 
  requiredQuantity,
  currentScannedQuantity = 0
}: QuantityModalProps) {
  const [packedQuantity, setPackedQuantity] = useState(1);

  useEffect(() => {
    if (isOpen) {
      // Default to 1 or remaining quantity needed
      const remaining = requiredQuantity - currentScannedQuantity;
      setPackedQuantity(Math.min(1, remaining > 0 ? remaining : 1));
    }
  }, [isOpen, requiredQuantity, currentScannedQuantity]);

  const handleDecrease = () => {
    setPackedQuantity(prev => Math.max(1, prev - 1));
  };

  const handleIncrease = () => {
    setPackedQuantity(prev => prev + 1);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(e.target.value) || 1;
    setPackedQuantity(Math.max(1, value));
  };

  const handleSubmit = () => {
    onSubmit(packedQuantity);
    onClose();
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSubmit();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md mx-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-center text-secondary">
            <i className="fas fa-boxes text-primary mr-2"></i>
            Specify Quantity
          </DialogTitle>
        </DialogHeader>
        
        <div className="py-6 space-y-6">
          {/* Product Information */}
          <div className="text-center bg-gray-50 p-4 rounded-lg">
            <h3 className="font-semibold text-lg text-secondary mb-1">{productName}</h3>
            <p className="text-sm text-gray-600">SKU: {productSku}</p>
          </div>

          {/* Required Quantity */}
          <div className="text-center">
            <Label className="block text-sm font-medium text-secondary mb-2">
              Required Quantity
            </Label>
            <div className="text-3xl font-bold text-primary mb-4">
              {requiredQuantity}
            </div>
            {currentScannedQuantity > 0 && (
              <p className="text-sm text-gray-600">
                Already scanned: {currentScannedQuantity} | Remaining: {requiredQuantity - currentScannedQuantity}
              </p>
            )}
          </div>

          {/* Packed Quantity Input */}
          <div>
            <Label className="block text-sm font-medium text-secondary mb-3 text-center">
              Packed Quantity
            </Label>
            <div className="flex items-center justify-center space-x-4">
              <div className="text-center">
                <Button
                  onClick={handleDecrease}
                  variant="outline"
                  size="lg"
                  className="w-12 h-12 rounded-full border-2 hover:bg-red-50 hover:border-red-300 transition-colors"
                  disabled={packedQuantity <= 1}
                >
                  <i className="fas fa-minus text-lg"></i>
                </Button>
                <div className="text-xs text-black font-medium mt-1">- Remove</div>
              </div>
              
              <Input
                type="number"
                value={packedQuantity}
                onChange={handleInputChange}
                onKeyPress={handleKeyPress}
                className="w-24 h-12 text-center text-xl font-semibold border-2 focus:border-primary focus:ring-2 focus:ring-primary/20"
                min="1"
                autoFocus
              />
              
              <div className="text-center">
                <Button
                  onClick={handleIncrease}
                  variant="outline"
                  size="lg"
                  className="w-12 h-12 rounded-full border-2 hover:bg-green-50 hover:border-green-300 transition-colors"
                >
                  <i className="fas fa-plus text-lg"></i>
                </Button>
                <div className="text-xs text-black font-medium mt-1">+ Add</div>
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <div className="text-center pt-4">
            <Button
              onClick={handleSubmit}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-lg text-lg shadow-md hover:shadow-lg transition-all duration-200"
            >
              <i className="fas fa-check mr-2"></i>
              Submit Quantity
            </Button>
          </div>

          {/* Cancel Button */}
          <div className="text-center">
            <Button
              onClick={onClose}
              variant="ghost"
              className="text-gray-600 hover:text-gray-800"
            >
              Cancel
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}