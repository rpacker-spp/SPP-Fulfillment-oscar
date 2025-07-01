import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import type { Order, FulfillmentItem, FulfillmentLog } from "@shared/schema";
import ScannerInput from "@/components/scanner-input";
import ProgressBar from "@/components/progress-bar";
import ProductTable from "@/components/product-table";
import CompletionModal from "@/components/completion-modal";
import QuantityModal from "@/components/quantity-modal";
import ErrorModal from "@/components/error-modal";
import OverscanWarningModal from "@/components/overscan-warning-modal";
import { apiRequest } from "@/lib/queryClient";
import { useIsMobile } from "@/hooks/use-mobile";

interface OrderFulfillmentProps {
  params: { orderId: string };
}

export default function OrderFulfillment({ params }: OrderFulfillmentProps) {
  const { orderId } = params;
  const [, setLocation] = useLocation();
  const isMobile = useIsMobile();
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [scannedItems, setScannedItems] = useState<Record<string, number>>({});
  const [manualQuantities, setManualQuantities] = useState<Record<string, number>>({});
  const [lastScanResult, setLastScanResult] = useState<{ product: string; success: boolean } | null>(null);
  const [scanError, setScanError] = useState<{ barcode: string; show: boolean }>({ barcode: "", show: false });
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  const [manualBarcode, setManualBarcode] = useState("");
  const manualBarcodeRef = useRef<HTMLInputElement>(null);
  const [showQuantityModal, setShowQuantityModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<{ name: string; sku: string; requiredQuantity: number } | null>(null);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorBarcode, setErrorBarcode] = useState("");
  const [showOverscanWarning, setShowOverscanWarning] = useState(false);
  const [overscanProduct, setOverscanProduct] = useState<{ 
    name: string; 
    sku: string; 
    expected: number; 
    current: number; 
    excess: number; 
  } | null>(null);

  const { data: order, isLoading: orderLoading, error: orderError } = useQuery<Order>({
    queryKey: [`/api/orders/${orderId}`],
    enabled: !!orderId,
  });

  // Fetch existing fulfillment logs to restore previous progress
  const { data: existingLogs = [] } = useQuery<FulfillmentLog[]>({
    queryKey: [`/api/fulfillment-logs/order/${orderId}`],
    enabled: !!orderId,
  });

  const fulfillmentMutation = useMutation({
    mutationFn: async (fulfillmentData: any) => {
      return apiRequest("POST", "/api/fulfillment-logs", fulfillmentData);
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      
      if (variables.status === 'incomplete') {
        // For incomplete orders, show a toast and redirect to search
        toast({
          title: "Draft Saved",
          description: "Order progress has been saved. You can continue later.",
          variant: "default"
        });
        setTimeout(() => {
          setLocation("/search");
        }, 1500);
      } else {
        // For completed orders, show completion modal
        setShowCompletionModal(true);
      }
    },
    onError: (error) => {
      toast({
        title: "Fulfillment Failed",
        description: error instanceof Error ? error.message : "Failed to log order fulfillment",
        variant: "destructive"
      });
    }
  });

  // Auto-completion check function
  const checkAutoCompletion = useCallback((currentScannedItems: Record<string, number>, currentManualQuantities: Record<string, number>) => {
    if (!order) return;
    
    // Check if all items have enough quantity AND no items are overscanned
    const isComplete = order.items.every(item => {
      const totalQuantity = (currentScannedItems[item.sku] || 0) + (currentManualQuantities[item.sku] || 0);
      return totalQuantity >= item.quantity;
    });
    
    // Check if any items are overscanned
    const hasOverscan = order.items.some(item => {
      const totalQuantity = (currentScannedItems[item.sku] || 0) + (currentManualQuantities[item.sku] || 0);
      return totalQuantity > item.quantity;
    });
    
    // Only auto-complete if order is complete AND no items are overscanned
    if (isComplete && !hasOverscan) {
      // Automatically complete the order
      const fulfillmentItems: FulfillmentItem[] = order.items.map(item => ({
        sku: item.sku,
        expected: item.quantity,
        scanned: currentScannedItems[item.sku] || 0,
        manual: currentManualQuantities[item.sku] || 0
      }));

      fulfillmentMutation.mutate({
        orderId: order.bigcommerceOrderId,
        items: fulfillmentItems,
        status: 'fulfilled',
        completedBy: 'Warehouse User'
      });
    }
  }, [order, fulfillmentMutation]);

  const handleProductScan = (barcode: string) => {
    if (!order) return;

    const product = order.items.find(item => item.sku === barcode);
    
    if (product) {
      // If quantity is greater than 1, show quantity modal
      if (product.quantity > 1) {
        setSelectedProduct({
          name: product.name,
          sku: product.sku,
          requiredQuantity: product.quantity
        });
        setShowQuantityModal(true);
      } else {
        // For quantity = 1, add directly
        addScannedQuantity(product.sku, 1);
      }
      
      setScanError({ barcode: "", show: false });
    } else {
      setErrorBarcode(barcode);
      setShowErrorModal(true);
      setLastScanResult(null);
    }
  };

  const addScannedQuantity = (sku: string, quantity: number) => {
    const product = order?.items.find(item => item.sku === sku);
    if (!product) return;

    setScannedItems(prev => {
      const newScannedItems = {
        ...prev,
        [sku]: (prev[sku] || 0) + quantity
      };
      
      // Check for overscan after this addition
      const totalQuantity = newScannedItems[sku] + (manualQuantities[sku] || 0);
      if (totalQuantity > product.quantity) {
        const excess = totalQuantity - product.quantity;
        setOverscanProduct({
          name: product.name,
          sku: product.sku,
          expected: product.quantity,
          current: totalQuantity,
          excess: excess
        });
        setShowOverscanWarning(true);
      }
      
      // Check if order is complete after this scan
      setTimeout(() => {
        checkAutoCompletion(newScannedItems, manualQuantities);
      }, 100);
      
      return newScannedItems;
    });
    
    setLastScanResult({ product: product.name, success: true });
    setTimeout(() => setLastScanResult(null), 3000);
  };

  const handleQuantitySubmit = (quantity: number) => {
    if (selectedProduct) {
      addScannedQuantity(selectedProduct.sku, quantity);
      setSelectedProduct(null);
    }
  };

  const handleManualConfirm = (selectedSku: string) => {
    if (selectedSku && order) {
      const product = order.items.find(item => item.sku === selectedSku);
      if (product) {
        handleProductScan(selectedSku);
      }
    }
  };



  const handleQuantityChange = (sku: string, quantity: number) => {
    const product = order?.items.find(item => item.sku === sku);
    
    setManualQuantities(prev => {
      const newManualQuantities = {
        ...prev,
        [sku]: Math.max(0, quantity)
      };
      
      // Check for overscan after manual quantity change
      if (product) {
        const totalQuantity = (scannedItems[sku] || 0) + newManualQuantities[sku];
        if (totalQuantity > product.quantity) {
          const excess = totalQuantity - product.quantity;
          setOverscanProduct({
            name: product.name,
            sku: product.sku,
            expected: product.quantity,
            current: totalQuantity,
            excess: excess
          });
          setShowOverscanWarning(true);
        }
      }
      
      // Check if order is complete after this manual quantity change
      setTimeout(() => {
        checkAutoCompletion(scannedItems, newManualQuantities);
      }, 100);
      
      return newManualQuantities;
    });
  };

  const getTotalQuantity = (sku: string) => {
    return (scannedItems[sku] || 0) + (manualQuantities[sku] || 0);
  };

  const getCompletedItems = () => {
    if (!order) return 0;
    return order.items.filter(item => getTotalQuantity(item.sku) >= item.quantity).length;
  };

  const isOrderComplete = () => {
    if (!order) return false;
    
    // Check if all items have enough quantity AND no items are overscanned
    const allItemsComplete = order.items.every(item => getTotalQuantity(item.sku) >= item.quantity);
    const hasOverscan = order.items.some(item => getTotalQuantity(item.sku) > item.quantity);
    
    return allItemsComplete && !hasOverscan;
  };

  const getOrderCompletionStatus = () => {
    if (!order) return { canComplete: false, message: "Loading order..." };
    
    const allItemsComplete = order.items.every(item => getTotalQuantity(item.sku) >= item.quantity);
    const hasOverscan = order.items.some(item => getTotalQuantity(item.sku) > item.quantity);
    const overscanItems = order.items.filter(item => getTotalQuantity(item.sku) > item.quantity);
    
    if (hasOverscan) {
      const itemNames = overscanItems.map(item => item.name).join(", ");
      return { 
        canComplete: false, 
        message: `Cannot complete: ${itemNames} ${overscanItems.length === 1 ? 'is' : 'are'} overscanned. Please correct quantities.` 
      };
    }
    
    if (!allItemsComplete) {
      return { canComplete: false, message: "Scan remaining items to complete order" };
    }
    
    return { canComplete: true, message: "Ready to complete!" };
  };

  const handleManualBarcodeSearch = () => {
    if (manualBarcode.trim()) {
      handleProductScan(manualBarcode.trim());
      setManualBarcode("");
    }
  };

  const handleManualBarcodeKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleManualBarcodeSearch();
    }
  };

  const handleCompleteOrder = () => {
    if (!order || !isOrderComplete()) return;

    const fulfillmentItems: FulfillmentItem[] = order.items.map(item => ({
      sku: item.sku,
      expected: item.quantity,
      scanned: scannedItems[item.sku] || 0,
      manual: manualQuantities[item.sku] || 0
    }));

    const userDisplayName = user?.firstName && user?.lastName 
      ? `${user.firstName} ${user.lastName}`
      : user?.firstName || user?.email || 'Unknown User';

    fulfillmentMutation.mutate({
      orderId: order.bigcommerceOrderId,
      items: fulfillmentItems,
      status: 'fulfilled',
      completedBy: userDisplayName
    });
  };

  const handleSaveDraft = () => {
    if (!order) return;

    const fulfillmentItems: FulfillmentItem[] = order.items.map(item => ({
      sku: item.sku,
      expected: item.quantity,
      scanned: scannedItems[item.sku] || 0,
      manual: manualQuantities[item.sku] || 0
    }));

    const userDisplayName = user?.firstName && user?.lastName 
      ? `${user.firstName} ${user.lastName}`
      : user?.firstName || user?.email || 'Unknown User';

    fulfillmentMutation.mutate({
      orderId: order.bigcommerceOrderId,
      items: fulfillmentItems,
      status: 'incomplete',
      completedBy: userDisplayName
    });
  };

  // Auto-focus the manual barcode input when the page loads
  useEffect(() => {
    if (manualBarcodeRef.current && order) {
      manualBarcodeRef.current.focus();
    }
  }, [order]);

  // Restore previous fulfillment progress for incomplete orders
  useEffect(() => {
    if (existingLogs.length > 0 && order) {
      const latestLog = existingLogs[0]; // Get the most recent log
      if (latestLog.status === 'incomplete' && latestLog.items) {
        const restoredScanned: Record<string, number> = {};
        const restoredManual: Record<string, number> = {};
        
        latestLog.items.forEach((item: FulfillmentItem) => {
          restoredScanned[item.sku] = item.scanned;
          restoredManual[item.sku] = item.manual;
        });
        
        setScannedItems(restoredScanned);
        setManualQuantities(restoredManual);
        
        toast({
          title: "Progress Restored",
          description: "Previous fulfillment progress has been restored. Continue where you left off.",
          variant: "default"
        });
      }
    }
  }, [existingLogs, order, toast]);

  if (orderLoading) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="text-center">
          <i className="fas fa-spinner fa-spin text-4xl text-primary mb-4"></i>
          <p className="text-lg">Loading order details...</p>
        </div>
      </div>
    );
  }

  if (orderError || !order) {
    // Check if this is a status validation error
    const isStatusError = orderError && 
      (orderError as any).message?.includes('cannot be fulfilled') ||
      (orderError as any).message?.includes('Order Confirmed') ||
      (orderError as any).message?.includes('Awaiting Shipment');

    return (
      <div className="max-w-2xl mx-auto">
        <Card className="bg-surface rounded-xl shadow-lg p-6">
          <CardContent className="pt-6 text-center">
            <i className={`fas ${isStatusError ? 'fa-ban text-red-500' : 'fa-exclamation-triangle text-error'} text-4xl mb-4`}></i>
            <h2 className="text-xl font-bold text-secondary mb-2">
              {isStatusError ? 'Order Cannot Be Fulfilled' : 'Order Not Found'}
            </h2>
            <p className="text-gray-600 mb-4">
              {isStatusError 
                ? `Order ${orderId} cannot be processed due to its current status. Only orders with status "Order Confirmed", "Awaiting Shipment", or "Awaiting Fulfillment" can be fulfilled.`
                : `Could not load order ${orderId}. Please check the order number and try again.`
              }
            </p>
            {isStatusError && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4 text-left">
                <h3 className="font-semibold text-red-800 mb-2">
                  <i className="fas fa-info-circle mr-2"></i>Important:
                </h3>
                <ul className="text-sm text-red-700 space-y-1">
                  <li>• Orders must be in "Order Confirmed", "Awaiting Shipment", or "Awaiting Fulfillment" status</li>
                  <li>• Contact customer service if the order status needs to be changed</li>
                  <li>• Scanning and quantity modifications are disabled for this order</li>
                </ul>
              </div>
            )}
            <Button onClick={() => setLocation("/search")} className="bg-primary hover:bg-primary-dark text-white">
              <i className="fas fa-arrow-left mr-2"></i>Back to Search
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div>
      {/* Order Header */}
      <Card className="bg-surface rounded-xl shadow-lg p-6 mb-6">
        <CardContent className="pt-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-2xl font-bold text-secondary">Order #{order.bigcommerceOrderId}</h2>
              <p className="text-gray-600">Customer: {order.customerName}</p>
            </div>
            <Button 
              onClick={() => setLocation("/search")} 
              variant="outline"
              size="sm"
              className="text-secondary border-secondary/20 hover:bg-secondary/5"
            >
              <i className="fas fa-arrow-left mr-2"></i>Back
            </Button>
          </div>
          
          <ProgressBar 
            completed={getCompletedItems()} 
            total={order.items.length} 
          />
        </CardContent>
      </Card>

      {/* Scanner Zone */}
      <Card className="bg-surface rounded-xl shadow-lg p-6 mb-6">
        <CardContent className="pt-6">
          <h3 className="text-lg font-semibold text-secondary mb-4">
            <i className="fas fa-barcode text-primary mr-2"></i>Scan Product
          </h3>

          {/* Manual Barcode Input */}
          <div className="mb-4">
            <Label htmlFor="manual-barcode" className="block text-sm font-medium text-secondary mb-2">
              Manual Barcode Entry
            </Label>
            <div className="flex space-x-3">
              <Input
                id="manual-barcode"
                ref={manualBarcodeRef}
                type="text"
                value={manualBarcode}
                onChange={(e) => setManualBarcode(e.target.value)}
                onKeyPress={handleManualBarcodeKeyPress}
                placeholder="Enter or scan barcode here"
                className="flex-1 text-lg py-3 px-4 border-2 border-gray-300 focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-lg"
                autoFocus
              />
              <Button 
                onClick={handleManualBarcodeSearch}
                disabled={!manualBarcode.trim()}
                className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold px-6 py-3 rounded-lg shadow-md hover:shadow-lg transition-all duration-200 flex items-center space-x-2"
              >
                <i className="fas fa-search text-lg"></i>
                <span className="hidden sm:inline">Search</span>
              </Button>
              <Button 
                onClick={() => setManualBarcode("")}
                variant="outline"
                className="border-2 border-gray-300 hover:border-red-500 hover:bg-red-50 text-gray-700 hover:text-red-600 font-semibold px-6 py-3 rounded-lg shadow-md hover:shadow-lg transition-all duration-200 flex items-center space-x-2"
              >
                <i className="fas fa-times text-lg"></i>
                <span className="hidden sm:inline">Clear</span>
              </Button>
            </div>
          </div>
          
          <ScannerInput
            onScanSuccess={handleProductScan}
            placeholder="Ready to scan next item"
            className="mb-4"
          />

          {/* Last Scan Result */}
          {lastScanResult && (
            <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-3"></i>
                <div>
                  <p className="font-medium text-success">Successfully scanned!</p>
                  <p className="text-sm text-gray-600">{lastScanResult.product}</p>
                </div>
              </div>
            </div>
          )}


        </CardContent>
      </Card>

      {/* Products Table */}
      <ProductTable
        items={order.items}
        scannedItems={scannedItems}
        manualQuantities={manualQuantities}
        onQuantityChange={handleQuantityChange}
        getTotalQuantity={getTotalQuantity}
      />

      {/* Order Status Message */}
      {(() => {
        const status = getOrderCompletionStatus();
        return (
          <div className={`mt-4 p-4 rounded-lg text-center ${
            status.canComplete 
              ? 'bg-green-50 border border-green-200 text-green-800' 
              : 'bg-amber-50 border border-amber-200 text-amber-800'
          }`}>
            <p className="font-medium">{status.message}</p>
          </div>
        );
      })()}

      {/* Action Buttons */}
      <div className="mt-6 flex flex-col sm:flex-row gap-4 justify-center">
        <Button
          onClick={handleCompleteOrder}
          disabled={!isOrderComplete() || fulfillmentMutation.isPending}
          className="bg-success hover:bg-green-700 text-white font-bold py-4 px-8 rounded-xl text-lg disabled:bg-gray-400 disabled:cursor-not-allowed"
        >
          {fulfillmentMutation.isPending ? (
            <>
              <i className="fas fa-spinner fa-spin mr-2"></i>Processing...
            </>
          ) : (
            <>
              <i className="fas fa-check-circle mr-2"></i>Complete Order
            </>
          )}
        </Button>
        
        <Button
          onClick={handleSaveDraft}
          disabled={fulfillmentMutation.isPending}
          className="bg-red-600 hover:bg-red-700 text-white font-bold py-4 px-8 rounded-xl text-lg"
        >
          {fulfillmentMutation.isPending ? (
            <>
              <i className="fas fa-spinner fa-spin mr-2"></i>Saving...
            </>
          ) : (
            <>
              <i className="fas fa-save mr-2"></i>Save Draft
            </>
          )}
        </Button>
      </div>

      <CompletionModal
        isOpen={showCompletionModal}
        onClose={() => setShowCompletionModal(false)}
        orderId={order.bigcommerceOrderId}
      />

      {selectedProduct && (
        <QuantityModal
          isOpen={showQuantityModal}
          onClose={() => {
            setShowQuantityModal(false);
            setSelectedProduct(null);
          }}
          onSubmit={handleQuantitySubmit}
          productName={selectedProduct.name}
          productSku={selectedProduct.sku}
          requiredQuantity={selectedProduct.requiredQuantity}
          currentScannedQuantity={scannedItems[selectedProduct.sku] || 0}
        />
      )}

      <ErrorModal
        isOpen={showErrorModal}
        onClose={() => {
          setShowErrorModal(false);
          setErrorBarcode("");
        }}
        onManualConfirm={handleManualConfirm}
        barcode={errorBarcode}
        orderItems={order.items}
      />

      {overscanProduct && (
        <OverscanWarningModal
          isOpen={showOverscanWarning}
          onClose={() => {
            setShowOverscanWarning(false);
            setOverscanProduct(null);
          }}
          productName={overscanProduct.name}
          productSku={overscanProduct.sku}
          expectedQuantity={overscanProduct.expected}
          currentQuantity={overscanProduct.current}
          excessQuantity={overscanProduct.excess}
        />
      )}
    </div>
  );
}
