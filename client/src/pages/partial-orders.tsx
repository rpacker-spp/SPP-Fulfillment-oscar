import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useState, useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { format, subDays, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfYesterday, endOfYesterday } from "date-fns";
import MobileHeader from "@/components/mobile-header";
import { useIsMobile } from "@/hooks/use-mobile";
import type { FulfillmentLog, Order } from "@shared/schema";

type DateRange = 'today' | 'yesterday' | 'thisWeek' | 'lastWeek' | 'last7Days' | 'last14Days' | 'last30Days';

export default function PartialOrders() {
  const [, setLocation] = useLocation();
  const isMobile = useIsMobile();
  const [searchQuery, setSearchQuery] = useState("");
  const [dateRange, setDateRange] = useState<DateRange>('last30Days');

  const { data: fulfillmentLogs = [], isLoading } = useQuery<FulfillmentLog[]>({
    queryKey: ["/api/fulfillment-logs"],
  });

  const { data: orders = [] } = useQuery<Order[]>({
    queryKey: ["/api/orders"],
  });

  // Get date range bounds
  const getDateRangeBounds = (range: DateRange) => {
    const today = new Date();
    switch (range) {
      case 'today':
        return { start: startOfDay(today), end: endOfDay(today) };
      case 'yesterday':
        return { start: startOfYesterday(), end: endOfYesterday() };
      case 'thisWeek':
        return { start: startOfWeek(today, { weekStartsOn: 1 }), end: endOfWeek(today, { weekStartsOn: 1 }) };
      case 'lastWeek':
        const lastWeekStart = startOfWeek(subDays(today, 7), { weekStartsOn: 1 });
        const lastWeekEnd = endOfWeek(subDays(today, 7), { weekStartsOn: 1 });
        return { start: lastWeekStart, end: lastWeekEnd };
      case 'last7Days':
        return { start: startOfDay(subDays(today, 7)), end: endOfDay(today) };
      case 'last14Days':
        return { start: startOfDay(subDays(today, 14)), end: endOfDay(today) };
      case 'last30Days':
        return { start: startOfDay(subDays(today, 30)), end: endOfDay(today) };
      default:
        return { start: startOfDay(subDays(today, 30)), end: endOfDay(today) };
    }
  };

  // Filter and process partial orders
  const filteredPartialOrders = useMemo(() => {
    const { start, end } = getDateRangeBounds(dateRange);
    
    // Filter for partial orders within date range
    const filteredLogs = fulfillmentLogs
      .filter(log => {
        if (log.status !== 'partial') return false;
        const logDate = new Date(log.timestamp);
        return logDate >= start && logDate <= end;
      });

    // Get the latest entry for each order and merge with order data
    const uniqueOrders = filteredLogs
      .reduce((acc, log) => {
        const existingOrderIndex = acc.findIndex(item => item.orderId === log.orderId);
        if (existingOrderIndex === -1) {
          acc.push(log);
        } else if (new Date(log.timestamp) > new Date(acc[existingOrderIndex].timestamp)) {
          acc[existingOrderIndex] = log;
        }
        return acc;
      }, [] as FulfillmentLog[])
      .map(log => {
        const orderData = orders.find(order => order.bigcommerceOrderId === log.orderId);
        return {
          ...log,
          orderData
        };
      })
      .filter(item => {
        if (!searchQuery.trim()) return true;
        const query = searchQuery.toLowerCase();
        return (
          item.orderId.toLowerCase().includes(query) ||
          (item.orderData?.customerName?.toLowerCase().includes(query)) ||
          (item.completedBy?.toLowerCase().includes(query))
        );
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return uniqueOrders;
  }, [fulfillmentLogs, orders, dateRange, searchQuery]);

  const handleOrderClick = (orderId: string) => {
    setLocation(`/order/${orderId}`);
  };

  const getTotalItems = (log: FulfillmentLog) => {
    if (!log.items || !Array.isArray(log.items)) return 0;
    return log.items.reduce((total: number, item: any) => total + (item.scanned || 0) + (item.manual || 0), 0);
  };

  const getExpectedItems = (log: FulfillmentLog) => {
    if (!log.items || !Array.isArray(log.items)) return 0;
    return log.items.reduce((total: number, item: any) => total + (item.expected || 0), 0);
  };

  const getUserInitials = (completedBy: string | null | undefined) => {
    if (!completedBy) return "??";
    const parts = completedBy.split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return completedBy.substring(0, 2).toUpperCase();
  };

  const getDateRangeLabel = (range: DateRange) => {
    switch (range) {
      case 'today': return 'Today';
      case 'yesterday': return 'Yesterday';
      case 'thisWeek': return 'This Week';
      case 'lastWeek': return 'Last Week';
      case 'last7Days': return 'Last 7 Days';
      case 'last14Days': return 'Last 14 Days';
      case 'last30Days': return 'Last 30 Days';
      default: return 'Last 30 Days';
    }
  };

  if (isMobile) {
    return (
      <div>
        <MobileHeader title="Partial Orders" showBackButton />
        
        <div className="p-4">
          {/* Search and Filter Controls - Mobile */}
          <div className="mb-6 space-y-4">
            <div className="flex space-x-3">
              <Input
                placeholder="Search orders or customers..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1"
              />
              <Button
                onClick={() => setSearchQuery("")}
                variant="outline"
                size="sm"
                className="px-3"
              >
                <i className="fas fa-times"></i>
              </Button>
            </div>
            
            <Select value={dateRange} onValueChange={(value: DateRange) => setDateRange(value)}>
              <SelectTrigger>
                <SelectValue placeholder="Select date range" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="today">Today</SelectItem>
                <SelectItem value="yesterday">Yesterday</SelectItem>
                <SelectItem value="thisWeek">This Week</SelectItem>
                <SelectItem value="lastWeek">Last Week</SelectItem>
                <SelectItem value="last7Days">Last 7 Days</SelectItem>
                <SelectItem value="last14Days">Last 14 Days</SelectItem>
                <SelectItem value="last30Days">Last 30 Days</SelectItem>
              </SelectContent>
            </Select>
            
            <div className="text-sm text-gray-600 text-center">
              <i className="fas fa-exclamation-circle mr-1"></i>
              {filteredPartialOrders.length} partial orders found ({getDateRangeLabel(dateRange)})
            </div>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center min-h-64">
              <div className="text-center">
                <i className="fas fa-spinner fa-spin text-4xl text-primary mb-4"></i>
                <p className="text-lg">Loading partial orders...</p>
              </div>
            </div>
          ) : filteredPartialOrders.length === 0 ? (
            <Card className="bg-surface">
              <CardContent className="p-8 text-center">
                <i className="fas fa-clipboard-list text-6xl text-gray-300 mb-4"></i>
                <h3 className="text-xl font-semibold text-gray-600 mb-2">No Partial Orders</h3>
                <p className="text-gray-500 mb-6">No partial orders found for the selected date range.</p>
                <Button 
                  onClick={() => setLocation("/search")}
                  className="bg-primary hover:bg-primary-dark text-white"
                >
                  <i className="fas fa-search mr-2"></i>Search Orders
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {filteredPartialOrders.map((item: any) => (
                <Card key={item.id} className="bg-surface">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-2">
                      <button 
                        onClick={() => handleOrderClick(item.orderId)}
                        className="font-semibold text-lg text-blue-600 hover:text-blue-800 hover:underline"
                      >
                        Order #{item.orderId}
                      </button>
                      <Badge className="bg-yellow-100 text-yellow-800">
                        <i className="fas fa-exclamation-circle mr-1"></i>Partial
                      </Badge>
                    </div>
                    
                    <div className="text-sm text-gray-600 mb-3 space-y-1">
                      {item.orderData?.customerName && (
                        <div className="flex items-center">
                          <i className="fas fa-user mr-2 text-gray-400 w-4"></i>
                          {item.orderData.customerName}
                        </div>
                      )}
                      {item.orderData?.createdAt && (
                        <div className="flex items-center">
                          <i className="fas fa-calendar mr-2 text-gray-400 w-4"></i>
                          {format(new Date(item.orderData.createdAt), "MMM dd, yyyy")}
                        </div>
                      )}
                      <div className="flex items-center">
                        <i className="fas fa-clock mr-2 text-gray-400 w-4"></i>
                        Updated: {format(new Date(item.timestamp), "MMM dd, h:mm a")}
                      </div>
                      <div className="flex items-center">
                        <i className="fas fa-edit mr-2 text-gray-400 w-4"></i>
                        By: {getUserInitials(item.completedBy)}
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center">
                          <i className="fas fa-boxes mr-2 text-gray-400 w-4"></i>
                          {getTotalItems(item)}/{getExpectedItems(item)} items
                        </div>
                        <div className="text-xs text-gray-500">
                          {Math.round((getTotalItems(item) / getExpectedItems(item)) * 100)}%
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold text-secondary">Partial Orders</h1>
          <p className="text-gray-600 mt-2">Orders that have been partially scanned and need completion</p>
        </div>
        <Button 
          onClick={() => setLocation("/search")} 
          variant="outline"
          className="text-secondary border-secondary/20 hover:bg-secondary/5"
        >
          <i className="fas fa-arrow-left mr-2"></i>Back to Search
        </Button>
      </div>

      {/* Search and Filter Controls - Desktop */}
      <Card className="bg-surface mb-6">
        <CardContent className="p-6">
          <div className="flex flex-col lg:flex-row gap-4 items-end">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-2">Search Orders</label>
              <div className="relative">
                <Input
                  placeholder="Search by order number, customer name, or user..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
                <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"></i>
              </div>
            </div>
            
            <div className="w-full lg:w-64">
              <label className="block text-sm font-medium text-gray-700 mb-2">Date Range</label>
              <Select value={dateRange} onValueChange={(value: DateRange) => setDateRange(value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select date range" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="yesterday">Yesterday</SelectItem>
                  <SelectItem value="thisWeek">This Week</SelectItem>
                  <SelectItem value="lastWeek">Last Week</SelectItem>
                  <SelectItem value="last7Days">Last 7 Days</SelectItem>
                  <SelectItem value="last14Days">Last 14 Days</SelectItem>
                  <SelectItem value="last30Days">Last 30 Days</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <Button
              onClick={() => setSearchQuery("")}
              variant="outline"
              className="whitespace-nowrap"
            >
              <i className="fas fa-times mr-2"></i>Clear Search
            </Button>
          </div>
          
          <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
            <div>
              <i className="fas fa-exclamation-circle mr-1"></i>
              {filteredPartialOrders.length} partial orders found
            </div>
            <div>
              Showing results for: <span className="font-medium">{getDateRangeLabel(dateRange)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex items-center justify-center min-h-64">
          <div className="text-center">
            <i className="fas fa-spinner fa-spin text-4xl text-primary mb-4"></i>
            <p className="text-lg">Loading partial orders...</p>
          </div>
        </div>
      ) : filteredPartialOrders.length === 0 ? (
        <Card className="bg-surface">
          <CardContent className="p-12 text-center">
            <i className="fas fa-clipboard-list text-8xl text-gray-300 mb-6"></i>
            <h3 className="text-2xl font-semibold text-gray-600 mb-4">No Partial Orders</h3>
            <p className="text-gray-500 text-lg mb-8">No partial orders found for the selected date range.</p>
            <Button 
              onClick={() => setLocation("/search")}
              className="bg-primary hover:bg-primary-dark text-white px-8 py-3 text-lg"
            >
              <i className="fas fa-search mr-2"></i>Search Orders
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="bg-surface">
          <CardContent className="p-6">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-4 px-2 font-semibold text-gray-700">Order ID</th>
                    <th className="text-left py-4 px-2 font-semibold text-gray-700">Customer</th>
                    <th className="text-left py-4 px-2 font-semibold text-gray-700">BC Created</th>
                    <th className="text-left py-4 px-2 font-semibold text-gray-700">Status</th>
                    <th className="text-left py-4 px-2 font-semibold text-gray-700">Last Updated</th>
                    <th className="text-center py-4 px-2 font-semibold text-gray-700">Progress</th>
                    <th className="text-center py-4 px-2 font-semibold text-gray-700">By</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPartialOrders.map((item: any) => (
                    <tr key={item.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                      <td className="py-4 px-2">
                        <button
                          onClick={() => handleOrderClick(item.orderId)}
                          className="font-medium text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          #{item.orderId}
                        </button>
                      </td>
                      <td className="py-4 px-2 text-gray-600">
                        {item.orderData?.customerName || "—"}
                      </td>
                      <td className="py-4 px-2 text-gray-600">
                        {item.orderData?.createdAt 
                          ? format(new Date(item.orderData.createdAt), "MMM dd, yyyy")
                          : "—"
                        }
                      </td>
                      <td className="py-4 px-2">
                        <Badge className="bg-yellow-100 text-yellow-800">
                          <i className="fas fa-exclamation-circle mr-1"></i>Partial
                        </Badge>
                      </td>
                      <td className="py-4 px-2 text-gray-600">
                        {format(new Date(item.timestamp), "MMM dd, h:mm a")}
                      </td>
                      <td className="py-4 px-2">
                        <div className="flex items-center justify-center space-x-2">
                          <span className="text-sm text-gray-600">
                            {getTotalItems(item)}/{getExpectedItems(item)}
                          </span>
                          <div className="w-12 bg-gray-200 rounded-full h-2">
                            <div 
                              className="bg-yellow-500 h-2 rounded-full" 
                              style={{
                                width: `${Math.round((getTotalItems(item) / getExpectedItems(item)) * 100)}%`
                              }}
                            ></div>
                          </div>
                          <span className="text-xs text-gray-500 w-8">
                            {Math.round((getTotalItems(item) / getExpectedItems(item)) * 100)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-2 text-center">
                        <span className="inline-flex items-center justify-center w-8 h-8 bg-gray-100 text-gray-600 rounded-full text-sm font-medium">
                          {getUserInitials(item.completedBy)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}