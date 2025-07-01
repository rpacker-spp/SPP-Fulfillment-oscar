import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface OverscanWarningModalProps {
  isOpen: boolean;
  onClose: () => void;
  productName: string;
  productSku: string;
  expectedQuantity: number;
  currentQuantity: number;
  excessQuantity: number;
}

export default function OverscanWarningModal({ 
  isOpen, 
  onClose, 
  productName, 
  productSku, 
  expectedQuantity, 
  currentQuantity, 
  excessQuantity 
}: OverscanWarningModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-red-700 font-bold text-xl">
            <i className="fas fa-exclamation-triangle mr-2"></i>
            Over-Scan Warning
          </DialogTitle>
        </DialogHeader>
        
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-6">
            <div className="text-center mb-4">
              <i className="fas fa-exclamation-circle text-5xl text-red-600 mb-3"></i>
              <h3 className="text-lg font-bold text-red-800 mb-2">Too Many Items Scanned!</h3>
              <p className="text-red-700 mb-4">
                You have scanned more items than required for this product.
              </p>
            </div>

            <div className="bg-white rounded-lg p-4 mb-4 border border-red-200">
              <div className="text-sm space-y-2">
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Product:</span>
                  <span className="text-gray-900">{productName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">SKU:</span>
                  <span className="font-mono text-gray-900">{productSku}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Required:</span>
                  <span className="text-gray-900">{expectedQuantity}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Current Total:</span>
                  <span className="text-red-600 font-bold">{currentQuantity}</span>
                </div>
                <div className="flex justify-between border-t pt-2">
                  <span className="font-medium text-red-700">Excess:</span>
                  <span className="text-red-600 font-bold">+{excessQuantity}</span>
                </div>
              </div>
            </div>

            <div className="text-center text-sm text-red-600 mb-4">
              <i className="fas fa-info-circle mr-1"></i>
              Please adjust the quantities manually if needed.
            </div>

            <Button
              onClick={onClose}
              className="w-full bg-red-600 hover:bg-red-700 text-white font-semibold py-3 px-6 rounded-lg"
            >
              <i className="fas fa-check mr-2"></i>
              Understood
            </Button>
          </CardContent>
        </Card>
      </DialogContent>
    </Dialog>
  );
}