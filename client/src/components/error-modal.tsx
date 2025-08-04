import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface ErrorModalProps {
  isOpen: boolean;
  onClose: () => void;
  barcode: string;
}

export default function ErrorModal({ 
  isOpen, 
  onClose, 
  barcode
}: ErrorModalProps) {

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

          {/* Warning Message */}
          <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
            <div className="flex items-center">
              <i className="fas fa-exclamation-triangle text-yellow-600 mr-3"></i>
              <div>
                <p className="font-medium text-yellow-800">Manual Entry Required</p>
                <p className="text-sm text-gray-700 mt-1">
                  <b>Please double-check the barcode or SKU for accuracy.</b><br />
                  If you are unsure, verify with a team member before proceeding.<br />
                  If the correct barcode still cannot be scanned, please enter the SKU or barcode manually after confirming it is correct.<br />
                  This helps ensure our inventory records remain accurate—thank you for your attention to detail.
                </p>
              </div>
            </div>
          </div>

          {/* Close Button */}
          <div className="text-center pt-4">
            <Button
              onClick={onClose}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2"
            >
              <i className="fas fa-check mr-2"></i>
              Understood
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}