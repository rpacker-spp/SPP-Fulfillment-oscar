import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useRoute } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  AlertDialog, 
  AlertDialogAction, 
  AlertDialogCancel, 
  AlertDialogContent, 
  AlertDialogDescription, 
  AlertDialogFooter, 
  AlertDialogHeader, 
  AlertDialogTitle, 
  AlertDialogTrigger 
} from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreVertical } from "lucide-react";
import type { FulfillmentLog, FulfillmentItem } from "@shared/schema";
import { format } from "date-fns";
import { useIsMobile } from "@/hooks/use-mobile";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";
import { apiRequest, queryClient } from "@/lib/queryClient";

export default function OrderDetail() {
  const [match, params] = useRoute("/history/:orderId");
  const orderId = params?.orderId || "";
  const isMobile = useIsMobile();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const [isMarkingComplete, setIsMarkingComplete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const { data: logs = [], isLoading, error } = useQuery<FulfillmentLog[]>({
    queryKey: ["/api/fulfillment-logs/order", orderId],
    queryFn: async () => {
      const response = await fetch(`/api/fulfillment-logs/order/${encodeURIComponent(orderId)}`);
      if (!response.ok) {
        throw new Error("Failed to fetch order details");
      }
      return response.json();
    }
  });

  // Fetch BigCommerce order data for carrier and date information
  const { data: orderData } = useQuery({
    queryKey: ["/api/orders", orderId],
    queryFn: async () => {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}`);
      if (!response.ok) {
        return null; // Order might not exist in BigCommerce, that's okay
      }
      return response.json();
    },
    retry: false
  });

  // Mark order as complete mutation
  const markCompleteMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/fulfillment-logs/mark-complete/${encodeURIComponent(orderId)}`, {
        method: 'POST',
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to mark order as complete');
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Order Marked as Complete",
        description: `Order #${orderId} has been successfully marked as complete.`,
      });
      // Refresh the data
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs/order", orderId] });
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      setIsMarkingComplete(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
      setIsMarkingComplete(false);
    },
  });

  // Delete order mutation
  const deleteOrderMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/fulfillment-logs/order/${encodeURIComponent(orderId)}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to delete order');
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Order Deleted",
        description: `All fulfillment records for order #${orderId} have been deleted.`,
      });
      // Redirect to history page
      setLocation("/history");
      setIsDeleting(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
      setIsDeleting(false);
    },
  });

  // Mutation for toggling manual order flag
  const toggleManualOrderFlagMutation = useMutation({
    mutationFn: async ({ logId, sku, manualOrderFlag }: { logId: number; sku: string; manualOrderFlag: 'needs-ordering' | 'ordered' | null }) => {
      return apiRequest("PATCH", `/api/fulfillment-logs/${logId}/item/${sku}/manual-order-flag`, { manualOrderFlag });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs/order", orderId] });
      const message = variables.manualOrderFlag === 'needs-ordering' 
        ? "Item flagged for manual ordering"
        : variables.manualOrderFlag === 'ordered'
        ? "Item marked as ordered"
        : "Manual order flag removed";
      toast({
        title: "Status Updated",
        description: message,
        variant: "default"
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update manual order flag",
        variant: "destructive"
      });
    }
  });

  const handleToggleManualOrderFlag = (logId: number, sku: string, currentFlag: 'needs-ordering' | 'ordered' | null | undefined) => {
    // Cycle through states: null -> needs-ordering -> ordered -> null
    let newFlag: 'needs-ordering' | 'ordered' | null;
    if (!currentFlag) {
      newFlag = 'needs-ordering';
    } else if (currentFlag === 'needs-ordering') {
      newFlag = 'ordered';
    } else {
      newFlag = null;
    }
    toggleManualOrderFlagMutation.mutate({ logId, sku, manualOrderFlag: newFlag });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'fulfilled':
        return (
          <Badge className="bg-green-100 text-green-800">
            <i className="fas fa-check-circle mr-1"></i>Completed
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

  const getQuantityStatus = (expected: number, scanned: number, manual: number) => {
    const total = scanned + manual;
    if (total === expected) {
      return "text-green-600";
    } else if (total > 0) {
      return "text-yellow-600";
    } else {
      return "text-red-600";
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="text-center">
          <i className="fas fa-spinner fa-spin text-4xl text-primary mb-4"></i>
          <p className="text-lg">Loading order details...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={isMobile ? 'mobile-container mobile-safe-area' : 'p-6'}>
        <Card className="bg-surface rounded-xl shadow-lg p-6">
          <CardContent className="pt-6 text-center">
            <i className="fas fa-exclamation-triangle text-4xl text-error mb-4"></i>
            <h2 className="text-xl font-bold text-secondary mb-2">Error Loading Order</h2>
            <p className="text-gray-600 mb-4">
              Failed to load order details. Please try again later.
            </p>
            <Link href="/history">
              <Button variant="outline" className="text-secondary border-secondary/20">
                <i className="fas fa-arrow-left mr-2"></i>Back to History
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className={isMobile ? 'mobile-container mobile-safe-area' : 'p-6'}>
        <Card className="bg-surface rounded-xl shadow-lg p-6">
          <CardContent className="pt-6 text-center">
            <i className="fas fa-inbox text-4xl text-gray-400 mb-4"></i>
            <h2 className="text-xl font-bold text-secondary mb-2">Order Not Found</h2>
            <p className="text-gray-600 mb-4">
              No fulfillment records found for order #{orderId}.
            </p>
            <Link href="/history">
              <Button variant="outline" className="text-secondary border-secondary/20">
                <i className="fas fa-arrow-left mr-2"></i>Back to History
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Get the most recent log for order summary
  const mostRecentLog = logs[0];

  // Debug logging
  console.log('Order logs:', logs);
  console.log('Most recent log:', mostRecentLog);
  console.log('Most recent log status:', mostRecentLog?.status);
  console.log('Should show Edit button:', mostRecentLog?.status === 'fulfilled');

  const handleMarkComplete = () => {
    setIsMarkingComplete(true);
    markCompleteMutation.mutate();
  };

  const handleDeleteOrder = () => {
    setIsDeleting(true);
    deleteOrderMutation.mutate();
  };

  const handleEditCompleted = () => {
    setLocation(`/order/${orderId}`);
  };

  return (
    <div className={isMobile ? 'mobile-container mobile-safe-area' : 'p-6'}>
      {/* Header */}
      <Card className="bg-surface rounded-xl shadow-lg p-6 mb-6">
        <CardContent className="pt-6">
          <div className={`${isMobile ? 'space-y-3 mb-4' : 'flex justify-between items-center mb-4'}`}>
            <h1 className={`font-bold text-secondary ${isMobile ? 'text-lg text-center' : 'text-2xl'}`}>
              <i className="fas fa-box text-primary mr-2"></i>
              Order #{orderId}
            </h1>
            <div className={`flex gap-2 ${isMobile ? 'justify-center flex-wrap' : ''}`}>
              <Link href="/history">
                <Button variant="outline" size="sm" className="text-secondary border-secondary/20 hover:bg-secondary/5">
                  <i className="fas fa-arrow-left mr-2"></i>Back to History
                </Button>
              </Link>
              <Link href="/">
                <Button variant="outline" size="sm" className="text-secondary border-secondary/20 hover:bg-secondary/5">
                  <i className="fas fa-home mr-2"></i>Home
                </Button>
              </Link>

              {/* Actions Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="text-secondary border-secondary/20 hover:bg-secondary/5">
                    <MoreVertical size={16} className="mr-2" />
                    Actions
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() => {
                      // Mark all items as needing manual order
                      mostRecentLog.items.forEach((fulfillmentItem: FulfillmentItem) => {
                        if (fulfillmentItem.manualOrderFlag !== 'needs-ordering') {
                          handleToggleManualOrderFlag(mostRecentLog.id, fulfillmentItem.sku, null);
                        }
                      });
                    }}
                    className="text-orange-600"
                  >
                    <i className="fas fa-exclamation-triangle mr-2"></i>
                    Flag All Items Need Ordering
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      // Mark all items as ordered
                      mostRecentLog.items.forEach((fulfillmentItem: FulfillmentItem) => {
                        if (fulfillmentItem.manualOrderFlag !== 'ordered') {
                          handleToggleManualOrderFlag(mostRecentLog.id, fulfillmentItem.sku, 'needs-ordering');
                        }
                      });
                    }}
                    className="text-green-600"
                  >
                    <i className="fas fa-check-circle mr-2"></i>
                    Mark All Items Ordered
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      // Clear all manual order flags
                      mostRecentLog.items.forEach((fulfillmentItem: FulfillmentItem) => {
                        if (fulfillmentItem.manualOrderFlag) {
                          handleToggleManualOrderFlag(mostRecentLog.id, fulfillmentItem.sku, 'ordered');
                        }
                      });
                    }}
                    className="text-gray-600"
                  >
                    <i className="fas fa-times mr-2"></i>
                    Clear All Manual Order Flags
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              
              {/* Order Management Buttons */}
              {/* Edit button - show for completed and partial orders */}
              {(mostRecentLog?.status === 'fulfilled' || mostRecentLog?.status === 'partial') && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button 
                      size="sm" 
                      className="bg-blue-600 hover:bg-blue-700 text-white"
                    >
                      <i className="fas fa-edit mr-2"></i>
                      {mostRecentLog?.status === 'fulfilled' ? 'Edit Completed' : 'Edit Partial'}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        {mostRecentLog?.status === 'fulfilled' ? 'Edit Completed Order' : 'Edit Partial Order'}
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        {mostRecentLog?.status === 'fulfilled' 
                          ? 'Are you sure that you wish to edit this order which has already been marked as completed? You will be able to modify the fulfillment record and either manually complete or save as draft for partials again.'
                          : 'Are you sure that you wish to edit this partial order? You will be able to continue the fulfillment process and either complete it or save as draft again.'
                        }
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={handleEditCompleted} className="bg-blue-600 hover:bg-blue-700">
                        Confirm
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}

              {/* Mark Complete button - only show for non-completed and non-partial orders */}
              {(mostRecentLog?.status !== 'fulfilled' && mostRecentLog?.status !== 'partial') && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button 
                      size="sm" 
                      className="bg-green-600 hover:bg-green-700 text-white"
                      disabled={markCompleteMutation.isPending}
                    >
                      <i className="fas fa-check mr-2"></i>
                      {markCompleteMutation.isPending ? 'Completing...' : 'Mark Complete'}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Mark Order as Complete</AlertDialogTitle>
                      <AlertDialogDescription>
                        This will create a new fulfillment record marking all items in order #{orderId} as complete. 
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
              )}

              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button 
                    variant="destructive" 
                    size="sm"
                    disabled={deleteOrderMutation.isPending}
                  >
                    <i className="fas fa-trash mr-2"></i>
                    {deleteOrderMutation.isPending ? 'Deleting...' : 'Delete Order'}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete Order</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will permanently delete all fulfillment records for order #{orderId}. 
                      This action cannot be undone and will reset the order to not completed status, removing all scanning and manual quantity entries.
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
            </div>
          </div>

          {/* Compact Order Details */}
          {(orderData?.bigcommerceData || orderData) && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4 text-sm text-gray-600 border-t pt-3">
              {(orderData.bigcommerceData?.orderDetails?.date_created || orderData.dateCreated) && (
                <div className="flex items-center">
                  <i className="fas fa-calendar-alt text-gray-500 mr-2 w-4"></i>
                  <span>
                    {format(new Date(orderData.bigcommerceData?.orderDetails?.date_created || orderData.dateCreated), "MMM dd, yyyy")}
                  </span>
                </div>
              )}
              {(orderData.bigcommerceData?.orderDetails?.status || orderData.orderStatus) && (
                <div className="flex items-center">
                  <i className="fas fa-info-circle text-gray-500 mr-2 w-4"></i>
                  <span>{orderData.bigcommerceData?.orderDetails?.status || orderData.orderStatus}</span>
                </div>
              )}
              <div className="flex items-center">
                <i className="fas fa-truck text-gray-500 mr-2 w-4"></i>
                <span>
                  {orderData.shippingMethod ||
                   orderData.bigcommerceData?.shippingAddresses?.[0]?.shipping_method || 
                   orderData.bigcommerceData?.shipments?.[0]?.shipping_provider || 
                   orderData.bigcommerceData?.shipments?.[0]?.shipping_method || 
                   'Not specified'}
                </span>
              </div>
            </div>
          )}
          
          {/* Address Details */}
          {(orderData?.shippingFirstName || orderData?.billingFirstName) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-gray-600 border-t pt-3">
              {orderData?.shippingFirstName && (
                <div>
                  <div className="font-semibold text-gray-700 mb-1">
                    <i className="fas fa-shipping-fast text-gray-500 mr-2"></i>Shipping Address
                  </div>
                  <div className="text-xs">
                    {orderData.shippingFirstName} {orderData.shippingLastName}<br />
                    {orderData.shippingCompany && <>{orderData.shippingCompany}<br /></>}
                    {orderData.shippingStreet1}<br />
                    {orderData.shippingStreet2 && <>{orderData.shippingStreet2}<br /></>}
                    {orderData.shippingCity}, {orderData.shippingState} {orderData.shippingZip}<br />
                    {orderData.shippingCountry}
                  </div>
                </div>
              )}
              {orderData?.billingFirstName && (
                <div>
                  <div className="font-semibold text-gray-700 mb-1">
                    <i className="fas fa-credit-card text-gray-500 mr-2"></i>Billing Address
                  </div>
                  <div className="text-xs">
                    {orderData.billingFirstName} {orderData.billingLastName}<br />
                    {orderData.billingCompany && <>{orderData.billingCompany}<br /></>}
                    {orderData.billingStreet1}<br />
                    {orderData.billingStreet2 && <>{orderData.billingStreet2}<br /></>}
                    {orderData.billingCity}, {orderData.billingState} {orderData.billingZip}<br />
                    {orderData.billingCountry}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Manual Order Flags Summary */}
          {mostRecentLog.items.some((item: FulfillmentItem) => item.manualOrderFlag) && (
            <div className="mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <div className="flex items-center gap-3">
                <i className="fas fa-exclamation-triangle text-2xl text-orange-600"></i>
                <div>
                  <div className="font-semibold text-gray-800">Manual Order Required</div>
                  <div className="text-sm text-gray-600">
                    {mostRecentLog.items.filter((item: FulfillmentItem) => item.manualOrderFlag === 'needs-ordering').length > 0 && (
                      <span className="text-orange-600 font-medium">
                        {mostRecentLog.items.filter((item: FulfillmentItem) => item.manualOrderFlag === 'needs-ordering').length} items need ordering
                      </span>
                    )}
                    {mostRecentLog.items.filter((item: FulfillmentItem) => item.manualOrderFlag === 'needs-ordering').length > 0 && 
                     mostRecentLog.items.filter((item: FulfillmentItem) => item.manualOrderFlag === 'ordered').length > 0 && 
                      <span className="text-gray-600"> • </span>
                    }
                    {mostRecentLog.items.filter((item: FulfillmentItem) => item.manualOrderFlag === 'ordered').length > 0 && (
                      <span className="text-green-600 font-medium">
                        {mostRecentLog.items.filter((item: FulfillmentItem) => item.manualOrderFlag === 'ordered').length} items ordered
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Order Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="text-center p-4 bg-gray-50 rounded-lg">
              <div className="text-sm text-gray-600 mb-1">Status</div>
              <div>{getStatusBadge(mostRecentLog.status)}</div>
            </div>
            <div className="text-center p-4 bg-gray-50 rounded-lg">
              <div className="text-sm text-gray-600 mb-1">Total Items</div>
              <div className="text-lg font-semibold text-secondary">{mostRecentLog.items.length}</div>
            </div>
            <div className="text-center p-4 bg-gray-50 rounded-lg">
              <div className="text-sm text-gray-600 mb-1">Last Updated</div>
              <div className="text-sm font-medium">
                {format(new Date(mostRecentLog.timestamp), "MMM dd, yyyy h:mm a")}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Fulfillment History */}
      {logs.length > 1 && (
        <Card className="bg-surface rounded-xl shadow-lg mb-6">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-secondary">
              <i className="fas fa-history text-primary mr-2"></i>
              Fulfillment History ({logs.length} records)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {logs.map((log, index) => (
                <div key={log.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div className="flex items-center space-x-3">
                    <div className="text-sm font-medium text-gray-900">
                      {format(new Date(log.timestamp), "MMM dd, yyyy h:mm a")}
                    </div>
                    {getStatusBadge(log.status)}
                  </div>
                  <div className="text-sm text-gray-600">
                    by {log.completedBy || "Unknown"}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Item Details */}
      <Card className="bg-surface rounded-xl shadow-lg">
        <CardHeader>
          <CardTitle className="text-lg font-semibold text-secondary">
            <i className="fas fa-list text-primary mr-2"></i>
            Scanning Details
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Product (SKU)
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Description
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Bin Location
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Expected
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Scanned
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Manual
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Total
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Manual Order
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {mostRecentLog.items.map((item: FulfillmentItem) => {
                  const total = item.scanned + item.manual;
                  const isComplete = total === item.expected;
                  const isPartial = total > 0 && total < item.expected;
                  const hasManual = item.manual > 0;

                  // Find bin location from order items
                  const orderItem = orderData?.items?.find((oi: any) => oi.sku === item.sku);
                  const binLocation = orderItem?.binPickingNumber || '';
                  
                  return (
                    <tr key={item.sku} className="hover:bg-gray-50">
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{item.sku}</div>
                      </td>
                      <td className="px-4 py-4">
                        <div
                          className="text-sm text-gray-700 max-w-xs truncate"
                          title={orderItem?.name || ''}
                        >
                          {orderItem?.name || <span className="text-gray-400">—</span>}
                        </div>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        <span className="text-sm font-semibold text-purple-600">
                          {binLocation || '-'}
                        </span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        <span className="text-sm font-semibold text-secondary">{item.expected}</span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        <span className="text-sm font-semibold text-blue-600">{item.scanned}</span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        <span className={`text-sm font-semibold ${hasManual ? 'text-orange-600' : 'text-gray-400'}`}>
                          {item.manual}
                          {hasManual && <span className="text-orange-500 ml-1">*</span>}
                        </span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        <span className={`text-sm font-bold ${getQuantityStatus(item.expected, item.scanned, item.manual)}`}>
                          {total}
                        </span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        {isComplete ? (
                          <Badge className="bg-green-100 text-green-800">
                            <i className="fas fa-check mr-1"></i>Complete
                          </Badge>
                        ) : isPartial ? (
                          <Badge className="bg-yellow-100 text-yellow-800">
                            <i className="fas fa-exclamation-triangle mr-1"></i>Partial
                          </Badge>
                        ) : (
                          <Badge className="bg-red-100 text-red-800">
                            <i className="fas fa-times mr-1"></i>Missing
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        <Button
                          onClick={() => handleToggleManualOrderFlag(mostRecentLog.id, item.sku, item.manualOrderFlag)}
                          variant="outline"
                          size="sm"
                          className={`inline-flex items-center gap-2 px-3 py-1.5 h-auto border transition-all cursor-pointer ${
                            item.manualOrderFlag === 'needs-ordering' 
                              ? 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100 hover:border-orange-300' 
                              : item.manualOrderFlag === 'ordered'
                              ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100 hover:border-green-300'
                              : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100 hover:border-gray-300'
                          }`}
                          title={
                            item.manualOrderFlag === 'needs-ordering' 
                              ? "Item needs manual ordering (click to mark as ordered)" 
                              : item.manualOrderFlag === 'ordered'
                              ? "Item has been ordered (click to clear)"
                              : "Click to mark for manual order"
                          }
                        >
                          <i className={`fas ${
                            item.manualOrderFlag === 'ordered' 
                              ? 'fa-check-circle' 
                              : 'fa-exclamation-triangle'
                          }`}></i>
                          <span className="text-xs font-medium">
                            {item.manualOrderFlag === 'needs-ordering' 
                              ? 'Needs Order' 
                              : item.manualOrderFlag === 'ordered'
                              ? 'Ordered'
                              : 'No Flag'}
                          </span>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Legend */}
          <div className="mt-6 p-4 bg-gray-50 rounded-lg">
            <h4 className="text-sm font-semibold text-gray-700 mb-2">Legend:</h4>
            <div className="flex flex-wrap gap-4 text-xs text-gray-600">
              <div className="flex items-center">
                <div className="w-3 h-3 bg-blue-600 rounded mr-2"></div>
                <span>Scanned = Items scanned with barcode</span>
              </div>
              <div className="flex items-center">
                <div className="w-3 h-3 bg-orange-600 rounded mr-2"></div>
                <span>Manual = Items entered manually</span>
              </div>
              <div className="flex items-center">
                <span className="text-orange-500 font-bold mr-1">*</span>
                <span>Asterisk indicates manual entry (not scanned)</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}