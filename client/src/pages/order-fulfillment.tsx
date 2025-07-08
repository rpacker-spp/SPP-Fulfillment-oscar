import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import type { OrderWithBigCommerceData, FulfillmentItem, FulfillmentLog } from "@shared/schema";
import ScannerInput from "@/components/scanner-input";
import ProgressBar from "@/components/progress-bar";
import ProductTable from "@/components/product-table";
import CompletionModal from "@/components/completion-modal";
import QuantityModal from "@/components/quantity-modal";
import ErrorModal from "@/components/error-modal";
import OverscanWarningModal from "@/components/overscan-warning-modal";
import { apiRequest } from "@/lib/queryClient";
import { useIsMobile } from "@/hooks/use-mobile";
import { format } from "date-fns";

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
  const [notes, setNotes] = useState("");

  const { data: order, isLoading: orderLoading, error: orderError } = useQuery<OrderWithBigCommerceData>({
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
      queryClient.invalidateQueries({ queryKey: [`/api/fulfillment-logs/order/${orderId}`] });
      
      if (variables.status === 'partial' || variables.status === 'incomplete') {
        // For partial/incomplete orders, show appropriate toast and redirect to search
        const title = variables.status === 'partial' ? "Partial Order Saved" : "Draft Saved";
        const description = variables.status === 'partial' 
          ? "Order progress has been saved as partial. You can continue later."
          : "Order saved as incomplete. You can continue later.";
        
        toast({
          title: title,
          description: description,
          variant: "default"
        });
        
        // Use a shorter delay and ensure navigation happens
        setTimeout(() => {
          setLocation("/search");
        }, 800);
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
        completedBy: 'Warehouse User',
        notes: notes.trim() || undefined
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

    fulfillmentMutation.mutate({
      orderId: order.bigcommerceOrderId,
      items: fulfillmentItems,
      status: 'fulfilled',
      completedBy: user?.id || 'unknown',
      notes: notes.trim() || undefined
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

    // Determine status based on whether any items have been scanned or manually entered
    const hasAnyProgress = fulfillmentItems.some(item => item.scanned > 0 || item.manual > 0);
    const status = hasAnyProgress ? 'partial' : 'incomplete';

    fulfillmentMutation.mutate({
      orderId: order.bigcommerceOrderId,
      items: fulfillmentItems,
      status: status,
      completedBy: user?.id || 'unknown',
      notes: notes.trim() || undefined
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
      if ((latestLog.status === 'partial' || latestLog.status === 'incomplete') && latestLog.items && Array.isArray(latestLog.items)) {
        const restoredScanned: Record<string, number> = {};
        const restoredManual: Record<string, number> = {};
        
        // Initialize all order items to 0 first
        order.items.forEach(orderItem => {
          restoredScanned[orderItem.sku] = 0;
          restoredManual[orderItem.sku] = 0;
        });
        
        // Then restore quantities from the log
        latestLog.items.forEach((item: FulfillmentItem) => {
          if (item.sku && typeof item.scanned === 'number' && typeof item.manual === 'number') {
            restoredScanned[item.sku] = item.scanned || 0;
            restoredManual[item.sku] = item.manual || 0;
          }
        });
        
        // Only set state if we have valid data
        const totalScanned = Object.values(restoredScanned).reduce((sum, val) => sum + val, 0);
        const totalManual = Object.values(restoredManual).reduce((sum, val) => sum + val, 0);
        
        if (totalScanned > 0 || totalManual > 0) {
          setScannedItems(restoredScanned);
          setManualQuantities(restoredManual);
          
          // Restore notes if they exist
          if (latestLog.notes) {
            setNotes(latestLog.notes);
          }
          
          toast({
            title: "Progress Restored",
            description: `Previous progress restored: ${totalScanned} scanned, ${totalManual} manual entries.`,
            variant: "default"
          });
        } else {
          // Even if no items were scanned, still restore notes if they exist
          if (latestLog.notes) {
            setNotes(latestLog.notes);
          }
        }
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
    // Check if this is a blocked order (cancelled, refunded, etc.)
    const isBlocked = orderError && (orderError as any).isBlocked;
    const errorMessage = (orderError as any).message || '';
    
    return (
      <div className="max-w-2xl mx-auto">
        <Card className="bg-surface rounded-xl shadow-lg p-6">
          <CardContent className="pt-6 text-center">
            <i className={`fas ${isBlocked ? 'fa-ban text-red-500' : 'fa-exclamation-triangle text-error'} text-4xl mb-4`}></i>
            <h2 className="text-xl font-bold text-secondary mb-2">
              {isBlocked ? 'Order Cannot Be Accessed' : 'Order Not Found'}
            </h2>
            <p className="text-gray-600 mb-4">
              {isBlocked 
                ? errorMessage
                : `Could not load order ${orderId}. Please check the order number and try again.`
              }
            </p>
            {isBlocked && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4 text-left">
                <h3 className="font-semibold text-red-800 mb-2">
                  <i className="fas fa-exclamation-triangle mr-2"></i>Order Status Issue:
                </h3>
                <ul className="text-sm text-red-700 space-y-1">
                  <li>• This order has been cancelled, refunded, or marked as incomplete</li>
                  <li>• Orders in this status cannot be processed for fulfillment</li>
                  <li>• Contact customer service if you believe this is an error</li>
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

  const orderStatus = order.bigcommerceData?.orderDetails?.status || '';
  
  const isCompleted = ['Completed', 'Shipped'].some(status => 
    status.toLowerCase() === orderStatus.toLowerCase()
  );
  
  const isBlocked = ['Cancelled', 'Refunded', 'Partial Refund', 'Incomplete'].some(status => 
    status.toLowerCase() === orderStatus.toLowerCase()
  );

  return (
    <div>
      {/* Completion Banner for Shipped/Completed Orders */}
      {isCompleted && (
        <Card className="border-green-500 bg-green-50 rounded-xl shadow-lg p-4 mb-6">
          <CardContent className="pt-4">
            <div className="flex items-center justify-center mb-4">
              <div className="flex items-center text-green-800">
                <i className="fas fa-check-circle text-2xl mr-3"></i>
                <div>
                  <h3 className="text-lg font-bold">Order {orderStatus}</h3>
                  <p className="text-sm">This order has been processed and is no longer editable</p>
                </div>
              </div>
            </div>
            
            {/* Shipping Information */}
            {order.bigcommerceData && (
              <div className="bg-green-100 rounded-lg p-4">
                <h4 className="font-semibold text-green-800 mb-2">
                  <i className="fas fa-shipping-fast mr-2"></i>Shipping Information
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-green-700">
                  {order.bigcommerceData.orderDetails?.date_shipped && (
                    <div>
                      <span className="font-medium">Shipped Date:</span>{" "}
                      {format(new Date(order.bigcommerceData.orderDetails.date_shipped), "MMM dd, yyyy h:mm a")}
                    </div>
                  )}
                  {order.bigcommerceData.shipments?.[0]?.tracking_number && (
                    <div>
                      <span className="font-medium">Tracking Number:</span>{" "}
                      {order.bigcommerceData.shipments[0].tracking_number}
                    </div>
                  )}
                  {order.bigcommerceData.shipments?.[0]?.shipping_provider && (
                    <div>
                      <span className="font-medium">Carrier:</span>{" "}
                      {order.bigcommerceData.shipments[0].shipping_provider}
                    </div>
                  )}
                  {order.bigcommerceData.shippingAddresses?.[0]?.shipping_method && (
                    <div>
                      <span className="font-medium">Shipping Method:</span>{" "}
                      {order.bigcommerceData.shippingAddresses[0].shipping_method}
                    </div>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Warning Banner for Blocked Orders */}
      {isBlocked && (
        <Card className="border-red-500 bg-red-50 rounded-xl shadow-lg p-4 mb-6">
          <CardContent className="pt-4">
            <div className="flex items-center justify-center mb-4">
              <div className="flex items-center text-red-800">
                <i className="fas fa-exclamation-triangle text-2xl mr-3"></i>
                <div>
                  <h3 className="text-lg font-bold">Order {orderStatus}</h3>
                  <p className="text-sm">This order cannot be processed for fulfillment</p>
                </div>
              </div>
            </div>
            
            <div className="bg-red-100 rounded-lg p-4">
              <h4 className="font-semibold text-red-800 mb-2">
                <i className="fas fa-ban mr-2"></i>Order Status Notice
              </h4>
              <div className="text-sm text-red-700">
                <p>Orders with status "{orderStatus}" cannot be fulfilled. This typically means:</p>
                <ul className="mt-2 space-y-1 list-disc list-inside">
                  <li>The order has been cancelled by the customer or system</li>
                  <li>A refund has been processed for this order</li>
                  <li>The order is marked as incomplete in BigCommerce</li>
                </ul>
                <p className="mt-2">Contact customer service if this status needs to be corrected.</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Order Header */}
      <Card className="border text-card-foreground bg-surface rounded-xl shadow-lg p-6 mb-6 pt-[2px] pb-[2px]">
        <CardContent className="p-6 pt-[2px] pb-[2px]">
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

          {/* BigCommerce Order Information */}
          {order.bigcommerceData && (
            <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <h3 className="text-sm font-semibold text-blue-800 mb-2">
                <i className="fas fa-store mr-2"></i>BigCommerce Order Details
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                {order.bigcommerceData.orderDetails?.date_created && (
                  <div className="flex items-center">
                    <i className="fas fa-calendar-alt text-blue-600 mr-2 w-4"></i>
                    <div>
                      <span className="font-medium text-blue-800">Order Date:</span>{" "}
                      <span className="text-blue-700">
                        {format(new Date(order.bigcommerceData.orderDetails.date_created), "MMM dd, yyyy h:mm a")}
                      </span>
                    </div>
                  </div>
                )}
                {order.bigcommerceData.orderDetails?.status && (
                  <div className="flex items-center">
                    <i className="fas fa-info-circle text-blue-600 mr-2 w-4"></i>
                    <div>
                      <span className="font-medium text-blue-800">BC Status:</span>{" "}
                      <span className="text-blue-700">{order.bigcommerceData.orderDetails.status}</span>
                    </div>
                  </div>
                )}
                {(order.bigcommerceData.shippingAddresses?.[0]?.shipping_method || 
                  order.bigcommerceData.shipments?.[0]?.shipping_provider) && (
                  <div className="flex items-center">
                    <i className="fas fa-truck text-blue-600 mr-2 w-4"></i>
                    <div>
                      <span className="font-medium text-blue-800">Carrier:</span>{" "}
                      <span className="text-blue-700">
                        {order.bigcommerceData.shipments?.[0]?.shipping_provider || 
                         order.bigcommerceData.shippingAddresses?.[0]?.shipping_method || 'Not specified'}
                      </span>
                    </div>
                  </div>
                )}
                {order.bigcommerceData.billingAddress && (
                  <div className="flex items-center">
                    <i className="fas fa-user text-blue-600 mr-2 w-4"></i>
                    <div>
                      <span className="font-medium text-blue-800">Customer:</span>{" "}
                      <span className="text-blue-700">
                        {order.bigcommerceData.billingAddress.first_name} {order.bigcommerceData.billingAddress.last_name}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          
          <ProgressBar 
            completed={getCompletedItems()} 
            total={order.items.length} 
          />
        </CardContent>
      </Card>

      {/* Scanner Zone - Only show for fulfillable orders */}
      {!isCompleted && !isBlocked && (
        <Card className="bg-surface rounded-xl shadow-lg p-4 mb-6">
          <CardContent className="pt-4">
            {/* Scanner Type Toggle */}
            <ScannerInput
              onScanSuccess={handleProductScan}
              placeholder="Ready to scan next item"
              className="mb-4"
            />

            {/* Barcode Input */}
            <div className="mb-3">
              <Input
                id="manual-barcode"
                ref={manualBarcodeRef}
                type="text"
                value={manualBarcode}
                onChange={(e) => setManualBarcode(e.target.value)}
                onKeyPress={handleManualBarcodeKeyPress}
                placeholder="Enter or scan barcode here"
                className="w-full text-lg py-3 px-4 border-2 border-gray-300 focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-lg"
                autoFocus
              />
            </div>

            {/* Action Buttons */}
            <div className="flex space-x-3">
              <Button 
                onClick={handleManualBarcodeSearch}
                disabled={!manualBarcode.trim()}
                className="flex-1 bg-[#2487eb] hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-lg shadow-md hover:shadow-lg transition-all duration-200"
              >
                <i className="fas fa-search mr-2"></i>
                Search
              </Button>
              <Button 
                onClick={() => setManualBarcode("")}
                variant="outline"
                className="flex-1 border-2 border-gray-300 hover:border-red-500 hover:bg-red-50 text-gray-700 hover:text-red-600 font-semibold py-3 rounded-lg shadow-md hover:shadow-lg transition-all duration-200"
              >
                <i className="fas fa-times mr-2"></i>
                Clear
              </Button>
            </div>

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
      )}

      {/* Products Table */}
      <ProductTable
        items={order.items}
        scannedItems={scannedItems}
        manualQuantities={manualQuantities}
        onQuantityChange={(isCompleted || isBlocked) ? () => {} : handleQuantityChange}
        getTotalQuantity={getTotalQuantity}
        disabled={isCompleted || isBlocked}
      />

      {/* Notes Section */}
      <Card className="bg-surface rounded-xl shadow-lg p-4 mt-6">
        <CardContent className="pt-4">
          <div className="space-y-3">
            <Label htmlFor="notes" className="text-lg font-semibold text-secondary">
              <i className="fas fa-sticky-note text-primary mr-2"></i>
              Order Notes
            </Label>
            <textarea
              id="notes"
              value={notes}
              onChange={(isCompleted || isBlocked) ? () => {} : (e) => setNotes(e.target.value)}
              placeholder={(isCompleted || isBlocked) ? "Order notes (read-only)" : "Add any notes about this order fulfillment..."}
              className={`w-full h-24 p-3 border-2 ${(isCompleted || isBlocked) ? 'border-gray-200 bg-gray-50' : 'border-gray-300 focus:border-primary focus:ring-2 focus:ring-primary/20'} rounded-lg resize-none`}
              maxLength={500}
              disabled={isCompleted || isBlocked}
            />
            <div className="text-sm text-gray-500">
              {notes.length}/500 characters
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Order Status Message - Only show for fulfillable orders */}
      {!isCompleted && !isBlocked && (() => {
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

      {/* Action Buttons - Only show for fulfillable orders */}
      {!isCompleted && !isBlocked && (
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
      )}

      {/* Access Log for Partial Orders */}
      {existingLogs.length > 1 && existingLogs.some(log => log.status === 'partial' || log.status === 'incomplete') && (
        <Card className="bg-gray-50 border border-gray-200 rounded-lg mt-4">
          <CardContent className="p-3">
            <h4 className="text-sm font-medium text-gray-700 mb-2">
              <i className="fas fa-history text-gray-500 mr-1"></i>
              Access History ({existingLogs.length})
            </h4>
            <div className="space-y-1">
              {existingLogs.map((log, index) => {
                const getStatusInfo = (status: string) => {
                  switch (status) {
                    case 'fulfilled':
                      return { icon: 'fas fa-check-circle', color: 'text-green-600', label: 'Completed' };
                    case 'partial':
                      return { icon: 'fas fa-exclamation-circle', color: 'text-yellow-600', label: 'Partial' };
                    case 'incomplete':
                      return { icon: 'fas fa-pause-circle', color: 'text-orange-600', label: 'Incomplete' };
                    default:
                      return { icon: 'fas fa-circle', color: 'text-gray-600', label: status };
                  }
                };
                
                const statusInfo = getStatusInfo(log.status);
                const isLatest = index === 0;
                
                return (
                  <div key={log.id} className={`flex items-center justify-between p-2 rounded border ${
                    isLatest ? 'border-blue-200 bg-blue-50' : 'border-gray-100 bg-white'
                  }`}>
                    <div className="flex items-center space-x-2">
                      <i className={`${statusInfo.icon} ${statusInfo.color} text-xs`}></i>
                      <div>
                        <div className="text-xs font-medium text-gray-800">
                          {format(new Date(log.timestamp), "MMM dd, h:mm a")}
                          {isLatest && <span className="ml-1 text-xs text-blue-600">(Current)</span>}
                        </div>
                        <div className="text-xs text-gray-500">
                          {statusInfo.label} • {log.completedBy || "Unknown"}
                        </div>
                      </div>
                    </div>
                    {log.items && (
                      <div className="text-xs text-gray-500">
                        {log.items.reduce((total: number, item: any) => total + (item.scanned || 0) + (item.manual || 0), 0)} items
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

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
