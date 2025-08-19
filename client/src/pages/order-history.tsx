import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import type { FulfillmentLog, FulfillmentItem } from "@shared/schema";
import { format } from "date-fns";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/hooks/useAuth";
import { useTitle } from "@/hooks/useTitle";
import { apiRequest } from "@/lib/queryClient";
import { Plus, X } from "lucide-react";

interface ManualOrderItem {
  sku: string;
  quantity: number;
}

export default function OrderHistory() {
  const [searchInput, setSearchInput] = useState(""); // Input field value
  const [searchQuery, setSearchQuery] = useState(""); // Actual search query for API
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("7");
  const isMobile = useIsMobile();
  
  // Manual Shopify order state
  const [showManualOrderModal, setShowManualOrderModal] = useState(false);
  const [manualOrderId, setManualOrderId] = useState("");
  const [manualOrderItems, setManualOrderItems] = useState<ManualOrderItem[]>([
    { sku: "", quantity: 1 }
  ]);
  const [manualOrderNotes, setManualOrderNotes] = useState("");
  
  useTitle("Order History");

  const { isAuthenticated } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: logs = [], isLoading, error } = useQuery<FulfillmentLog[]>({
    queryKey: ["/api/fulfillment-logs", searchQuery],
    enabled: isAuthenticated,
    queryFn: async () => {
      const url = searchQuery 
        ? `/api/fulfillment-logs?search=${encodeURIComponent(searchQuery)}`
        : "/api/fulfillment-logs";
      
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error("Failed to fetch fulfillment logs");
      }
      return response.json();
    }
  });

  // Manual Shopify order creation mutation
  const createManualOrderMutation = useMutation({
    mutationFn: async (orderData: { orderId: string; items: FulfillmentItem[]; notes?: string }) => {
      return await apiRequest('POST', '/api/fulfillment-logs', {
        orderId: `SHOPIFY-${orderData.orderId}`,
        items: orderData.items,
        status: 'partial',
        notes: orderData.notes || `Manual Shopify order entry: ${orderData.orderId}`
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      toast({
        title: "Success",
        description: "Manual Shopify order has been added to fulfillment logs.",
      });
      setShowManualOrderModal(false);
      resetManualOrderForm();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create manual order",
        variant: "destructive",
      });
    }
  });

  const filteredLogs = logs.filter(log => {
    // Status filter
    if (statusFilter !== "all" && log.status !== statusFilter) {
      return false;
    }

    // Date filter
    const logDate = new Date(log.timestamp);
    const now = new Date();
    const daysAgo = parseInt(dateFilter);
    const cutoffDate = new Date(now.getTime() - (daysAgo * 24 * 60 * 60 * 1000));
    
    if (logDate < cutoffDate) {
      return false;
    }

    return true;
  });

  // Helper functions for manual order management
  const addManualOrderItem = () => {
    setManualOrderItems([...manualOrderItems, { sku: "", quantity: 1 }]);
  };

  const removeManualOrderItem = (index: number) => {
    if (manualOrderItems.length > 1) {
      setManualOrderItems(manualOrderItems.filter((_, i) => i !== index));
    }
  };

  const updateManualOrderItem = (index: number, field: keyof ManualOrderItem, value: string | number) => {
    const updatedItems = [...manualOrderItems];
    updatedItems[index] = { ...updatedItems[index], [field]: value };
    setManualOrderItems(updatedItems);
  };

  const resetManualOrderForm = () => {
    setManualOrderId("");
    setManualOrderItems([{ sku: "", quantity: 1 }]);
    setManualOrderNotes("");
  };

  const handleSubmitManualOrder = () => {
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

    // Convert to FulfillmentItem format
    const fulfillmentItems: FulfillmentItem[] = validItems.map(item => ({
      sku: item.sku.trim(),
      expected: item.quantity,
      scanned: 0,
      manual: 0,
      manualOrderFlag: 'needs-ordering'
    }));

    createManualOrderMutation.mutate({
      orderId: manualOrderId.trim(),
      items: fulfillmentItems,
      notes: manualOrderNotes.trim()
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'fulfilled':
        return (
          <Badge className="bg-green-100 text-green-800">
            <i className="fas fa-check-circle mr-1"></i>Completed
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

  const handleSearch = () => {
    setSearchQuery(searchInput.trim());
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="text-center">
          <i className="fas fa-spinner fa-spin text-4xl text-primary mb-4"></i>
          <p className="text-lg">Loading fulfillment history...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card className="bg-surface rounded-xl shadow-lg p-6">
        <CardContent className="pt-6 text-center">
          <i className="fas fa-exclamation-triangle text-4xl text-error mb-4"></i>
          <h2 className="text-xl font-bold text-secondary mb-2">Error Loading History</h2>
          <p className="text-gray-600">
            Failed to load fulfillment history. Please try again later.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className={isMobile ? 'mobile-container mobile-safe-area' : 'p-6'}>
      <Card className="bg-surface rounded-xl shadow-lg p-6 mb-6">
        <CardContent className="pt-6">
          <div className={`${isMobile ? 'space-y-3 mb-4' : 'flex justify-between items-center mb-4'}`}>
            <h2 className={`font-bold text-secondary ${isMobile ? 'text-lg text-center' : 'text-2xl'}`}>
              <i className="fas fa-history text-primary mr-2"></i>
              {isMobile ? 'History' : 'Fulfillment History'}
            </h2>
            
            
            <div className={`flex gap-2 ${isMobile ? 'w-full' : ''}`}>
              <Dialog open={showManualOrderModal} onOpenChange={setShowManualOrderModal}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className={`text-primary border-primary/20 hover:bg-primary/5 ${isMobile ? 'flex-1' : ''}`}>
                    <Plus size={16} className="mr-2" />
                    Add Shopify Order
                  </Button>
                </DialogTrigger>
              </Dialog>
              <Link href="/">
                <Button variant="outline" size="sm" className={`text-secondary border-secondary/20 hover:bg-secondary/5 ${isMobile ? 'flex-1' : ''}`}>
                  <i className="fas fa-home mr-2"></i>Home
                </Button>
              </Link>
            </div>
          </div>
          
          {/* Filter and Search */}
          <div className="flex flex-col md:flex-row gap-4 mb-6">
            <div className="flex-1">
              <div className="flex gap-2">
                <Input
                  type="text"
                  placeholder="Search by order number..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  className="flex-1"
                />
                <Button 
                  onClick={handleSearch}
                  className="bg-primary hover:bg-primary/90 text-white px-4"
                >
                  <i className="fas fa-search mr-2"></i>Search
                </Button>
              </div>
            </div>
            <div className="flex space-x-3">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="fulfilled">Completed</SelectItem>
                  <SelectItem value="incomplete">Incomplete</SelectItem>
                  <SelectItem value="partial">Partial</SelectItem>
                  <SelectItem value="error">Error</SelectItem>
                </SelectContent>
              </Select>
              
              <Select value={dateFilter} onValueChange={setDateFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Date Range" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7">Last 7 days</SelectItem>
                  <SelectItem value="30">Last 30 days</SelectItem>
                  <SelectItem value="90">Last 90 days</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          
          {/* View BigCommerce Orders Link */}
          <div className="mt-4 pt-4 border-t border-gray-200">
            <Link href="/bigcommerce-orders">
              <Button 
                variant="outline" 
                className={`text-secondary border-secondary/20 hover:bg-secondary/5 ${isMobile ? 'w-full' : ''}`}
              >
                <i className="fas fa-list mr-2"></i>View BigCommerce Orders
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* History Table */}
      <Card className="bg-surface rounded-xl shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          {filteredLogs.length === 0 ? (
            <div className="p-8 text-center">
              <i className="fas fa-inbox text-4xl text-gray-400 mb-4"></i>
              <h3 className="text-lg font-semibold text-secondary mb-2">No Records Found</h3>
              <p className="text-gray-600">
                {logs.length === 0 
                  ? "No fulfillment records have been created yet."
                  : "No records match your current filters."}
              </p>
            </div>
          ) : (
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Order
                  </th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Items
                  </th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Completed
                  </th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Completed By
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <Link href={(log.status === 'partial' || log.status === 'incomplete') ? `/order/${log.orderId}?from=history` : `/history/${log.orderId}`}>
                        <div className="text-sm font-medium text-blue-600 hover:text-blue-800 hover:underline cursor-pointer">
                          #{log.orderId}
                          {(log.status === 'partial' || log.status === 'incomplete') && (
                            <span className="ml-2 text-xs text-orange-600">
                              <i className="fas fa-edit mr-1"></i>Continue
                            </span>
                          )}
                        </div>
                      </Link>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <span className="text-sm text-gray-900">{getTotalItems(log)} items</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      {getStatusBadge(log.status)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <div className="text-sm text-gray-900">
                        {format(new Date(log.timestamp), "MMM dd, yyyy")}
                      </div>
                      <div className="text-sm text-gray-500">
                        {format(new Date(log.timestamp), "h:mm a")}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <span className="text-sm text-gray-900">
                        {log.completedBy || "Unknown"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* Manual Shopify Order Modal */}
      <Dialog open={showManualOrderModal} onOpenChange={setShowManualOrderModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Manual Shopify Order</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* Order ID */}
            <div>
              <Label htmlFor="orderId">Shopify Order ID</Label>
              <Input
                id="orderId"
                placeholder="e.g. 12345"
                value={manualOrderId}
                onChange={(e) => setManualOrderId(e.target.value)}
              />
            </div>

            {/* Order Items */}
            <div>
              <Label>Order Items</Label>
              <div className="space-y-2">
                {manualOrderItems.map((item, index) => (
                  <div key={index} className="flex gap-2 items-center">
                    <Input
                      placeholder="SKU"
                      value={item.sku}
                      onChange={(e) => updateManualOrderItem(index, 'sku', e.target.value)}
                      className="flex-1"
                    />
                    <Input
                      type="number"
                      placeholder="Qty"
                      min="1"
                      value={item.quantity}
                      onChange={(e) => updateManualOrderItem(index, 'quantity', parseInt(e.target.value) || 1)}
                      className="w-20"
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
              <Textarea
                id="notes"
                placeholder="Additional notes about this order..."
                value={manualOrderNotes}
                onChange={(e) => setManualOrderNotes(e.target.value)}
                rows={3}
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
                    Creating...
                  </>
                ) : (
                  <>
                    <Plus size={16} className="mr-2" />
                    Add Order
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
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
