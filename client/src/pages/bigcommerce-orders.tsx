import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useIsMobile } from "@/hooks/use-mobile";
import MobileHeader from "@/components/mobile-header";
import type { Order, FulfillmentLog } from "@shared/schema";

export default function BigCommerceOrders() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const isMobile = useIsMobile();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("date_desc");

  // Fetch orders from local storage
  const { data: orders = [], isLoading: ordersLoading } = useQuery<Order[]>({
    queryKey: ["/api/orders"],
    enabled: !!isAuthenticated,
  });

  // Fetch fulfillment logs to get scan status
  const { data: fulfillmentLogs = [] } = useQuery<FulfillmentLog[]>({
    queryKey: ["/api/fulfillment-logs"],
    enabled: !!isAuthenticated,
  });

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

  // Get scan status for an order
  const getScanStatus = (orderId: string) => {
    const logs = fulfillmentLogs.filter(log => log.orderId === orderId);
    if (logs.length === 0) return "Not Scanned";
    
    const latestLog = logs[0]; // Logs are sorted by timestamp desc
    return latestLog.status === 'fulfilled' ? 'Fulfilled' : 'Incomplete';
  };

  // Get fulfillment details
  const getFulfillmentDetails = (orderId: string) => {
    const logs = fulfillmentLogs.filter(log => log.orderId === orderId);
    if (logs.length === 0) return null;
    
    const fulfilledLog = logs.find(log => log.status === 'fulfilled');
    if (!fulfilledLog) return null;
    
    return {
      timestamp: fulfilledLog.timestamp,
      completedBy: fulfilledLog.completedBy || 'Unknown User'
    };
  };

  // Filter and sort orders
  const filteredOrders = orders
    .filter(order => {
      const matchesSearch = order.bigcommerceOrderId.toLowerCase().includes(searchQuery.toLowerCase()) ||
                           order.customerName.toLowerCase().includes(searchQuery.toLowerCase());
      
      if (statusFilter === "all") return matchesSearch;
      
      const scanStatus = getScanStatus(order.bigcommerceOrderId);
      if (statusFilter === "fulfilled") return matchesSearch && scanStatus === 'Fulfilled';
      if (statusFilter === "incomplete") return matchesSearch && scanStatus === 'Incomplete';
      if (statusFilter === "not_scanned") return matchesSearch && scanStatus === 'Not Scanned';
      
      return matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === "date_desc") {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === "date_asc") {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortBy === "order_desc") {
        return b.bigcommerceOrderId.localeCompare(a.bigcommerceOrderId);
      }
      if (sortBy === "order_asc") {
        return a.bigcommerceOrderId.localeCompare(b.bigcommerceOrderId);
      }
      return 0;
    });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Fulfilled':
        return (
          <Badge className="bg-green-100 text-green-800">
            <i className="fas fa-check-circle mr-1"></i>Fulfilled
          </Badge>
        );
      case 'Incomplete':
        return (
          <Badge className="bg-yellow-100 text-yellow-800">
            <i className="fas fa-exclamation-circle mr-1"></i>Incomplete
          </Badge>
        );
      case 'Not Scanned':
        return (
          <Badge className="bg-gray-100 text-gray-800">
            <i className="fas fa-minus-circle mr-1"></i>Not Scanned
          </Badge>
        );
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  if (authLoading || ordersLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <i className="fas fa-spinner fa-spin text-4xl text-primary mb-4"></i>
          <p className="text-lg">Loading orders...</p>
        </div>
      </div>
    );
  }

  if (isMobile) {
    return (
      <div className="min-h-screen bg-background">
        <MobileHeader title="BigCommerce Orders" showBackButton />
        
        <div className="p-4">
          {/* Search and Filters */}
          <div className="space-y-4 mb-6">
            <Input
              type="text"
              placeholder="Search orders or customers..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full"
            />
            
            <div className="grid grid-cols-2 gap-3">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="fulfilled">Fulfilled</SelectItem>
                  <SelectItem value="incomplete">Incomplete</SelectItem>
                  <SelectItem value="not_scanned">Not Scanned</SelectItem>
                </SelectContent>
              </Select>
              
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger>
                  <SelectValue placeholder="Sort" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="date_desc">Newest First</SelectItem>
                  <SelectItem value="date_asc">Oldest First</SelectItem>
                  <SelectItem value="order_desc">Order # (High-Low)</SelectItem>
                  <SelectItem value="order_asc">Order # (Low-High)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Orders List - Mobile */}
          <div className="space-y-3">
            {filteredOrders.length === 0 ? (
              <div className="text-center py-8">
                <i className="fas fa-search text-4xl text-gray-400 mb-4"></i>
                <p className="text-gray-600">No orders found</p>
              </div>
            ) : (
              filteredOrders.map((order) => {
                const scanStatus = getScanStatus(order.bigcommerceOrderId);
                const fulfillmentDetails = getFulfillmentDetails(order.bigcommerceOrderId);
                
                return (
                  <div key={order.id} className="bg-white rounded-lg border border-gray-200 p-4">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <h3 className="font-semibold text-gray-900">Order #{order.bigcommerceOrderId}</h3>
                        <p className="text-sm text-gray-600">{order.customerName}</p>
                      </div>
                      {getStatusBadge(scanStatus)}
                    </div>
                    
                    <div className="text-sm text-gray-600 space-y-1">
                      <div>Created: {new Date(order.createdAt).toLocaleDateString()}</div>
                      {fulfillmentDetails && (
                        <>
                          <div>Fulfilled: {new Date(fulfillmentDetails.timestamp).toLocaleDateString()}</div>
                          <div>By: {fulfillmentDetails.completedBy}</div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-secondary">
          <i className="fas fa-list text-primary mr-3"></i>BigCommerce Orders
        </h2>
        <Link href="/search">
          <Button variant="outline" size="sm" className="text-secondary border-secondary/20 hover:bg-secondary/5">
            <i className="fas fa-arrow-left mr-2"></i>Back to Search
          </Button>
        </Link>
      </div>

      {/* Search and Filters - Desktop */}
      <Card className="bg-surface rounded-xl shadow-lg p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input
            type="text"
            placeholder="Search orders or customers..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="col-span-1"
          />
          
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Filter by Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="fulfilled">Fulfilled</SelectItem>
              <SelectItem value="incomplete">Incomplete</SelectItem>
              <SelectItem value="not_scanned">Not Scanned</SelectItem>
            </SelectContent>
          </Select>
          
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger>
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date_desc">Newest First</SelectItem>
              <SelectItem value="date_asc">Oldest First</SelectItem>
              <SelectItem value="order_desc">Order # (High-Low)</SelectItem>
              <SelectItem value="order_asc">Order # (Low-High)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Card>

      {/* Orders Table - Desktop */}
      <Card className="bg-surface rounded-xl shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Order Number
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Customer
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Scan Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Created Date
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Fulfilled Date
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Fulfilled By
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center">
                    <i className="fas fa-search text-4xl text-gray-400 mb-4"></i>
                    <p className="text-gray-600">No orders found</p>
                    {searchQuery || statusFilter !== "all" ? (
                      <Button 
                        variant="outline" 
                        className="mt-4"
                        onClick={() => {
                          setSearchQuery("");
                          setStatusFilter("all");
                        }}
                      >
                        Clear Filters
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const scanStatus = getScanStatus(order.bigcommerceOrderId);
                  const fulfillmentDetails = getFulfillmentDetails(order.bigcommerceOrderId);
                  
                  return (
                    <tr key={order.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">
                          #{order.bigcommerceOrderId}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{order.customerName}</div>
                        {order.customerEmail && (
                          <div className="text-sm text-gray-500">{order.customerEmail}</div>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {getStatusBadge(scanStatus)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {new Date(order.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {fulfillmentDetails ? new Date(fulfillmentDetails.timestamp).toLocaleDateString() : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {fulfillmentDetails ? fulfillmentDetails.completedBy : '-'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}