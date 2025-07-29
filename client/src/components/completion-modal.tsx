import { useLocation } from "wouter";
import { useEffect } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface CompletionModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderId: string;
  wasPartialOrder?: boolean;
}

export default function CompletionModal({ isOpen, onClose, orderId, wasPartialOrder = false }: CompletionModalProps) {
  const [, setLocation] = useLocation();

  // Auto-redirect - go to partial orders page if it was a partial order
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        onClose();
        setLocation(wasPartialOrder ? "/partial-orders" : "/search");
      }, 3000);

      return () => clearTimeout(timer);
    }
  }, [isOpen, onClose, setLocation, wasPartialOrder]);

  const handleNewOrder = () => {
    onClose();
    setLocation("/search");
  };

  const handleViewHistory = () => {
    onClose();
    setLocation("/history");
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <div className="text-center p-6">
          <div className="mb-6">
            <i className="fas fa-check-circle text-6xl text-success mb-4"></i>
            <h3 className="text-2xl font-bold text-secondary mb-2">Order Complete!</h3>
            <p className="text-gray-600 mb-3">
              Order #{orderId} has been successfully fulfilled and logged.
            </p>
            <p className="text-sm text-gray-500">
              Automatically returning to order search in 3 seconds...
            </p>
          </div>
          
          <div className="space-y-3">
            <Button
              onClick={handleNewOrder}
              className="w-full bg-primary hover:bg-primary-dark text-white font-semibold py-3 px-6 rounded-lg"
            >
              <i className="fas fa-plus mr-2"></i>Process New Order
            </Button>
            <Button
              onClick={handleViewHistory}
              variant="outline"
              className="w-full font-semibold py-3 px-6 rounded-lg"
            >
              <i className="fas fa-history mr-2"></i>View Order History
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
