import { useState, useEffect, useRef } from "react";
import { useLocation, Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { isUnauthorizedError } from "@/lib/authUtils";
import ScannerInput from "@/components/scanner-input";
import MobileHeader from "@/components/mobile-header";
import { useIsMobile } from "@/hooks/use-mobile";
import type { FulfillmentLog } from "@shared/schema";
import { format } from "date-fns";

export default function OrderSearch() {
  const [orderNumber, setOrderNumber] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const isMobile = useIsMobile();
  const orderInputRef = useRef<HTMLInputElement>(null);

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
    try {
      const response = await fetch(`/api/orders/${orderNumber.trim()}`);
      
      if (!response.ok) {
        if (response.status === 404) {
          toast({
            title: "Order Not Found",
            description: `Order ${orderNumber} was not found in BigCommerce.`,
            variant: "destructive"
          });
          return;
        }
        
        if (response.status === 400) {
          // Check if this is a status validation error
          const errorData = await response.json();
          if (errorData.canFulfill === false && errorData.orderStatus) {
            toast({
              title: "Order Cannot Be Fulfilled",
              description: `Order ${orderNumber} has status "${errorData.orderStatus}" and cannot be fulfilled. Only orders with status "Order Confirmed" or "Awaiting Shipment" can be processed.`,
              variant: "destructive"
            });
            return;
          }
        }
        
        throw new Error(`Failed to fetch order: ${response.status}`);
      }

      const order = await response.json();
      
      // Check if order has been completed by looking at fulfillment logs
      const logsResponse = await fetch(`/api/fulfillment-logs/order/${orderNumber.trim()}`);
      if (logsResponse.ok) {
        const logs = await logsResponse.json();
        const completedLog = logs.find((log: any) => log.status === 'fulfilled');
        
        if (completedLog) {
          // Order is already completed, redirect to history detail page
          toast({
            title: "Order Complete",
            description: `Order ${orderNumber} has already been completed and fulfilled.`,
            variant: "default"
          });
          setLocation(`/history/${order.bigcommerceOrderId}`);
          return;
        }
      }
      
      // Order is not completed, proceed to fulfillment page
      setLocation(`/order/${order.bigcommerceOrderId}`);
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
          <ScannerInput
            onScanSuccess={handleScanSuccess}
            placeholder="Scan order barcode or enter manually below"
            className="mb-6"
            showCameraOption={true}
            autoSearch={true}
          />

          <div className="space-y-4">
            <div>
              <Label htmlFor="orderNumber" className="block text-base font-medium text-secondary mb-2">
                Order Number
              </Label>
              <div className="flex space-x-2">
                <Input
                  ref={orderInputRef}
                  id="orderNumber"
                  type="text"
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  placeholder="Enter order number..."
                  className="flex-1"
                  autoFocus
                />
                {orderNumber && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleClearOrder}
                    className="px-3"
                  >
                    <i className="fas fa-times"></i>
                  </Button>
                )}
              </div>
            </div>
            
            <Button 
              onClick={handleSearchOrder} 
              disabled={!orderNumber.trim() || isLoading}
              className="w-full h-12 text-lg"
            >
              {isLoading ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  Searching...
                </>
              ) : (
                <>
                  <i className="fas fa-search mr-2"></i>
                  Search Order
                </>
              )}
            </Button>
          </div>

          {/* Partial Orders Link - Mobile */}
          <div className="mt-6">
            <Link href="/partial-orders">
              <Button className="w-full bg-yellow-600 hover:bg-yellow-700 text-white font-semibold py-3 rounded-lg shadow-md hover:shadow-lg transition-all duration-200">
                <i className="fas fa-exclamation-circle mr-2"></i>View Partial Orders
              </Button>
            </Link>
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
                  <Link key={log.id} href={(log.status === 'partial' || log.status === 'incomplete') ? `/order/${log.orderId}` : `/history/${log.orderId}`}>
                    <div className="bg-white rounded-lg border border-gray-200 p-4 hover:bg-gray-50 transition-colors">
                      <div className="flex justify-between items-start mb-2">
                        <span className="font-medium text-blue-600">
                          #{log.orderId}
                          {(log.status === 'partial' || log.status === 'incomplete') && (
                            <span className="ml-2 text-xs text-orange-600">
                              <i className="fas fa-edit mr-1"></i>Continue
                            </span>
                          )}
                        </span>
                        {getStatusBadge(log.status)}
                      </div>
                      <div className="flex justify-between items-center text-sm text-gray-600">
                        <span>{getTotalItems(log)} items</span>
                        <span>{format(new Date(log.timestamp), 'MMM d, h:mm a')}</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-6">
      <Card className="bg-surface rounded-xl shadow-lg p-6 mb-6">
        <CardContent className="pt-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-secondary">
              <i className="fas fa-search text-primary mr-3"></i>Search Order
            </h2>
            <Link href="/">
              <Button variant="outline" size="sm" className="text-secondary border-secondary/20 hover:bg-secondary/5">
                <i className="fas fa-home mr-2"></i>Home
              </Button>
            </Link>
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
      
      {/* Partial Orders Link */}
      <div className="mb-6">
        <Link href="/partial-orders">
          <Button className="w-full bg-yellow-600 hover:bg-yellow-700 text-white font-semibold py-4 px-6 rounded-xl text-lg shadow-md hover:shadow-lg transition-all duration-200">
            <i className="fas fa-exclamation-circle mr-2"></i>View Partial Orders
          </Button>
        </Link>
      </div>
      
      {/* Recent Orders */}
      <Card className="bg-surface rounded-xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-semibold text-secondary">
              <i className="fas fa-clock text-primary mr-2"></i>Recent Orders
            </h3>
            <Link href="/history">
              <Button variant="outline" size="sm" className="text-secondary border-secondary/20 hover:bg-secondary/5">
                <i className="fas fa-history mr-2"></i>View All
              </Button>
            </Link>
          </div>
        </div>
        
        <div className="overflow-x-auto">
          {recentOrders.length === 0 ? (
            <div className="p-8 text-center">
              <i className="fas fa-inbox text-4xl text-gray-400 mb-4"></i>
              <h3 className="text-lg font-semibold text-secondary mb-2">No Recent Orders</h3>
              <p className="text-gray-600">Recent orders will appear here after processing</p>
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
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {recentOrders.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <Link href={(log.status === 'partial' || log.status === 'incomplete') ? `/order/${log.orderId}` : `/history/${log.orderId}`}>
                        <button className="text-blue-600 hover:text-blue-800 font-medium hover:underline">
                          #{log.orderId}
                          {(log.status === 'partial' || log.status === 'incomplete') && (
                            <span className="ml-2 text-xs text-[#cf2915]">
                              <i className="fas fa-edit mr-1"></i>Continue
                            </span>
                          )}
                        </button>
                      </Link>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <span className="text-sm font-medium text-gray-900">{getTotalItems(log)}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      {getStatusBadge(log.status)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <div className="text-sm text-gray-900">
                        {format(new Date(log.timestamp), 'MMM d, yyyy')}
                      </div>
                      <div className="text-xs text-gray-500">
                        {format(new Date(log.timestamp), 'h:mm a')}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
}
