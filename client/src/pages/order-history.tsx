import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { FulfillmentLog } from "@shared/schema";
import { format } from "date-fns";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/hooks/useAuth";
import { useTitle } from "@/hooks/useTitle";

export default function OrderHistory() {
  const [searchInput, setSearchInput] = useState(""); // Input field value
  const [searchQuery, setSearchQuery] = useState(""); // Actual search query for API
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("7");
  const isMobile = useIsMobile();
  
  useTitle("Order History");

  const { isAuthenticated } = useAuth();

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
            
            
            <Link href="/">
              <Button variant="outline" size="sm" className={`text-secondary border-secondary/20 hover:bg-secondary/5 ${isMobile ? 'w-full' : ''}`}>
                <i className="fas fa-home mr-2"></i>Home
              </Button>
            </Link>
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
    </div>
  );
}
