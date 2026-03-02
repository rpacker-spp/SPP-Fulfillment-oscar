import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { isUnauthorizedError } from "@/lib/authUtils";
import ScannerInput from "@/components/scanner-input";
import MobileHeader from "@/components/mobile-header";
import { useIsMobile } from "@/hooks/use-mobile";
import type { FulfillmentLog, FulfillmentItem } from "@shared/schema";
import { format } from "date-fns";
import { formatAustralianDate, parseAustralianDate, getTodayAustralian, isoToAustralianDate, australianToHtmlDate, htmlToAustralianDate } from "@/utils/date-utils";
import { SlideIn, HoverLift, PulseEffect, LoadingDots } from "@/components/micro-interactions";
import { useTitle } from "@/hooks/useTitle";
import { apiRequest } from "@/lib/queryClient";
import { Plus, X, ShoppingBag, Building2 } from "lucide-react";

interface ManualOrderItem {
  sku: string;
  productName: string;
  quantity: number;
}

interface ManualShopifyOrder {
  orderId: string;
  orderDate: string;
  items: ManualOrderItem[];
  notes: string;
}

export default function OrderSearch() {
  const [orderNumber, setOrderNumber] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [, setLocation] = useLocation();
  
  // Manual Shopify order state
  const [showManualOrderModal, setShowManualOrderModal] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null); // Track which order is being edited
  const [manualOrderId, setManualOrderId] = useState("");
  const [manualOrderDate, setManualOrderDate] = useState(() => getTodayAustralian());
  const [manualOrderItems, setManualOrderItems] = useState<ManualOrderItem[]>([
    { sku: "", productName: "", quantity: 1 }
  ]);
  const [manualOrderNotes, setManualOrderNotes] = useState("");
  
  useTitle("Search Orders");
  const { toast } = useToast();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const isMobile = useIsMobile();
  const orderInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  // Manual Shopify order creation/update mutation
  const createManualOrderMutation = useMutation({
    mutationFn: async (orderData: { orderId: string; orderDate: string; items: FulfillmentItem[]; notes?: string; isEdit?: boolean }) => {
      const fullOrderId = `SHOPIFY-${orderData.orderId}`;
      
      if (orderData.isEdit) {
        // Update existing order
        return await apiRequest('PUT', `/api/fulfillment-logs/${editingOrderId}`, {
          orderId: fullOrderId,
          orderDate: orderData.orderDate,
          items: orderData.items,
          status: 'partial',
          notes: orderData.notes || `Manual Shopify order entry: ${orderData.orderId}`
        });
      } else {
        // Create new order
        return await apiRequest('POST', '/api/fulfillment-logs', {
          orderId: fullOrderId,
          orderDate: orderData.orderDate,
          items: orderData.items,
          status: 'partial',
          notes: orderData.notes || `Manual Shopify order entry: ${orderData.orderId}`
        });
      }
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      toast({
        title: "Success",
        description: "Manual Shopify order has been added successfully.",
      });
      setShowManualOrderModal(false);
      resetManualOrderForm();
      
      // Redirect to fulfillment page for the newly created order
      const shopifyOrderId = `SHOPIFY-${manualOrderId.trim()}`;
      setLocation(`/order/${shopifyOrderId}?from=manual`);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create manual order",
        variant: "destructive",
      });
    }
  });

  // Helper functions for manual order management - memoized to prevent re-renders
  const addManualOrderItem = useCallback(() => {
    setManualOrderItems(prevItems => [...prevItems, { sku: "", productName: "", quantity: 1 }]);
  }, []);

  const removeManualOrderItem = useCallback((index: number) => {
    setManualOrderItems(prevItems => {
      if (prevItems.length > 1) {
        return prevItems.filter((_, i) => i !== index);
      }
      return prevItems;
    });
  }, []);

  const updateManualOrderItem = useCallback((index: number, field: keyof ManualOrderItem, value: string | number) => {
    setManualOrderItems(prevItems => {
      const updatedItems = [...prevItems];
      updatedItems[index] = { ...updatedItems[index], [field]: value };
      return updatedItems;
    });
  }, []);

  const resetManualOrderForm = useCallback(() => {
    setEditingOrderId(null);
    setManualOrderId("");
    setManualOrderDate(getTodayAustralian());
    setManualOrderItems([{ sku: "", productName: "", quantity: 1 }]);
    setManualOrderNotes("");
  }, []);

  // Function to populate form with existing order data for editing
  const populateFormForEdit = useCallback(async (orderId: string) => {
    try {
      // Fetch order details
      const orderResponse = await apiRequest('GET', `/api/orders/${orderId}`);
      const logResponse = await apiRequest('GET', `/api/fulfillment-logs/order/${orderId}`);
      
      if (orderResponse && logResponse && Array.isArray(logResponse) && logResponse.length > 0) {
        const order = orderResponse as any;
        const log = logResponse[0] as any;
        
        // Extract order ID without SHOPIFY- prefix
        const cleanOrderId = order.bigcommerceOrderId.replace('SHOPIFY-', '');
        
        setEditingOrderId(orderId);
        setManualOrderId(cleanOrderId);
        
        // Set order date from the actual order creation date in Australian format
        const orderDate = new Date(order.dateCreated || order.createdAt);
        setManualOrderDate(formatAustralianDate(orderDate));
        
        // Populate items from fulfillment log
        const existingItems = log.items.map((item: any) => ({
          sku: item.sku || '',
          productName: item.name || '',
          quantity: item.expected || item.total || 1
        }));
        
        setManualOrderItems(existingItems);
        setManualOrderNotes(log.notes || '');
        setShowManualOrderModal(true);
      }
    } catch (error) {
      console.error('Error loading order for edit:', error);
      toast({
        title: "Error",
        description: "Failed to load order details for editing.",
        variant: "destructive"
      });
    }
  }, [toast]);

  // Fetch recent fulfillment logs
  const { data: recentLogs = [] } = useQuery<FulfillmentLog[]>({
    queryKey: ["/api/fulfillment-logs"],
    queryFn: async () => {
      const response = await fetch("/api/fulfillment-logs");
      if (!response.ok) {
        throw new Error("Failed to fetch fulfillment logs");
      }
      return response.json();
    },
    enabled: isAuthenticated
  });

  const { data: b2bOrderData } = useQuery<{ orderIds: number[] }>({
    queryKey: ["/api/b2b-admin/b2b-order-ids"],
    staleTime: 5 * 60 * 1000,
    enabled: isAuthenticated
  });

  const b2bOrderIds = new Set(b2bOrderData?.orderIds || []);

  const handleSubmitManualOrder = useCallback(() => {
    // Validation
    if (!manualOrderId.trim()) {
      toast({
        title: "Validation Error",
        description: "Please enter an order ID",
        variant: "destructive",
      });
      return;
    }

    const validItems = manualOrderItems.filter(item => item.sku.trim() && item.quantity > 0);
    if (validItems.length === 0) {
      toast({
        title: "Validation Error", 
        description: "Please add at least one valid item (SKU and quantity)",
        variant: "destructive",
      });
      return;
    }

    // Check if order already exists in fulfillment logs
    const orderId = `SHOPIFY-${manualOrderId.trim()}`;
    const existingOrder = recentLogs.find(log => log.orderId === orderId);
    
    if (existingOrder) {
      toast({
        title: "Order Already Exists",
        description: `Order ${manualOrderId.trim()} already exists in the fulfillment logs.`,
        variant: "destructive"
      });
      return;
    }

    // Convert to FulfillmentItem format
    const fulfillmentItems: FulfillmentItem[] = validItems.map(item => ({
      sku: item.sku.trim(),
      name: item.productName.trim() || item.sku.trim(),
      expected: item.quantity,
      scanned: 0,
      manual: 0,
      manualOrderFlag: 'needs-ordering'
    }));

    createManualOrderMutation.mutate({
      orderId: manualOrderId.trim(),
      orderDate: manualOrderDate,
      items: fulfillmentItems,
      notes: manualOrderNotes.trim(),
      isEdit: !!editingOrderId
    });
  }, [manualOrderId, manualOrderItems, manualOrderNotes, createManualOrderMutation, toast, recentLogs]);

  // Get the 5 most recent orders (unique by order ID, showing only latest status)
  const recentOrders = (() => {
    const orderMap = new Map<string, FulfillmentLog>();
    
    // Sort all logs by timestamp descending first
    const sortedLogs = recentLogs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    
    // Keep only the latest entry for each order ID
    sortedLogs.forEach(log => {
      if (!orderMap.has(log.orderId)) {
        orderMap.set(log.orderId, log);
      }
    });
    
    // Convert back to array and take the 5 most recent
    return Array.from(orderMap.values())
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 5);
  })();

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'fulfilled':
        return (
          <Badge className="bg-green-100 text-green-800">
            <i className="fas fa-check-circle mr-1"></i>Completed
          </Badge>
        );
      case 'refunded':
        return (
          <Badge className="bg-red-100 text-red-800">
            <i className="fas fa-undo mr-1"></i>Refunded
          </Badge>
        );
      case 'incomplete':
        return (
          <Badge className="bg-orange-100 text-orange-800">
            <i className="fas fa-pause-circle mr-1"></i>Incomplete
          </Badge>
        );
      case 'partial':
        return (
          <Badge className="bg-yellow-100 text-yellow-800">
            <i className="fas fa-exclamation-circle mr-1"></i>Partial
          </Badge>
        );
      case 'error':
        return (
          <Badge className="bg-red-100 text-red-800">
            <i className="fas fa-times-circle mr-1"></i>Error
          </Badge>
        );
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getTotalItems = (log: FulfillmentLog) => {
    return log.items.length;
  };

  // Auto-focus the order input when the page loads
  useEffect(() => {
    if (orderInputRef.current) {
      orderInputRef.current.focus();
    }
  }, []);

  // Check for edit order parameter in URL
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const editOrderId = urlParams.get('editOrder');
    
    if (editOrderId && editOrderId.startsWith('SHOPIFY-')) {
      // Trigger edit functionality
      populateFormForEdit(editOrderId);
      // Clear the parameter from URL
      const url = new URL(window.location.href);
      url.searchParams.delete('editOrder');
      window.history.replaceState({}, '', url.toString());
    }
  }, [populateFormForEdit]);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      toast({
        title: "Unauthorized",
        description: "You are logged out. Logging in again...",
        variant: "destructive",
      });
      setTimeout(() => {
        window.location.href = "/api/login";
      }, 500);
      return;
    }
  }, [isAuthenticated, authLoading, toast]);

  const [showOrderChoiceModal, setShowOrderChoiceModal] = useState(false);
  const [orderChoices, setOrderChoices] = useState<Array<{type: 'bigcommerce' | 'shopify', orderId: string, displayName: string}>>([]);
  const [lastSearchedOrder, setLastSearchedOrder] = useState<string | null>(null);

  const handleSearchOrder = async () => {
    if (!orderNumber.trim()) {
      toast({
        title: "Order Number Required",
        description: "Please enter an order number to search.",
        variant: "destructive"
      });
      return;
    }

    setIsLoading(true);
    setLastSearchedOrder(null);
    try {
      const searchNumber = orderNumber.trim();
      setLastSearchedOrder(searchNumber);
      const choices = [];

      // Search for BigCommerce orders (limited to last 6 months)
      try {
        const bcResponse = await fetch(`/api/orders/${searchNumber}`);
        if (bcResponse.ok) {
          const bcOrder = await bcResponse.json();
          
          // Check if the order is within last 12 months (extended for better coverage)
          const twelveMonthsAgo = new Date();
          twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);
          const orderDate = new Date(bcOrder.dateCreated || bcOrder.createdAt);
          
          console.log(`Order ${searchNumber} date check:`, {
            orderDate: orderDate.toISOString(),
            twelveMonthsAgo: twelveMonthsAgo.toISOString(),
            isWithinRange: orderDate >= twelveMonthsAgo
          });
          
          if (orderDate >= twelveMonthsAgo) {
            choices.push({
              type: 'bigcommerce' as const,
              orderId: searchNumber,
              displayName: `BigCommerce Order #${searchNumber}`
            });
          }
        }
      } catch (error) {
        // BigCommerce order not found, continue
      }

      // Search for Shopify orders in fulfillment logs (check backend directly)
      const shopifyOrderId = `SHOPIFY-${searchNumber}`;
      try {
        const shopifyLogResponse = await fetch(`/api/fulfillment-logs/order/${shopifyOrderId}`);
        if (shopifyLogResponse.ok) {
          const shopifyLogs = await shopifyLogResponse.json();
          if (shopifyLogs && shopifyLogs.length > 0) {
            choices.push({
              type: 'shopify' as const,
              orderId: shopifyOrderId,
              displayName: `Manual Shopify Order #${searchNumber}`
            });
          }
        }
      } catch (error) {
        // Shopify order not found, continue
      }

      if (choices.length === 0) {
        toast({
          title: "Order Not Found",
          description: `Order ${searchNumber} was not found in BigCommerce (last 12 months) or Shopify orders.`,
          variant: "destructive"
        });
        return;
      }

      if (choices.length === 1) {
        // Only one order found, proceed directly
        await handleOrderChoice(choices[0]);
      } else {
        // Multiple orders found, show choice modal
        setOrderChoices(choices);
        setShowOrderChoiceModal(true);
      }
    } catch (error) {
      console.error("Error searching order:", error);
      toast({
        title: "Search Failed",
        description: error instanceof Error ? error.message : "Failed to search for order. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleOrderChoice = async (choice: {type: 'bigcommerce' | 'shopify', orderId: string}) => {
    try {
      if (choice.type === 'bigcommerce') {
        // Handle BigCommerce order
        const response = await fetch(`/api/orders/${choice.orderId}`);
        if (!response.ok) {
          throw new Error(`Failed to fetch BigCommerce order: ${response.status}`);
        }
        
        const order = await response.json();
        
        // Check if order has been completed
        const logsResponse = await fetch(`/api/fulfillment-logs/order/${choice.orderId}`);
        if (logsResponse.ok) {
          const logs = await logsResponse.json();
          const completedLog = logs.find((log: any) => log.status === 'fulfilled');
          
          if (completedLog) {
            toast({
              title: "Order Complete",
              description: `Order ${choice.orderId} has already been completed and fulfilled.`,
              variant: "default"
            });
            setLocation(`/history/${order.bigcommerceOrderId}`);
            return;
          }
        }
        
        setLocation(`/order/${order.bigcommerceOrderId}?from=search`);
      } else {
        // Handle Shopify order
        setLocation(`/order/${choice.orderId}?from=search`);
      }
    } catch (error) {
      console.error("Error handling order choice:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to load order. Please try again.",
        variant: "destructive"
      });
    }
  };

  const handleScanSuccess = (scannedValue: string) => {
    setOrderNumber(scannedValue);
    // Automatically search when scanned
    setTimeout(() => handleSearchOrder(), 100);
  };

  const handleClearOrder = () => {
    setOrderNumber("");
    if (orderInputRef.current) {
      orderInputRef.current.focus();
    }
  };

  if (isMobile) {
    return (
      <div className="min-h-screen bg-background">
        <MobileHeader title="Search Orders" showBackButton />
        
        <div className="p-4">
          <SlideIn direction="up" delay={100}>
            <PulseEffect trigger={isLoading}>
              <ScannerInput
                onScanSuccess={handleScanSuccess}
                placeholder="Scan order barcode or enter manually below"
                className="mb-6"
                showCameraOption={true}
                autoSearch={true}
              />
            </PulseEffect>
          </SlideIn>

          <div className="space-y-4">
            <SlideIn direction="up" delay={200}>
              <div>
                <Label htmlFor="orderNumber" className="block text-base font-medium text-secondary mb-2">
                  Order Number
                </Label>
                <HoverLift intensity="light">
                  <div className="flex space-x-2">
                    <Input
                      ref={orderInputRef}
                      id="orderNumber"
                      type="text"
                      value={orderNumber}
                      onChange={(e) => setOrderNumber(e.target.value)}
                      placeholder="Enter order number..."
                      className="flex-1 transition-all duration-200 focus:scale-105"
                      autoFocus
                    />
                    {orderNumber && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleClearOrder}
                        className="px-3 transition-all duration-200 hover:scale-110"
                      >
                        <i className="fas fa-times"></i>
                      </Button>
                    )}
                  </div>
                </HoverLift>
              </div>
            </SlideIn>

            {lastSearchedOrder && b2bOrderIds.has(parseInt(lastSearchedOrder)) && (
              <SlideIn direction="up" delay={250}>
                <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 flex items-center gap-3">
                  <div className="bg-indigo-100 p-2 rounded-full">
                    <Building2 className="h-5 w-5 text-indigo-600" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-indigo-900">B2B Order</p>
                    <p className="text-xs text-indigo-700">This is a B2B order with an associated invoice.</p>
                  </div>
                  <Link href="/b2b-admin">
                    <Button variant="ghost" size="sm" className="text-indigo-600 hover:text-indigo-700 hover:bg-indigo-100 p-0 h-auto font-semibold">
                      View in B2B Admin →
                    </Button>
                  </Link>
                </div>
              </SlideIn>
            )}
            
            <SlideIn direction="up" delay={300}>
              <Button 
                onClick={handleSearchOrder} 
                disabled={!orderNumber.trim() || isLoading}
                className="w-full h-12 text-lg transition-all duration-200 hover:scale-105 active:scale-95"
              >
                {isLoading ? (
                  <>
                    <LoadingDots className="mr-2" />
                    Searching...
                  </>
                ) : (
                  <>
                    <i className="fas fa-search mr-2"></i>
                    Search Order
                  </>
                )}
              </Button>
            </SlideIn>
          </div>

          {/* Action Buttons - Mobile */}
          <div className="mt-6 space-y-3">
            <Link href="/partial-orders">
              <Button className="w-full bg-yellow-600 hover:bg-yellow-700 text-white font-semibold py-3 rounded-lg shadow-md hover:shadow-lg transition-all duration-200">
                <i className="fas fa-exclamation-circle mr-2"></i>View Partial Orders
              </Button>
            </Link>

            <Dialog open={showManualOrderModal} onOpenChange={setShowManualOrderModal}>
              <DialogTrigger asChild>
                <Button className="w-full bg-green-600 hover:bg-green-700 text-white font-semibold py-3 rounded-lg shadow-md hover:shadow-lg transition-all duration-200">
                  <ShoppingBag className="mr-2" size={18} />Add Shopify Order
                </Button>
              </DialogTrigger>
            </Dialog>
          </div>

          {/* Recent Orders - Mobile */}
          {recentOrders.length > 0 && (
            <div className="mt-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-secondary">
                  <i className="fas fa-clock text-primary mr-2"></i>Recent Orders
                </h3>
                <Link href="/history">
                  <Button variant="outline" size="sm" className="text-secondary border-secondary/20 hover:bg-secondary/5">
                    <i className="fas fa-history mr-2"></i>All
                  </Button>
                </Link>
              </div>
              
              <div className="space-y-3">
                {recentOrders.slice(0, 3).map((log) => (
                  <div key={log.id} className="bg-white rounded-lg border border-gray-200 p-4 hover:bg-gray-50 transition-colors">
                    <div className="flex justify-between items-start mb-2">
                      <Link href={(log.status === 'partial' || log.status === 'incomplete') ? `/order/${log.orderId}` : `/history/${log.orderId}`}>
                        <span className="font-medium text-blue-600">
                          #{log.orderId}
                          {(log.status === 'partial' || log.status === 'incomplete') && (
                            <span className="ml-2 text-xs text-orange-600">
                              <i className="fas fa-edit mr-1"></i>Continue
                            </span>
                          )}
                        </span>
                      </Link>
                      <div className="flex items-center gap-2">
                        {b2bOrderIds.has(parseInt(log.orderId.replace('SHOPIFY-', ''))) && (
                          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 flex items-center gap-1">
                            <Building2 className="h-3 w-3" /> B2B
                          </Badge>
                        )}
                        {getStatusBadge(log.status)}
                        {log.orderId.startsWith('SHOPIFY-') && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-xs"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              populateFormForEdit(log.orderId);
                            }}
                          >
                            <i className="fas fa-edit mr-1"></i>Edit
                          </Button>
                        )}
                      </div>
                    </div>
                    <Link href={(log.status === 'partial' || log.status === 'incomplete') ? `/order/${log.orderId}` : `/history/${log.orderId}`}>
                      <div className="flex justify-between items-center text-sm text-gray-600">
                        <span>{getTotalItems(log)} items</span>
                        <span>{format(new Date(log.timestamp), 'MMM d, h:mm a')}</span>
                      </div>
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6">
      {/* Search Order Section - 80% width */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-4">
          <Card className="bg-surface rounded-xl shadow-lg p-6 mb-6">
            <CardContent className="pt-6">
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-secondary">
                  <i className="fas fa-search text-primary mr-3"></i>Search Order
                </h2>
              </div>
              
              <ScannerInput
                onScanSuccess={handleScanSuccess}
                placeholder="Scan order barcode or enter manually below"
                className="mb-6"
                showCameraOption={true}
                autoSearch={true}
              />

              <div className="space-y-4">
                <div>
                  <Label htmlFor="orderNumber" className="block text-sm font-medium text-secondary mb-2">
                    Order Number
                  </Label>
                  <div className="relative">
                    <Input
                      ref={orderInputRef}
                      id="orderNumber"
                      type="text"
                      value={orderNumber}
                      onChange={(e) => setOrderNumber(e.target.value)}
                      placeholder="Enter order number"
                      className="text-lg pr-10"
                      onKeyPress={(e) => e.key === 'Enter' && handleSearchOrder()}
                      autoFocus
                    />
                    {orderNumber && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleClearOrder}
                        className="absolute right-2 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0 hover:bg-gray-100"
                      >
                        <i className="fas fa-times text-gray-400"></i>
                      </Button>
                    )}
                  </div>
                </div>
                
                <Button
                  onClick={handleSearchOrder}
                  disabled={isLoading}
                  className="w-full bg-primary hover:bg-primary-dark text-white font-semibold py-3 px-6 rounded-lg"
                >
                  {isLoading ? (
                    <>
                      <i className="fas fa-spinner fa-spin mr-2"></i>Loading Order...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-search mr-2"></i>Load Order
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
        </Card>
        
        {/* Action Buttons */}
        <div className="mb-6 space-y-4">
          <Link href="/partial-orders">
            <Button className="w-full bg-yellow-600 hover:bg-yellow-700 text-white font-semibold py-4 px-6 rounded-xl text-lg shadow-md hover:shadow-lg transition-all duration-200">
              <i className="fas fa-exclamation-circle mr-2"></i>View Partial Orders
            </Button>
          </Link>

          <Dialog open={showManualOrderModal} onOpenChange={setShowManualOrderModal}>
            <DialogTrigger asChild>
              <Button className="w-full bg-green-600 hover:bg-green-700 text-white font-semibold py-4 px-6 rounded-xl text-lg shadow-md hover:shadow-lg transition-all duration-200">
                <ShoppingBag className="mr-2" size={20} />Add Shopify Order
              </Button>
            </DialogTrigger>
          </Dialog>
        </div>
      </div>
      
      {/* Recent Orders Section - 20% width */}
      <div className="lg:col-span-1">
        <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="recent-orders" className="border rounded-xl shadow-lg">
            <AccordionTrigger className="px-6 py-4 hover:no-underline bg-surface rounded-t-xl">
              <div className="flex items-center">
                <i className="fas fa-clock text-primary mr-2"></i>
                <span className="font-semibold text-secondary">Recent Orders</span>
              </div>
            </AccordionTrigger>
            <AccordionContent className="px-0 pb-0">
              <div className="border-t border-gray-200">
                <div className="px-6 py-2 bg-gray-50 flex justify-end">
                  <Link href="/history">
                    <Button variant="outline" size="sm" className="text-secondary border-secondary/20 hover:bg-secondary/5">
                      <i className="fas fa-history mr-2"></i>View All
                    </Button>
                  </Link>
                </div>
                
                {recentOrders.length === 0 ? (
                  <div className="p-6 text-center">
                    <i className="fas fa-inbox text-2xl text-gray-400 mb-2"></i>
                    <p className="text-sm text-gray-600">No recent orders</p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-200">
                    {recentOrders.map((log) => (
                      <div key={log.id} className="p-4 hover:bg-gray-50">
                        <div className="space-y-2">
                          <div className="flex justify-between items-start">
                            <Link href={(log.status === 'partial' || log.status === 'incomplete') ? `/order/${log.orderId}` : `/history/${log.orderId}`}>
                              <span className="text-blue-600 hover:text-blue-800 font-medium text-sm">
                                #{log.orderId}
                              </span>
                            </Link>
                            <div className="flex items-center gap-1">
                              {b2bOrderIds.has(parseInt(log.orderId.replace('SHOPIFY-', ''))) && (
                                <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 flex items-center gap-1 h-5 px-1 text-[10px]">
                                  <Building2 className="h-2 w-2" /> B2B
                                </Badge>
                              )}
                              {getStatusBadge(log.status)}
                              {log.orderId.startsWith('SHOPIFY-') && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-5 px-1 text-xs"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    populateFormForEdit(log.orderId);
                                  }}
                                >
                                  <i className="fas fa-edit"></i>
                                </Button>
                              )}
                            </div>
                          </div>
                          <Link href={(log.status === 'partial' || log.status === 'incomplete') ? `/order/${log.orderId}` : `/history/${log.orderId}`}>
                            <div className="text-xs text-gray-500">
                              {getTotalItems(log)} items
                            </div>
                            <div className="text-xs text-gray-500">
                              {format(new Date(log.timestamp), 'MMM d, h:mm a')}
                            </div>
                            {(log.status === 'partial' || log.status === 'incomplete') && (
                              <div className="text-xs text-[#cf2915]">
                                <i className="fas fa-edit mr-1"></i>Continue
                              </div>
                            )}
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </div>

    {/* Manual Shopify Order Modal */}
    <Dialog open={showManualOrderModal} onOpenChange={setShowManualOrderModal}>
      <DialogContent 
        className="max-w-md" 
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle>
            {editingOrderId ? 'Edit Manual Shopify Order' : 'Add Manual Shopify Order'}
          </DialogTitle>
          <DialogDescription>
            {editingOrderId 
              ? 'Update the manual Shopify order details and items.'
              : 'Create a manual entry for a Shopify order to track stock requirements for items that need ordering.'
            }
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          handleSubmitManualOrder();
        }} className="space-y-4">
          {/* Order ID */}
          <div>
            <Label htmlFor="orderId">Shopify Order ID</Label>
            <input
              type="text"
              id="manual-shopify-order-id"
              name="manual-shopify-order-id"
              placeholder="e.g. 12345"
              value={manualOrderId}
              onChange={(e) => {
                e.stopPropagation();
                setManualOrderId(e.target.value);
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                }
              }}
              onClick={(e) => e.stopPropagation()}
              onFocus={(e) => e.stopPropagation()}
              onInput={(e) => e.stopPropagation()}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
            />
          </div>

          {/* Order Date */}
          <div>
            <Label htmlFor="order-date">Order Date</Label>
            <input
              type="date"
              id="manual-order-date"
              name="manual-order-date"
              value={australianToHtmlDate(manualOrderDate)}
              onChange={(e) => {
                e.stopPropagation();
                // Convert HTML date format back to Australian format
                const australianDate = htmlToAustralianDate(e.target.value);
                setManualOrderDate(australianDate);
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                }
              }}
              onClick={(e) => e.stopPropagation()}
              onFocus={(e) => e.stopPropagation()}
              onInput={(e) => e.stopPropagation()}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
            />
          </div>

          {/* Order Items */}
          <div>
            <Label>Order Items</Label>
            <div className="space-y-2">
              {manualOrderItems.map((item, index) => (
                <div key={`manual-order-item-${index}`} className="space-y-2 p-3 border border-gray-200 rounded-md">
                  <div className="flex gap-2 items-center">
                    <input
                      type="text"
                      name={`manual-sku-${index}`}
                      placeholder="SKU"
                      value={item.sku}
                      onChange={(e) => {
                        e.stopPropagation();
                        const newValue = e.target.value;
                        updateManualOrderItem(index, 'sku', newValue);
                      }}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                        }
                      }}
                      onClick={(e) => e.stopPropagation()}
                      onFocus={(e) => e.stopPropagation()}
                      onInput={(e) => e.stopPropagation()}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm"
                    />
                    <input
                      type="number"
                      name={`manual-qty-${index}`}
                      placeholder="Qty"
                      min="1"
                      value={item.quantity.toString()}
                      onChange={(e) => {
                        e.stopPropagation();
                        const value = e.target.value;
                        const numValue = value === '' ? 1 : Math.max(1, parseInt(value) || 1);
                        updateManualOrderItem(index, 'quantity', numValue);
                      }}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                        }
                      }}
                      onClick={(e) => e.stopPropagation()}
                      onFocus={(e) => e.stopPropagation()}
                      onInput={(e) => e.stopPropagation()}
                      className="w-20 px-3 py-2 border border-gray-300 rounded-md text-sm"
                    />
                    {manualOrderItems.length > 1 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => removeManualOrderItem(index)}
                      >
                        <X size={14} />
                      </Button>
                    )}
                  </div>
                  <input
                    type="text"
                    name={`manual-product-name-${index}`}
                    placeholder="Product Name"
                    value={item.productName}
                    onChange={(e) => {
                      e.stopPropagation();
                      const newValue = e.target.value;
                      updateManualOrderItem(index, 'productName', newValue);
                    }}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.stopPropagation();
                      }
                    }}
                    onClick={(e) => e.stopPropagation()}
                    onFocus={(e) => e.stopPropagation()}
                    onInput={(e) => e.stopPropagation()}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                  />
                </div>
              ))}
              
              <Button
                variant="outline"
                size="sm"
                onClick={addManualOrderItem}
                className="w-full"
              >
                <Plus size={14} className="mr-2" />
                Add Item
              </Button>
            </div>
          </div>

          {/* Notes */}
          <div>
            <Label htmlFor="notes">Notes (Optional)</Label>
            <textarea
              id="manual-notes"
              name="manual-notes"
              placeholder="Additional notes about this order..."
              value={manualOrderNotes}
              onChange={(e) => {
                e.stopPropagation();
                setManualOrderNotes(e.target.value);
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.stopPropagation();
                }
              }}
              onClick={(e) => e.stopPropagation()}
              onFocus={(e) => e.stopPropagation()}
              onInput={(e) => e.stopPropagation()}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm resize-none"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2 pt-4">
            <Button
              onClick={handleSubmitManualOrder}
              disabled={createManualOrderMutation.isPending}
              className="flex-1"
            >
              {createManualOrderMutation.isPending ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  {editingOrderId ? "Updating..." : "Creating..."}
                </>
              ) : (
                <>
                  <Plus size={16} className="mr-2" />
                  {editingOrderId ? "Update Order" : "Add Order"}
                </>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={() => setShowManualOrderModal(false)}
              disabled={createManualOrderMutation.isPending}
            >
              Cancel
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>

    {/* Order Choice Modal */}
    <Dialog open={showOrderChoiceModal} onOpenChange={setShowOrderChoiceModal}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Multiple Orders Found</DialogTitle>
          <DialogDescription>
            Found multiple orders with number {orderNumber}. Please select which one to fulfill:
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-3">
          {orderChoices.map((choice, index) => (
            <Button
              key={index}
              variant="outline"
              className="w-full justify-start text-left p-4 h-auto"
              onClick={() => {
                setShowOrderChoiceModal(false);
                handleOrderChoice(choice);
              }}
            >
              <div className="flex items-center gap-3">
                <div className={`w-3 h-3 rounded-full ${
                  choice.type === 'bigcommerce' ? 'bg-blue-500' : 'bg-green-500'
                }`}></div>
                <div>
                  <div className="font-medium">{choice.displayName}</div>
                  <div className="text-sm text-gray-500">
                    {choice.type === 'bigcommerce' ? 'BigCommerce Order' : 'Manual Shopify Order'}
                  </div>
                </div>
              </div>
            </Button>
          ))}
        </div>

        <div className="pt-4">
          <Button
            variant="outline"
            className="w-full"
            onClick={() => setShowOrderChoiceModal(false)}
          >
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    </div>
  );
}
