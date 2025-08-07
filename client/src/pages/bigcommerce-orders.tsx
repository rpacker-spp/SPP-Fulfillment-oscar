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
import { getCommunicationStatusColor, getCommunicationStatusBadgeColor } from "@/utils/communication-status";
import { useTitle } from "@/hooks/useTitle";

interface BigCommerceOrder {
  id: number;
  status: string;
  date_created: string;
  date_modified: string;
  subtotal_inc_tax: string;
  total_inc_tax: string;
  billing_address: {
    first_name: string;
    last_name: string;
    email: string;
  };
  scanStatus: string;
  fulfillmentDetails?: {
    timestamp: string;
    completedBy: string;
  };
}

export default function BigCommerceOrders() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const isMobile = useIsMobile();
  
  useTitle("BigCommerce Orders");
  
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [bigCommerceStatusFilter, setBigCommerceStatusFilter] = useState("all");
  const [dateRange, setDateRange] = useState("last_7_days");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [sortBy, setSortBy] = useState("date_created:desc");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Calculate date range for API call
  const getDateRangeParams = () => {
    const now = new Date();
    let startDate = "";
    let endDate = "";

    switch (dateRange) {
      case "today":
        const todayStart = new Date(now);
        todayStart.setHours(0, 0, 0, 0);
        startDate = todayStart.toISOString();
        endDate = now.toISOString();
        break;
      case "yesterday":
        const yesterday = new Date(now);
        yesterday.setDate(now.getDate() - 1);
        startDate = yesterday.toISOString().split('T')[0];
        endDate = yesterday.toISOString().split('T')[0];
        break;
      case "this_week":
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - now.getDay());
        startDate = startOfWeek.toISOString().split('T')[0];
        endDate = now.toISOString().split('T')[0];
        break;
      case "last_week":
        const startOfLastWeek = new Date(now);
        startOfLastWeek.setDate(now.getDate() - now.getDay() - 7);
        const endOfLastWeek = new Date(startOfLastWeek);
        endOfLastWeek.setDate(startOfLastWeek.getDate() + 6);
        startDate = startOfLastWeek.toISOString().split('T')[0];
        endDate = endOfLastWeek.toISOString().split('T')[0];
        break;
      case "last_7_days":
        const sevenDaysAgo = new Date(now);
        sevenDaysAgo.setDate(now.getDate() - 7);
        sevenDaysAgo.setHours(0, 0, 0, 0);
        startDate = sevenDaysAgo.toISOString();
        endDate = now.toISOString();
        break;
      case "last_14_days":
        const fourteenDaysAgo = new Date(now);
        fourteenDaysAgo.setDate(now.getDate() - 14);
        fourteenDaysAgo.setHours(0, 0, 0, 0);
        startDate = fourteenDaysAgo.toISOString();
        endDate = now.toISOString();
        break;
      case "last_30_days":
        const thirtyDaysAgo = new Date(now);
        thirtyDaysAgo.setDate(now.getDate() - 30);
        thirtyDaysAgo.setHours(0, 0, 0, 0);
        startDate = thirtyDaysAgo.toISOString();
        endDate = now.toISOString();
        break;
      case "custom":
        startDate = customStartDate;
        endDate = customEndDate;
        break;
      default:
        // Default to last 7 days - include full timestamp for accurate filtering
        const defaultSevenDaysAgo = new Date(now);
        defaultSevenDaysAgo.setDate(now.getDate() - 7);
        defaultSevenDaysAgo.setHours(0, 0, 0, 0); // Start of day 7 days ago
        startDate = defaultSevenDaysAgo.toISOString();
        
        // End date should be current time to include all orders up to now
        endDate = now.toISOString();
    }

    return { startDate, endDate };
  };

  // Fetch ALL orders from BigCommerce for the selected date range
  const { data: allOrders = [], isLoading: ordersLoading } = useQuery<BigCommerceOrder[]>({
    queryKey: ["/api/bigcommerce/orders", sortBy, dateRange, customStartDate, customEndDate],
    enabled: !!isAuthenticated,
    queryFn: async () => {
      const { startDate, endDate } = getDateRangeParams();
      const params = new URLSearchParams({
        sort: sortBy
      });

      // Add date range parameters if they exist
      if (startDate) {
        params.append('min_date_created', startDate);
      }
      if (endDate) {
        params.append('max_date_created', endDate);
      }
      
      const response = await fetch(`/api/bigcommerce/orders?${params}`);
      if (!response.ok) {
        throw new Error("Failed to fetch BigCommerce orders");
      }
      return response.json();
    }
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

  // Handle column sorting
  const handleSort = (column: string) => {
    const currentSort = sortBy.split(':');
    const currentColumn = currentSort[0];
    const currentDirection = currentSort[1];
    
    if (currentColumn === column) {
      // Toggle direction
      const newDirection = currentDirection === 'asc' ? 'desc' : 'asc';
      setSortBy(`${column}:${newDirection}`);
    } else {
      // New column, default to desc
      setSortBy(`${column}:desc`);
    }
    setCurrentPage(1); // Reset to first page when sorting
  };

  // Get sort icon for column headers
  const getSortIcon = (column: string) => {
    const currentSort = sortBy.split(':');
    const currentColumn = currentSort[0];
    const currentDirection = currentSort[1];
    
    if (currentColumn !== column) {
      return <i className="fas fa-sort text-gray-400 ml-1"></i>;
    }
    
    return currentDirection === 'asc' 
      ? <i className="fas fa-sort-up text-primary ml-1"></i>
      : <i className="fas fa-sort-down text-primary ml-1"></i>;
  };

  // Filter all orders on client side for search/status filtering
  const filteredOrders = allOrders.filter(order => {
    const customerName = `${order.billing_address.first_name} ${order.billing_address.last_name}`;
    const matchesSearch = order.id.toString().includes(searchQuery.toLowerCase()) ||
                         customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         order.billing_address.email.toLowerCase().includes(searchQuery.toLowerCase());
    
    // Apply scan status filter
    let matchesScanStatus = true;
    if (statusFilter !== "all") {
      if (statusFilter === "scanned") matchesScanStatus = order.scanStatus === 'Scanned';
      if (statusFilter === "partial") matchesScanStatus = order.scanStatus === 'Partial';
      if (statusFilter === "incomplete") matchesScanStatus = order.scanStatus === 'Incomplete';
      if (statusFilter === "not_scanned") matchesScanStatus = order.scanStatus === 'Not Scanned';
    }

    // Apply BigCommerce status filter
    let matchesBigCommerceStatus = true;
    if (bigCommerceStatusFilter !== "all") {
      matchesBigCommerceStatus = order.status && order.status.toLowerCase().includes(bigCommerceStatusFilter.toLowerCase());
    }
    
    return matchesSearch && matchesScanStatus && matchesBigCommerceStatus;
  });

  // Client-side pagination of filtered results
  const totalPages = Math.ceil(filteredOrders.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const paginatedOrders = filteredOrders.slice(startIndex, endIndex);

  // Reset to page 1 when filters change and when filtered results don't include current page
  useEffect(() => {
    if (currentPage > totalPages && totalPages > 0) {
      setCurrentPage(1);
    }
  }, [filteredOrders.length, totalPages, currentPage]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Scanned':
        return (
          <Badge className="bg-green-100 text-green-800">
            <i className="fas fa-check-circle mr-1"></i>Scanned
          </Badge>
        );
      case 'Partial':
        return (
          <Badge className="bg-yellow-100 text-yellow-800">
            <i className="fas fa-exclamation-circle mr-1"></i>Partial
          </Badge>
        );
      case 'Incomplete':
        return (
          <Badge className="bg-orange-100 text-orange-800">
            <i className="fas fa-pause-circle mr-1"></i>Incomplete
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
                  <SelectValue placeholder="Scan Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Scan</SelectItem>
                  <SelectItem value="scanned">Scanned</SelectItem>
                  <SelectItem value="incomplete">Incomplete</SelectItem>
                  <SelectItem value="not_scanned">Not Scanned</SelectItem>
                </SelectContent>
              </Select>

              <Select value={bigCommerceStatusFilter} onValueChange={setBigCommerceStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="BC Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All BC</SelectItem>
                  <SelectItem value="awaiting fulfillment">Awaiting Fulfillment</SelectItem>
                  <SelectItem value="awaiting pickup">Awaiting Pickup</SelectItem>
                  <SelectItem value="awaiting shipment">Awaiting Shipment</SelectItem>
                  <SelectItem value="order confirmed">Order Confirmed</SelectItem>
                  <SelectItem value="shipped">Shipped</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
              
              <Select value={dateRange} onValueChange={(value) => {
                setDateRange(value);
                setCurrentPage(1);
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="Date Range" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="yesterday">Yesterday</SelectItem>
                  <SelectItem value="last_7_days">Last 7 Days</SelectItem>
                  <SelectItem value="last_14_days">Last 14 Days</SelectItem>
                  <SelectItem value="last_30_days">Last 30 Days</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
              
              <Select value={sortBy} onValueChange={(value) => {
                setSortBy(value);
                setCurrentPage(1);
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="Sort" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="date_created:desc">Newest</SelectItem>
                  <SelectItem value="date_created:asc">Oldest</SelectItem>
                  <SelectItem value="id:desc">Order # High</SelectItem>
                  <SelectItem value="id:asc">Order # Low</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Custom Date Range - Mobile */}
            {dateRange === "custom" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Start</label>
                  <Input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">End</label>
                  <Input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="w-full"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Orders List - Mobile */}
          <div className="space-y-3">
            {filteredOrders.length === 0 ? (
              <div className="text-center py-8">
                <i className="fas fa-search text-4xl text-gray-400 mb-4"></i>
                <p className="text-gray-600">No orders found</p>
              </div>
            ) : (
              paginatedOrders.map((order) => {
                const customerName = `${order.billing_address.first_name} ${order.billing_address.last_name}`;
                
                return (
                  <div key={order.id} className={`rounded-lg border-2 p-4 ${getCommunicationStatusColor((order as any).communicationStatus || "Not Contacted")}`}>
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        {order.scanStatus === 'Not Scanned' ? (
                          <h3 className="font-semibold text-gray-900">Order #{order.id}</h3>
                        ) : (
                          <Link href={`/history/${order.id}`}>
                            <h3 className="font-semibold text-blue-600 hover:text-blue-800">Order #{order.id}</h3>
                          </Link>
                        )}
                        <p className="text-sm text-gray-600">{customerName}</p>
                        <p className="text-xs text-gray-500">{order.billing_address.email}</p>
                      </div>
                      {getStatusBadge(order.scanStatus)}
                    </div>
                    
                    <div className="text-sm text-gray-600 space-y-1">
                      <div>BC Status: <span className={`px-2 py-1 text-xs rounded-full ${
                        order.status === 'Order Confirmed' || order.status === 'Awaiting Shipment'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-gray-100 text-gray-800'
                      }`}>
                        {order.status}
                      </span></div>
                      <div>Created: {new Date(order.date_created).toLocaleDateString()}</div>
                      {order.fulfillmentDetails && (
                        <>
                          <div>Fulfilled: {new Date(order.fulfillmentDetails.timestamp).toLocaleDateString()}</div>
                          <div>By: {order.fulfillmentDetails.completedBy}</div>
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
          <Input
            type="text"
            placeholder="Search orders or customers..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="col-span-1"
          />
          
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Scan Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Scan Status</SelectItem>
              <SelectItem value="scanned">Scanned</SelectItem>
              <SelectItem value="partial">Partial</SelectItem>
              <SelectItem value="incomplete">Incomplete</SelectItem>
              <SelectItem value="not_scanned">Not Scanned</SelectItem>
            </SelectContent>
          </Select>

          <Select value={bigCommerceStatusFilter} onValueChange={setBigCommerceStatusFilter}>
            <SelectTrigger>
              <SelectValue placeholder="BigCommerce Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All BC Status</SelectItem>
              <SelectItem value="awaiting fulfillment">Awaiting Fulfillment</SelectItem>
              <SelectItem value="awaiting pickup">Awaiting Pickup</SelectItem>
              <SelectItem value="awaiting shipment">Awaiting Shipment</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="declined">Declined</SelectItem>
              <SelectItem value="manual verification required">Manual Verification Required</SelectItem>
              <SelectItem value="order confirmed">Order Confirmed</SelectItem>
              <SelectItem value="partially shipped">Partially Shipped</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="refunded">Refunded</SelectItem>
              <SelectItem value="shipped">Shipped</SelectItem>
            </SelectContent>
          </Select>
          
          <Select value={dateRange} onValueChange={(value) => {
            setDateRange(value);
            setCurrentPage(1); // Reset to first page when changing date range
          }}>
            <SelectTrigger>
              <SelectValue placeholder="Date Range" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="yesterday">Yesterday</SelectItem>
              <SelectItem value="this_week">This Week</SelectItem>
              <SelectItem value="last_week">Last Week</SelectItem>
              <SelectItem value="last_7_days">Last 7 Days</SelectItem>
              <SelectItem value="last_14_days">Last 14 Days</SelectItem>
              <SelectItem value="last_30_days">Last 30 Days</SelectItem>
              <SelectItem value="custom">Custom Range</SelectItem>
            </SelectContent>
          </Select>
          
          <Select value={sortBy} onValueChange={(value) => {
            setSortBy(value);
            setCurrentPage(1); // Reset to first page when changing sort
          }}>
            <SelectTrigger>
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date_created:desc">Newest First</SelectItem>
              <SelectItem value="date_created:asc">Oldest First</SelectItem>
              <SelectItem value="id:desc">Order # (High-Low)</SelectItem>
              <SelectItem value="id:asc">Order # (Low-High)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Custom Date Range Inputs */}
        {dateRange === "custom" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Start Date</label>
              <Input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">End Date</label>
              <Input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="w-full"
              />
            </div>
          </div>
        )}
      </Card>

      {/* Orders Table - Desktop */}
      <Card className="bg-surface rounded-xl shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th 
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort('id')}
                >
                  Order Number {getSortIcon('id')}
                </th>
                <th 
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort('billing_address.first_name')}
                >
                  Customer {getSortIcon('customer')}
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Scan Status
                </th>
                <th 
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort('status')}
                >
                  BigCommerce Status {getSortIcon('status')}
                </th>
                <th 
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort('date_created')}
                >
                  Created Date {getSortIcon('date_created')}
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
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <i className="fas fa-search text-4xl text-gray-400 mb-4"></i>
                    <p className="text-gray-600">No orders found</p>
                    {searchQuery || statusFilter !== "all" || bigCommerceStatusFilter !== "all" ? (
                      <Button 
                        variant="outline" 
                        className="mt-4"
                        onClick={() => {
                          setSearchQuery("");
                          setStatusFilter("all");
                          setBigCommerceStatusFilter("all");
                          setCurrentPage(1);
                        }}
                      >
                        Clear Filters
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((order) => {
                  const customerName = `${order.billing_address.first_name} ${order.billing_address.last_name}`;
                  
                  return (
                    <tr key={order.id} className={`transition-colors ${getCommunicationStatusColor((order as any).communicationStatus || "Not Contacted")}`}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-blue-600 hover:text-blue-800">
                          {order.scanStatus === 'Not Scanned' ? (
                            <span className="cursor-default">#{order.id}</span>
                          ) : (
                            <Link href={`/history/${order.id}`}>
                              #{order.id}
                            </Link>
                          )}
                        </div>
                        {order.scanStatus === 'Not Scanned' && (
                          <div className="text-xs text-gray-500">Order not yet fulfilled</div>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{customerName}</div>
                        <div className="text-sm text-gray-500">{order.billing_address.email}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {getStatusBadge(order.scanStatus)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 py-1 text-xs rounded-full ${
                          order.status === 'Order Confirmed' || order.status === 'Awaiting Shipment'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-gray-100 text-gray-800'
                        }`}>
                          {order.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {new Date(order.date_created).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {order.fulfillmentDetails ? new Date(order.fulfillmentDetails.timestamp).toLocaleDateString() : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {order.fulfillmentDetails ? order.fulfillmentDetails.completedBy : '-'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Pagination Controls */}
      <div className="mt-6 flex flex-col sm:flex-row justify-between items-center space-y-4 sm:space-y-0">
        <div className="flex items-center space-x-4">
          <label className="text-sm text-gray-700">Show:</label>
          <Select value={pageSize.toString()} onValueChange={(value) => setPageSize(parseInt(value))}>
            <SelectTrigger className="w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="10">10</SelectItem>
              <SelectItem value="20">20</SelectItem>
              <SelectItem value="50">50</SelectItem>
              <SelectItem value="100">100</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-sm text-gray-700">orders per page</span>
        </div>
        
        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
          >
            <i className="fas fa-chevron-left mr-2"></i>Previous
          </Button>
          
          <span className="text-sm text-gray-700">
            Page {currentPage} of {totalPages} ({filteredOrders.length} total orders)
          </span>
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage(currentPage + 1)}
            disabled={currentPage >= totalPages}
          >
            Next<i className="fas fa-chevron-right ml-2"></i>
          </Button>
        </div>
      </div>
    </div>
  );
}