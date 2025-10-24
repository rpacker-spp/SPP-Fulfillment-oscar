import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { apiRequest, queryClient } from '@/lib/queryClient';
import {
  Package,
  CheckCircle2,
  Phone,
  Mail,
  MapPin,
  Calendar,
  User,
  RefreshCw,
  Monitor,
  Settings,
  DollarSign,
  ShoppingCart,
  AlertCircle,
  Search,
  CreditCard,
  FileText,
} from 'lucide-react';
import { format } from 'date-fns';
import { Link } from 'wouter';

interface ClickCollectOrder {
  id: number;
  bigcommerceOrderId: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingMethod: string;
  status: string;
  isDownstairs: boolean;
  remindersSent: number;
  collectedAt: string | null;
  collectedByEmail: string | null;
  createdAt: string;
  updatedAt: string;
}

interface OrderDetails {
  id: number;
  total_inc_tax: string;
  items_total: number;
  status_id: number;
  status: string;
  payment_method: string;
  products: Array<{
    id: number;
    name: string;
    quantity: number;
    base_price: string;
    total_inc_tax: string;
    sku: string;
  }>;
}

const statusColors: Record<string, string> = {
  order_confirmed: 'bg-blue-500',
  ready_for_collection: 'bg-green-500',
  collected: 'bg-gray-500',
  overdue: 'bg-red-500',
};

const statusLabels: Record<string, string> = {
  order_confirmed: 'Order Confirmed',
  ready_for_collection: 'Ready for Collection',
  collected: 'Collected',
  overdue: 'Overdue',
};

export default function ClickCollectManagement() {
  const { toast } = useToast();
  const [searchTerm1, setSearchTerm1] = useState('');
  const [searchTerm2, setSearchTerm2] = useState('');
  const [searchTerm3, setSearchTerm3] = useState('');
  const [selectedOrders, setSelectedOrders] = useState<Set<number>>(new Set());
  const [bulkAction, setBulkAction] = useState('');

  // Fetch all Click & Collect orders
  const { data: orders = [], isLoading, refetch } = useQuery<ClickCollectOrder[]>({
    queryKey: ['/api/click-collect/orders'],
  });

  // Fetch order details from BigCommerce
  const { data: orderDetailsMap = {}, isLoading: isLoadingDetails, error: detailsError } = useQuery<Record<string, OrderDetails>>({
    queryKey: ['/api/click-collect/order-details'],
    enabled: orders.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: 2,
  });

  // Bulk update mutation
  const bulkUpdateMutation = useMutation({
    mutationFn: async ({ orderIds, updates }: { orderIds: number[]; updates: any }) => {
      return apiRequest('POST', '/api/click-collect/orders/bulk-update', { orderIds, updates });
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/orders'] });
      toast({ 
        title: 'Bulk update successful', 
        description: data.message || `${data.updatedCount} order(s) updated` 
      });
      setSelectedOrders(new Set());
      setBulkAction('');
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to update orders',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Update order mutation
  const updateOrderMutation = useMutation({
    mutationFn: async ({ orderId, data }: { orderId: number; data: any }) => {
      return apiRequest('PATCH', `/api/click-collect/orders/${orderId}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/orders'] });
      toast({ title: 'Order updated successfully' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to update order',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Toggle downstairs flag mutation
  const toggleDownstairsMutation = useMutation({
    mutationFn: async ({ orderId, isDownstairs }: { orderId: number; isDownstairs: boolean }) => {
      return apiRequest('PATCH', `/api/click-collect/orders/${orderId}`, { isDownstairs });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/orders'] });
      toast({ title: 'Downstairs flag updated' });
    },
  });

  // Separate orders by status
  const ordersToFulfill = orders.filter((order) => order.status === 'order_confirmed');
  const readyOrders = orders.filter((order) => order.status === 'ready_for_collection' || order.status === 'overdue');
  const completedOrders = orders.filter((order) => order.status === 'collected');

  // Filter orders by search
  const filteredOrdersToFulfill = ordersToFulfill.filter((order) =>
    order.orderNumber.toLowerCase().includes(searchTerm1.toLowerCase()) ||
    order.customerName.toLowerCase().includes(searchTerm1.toLowerCase()) ||
    order.customerPhone?.toLowerCase().includes(searchTerm1.toLowerCase())
  );

  const filteredReadyOrders = readyOrders.filter((order) =>
    order.orderNumber.toLowerCase().includes(searchTerm2.toLowerCase()) ||
    order.customerName.toLowerCase().includes(searchTerm2.toLowerCase()) ||
    order.customerPhone?.toLowerCase().includes(searchTerm2.toLowerCase())
  );

  const filteredCompletedOrders = completedOrders.filter((order) =>
    order.orderNumber.toLowerCase().includes(searchTerm3.toLowerCase()) ||
    order.customerName.toLowerCase().includes(searchTerm3.toLowerCase()) ||
    order.customerPhone?.toLowerCase().includes(searchTerm3.toLowerCase())
  );

  const handleUpdateStatus = (order: ClickCollectOrder, newStatus: string) => {
    updateOrderMutation.mutate({
      orderId: order.id,
      data: { status: newStatus },
    });
  };

  const toggleSelectOrder = (orderId: number) => {
    const newSelected = new Set(selectedOrders);
    if (newSelected.has(orderId)) {
      newSelected.delete(orderId);
    } else {
      newSelected.add(orderId);
    }
    setSelectedOrders(newSelected);
  };

  const selectAllInSection = (orderList: ClickCollectOrder[]) => {
    const newSelected = new Set(selectedOrders);
    orderList.forEach(order => newSelected.add(order.id));
    setSelectedOrders(newSelected);
  };

  const deselectAllInSection = (orderList: ClickCollectOrder[]) => {
    const newSelected = new Set(selectedOrders);
    orderList.forEach(order => newSelected.delete(order.id));
    setSelectedOrders(newSelected);
  };

  const handleBulkAction = () => {
    if (selectedOrders.size === 0) {
      toast({ title: 'No orders selected', variant: 'destructive' });
      return;
    }

    if (!bulkAction) {
      toast({ title: 'Please select an action', variant: 'destructive' });
      return;
    }

    const orderIds = Array.from(selectedOrders);
    let updates = {};

    if (bulkAction === 'ready') {
      updates = { status: 'ready_for_collection' };
    } else if (bulkAction === 'collected') {
      updates = { status: 'collected', collectedAt: new Date().toISOString() };
    } else if (bulkAction === 'downstairs') {
      updates = { isDownstairs: true };
    } else if (bulkAction === 'upstairs') {
      updates = { isDownstairs: false };
    }

    bulkUpdateMutation.mutate({ orderIds, updates });
  };

  const renderOrderAccordion = (orderList: ClickCollectOrder[], sectionId: string) => {
    if (orderList.length === 0) {
      return (
        <div className="text-center py-12 text-gray-500">
          <CheckCircle2 className="h-12 w-12 mx-auto mb-4 opacity-50 text-green-500" />
          <p className="font-semibold">No orders found</p>
        </div>
      );
    }

    return (
      <Accordion type="single" collapsible className="w-full">
        {orderList.map((order) => {
          const orderDetails = orderDetailsMap[order.bigcommerceOrderId];
          const isSelected = selectedOrders.has(order.id);
          
          return (
            <AccordionItem key={order.id} value={`${sectionId}-${order.id}`} className="border rounded-lg mb-3 px-4">
              <AccordionTrigger className="hover:no-underline">
                <div className="flex items-center justify-between w-full pr-4">
                  <div className="flex items-center gap-4">
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => toggleSelectOrder(order.id)}
                      onClick={(e) => e.stopPropagation()}
                      data-testid={`checkbox-order-${order.id}`}
                    />
                    <div className="text-left">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-lg">#{order.orderNumber}</span>
                        <span className="text-gray-600">-</span>
                        <span className="font-medium text-gray-700">{order.customerName}</span>
                        {order.isDownstairs && (
                          <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200">
                            <MapPin className="h-3 w-3 mr-1" />
                            Downstairs
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-right">
                      <div className="text-sm text-gray-500 flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {format(new Date(order.createdAt), 'dd/MM/yyyy')}
                      </div>
                      {orderDetails && (
                        <div className="text-lg font-bold text-green-600 flex items-center gap-1 mt-1">
                          <DollarSign className="h-4 w-4" />
                          {parseFloat(orderDetails.total_inc_tax).toFixed(2)}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="space-y-4 pt-4">
                  {/* Customer Information */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-gray-50 dark:bg-gray-900 rounded-lg">
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-gray-500" />
                      <div>
                        <div className="text-xs text-gray-500">Customer</div>
                        <div className="font-medium">{order.customerName}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-gray-500" />
                      <div>
                        <div className="text-xs text-gray-500">Phone</div>
                        <div className="font-medium">{order.customerPhone || 'N/A'}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-gray-500" />
                      <div>
                        <div className="text-xs text-gray-500">Email</div>
                        <div className="font-medium text-sm truncate">{order.customerEmail || 'N/A'}</div>
                      </div>
                    </div>
                  </div>

                  {/* BigCommerce Order Status and Payment */}
                  {orderDetails && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-blue-50 dark:bg-blue-950 rounded-lg">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-blue-600" />
                        <div>
                          <div className="text-xs text-gray-500">BigCommerce Status</div>
                          <div className="font-medium">{orderDetails.status || 'N/A'}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-blue-600" />
                        <div>
                          <div className="text-xs text-gray-500">Payment Method</div>
                          <div className="font-medium">{orderDetails.payment_method || 'N/A'}</div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Order Items */}
                  {isLoadingDetails ? (
                    <div className="flex items-center justify-center py-8 text-gray-500">
                      <RefreshCw className="h-5 w-5 animate-spin mr-2" />
                      Loading order details...
                    </div>
                  ) : detailsError ? (
                    <div className="flex items-center justify-center py-8 text-amber-600 bg-amber-50 dark:bg-amber-950 rounded-lg">
                      <AlertCircle className="h-5 w-5 mr-2" />
                      Unable to load order items. Please refresh to try again.
                    </div>
                  ) : orderDetails && orderDetails.products ? (
                    <div>
                      <h4 className="font-semibold mb-2 flex items-center gap-2">
                        <ShoppingCart className="h-4 w-4" />
                        Order Items ({orderDetails.products.length})
                      </h4>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Product</TableHead>
                            <TableHead>SKU</TableHead>
                            <TableHead className="text-right">Qty</TableHead>
                            <TableHead className="text-right">Price</TableHead>
                            <TableHead className="text-right">Total</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {orderDetails.products.map((product) => (
                            <TableRow key={product.id}>
                              <TableCell className="font-medium">{product.name}</TableCell>
                              <TableCell className="text-sm text-gray-600">{product.sku}</TableCell>
                              <TableCell className="text-right">{product.quantity}</TableCell>
                              <TableCell className="text-right">${parseFloat(product.base_price).toFixed(2)}</TableCell>
                              <TableCell className="text-right font-semibold">${parseFloat(product.total_inc_tax).toFixed(2)}</TableCell>
                            </TableRow>
                          ))}
                          <TableRow>
                            <TableCell colSpan={4} className="text-right font-bold">Total:</TableCell>
                            <TableCell className="text-right font-bold text-lg text-green-600">
                              ${parseFloat(orderDetails.total_inc_tax).toFixed(2)}
                            </TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </div>
                  ) : (
                    <div className="text-sm text-gray-500 py-4">
                      No order items available
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex gap-2 pt-4 border-t">
                    {order.status === 'order_confirmed' && (
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => handleUpdateStatus(order, 'ready_for_collection')}
                        className="bg-green-600 hover:bg-green-700"
                        data-testid={`button-mark-ready-${order.id}`}
                      >
                        <CheckCircle2 className="h-4 w-4 mr-2" />
                        Mark Ready for Collection
                      </Button>
                    )}
                    {(order.status === 'ready_for_collection' || order.status === 'overdue') && (
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => handleUpdateStatus(order, 'collected')}
                        className="bg-gray-600 hover:bg-gray-700"
                        data-testid={`button-mark-collected-${order.id}`}
                      >
                        <CheckCircle2 className="h-4 w-4 mr-2" />
                        Mark as Collected
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        toggleDownstairsMutation.mutate({
                          orderId: order.id,
                          isDownstairs: !order.isDownstairs,
                        });
                      }}
                      data-testid={`button-toggle-downstairs-${order.id}`}
                    >
                      <MapPin className="h-4 w-4 mr-2" />
                      {order.isDownstairs ? 'Move Upstairs' : 'Move Downstairs'}
                    </Button>
                  </div>
                </div>
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    );
  };

  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex items-center justify-center h-64">
          <RefreshCw className="h-8 w-8 animate-spin text-blue-500" />
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Package className="h-8 w-8 text-blue-600" />
            Click & Collect Management
          </h1>
          <p className="text-gray-600 mt-2">Manage in-store pickup orders</p>
        </div>
        <div className="flex gap-2">
          <Link href="/click-collect-kiosk">
            <Button variant="outline" data-testid="button-view-kiosk">
              <Monitor className="h-4 w-4 mr-2" />
              View Kiosk Mode
            </Button>
          </Link>
          <Link href="/click-collect-settings">
            <Button variant="outline" data-testid="button-settings">
              <Settings className="h-4 w-4 mr-2" />
              SMS Settings
            </Button>
          </Link>
        </div>
      </div>

      {/* Bulk Actions Bar */}
      {selectedOrders.size > 0 && (
        <Card className="mb-6 bg-blue-50 dark:bg-blue-950 border-blue-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <span className="font-semibold text-blue-700 dark:text-blue-300">
                  {selectedOrders.size} order(s) selected
                </span>
                <Select value={bulkAction} onValueChange={setBulkAction}>
                  <SelectTrigger className="w-64" data-testid="select-bulk-action">
                    <SelectValue placeholder="Select bulk action..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ready">Mark Ready for Collection</SelectItem>
                    <SelectItem value="collected">Mark as Collected</SelectItem>
                    <SelectItem value="downstairs">Move to Downstairs</SelectItem>
                    <SelectItem value="upstairs">Move to Upstairs</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  onClick={handleBulkAction}
                  disabled={bulkUpdateMutation.isPending || !bulkAction}
                  data-testid="button-apply-bulk-action"
                >
                  {bulkUpdateMutation.isPending ? 'Updating...' : 'Apply'}
                </Button>
              </div>
              <Button
                variant="outline"
                onClick={() => setSelectedOrders(new Set())}
                data-testid="button-clear-selection"
              >
                Clear Selection
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Section 1: Orders to Fulfill (order_confirmed status) */}
      <Card className="mb-6">
        <CardHeader className="bg-blue-50 dark:bg-blue-950">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-xl flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-blue-600" />
                Orders Awaiting Fulfillment
              </CardTitle>
              <CardDescription>Orders confirmed and waiting to be picked</CardDescription>
            </div>
            <Badge className="bg-blue-600 text-white text-lg px-4 py-2">
              {ordersToFulfill.length} orders
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          {/* Search and Bulk Select */}
          <div className="flex gap-2 mb-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search by order number, name, or phone..."
                value={searchTerm1}
                onChange={(e) => setSearchTerm1(e.target.value)}
                className="pl-10"
                data-testid="input-search-section1"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => selectAllInSection(filteredOrdersToFulfill)}
              data-testid="button-select-all-section1"
            >
              Select All
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => deselectAllInSection(filteredOrdersToFulfill)}
              data-testid="button-deselect-all-section1"
            >
              Deselect All
            </Button>
          </div>
          {renderOrderAccordion(filteredOrdersToFulfill, 'section1')}
        </CardContent>
      </Card>

      {/* Section 2: Ready/Overdue Orders */}
      <Card className="mb-6">
        <CardHeader className="bg-green-50 dark:bg-green-950">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-xl flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
                Ready for Collection & Overdue
              </CardTitle>
              <CardDescription>Orders ready to be collected by customers</CardDescription>
            </div>
            <div className="flex items-center gap-4">
              <Badge className="bg-green-600 text-white">
                {readyOrders.filter(o => o.status === 'ready_for_collection').length} Ready
              </Badge>
              <Badge className="bg-red-600 text-white">
                {readyOrders.filter(o => o.status === 'overdue').length} Overdue
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          {/* Search and Bulk Select */}
          <div className="flex gap-2 mb-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search by order number, name, or phone..."
                value={searchTerm2}
                onChange={(e) => setSearchTerm2(e.target.value)}
                className="pl-10"
                data-testid="input-search-section2"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => selectAllInSection(filteredReadyOrders)}
              data-testid="button-select-all-section2"
            >
              Select All
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => deselectAllInSection(filteredReadyOrders)}
              data-testid="button-deselect-all-section2"
            >
              Deselect All
            </Button>
          </div>
          {renderOrderAccordion(filteredReadyOrders, 'section2')}
        </CardContent>
      </Card>

      {/* Section 3: Completed Orders */}
      <Card>
        <CardHeader className="bg-gray-50 dark:bg-gray-950">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-xl flex items-center gap-2">
                <Package className="h-5 w-5 text-gray-600" />
                Completed Orders
              </CardTitle>
              <CardDescription>Orders that have been collected</CardDescription>
            </div>
            <Badge className="bg-gray-600 text-white text-lg px-4 py-2">
              {completedOrders.length} orders
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          {/* Search and Bulk Select */}
          <div className="flex gap-2 mb-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search by order number, name, or phone..."
                value={searchTerm3}
                onChange={(e) => setSearchTerm3(e.target.value)}
                className="pl-10"
                data-testid="input-search-section3"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => selectAllInSection(filteredCompletedOrders)}
              data-testid="button-select-all-section3"
            >
              Select All
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => deselectAllInSection(filteredCompletedOrders)}
              data-testid="button-deselect-all-section3"
            >
              Deselect All
            </Button>
            <Button variant="outline" onClick={() => refetch()} data-testid="button-refresh">
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>
          {renderOrderAccordion(filteredCompletedOrders, 'section3')}
        </CardContent>
      </Card>
    </div>
  );
}
