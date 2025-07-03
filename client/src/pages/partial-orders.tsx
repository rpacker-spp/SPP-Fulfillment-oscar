import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import MobileHeader from "@/components/mobile-header";
import { useIsMobile } from "@/hooks/use-mobile";
import type { FulfillmentLog } from "@shared/schema";

export default function PartialOrders() {
  const [, setLocation] = useLocation();
  const isMobile = useIsMobile();

  const { data: fulfillmentLogs = [], isLoading } = useQuery<FulfillmentLog[]>({
    queryKey: ["/api/fulfillment-logs"],
  });

  // Filter for partial orders only and get the latest entry for each order
  const partialOrders = fulfillmentLogs
    .filter(log => log.status === 'partial')
    .reduce((acc, log) => {
      const existingOrderIndex = acc.findIndex(item => item.orderId === log.orderId);
      if (existingOrderIndex === -1) {
        acc.push(log);
      } else if (new Date(log.timestamp) > new Date(acc[existingOrderIndex].timestamp)) {
        acc[existingOrderIndex] = log;
      }
      return acc;
    }, [] as FulfillmentLog[])
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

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

  if (isMobile) {
    return (
      <div>
        <MobileHeader title="Partial Orders" showBackButton />
        
        <div className="p-4">
          {isLoading ? (
            <div className="flex items-center justify-center min-h-64">
              <div className="text-center">
                <i className="fas fa-spinner fa-spin text-4xl text-primary mb-4"></i>
                <p className="text-lg">Loading partial orders...</p>
              </div>
            </div>
          ) : partialOrders.length === 0 ? (
            <Card className="bg-surface">
              <CardContent className="p-8 text-center">
                <i className="fas fa-clipboard-list text-6xl text-gray-300 mb-4"></i>
                <h3 className="text-xl font-semibold text-gray-600 mb-2">No Partial Orders</h3>
                <p className="text-gray-500 mb-6">All orders are either complete or haven't been started yet.</p>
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
              {partialOrders.map((log) => (
                <Card key={log.id} className="bg-surface">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-semibold text-lg">Order #{log.orderId}</h3>
                      <Badge className="bg-yellow-100 text-yellow-800">
                        <i className="fas fa-exclamation-circle mr-1"></i>Partial
                      </Badge>
                    </div>
                    
                    <div className="text-sm text-gray-600 mb-3">
                      <div className="flex items-center mb-1">
                        <i className="fas fa-clock mr-2 text-gray-400"></i>
                        {format(new Date(log.timestamp), "MMM dd, yyyy 'at' h:mm a")}
                      </div>
                      <div className="flex items-center mb-1">
                        <i className="fas fa-user mr-2 text-gray-400"></i>
                        {log.completedBy || "Unknown"}
                      </div>
                      <div className="flex items-center">
                        <i className="fas fa-boxes mr-2 text-gray-400"></i>
                        {getTotalItems(log)} of {getExpectedItems(log)} items scanned
                      </div>
                    </div>

                    <Button 
                      onClick={() => handleOrderClick(log.orderId)}
                      className="w-full bg-primary hover:bg-primary-dark text-white"
                    >
                      <i className="fas fa-arrow-right mr-2"></i>Continue Order
                    </Button>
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
    <div className="max-w-6xl mx-auto p-6">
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

      {isLoading ? (
        <div className="flex items-center justify-center min-h-64">
          <div className="text-center">
            <i className="fas fa-spinner fa-spin text-4xl text-primary mb-4"></i>
            <p className="text-lg">Loading partial orders...</p>
          </div>
        </div>
      ) : partialOrders.length === 0 ? (
        <Card className="bg-surface">
          <CardContent className="p-12 text-center">
            <i className="fas fa-clipboard-list text-8xl text-gray-300 mb-6"></i>
            <h3 className="text-2xl font-semibold text-gray-600 mb-4">No Partial Orders</h3>
            <p className="text-gray-500 text-lg mb-8">All orders are either complete or haven't been started yet.</p>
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
                    <th className="text-left py-4 px-2 font-semibold text-gray-700">Status</th>
                    <th className="text-left py-4 px-2 font-semibold text-gray-700">Last Updated</th>
                    <th className="text-left py-4 px-2 font-semibold text-gray-700">Progress</th>
                    <th className="text-left py-4 px-2 font-semibold text-gray-700">Updated By</th>
                    <th className="text-left py-4 px-2 font-semibold text-gray-700">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {partialOrders.map((log) => (
                    <tr key={log.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                      <td className="py-4 px-2">
                        <span className="font-medium text-secondary">#{log.orderId}</span>
                      </td>
                      <td className="py-4 px-2">
                        <Badge className="bg-yellow-100 text-yellow-800">
                          <i className="fas fa-exclamation-circle mr-1"></i>Partial
                        </Badge>
                      </td>
                      <td className="py-4 px-2 text-gray-600">
                        {format(new Date(log.timestamp), "MMM dd, yyyy 'at' h:mm a")}
                      </td>
                      <td className="py-4 px-2">
                        <div className="flex items-center space-x-2">
                          <span className="text-sm text-gray-600">
                            {getTotalItems(log)} of {getExpectedItems(log)} items
                          </span>
                          <div className="w-16 bg-gray-200 rounded-full h-2">
                            <div 
                              className="bg-yellow-500 h-2 rounded-full" 
                              style={{
                                width: `${Math.round((getTotalItems(log) / getExpectedItems(log)) * 100)}%`
                              }}
                            ></div>
                          </div>
                          <span className="text-xs text-gray-500">
                            {Math.round((getTotalItems(log) / getExpectedItems(log)) * 100)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-2 text-gray-600">
                        {log.completedBy || "Unknown"}
                      </td>
                      <td className="py-4 px-2">
                        <Button
                          onClick={() => handleOrderClick(log.orderId)}
                          size="sm"
                          className="bg-primary hover:bg-primary-dark text-white"
                        >
                          <i className="fas fa-arrow-right mr-1"></i>Continue
                        </Button>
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