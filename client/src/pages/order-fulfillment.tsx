import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useLocation, useRoute } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import { SlideIn, AnimatedProgressBar, FloatingActionButton, PulseEffect, LoadingDots } from "@/components/micro-interactions";
import { Package, CheckCircle, MoreVertical, AlertTriangle, X, RefreshCw, Trash2, ChevronRight, Printer } from "lucide-react";
import { useTitle } from "@/hooks/useTitle";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export default function OrderFulfillment() {
  const [match, params] = useRoute("/order/:orderId");
  const orderId = params?.orderId || "";
  const [, setLocation] = useLocation();
  const isMobile = useIsMobile();
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  


  // Track where the user came from to determine proper redirect after completion
  const [sourceRoute, setSourceRoute] = useState<string>("/search");

  const [scannedItems, setScannedItems] = useState<Record<string, number>>({});
  const [manualQuantities, setManualQuantities] = useState<Record<string, number>>({});
  const [refundedItems, setRefundedItems] = useState<Record<string, boolean>>({});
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
  const [communicationStatus, setCommunicationStatus] = useState<string>("Not Contacted");
  const [showMarkCompleteDialog, setShowMarkCompleteDialog] = useState(false);
  const [showRefundOrderDialog, setShowRefundOrderDialog] = useState(false);
  const [isEditingOrder, setIsEditingOrder] = useState(false);
  const [editableOrder, setEditableOrder] = useState<any>(null);
  const [showDeleteOrderDialog, setShowDeleteOrderDialog] = useState(false);
  const [itemManualOrderFlags, setItemManualOrderFlags] = useState<Record<string, 'needs_ordering' | 'ordered' | null>>({});
  const [showScanSuccess, setShowScanSuccess] = useState(false);
  const [scanSuccessMessage, setScanSuccessMessage] = useState("");
  
  useTitle(`Order ${orderId}`);

  const { data: order, isLoading: orderLoading, error: orderError } = useQuery<OrderWithBigCommerceData>({
    queryKey: [`/api/orders/${orderId}`],
    enabled: !!orderId,
  });

  // Fetch existing fulfillment logs to restore previous progress
  const { data: existingLogs = [] } = useQuery<FulfillmentLog[]>({
    queryKey: [`/api/fulfillment-logs/order/${orderId}`],
    enabled: !!orderId,
  });

  // Batch lookup for product details to avoid individual API calls
  const { data: productDetails = {} } = useQuery({
    queryKey: [`/api/products/batch-lookup`, orderId],
    queryFn: async () => {
      if (!order?.items || order.items.length === 0) return {};
      
      const skus = order.items.map(item => item.sku);
      
      try {
        const response = await fetch('/api/products/batch-lookup', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ skus }),
        });

        if (response.ok) {
          return await response.json();
        } else {
          console.error('Batch lookup failed:', response.status);
          return {};
        }
      } catch (error) {
        console.error('Error in batch lookup:', error);
        return {};
      }
    },
    enabled: !!order?.items && order.items.length > 0,
  });

  // Fetch B2B order IDs
  const { data: b2bOrderData } = useQuery<{ orderIds: number[] }>({
    queryKey: ["/api/b2b-admin/b2b-order-ids"],
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  const b2bOrderIds = useMemo(() => new Set(b2bOrderData?.orderIds || []), [b2bOrderData]);

  const isB2BOrder = useMemo(() => {
    if (!orderId) return false;
    return b2bOrderIds.has(parseInt(orderId));
  }, [orderId, b2bOrderIds]);

  // Mark order as complete mutation
  const markCompleteMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", `/api/fulfillment-logs/mark-complete/${orderId}`, {});
    },
    onSuccess: () => {
      // Invalidate all relevant queries to ensure UI updates everywhere
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs/order", orderId] });
      queryClient.invalidateQueries({ queryKey: [`/api/fulfillment-logs/order/${orderId}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders", orderId] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      toast({
        title: "Order Marked Complete",
        description: "Order has been marked as complete with all items fulfilled.",
        variant: "default"
      });
      
      // Redirect back to the source route where the user came from
      setLocation(sourceRoute);
    },
    onError: (error) => {
      toast({
        title: "Failed to Mark Complete",
        description: error instanceof Error ? error.message : "Failed to mark order as complete",
        variant: "destructive"
      });
    }
  });

  // Delete order mutation
  const deleteOrderMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("DELETE", `/api/fulfillment-logs/order/${orderId}`, {});
    },
    onSuccess: () => {
      // Invalidate all relevant queries to ensure UI updates everywhere
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs/order", orderId] });
      queryClient.invalidateQueries({ queryKey: [`/api/fulfillment-logs/order/${orderId}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders", orderId] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      toast({
        title: "Order Deleted",
        description: "All fulfillment records for this order have been deleted.",
        variant: "default"
      });
      setLocation("/search");
    },
    onError: (error) => {
      toast({
        title: "Failed to Delete Order",
        description: error instanceof Error ? error.message : "Failed to delete order records",
        variant: "destructive"
      });
    }
  });

  // Item refund mutation
  const refundItemMutation = useMutation({
    mutationFn: async (sku: string) => {
      return apiRequest("POST", `/api/orders/${orderId}/items/${sku}/refund`, {});
    },
    onSuccess: (data, sku) => {
      // Update refunded items state
      setRefundedItems(prev => ({ ...prev, [sku]: true }));
      
      // Invalidate queries to refresh data
      queryClient.invalidateQueries({ queryKey: [`/api/fulfillment-logs/order/${orderId}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/orders/${orderId}`] });
      
      toast({
        title: "Item Refunded",
        description: `Item ${sku} has been marked as refunded.`,
        variant: "default"
      });
    },
    onError: (error) => {
      toast({
        title: "Failed to Refund Item",
        description: error instanceof Error ? error.message : "Failed to mark item as refunded",
        variant: "destructive"
      });
    }
  });

  // Full order refund mutation
  const refundOrderMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", `/api/orders/${orderId}/refund`, {});
    },
    onSuccess: () => {
      // Mark all items as refunded in local state
      const allRefunded: Record<string, boolean> = {};
      order?.items.forEach(item => {
        allRefunded[item.sku] = true;
      });
      setRefundedItems(allRefunded);
      
      // Invalidate queries to refresh data - match exact query keys used by partial orders page  
      queryClient.invalidateQueries({ queryKey: [`/api/fulfillment-logs/order/${orderId}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/orders/${orderId}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      // This is the critical one - matches the exact query key from partial orders page
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs?limit=5000"] });
      
      toast({
        title: "Order Refunded",
        description: "The entire order has been marked as refunded and removed from the partial orders list.",
        variant: "default"
      });
      
      // Force direct navigation with full page reload to ensure fresh data
      console.log('Refund success! sourceRoute:', sourceRoute);
      setTimeout(() => {
        console.log('About to redirect to:', sourceRoute);
        // Force a complete page navigation that bypasses React Router caching
        window.location.assign(sourceRoute);
      }, 300);
    },
    onError: (error) => {
      toast({
        title: "Failed to Refund Order",
        description: error instanceof Error ? error.message : "Failed to mark order as refunded",
        variant: "destructive"
      });
    }
  });

  // Update order mutation for inline editing
  const updateOrderMutation = useMutation({
    mutationFn: async (updatedOrder: any) => {
      return apiRequest("PUT", `/api/orders/${orderId}`, updatedOrder);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/orders/${orderId}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/fulfillment-logs/order/${orderId}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      
      toast({
        title: "Order Updated",
        description: "Order details have been successfully updated.",
        variant: "default"
      });
      
      setIsEditingOrder(false);
      setEditableOrder(null);
    },
    onError: (error) => {
      toast({
        title: "Update Failed",
        description: error instanceof Error ? error.message : "Failed to update order details",
        variant: "destructive"
      });
    }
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

  // Communication status mutation
  const communicationStatusMutation = useMutation({
    mutationFn: async (status: string) => {
      return apiRequest("PUT", `/api/orders/${orderId}/communication-status`, { status });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/orders/${orderId}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/bigcommerce/orders"] });
      toast({
        title: "Status Updated",
        description: "Communication status has been updated successfully.",
        variant: "default"
      });
    },
    onError: (error) => {
      toast({
        title: "Update Failed",
        description: error instanceof Error ? error.message : "Failed to update communication status",
        variant: "destructive"
      });
    }
  });

  // Auto-completion check function
  const checkAutoCompletion = useCallback((currentScannedItems: Record<string, number>, currentManualQuantities: Record<string, number>) => {
    if (!order) return;
    
    // Check if ALL items have EXACTLY the correct quantity (no more, no less)
    const isComplete = order.items.every(item => {
      const totalQuantity = (currentScannedItems[item.sku] || 0) + (currentManualQuantities[item.sku] || 0);
      return totalQuantity === item.quantity; // Must be exactly equal, not >=
    });
    
    // Check if any items are overscanned
    const hasOverscan = order.items.some(item => {
      const totalQuantity = (currentScannedItems[item.sku] || 0) + (currentManualQuantities[item.sku] || 0);
      return totalQuantity > item.quantity;
    });
    
    // Check if any items have zero quantities (incomplete)
    const hasIncompleteItems = order.items.some(item => {
      const totalQuantity = (currentScannedItems[item.sku] || 0) + (currentManualQuantities[item.sku] || 0);
      return totalQuantity === 0;
    });
    
    // Only auto-complete if order is EXACTLY complete AND no items are overscanned AND no items are incomplete
    if (isComplete && !hasOverscan && !hasIncompleteItems) {
      console.log('Auto-completing order - all conditions met');
      // Automatically complete the order
      const fulfillmentItems: FulfillmentItem[] = order.items.map(item => ({
        sku: item.sku,
        expected: item.quantity,
        scanned: currentScannedItems[item.sku] || 0,
        manual: currentManualQuantities[item.sku] || 0,
        // Preserve manual order flags during auto-completion
        manualOrderFlag: itemManualOrderFlags[item.sku] === 'needs_ordering' ? 'needs-ordering' :
                        itemManualOrderFlags[item.sku] === 'ordered' ? 'ordered' : null
      }));

      fulfillmentMutation.mutate({
        orderId: order.bigcommerceOrderId,
        items: fulfillmentItems,
        status: 'fulfilled',
        completedBy: user?.firstName && user?.lastName 
          ? `${user.firstName} ${user.lastName}` 
          : user?.email || 'Warehouse User',
        notes: notes.trim() || undefined
      });
    } else {
      // Debug logging to help understand why auto-completion didn't trigger
      if (hasOverscan) {
        console.log('Auto-completion blocked: Items are overscanned');
      }
      if (hasIncompleteItems) {
        console.log('Auto-completion blocked: Some items have zero quantities');
      }
      if (!isComplete) {
        console.log('Auto-completion blocked: Not all items have exact quantities');
      }
    }
  }, [order, fulfillmentMutation, user, notes, itemManualOrderFlags]);

  const handleProductScan = async (barcode: string) => {
    if (!order) return;

    console.log('Processing barcode scan:', barcode);

    // First check if the barcode directly matches any SKU in the order
    let product = order.items.find(item => item.sku === barcode);
    
    // If no direct SKU match, do a BigCommerce product lookup to find the SKU
    if (!product) {
      try {
        const response = await fetch(`/api/products/lookup/${encodeURIComponent(barcode)}`);
        if (response.ok) {
          const productData = await response.json();
          // Look for the found product's SKU in the order items
          product = order.items.find(item => item.sku === productData.sku);
        }
      } catch (error) {
        console.error('Error looking up product:', error);
      }
    }
    
    if (product) {
      // Always add 1 to scanned quantity, no automatic quantity modal
      console.log('Adding scanned quantity for:', product.sku);
      addScannedQuantity(product.sku, 1);
      setScanError({ barcode: "", show: false });
      // Clear manual barcode input after successful scan
      setManualBarcode("");
      // Auto-focus back to manual input for continuous scanning
      setTimeout(() => {
        if (manualBarcodeRef.current) {
          manualBarcodeRef.current.focus();
        }
      }, 100);
    } else {
      setErrorBarcode(barcode);
      setShowErrorModal(true);
      setLastScanResult(null);
      // Clear manual barcode input after failed scan
      setManualBarcode("");
      // Auto-focus back to manual input for retry
      setTimeout(() => {
        if (manualBarcodeRef.current) {
          manualBarcodeRef.current.focus();
        }
      }, 100);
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

  const handleQuantitySubmit = (finalQuantity: number) => {
    if (selectedProduct) {
      // Set the final scanned quantity instead of adding to it
      setScannedQuantity(selectedProduct.sku, finalQuantity);
      setSelectedProduct(null);
    }
  };

  const handleScannedQuantityClick = (sku: string, name: string, requiredQuantity: number) => {
    setSelectedProduct({
      name: name,
      sku: sku,
      requiredQuantity: requiredQuantity
    });
    setShowQuantityModal(true);
  };

  const setScannedQuantity = (sku: string, quantity: number) => {
    const product = order?.items.find(item => item.sku === sku);
    if (!product) return;

    setScannedItems(prev => {
      const newScannedItems = {
        ...prev,
        [sku]: quantity
      };
      
      // Check for overscan after setting this quantity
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





  const handleQuantityChange = (sku: string, quantity: number) => {
    const product = order?.items.find(item => item.sku === sku);
    
    setManualQuantities(prev => {
      // Enforce minimum 0 for manual quantities
      const newManualQuantities = {
        ...prev,
        [sku]: Math.max(0, quantity)
      };
      
      // Check for overscan after manual quantity change
      if (product) {
        const totalQuantity = getTotalQuantityWithManual(sku, scannedItems[sku] || 0, newManualQuantities[sku] || 0);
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

  // Helper function to calculate total quantity with manual addition logic
  const getTotalQuantityWithManual = (sku: string, scanned: number, manual: number) => {
    // Manual quantity adds to the scanned amount
    const total = scanned + manual;
    return Math.max(0, total); // Ensure total never goes below 0
  };

  const getTotalQuantity = (sku: string) => {
    return getTotalQuantityWithManual(sku, scannedItems[sku] || 0, manualQuantities[sku] || 0);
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

  const handleManualBarcodeSearch = async () => {
    if (manualBarcode.trim()) {
      await handleProductScan(manualBarcode.trim());
      setManualBarcode("");
    }
  };

  const handleManualBarcodeKeyPress = async (e: React.KeyboardEvent) => {
    // Disable Enter key auto-processing to prevent duplicate scanning
    // The ScannerInput component handles automatic scans, manual input requires clicking Search button
    if (e.key === 'Enter') {
      e.preventDefault();
      // Don't auto-process - user must click Search button for manual entry
    }
  };

  const handleCompleteOrder = () => {
    if (!order || !isOrderComplete()) return;

    const fulfillmentItems: FulfillmentItem[] = order.items.map(item => ({
      sku: item.sku,
      expected: item.quantity,
      scanned: scannedItems[item.sku] || 0,
      manual: manualQuantities[item.sku] || 0,
      // Preserve manual order flags when completing order
      manualOrderFlag: itemManualOrderFlags[item.sku] === 'needs_ordering' ? 'needs-ordering' :
                      itemManualOrderFlags[item.sku] === 'ordered' ? 'ordered' : null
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
      manual: manualQuantities[item.sku] || 0,
      // Preserve manual order flags when saving draft
      manualOrderFlag: itemManualOrderFlags[item.sku] === 'needs_ordering' ? 'needs-ordering' :
                      itemManualOrderFlags[item.sku] === 'ordered' ? 'ordered' : null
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

  const handleMarkComplete = () => {
    markCompleteMutation.mutate();
  };

  const handleDeleteOrder = () => {
    deleteOrderMutation.mutate();
  };

  const handleItemRefund = (sku: string) => {
    refundItemMutation.mutate(sku);
  };

  const handleItemManualOrderFlag = async (sku: string, flag: 'needs_ordering' | 'ordered' | 'clear' | 'dropship') => {
    // If no existing logs, we need to create one first
    if (existingLogs.length === 0) {
      if (!order) return;
      
      // Create an initial fulfillment log with just this flag
      // Preserve existing flags from local state
      const fulfillmentItems: FulfillmentItem[] = order.items.map((item) => ({
        sku: item.sku,
        expected: item.quantity,
        scanned: scannedItems[item.sku] || 0,
        manual: manualQuantities[item.sku] || 0,
        manualOrderFlag: item.sku === sku 
          ? (flag === 'clear' ? null : 
             flag === 'needs_ordering' ? 'needs-ordering' : 
             flag === 'dropship' ? 'dropship' : 'ordered')
          : (itemManualOrderFlags[item.sku] === 'needs_ordering' ? 'needs-ordering' :
             itemManualOrderFlags[item.sku] === 'ordered' ? 'ordered' :
             itemManualOrderFlags[item.sku] === 'dropship' ? 'dropship' : null)
      }));

      try {
        const response = await fetch('/api/fulfillment-logs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({
            orderId: order?.bigcommerceOrderId || orderId,
            items: fulfillmentItems,
            status: 'incomplete',
            completedBy: user?.id || 'unknown'
          })
        });

        if (!response.ok) {
          throw new Error('Failed to create fulfillment log');
        }

        // Update local state
        if (flag !== 'clear') {
          setItemManualOrderFlags(prev => ({ ...prev, [sku]: flag }));
        }

        toast({
          title: flag === 'needs_ordering' ? "Flagged for Ordering" : 
                flag === 'ordered' ? "Marked as Ordered" : 
                flag === 'dropship' ? "Marked as Dropship" : "Flag Cleared",
          description: `Item SKU ${sku} ${flag === 'needs_ordering' ? 'flagged as needs ordering' : 
                                         flag === 'ordered' ? 'marked as ordered' : 
                                         flag === 'dropship' ? 'marked as dropship' : 'flag cleared'}`,
          variant: "default"
        });

        // Invalidate the fulfillment logs query to refresh the data
        queryClient.invalidateQueries({ queryKey: [`/api/fulfillment-logs/order/${orderId}`] });
        return;
      } catch (error) {
        console.error('Error creating fulfillment log:', error);
        toast({
          title: "Error",
          description: "Failed to update manual order flag",
          variant: "destructive"
        });
        return;
      }
    }

    const latestLogId = existingLogs[0].id;
    
    // Convert flag format for API ('needs_ordering' -> 'needs-ordering')
    const apiFlag = flag === 'needs_ordering' ? 'needs-ordering' : 
                    flag === 'ordered' ? 'ordered' :
                    flag === 'dropship' ? 'dropship' : null;

    try {
      // Update in database
      const response = await fetch(`/api/fulfillment-logs/${latestLogId}/item/${sku}/manual-order-flag`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ manualOrderFlag: apiFlag })
      });

      if (!response.ok) {
        throw new Error('Failed to update manual order flag');
      }

      // Update local state
      if (flag === 'clear') {
        setItemManualOrderFlags(prev => {
          const newFlags = { ...prev };
          delete newFlags[sku];
          return newFlags;
        });
        toast({
          title: "Flag Cleared",
          description: `Manual order flag cleared for SKU ${sku}`,
          variant: "default"
        });
      } else {
        setItemManualOrderFlags(prev => ({ ...prev, [sku]: flag }));
        const message = flag === 'needs_ordering' 
          ? `Item SKU ${sku} flagged as needs ordering`
          : flag === 'dropship'
          ? `Item SKU ${sku} marked as dropship`
          : `Item SKU ${sku} marked as ordered`;
        toast({
          title: flag === 'needs_ordering' ? "Flagged for Ordering" : 
                flag === 'dropship' ? "Marked as Dropship" : "Marked as Ordered",
          description: message,
          variant: "default"
        });
      }

      // Invalidate the fulfillment logs query to refresh the data
      queryClient.invalidateQueries({ queryKey: [`/api/fulfillment-logs/order/${orderId}`] });
    } catch (error) {
      console.error('Error updating manual order flag:', error);
      toast({
        title: "Error",
        description: "Failed to update manual order flag",
        variant: "destructive"
      });
    }
  };

  const handleOrderRefund = () => {
    refundOrderMutation.mutate();
  };

  // Auto-focus the manual barcode input when the page loads
  useEffect(() => {
    if (manualBarcodeRef.current && order) {
      manualBarcodeRef.current.focus();
    }
  }, [order]);

  // Determine source route based on referrer or URL parameters
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const fromParam = urlParams.get('from');
    
    if (fromParam === 'partial') {
      setSourceRoute("/partial-orders");
    } else if (fromParam === 'history') {
      setSourceRoute("/history");
    } else if (fromParam === 'search') {
      setSourceRoute("/search");
    } else {
      // Default to search, which is the most common entry point
      setSourceRoute("/search");
    }
  }, []);

  // Restore previous fulfillment progress for incomplete orders
  useEffect(() => {
    if (existingLogs.length > 0 && order) {
      const latestLog = existingLogs[0]; // Get the most recent log
      if ((latestLog.status === 'partial' || latestLog.status === 'incomplete' || latestLog.status === 'new') && latestLog.items && Array.isArray(latestLog.items)) {
        const restoredScanned: Record<string, number> = {};
        const restoredManual: Record<string, number> = {};
        const restoredFlags: Record<string, 'needs_ordering' | 'ordered' | null> = {};
        
        // Initialize all order items to 0 first
        order.items.forEach(orderItem => {
          restoredScanned[orderItem.sku] = 0;
          restoredManual[orderItem.sku] = 0;
        });
        
        // Then restore quantities and manual order flags from the log
        latestLog.items.forEach((item: FulfillmentItem) => {
          if (item.sku && typeof item.scanned === 'number' && typeof item.manual === 'number') {
            restoredScanned[item.sku] = item.scanned || 0;
            restoredManual[item.sku] = item.manual || 0;
            
            // Restore manual order flag if it exists
            if (item.manualOrderFlag) {
              // Convert 'needs-ordering' to 'needs_ordering' for consistency
              const flag = item.manualOrderFlag === 'needs-ordering' ? 'needs_ordering' : 
                          item.manualOrderFlag === 'ordered' ? 'ordered' : null;
              if (flag) {
                restoredFlags[item.sku] = flag;
              }
            }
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
        
        // Always restore manual order flags if any exist
        if (Object.keys(restoredFlags).length > 0) {
          setItemManualOrderFlags(restoredFlags);
        }
      }
    }
  }, [existingLogs, order, toast]);

  // Initialize communication status from order data
  useEffect(() => {
    if (order && order.communicationStatus) {
      setCommunicationStatus(order.communicationStatus);
    }
  }, [order]);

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
      {/* B2B Order Banner */}
      {isB2BOrder && (
        <Card className="border-indigo-500 bg-indigo-50 rounded-xl shadow-lg p-4 mb-6">
          <CardContent className="pt-4 pb-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center text-indigo-800">
                <Package className="text-2xl mr-3" />
                <div>
                  <h3 className="text-lg font-bold">B2B Order</h3>
                  <p className="text-sm text-indigo-700">This order has an associated B2B invoice.</p>
                </div>
              </div>
              <Button 
                variant="outline" 
                size="sm" 
                className="border-indigo-200 text-indigo-700 hover:bg-indigo-100"
                onClick={() => setLocation(`/b2b-admin?orderNumber=${orderId}`)}
              >
                View Invoice <ChevronRight size={16} className="ml-1" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Completion Banner for Shipped/Completed Orders */}
      {isCompleted && (
        <Card className="border-green-500 bg-green-50 rounded-xl shadow-lg p-4 mb-6">
          <CardContent className="pt-4">
            <div className="flex items-center justify-center mb-4">
              <div className="flex items-center text-green-800">
                <i className="fas fa-check-circle text-2xl mr-3"></i>
                <div>
                  <h3 className="text-lg font-bold">Order {orderStatus}</h3>
                  <p className="text-sm">This order has been processed but can still be edited if needed</p>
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
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-2xl font-bold text-secondary">
                <a 
                  href={`https://store-js3ghti4c3.mybigcommerce.com/manage/orders?viewId=${order.bigcommerceOrderId}&orderTo=${order.bigcommerceOrderId}&orderFrom=${order.bigcommerceOrderId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 hover:underline transition-colors"
                >
                  Order #{order.bigcommerceOrderId}
                </a>
              </h2>
              <p className="text-gray-600">Customer: {order.customerName}</p>
            </div>
            <div className="flex gap-2">
              <Button 
                onClick={() => setLocation("/partial-orders")} 
                variant="outline"
                size="sm"
                className="text-secondary border-secondary/20 hover:bg-secondary/5"
              >
                <i className="fas fa-arrow-left mr-2"></i>Back
              </Button>

              {/* Consolidated Actions Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    className="text-secondary border-secondary/20 hover:bg-secondary/5"
                    data-testid="actions-dropdown"
                  >
                    <MoreVertical size={16} className="mr-2" />
                    Actions
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  {/* Edit Order Option (for manual Shopify orders only) */}
                  {orderId.startsWith('SHOPIFY-') && (
                    <>
                      <DropdownMenuItem
                        onClick={() => {
                          setIsEditingOrder(true);
                          setEditableOrder({
                            ...order,
                            items: order?.items?.map(item => ({ ...item })) || []
                          });
                        }}
                        className="text-blue-600"
                      >
                        <Package size={16} className="mr-2" />
                        Edit Order Details
                      </DropdownMenuItem>
                      <div className="my-1 h-px bg-gray-200" />
                    </>
                  )}
                  
                  {/* Order Completion Actions */}
                  <DropdownMenuItem
                    onClick={() => setShowMarkCompleteDialog(true)}
                    className="text-green-600"
                    disabled={markCompleteMutation.isPending}
                  >
                    <CheckCircle size={16} className="mr-2" />
                    Mark Order Complete
                  </DropdownMenuItem>
                  
                  <DropdownMenuItem
                    onClick={() => setShowRefundOrderDialog(true)}
                    className="text-orange-600"
                    disabled={refundOrderMutation.isPending}
                  >
                    <RefreshCw size={16} className="mr-2" />
                    Mark Order as Refunded
                  </DropdownMenuItem>
                  
                  <DropdownMenuItem
                    onClick={() => setShowDeleteOrderDialog(true)}
                    className="text-red-600"
                    disabled={deleteOrderMutation.isPending}
                  >
                    <Trash2 size={16} className="mr-2" />
                    Delete Order
                  </DropdownMenuItem>

                  {/* Separator */}
                  <div className="my-1 h-px bg-gray-200" />

                  {/* Packing Slip */}
                  <DropdownMenuItem asChild className="text-blue-600 cursor-pointer">
                    <a
                      href={`/packing-slip/${orderId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center w-full"
                    >
                      <Printer size={16} className="mr-2" />
                      Print Packing Slip
                    </a>
                  </DropdownMenuItem>
                  
                  {/* Separator */}
                  <div className="my-1 h-px bg-gray-200" />
                  
                  {/* Bulk Manual Order Flags */}
                  <DropdownMenuItem
                    onClick={() => {
                      toast({
                        title: "Manual Order Flags",
                        description: "This feature is available on the order detail page after completion",
                        variant: "default"
                      });
                    }}
                    className="text-orange-600"
                  >
                    <AlertTriangle size={16} className="mr-2" />
                    Flag All Items Need Ordering
                  </DropdownMenuItem>
                  
                  <DropdownMenuItem
                    onClick={() => {
                      toast({
                        title: "Manual Order Flags",
                        description: "This feature is available on the order detail page after completion",
                        variant: "default"
                      });
                    }}
                    className="text-green-600"
                  >
                    <CheckCircle size={16} className="mr-2" />
                    Mark All Items Ordered
                  </DropdownMenuItem>
                  
                  <DropdownMenuItem
                    onClick={() => {
                      toast({
                        title: "Manual Order Flags",
                        description: "This feature is available on the order detail page after completion",
                        variant: "default"
                      });
                    }}
                    className="text-gray-600"
                  >
                    <X size={16} className="mr-2" />
                    Clear All Manual Order Flags
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

            </div>
          </div>

          {/* Alert Dialogs for Actions */}
          <AlertDialog open={showMarkCompleteDialog} onOpenChange={setShowMarkCompleteDialog}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Mark Order as Complete</AlertDialogTitle>
                <AlertDialogDescription>
                  This will create a new fulfillment record marking all items in order #{order.bigcommerceOrderId} as complete. 
                  This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleMarkComplete} className="bg-green-600 hover:bg-green-700">
                  Mark Complete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog open={showRefundOrderDialog} onOpenChange={setShowRefundOrderDialog}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Mark Order as Refunded</AlertDialogTitle>
                <AlertDialogDescription>
                  This will mark the entire order #{order.bigcommerceOrderId} as refunded and create a fulfillment record with "refunded" status. 
                  All items in this order will be marked as refunded. This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleOrderRefund} className="bg-orange-600 hover:bg-orange-700">
                  Mark Order as Refunded
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog open={showDeleteOrderDialog} onOpenChange={setShowDeleteOrderDialog}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete Order</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently delete all fulfillment records for order #{order.bigcommerceOrderId}. 
                  This action cannot be undone and will remove all scanning history for this order.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleDeleteOrder} className="bg-red-600 hover:bg-red-700">
                  Delete Order
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* Compact Order Details */}
          {order.bigcommerceData && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4 text-sm text-gray-600 border-t pt-3">
              {order.bigcommerceData.orderDetails?.date_created && (
                <div className="flex items-center">
                  <i className="fas fa-calendar-alt text-gray-500 mr-2 w-4"></i>
                  <span>
                    {format(new Date(order.bigcommerceData.orderDetails.date_created), "MMM dd, yyyy")}
                  </span>
                </div>
              )}
              {order.bigcommerceData.orderDetails?.status && (
                <div className="flex items-center">
                  <i className="fas fa-info-circle text-gray-500 mr-2 w-4"></i>
                  <span>{order.bigcommerceData.orderDetails.status}</span>
                </div>
              )}
              <div className="flex items-center">
                <i className="fas fa-truck text-gray-500 mr-2 w-4"></i>
                <span>
                  {order.bigcommerceData.shippingAddresses?.[0]?.shipping_method || 
                   order.bigcommerceData.shipments?.[0]?.shipping_provider || 
                   order.bigcommerceData.shipments?.[0]?.shipping_method || 
                   'Not specified'}
                </span>
              </div>
            </div>
          )}
          
          <ProgressBar 
            completed={getCompletedItems()} 
            total={order.items.length} 
          />
        </CardContent>
      </Card>

      {/* Scanner Zone - Only show for non-blocked orders */}
      {!isBlocked && (
        <Card className="bg-surface rounded-xl shadow-lg p-4 mb-6">
          <CardContent className="pt-4">
            {/* Scanner Type Toggle */}
            <ScannerInput
              onScanSuccess={handleProductScan}
              placeholder="Ready to scan next item"
              className="mb-4"
            />

            {/* Manual Barcode Input - Only for manual entry */}
            <div className="mb-3">
              <Input
                id="manual-barcode"
                ref={manualBarcodeRef}
                type="text"
                value={manualBarcode}
                onChange={(e) => setManualBarcode(e.target.value)}
                onKeyPress={handleManualBarcodeKeyPress}
                placeholder="Manual barcode entry - use Search button (Enter disabled)"
                className="w-full text-lg py-3 px-4 border-2 border-gray-300 focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-lg"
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
      {isEditingOrder ? (
        <Card className="bg-surface rounded-xl shadow-lg p-6 mb-6">
          <CardContent className="pt-4">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-semibold text-secondary">Edit Order Details</h3>
              <div className="space-x-2">
                <Button
                  onClick={() => {
                    setIsEditingOrder(false);
                    setEditableOrder(null);
                  }}
                  variant="outline"
                  size="sm"
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    if (editableOrder) {
                      updateOrderMutation.mutate({
                        customerName: editableOrder.customerName,
                        dateCreated: editableOrder.dateCreated,
                        items: editableOrder.items
                      });
                    }
                  }}
                  size="sm"
                  className="bg-green-600 hover:bg-green-700"
                  disabled={updateOrderMutation.isPending}
                >
                  {updateOrderMutation.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </div>
            
            {/* Order Info Editing */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div>
                <Label htmlFor="customerName">Customer Name</Label>
                <Input
                  id="customerName"
                  value={editableOrder?.customerName || ''}
                  onChange={(e) => setEditableOrder((prev: any) => prev ? { ...prev, customerName: e.target.value } : null)}
                />
              </div>
              <div>
                <Label htmlFor="orderDate">Order Date</Label>
                <Input
                  id="orderDate"
                  type="date"
                  value={editableOrder?.dateCreated ? new Date(editableOrder.dateCreated).toISOString().split('T')[0] : ''}
                  onChange={(e) => setEditableOrder((prev: any) => prev ? { ...prev, dateCreated: e.target.value } : null)}
                />
              </div>
            </div>
            
            {/* Items Editing */}
            <div className="space-y-4">
              <h4 className="text-lg font-semibold">Order Items</h4>
              {editableOrder?.items?.map((item: any, index: number) => (
                <div key={index} className="bg-white dark:bg-gray-800 p-4 rounded-lg border">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div>
                      <Label htmlFor={`sku-${index}`}>SKU</Label>
                      <Input
                        id={`sku-${index}`}
                        value={item.sku || ''}
                        onChange={(e) => {
                          const newItems = [...editableOrder.items];
                          newItems[index] = { ...newItems[index], sku: e.target.value };
                          setEditableOrder((prev: any) => prev ? { ...prev, items: newItems } : null);
                        }}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <Label htmlFor={`name-${index}`}>Product Name</Label>
                      <Input
                        id={`name-${index}`}
                        value={item.name || ''}
                        onChange={(e) => {
                          const newItems = [...editableOrder.items];
                          newItems[index] = { ...newItems[index], name: e.target.value };
                          setEditableOrder((prev: any) => prev ? { ...prev, items: newItems } : null);
                        }}
                      />
                    </div>
                    <div>
                      <Label htmlFor={`quantity-${index}`}>Quantity</Label>
                      <div className="flex items-center space-x-2">
                        <Input
                          id={`quantity-${index}`}
                          type="number"
                          min="1"
                          value={item.quantity || 1}
                          onChange={(e) => {
                            const newItems = [...editableOrder.items];
                            newItems[index] = { ...newItems[index], quantity: parseInt(e.target.value) || 1 };
                            setEditableOrder((prev: any) => prev ? { ...prev, items: newItems } : null);
                          }}
                        />
                        {editableOrder.items.length > 1 && (
                          <Button
                            onClick={() => {
                              const newItems = editableOrder.items.filter((_: any, i: number) => i !== index);
                              setEditableOrder((prev: any) => prev ? { ...prev, items: newItems } : null);
                            }}
                            variant="outline"
                            size="sm"
                            className="text-red-600"
                          >
                            <X size={16} />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              <Button
                onClick={() => {
                  const newItem = { sku: '', name: '', quantity: 1 };
                  setEditableOrder((prev: any) => prev ? { 
                    ...prev, 
                    items: [...prev.items, newItem] 
                  } : null);
                }}
                variant="outline"
                className="w-full"
              >
                <Package size={16} className="mr-2" />
                Add Item
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <ProductTable
          items={order.items}
          scannedItems={scannedItems}
          manualQuantities={manualQuantities}
          onQuantityChange={isBlocked ? () => {} : handleQuantityChange}
          getTotalQuantity={getTotalQuantity}
          disabled={isBlocked}
          onScannedQuantityClick={isBlocked ? undefined : handleScannedQuantityClick}
          bigcommerceProducts={order.bigcommerceData?.products || []}
          refundedItems={refundedItems}
          onItemRefund={isBlocked ? undefined : handleItemRefund}
          productDetails={productDetails}
          onItemManualOrderFlag={isBlocked ? undefined : handleItemManualOrderFlag}
          itemManualOrderFlags={itemManualOrderFlags}
        />
      )}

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
              onChange={isBlocked ? () => {} : (e) => setNotes(e.target.value)}
              placeholder={isBlocked ? "Order notes (read-only)" : "Add any notes about this order fulfillment..."}
              className={`w-full h-24 p-3 border-2 ${isBlocked ? 'border-gray-200 bg-gray-50' : 'border-gray-300 focus:border-primary focus:ring-2 focus:ring-primary/20'} rounded-lg resize-none`}
              maxLength={500}
              disabled={isBlocked}
            />
            <div className="text-sm text-gray-500">
              {notes.length}/500 characters
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Communication Status Section */}
      <Card className="bg-surface rounded-xl shadow-lg p-4 mt-6">
        <CardContent className="pt-4">
          <div className="space-y-3">
            <Label htmlFor="communication-status" className="text-lg font-semibold text-secondary">
              <i className="fas fa-comments text-primary mr-2"></i>
              Communication Status
            </Label>
            <Select 
              value={communicationStatus} 
              onValueChange={(value) => {
                setCommunicationStatus(value);
                communicationStatusMutation.mutate(value);
              }}
              disabled={communicationStatusMutation.isPending}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select communication status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Not Contacted">Not Contacted</SelectItem>
                <SelectItem value="Customer Contacted">Customer Contacted</SelectItem>
                <SelectItem value="Awaiting Response">Awaiting Response</SelectItem>
                <SelectItem value="Manual Verification Required">Manual Verification Required</SelectItem>
              </SelectContent>
            </Select>
            {communicationStatusMutation.isPending && (
              <div className="text-sm text-gray-500">
                <i className="fas fa-spinner fa-spin mr-1"></i>
                Updating status...
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Order Status Message - Only show for non-blocked orders */}
      {!isBlocked && (() => {
        const status = getOrderCompletionStatus();
        const hasOverscan = order?.items.some(item => getTotalQuantity(item.sku) > item.quantity);
        return (
          <div className={`mt-4 p-4 rounded-lg text-center ${
            status.canComplete 
              ? 'bg-green-50 border border-green-200 text-green-800' 
              : hasOverscan 
                ? 'bg-red-50 border border-red-200 text-red-800'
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
      {existingLogs.length > 1 && existingLogs.some(log => log.status === 'partial' || log.status === 'incomplete' || log.status === 'new') && (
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
                    case 'new':
                      return { icon: 'fas fa-star', color: 'text-blue-600', label: 'New' };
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
        sourceRoute={sourceRoute}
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
          modalType="set"
        />
      )}

      <ErrorModal
        isOpen={showErrorModal}
        onClose={() => {
          setShowErrorModal(false);
          setErrorBarcode("");
        }}
        barcode={errorBarcode}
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
