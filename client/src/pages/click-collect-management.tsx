import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { apiRequest, queryClient } from '@/lib/queryClient';
import {
  Package,
  Clock,
  CheckCircle2,
  MessageSquare,
  Phone,
  Mail,
  MapPin,
  Calendar,
  User,
  ChevronDown,
  RefreshCw,
  Monitor,
  Settings,
  DollarSign,
  ShoppingCart,
  AlertCircle,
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
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [showStatusDialog, setShowStatusDialog] = useState(false);
  const [showNoteDialog, setShowNoteDialog] = useState(false);
  const [newNote, setNewNote] = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [downstairsFlag, setDownstairsFlag] = useState(false);

  // Fetch all Click & Collect orders
  const { data: orders = [], isLoading, refetch } = useQuery<ClickCollectOrder[]>({
    queryKey: ['/api/click-collect/orders'],
  });

  // Fetch order details from BigCommerce
  const { data: orderDetailsMap = {}, isLoading: isLoadingDetails, error: detailsError } = useQuery<Record<string, OrderDetails>>({
    queryKey: ['/api/click-collect/order-details'],
    enabled: orders.length > 0,
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
    retry: 2,
  });

  // Update order mutation
  const updateOrderMutation = useMutation({
    mutationFn: async ({ orderId, data }: { orderId: number; data: any }) => {
      return apiRequest('PATCH', `/api/click-collect/orders/${orderId}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/orders'] });
      toast({ title: 'Order updated successfully' });
      setShowStatusDialog(false);
      setSelectedOrderId(null);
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
  const otherOrders = orders.filter((order) => order.status !== 'order_confirmed');

  // Filter other orders
  const filteredOtherOrders = otherOrders.filter((order) => {
    const matchesSearch =
      order.orderNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.customerPhone?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'all' || order.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const handleUpdateStatus = (order: ClickCollectOrder, newStatus: string) => {
    updateOrderMutation.mutate({
      orderId: order.id,
      data: { status: newStatus },
    });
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
          {ordersToFulfill.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <CheckCircle2 className="h-12 w-12 mx-auto mb-4 opacity-50 text-green-500" />
              <p className="font-semibold">All orders fulfilled!</p>
              <p className="text-sm mt-2">No orders currently awaiting pickup</p>
            </div>
          ) : (
            <Accordion type="single" collapsible className="w-full">
              {ordersToFulfill.map((order) => {
                const orderDetails = orderDetailsMap[order.bigcommerceOrderId];
                return (
                  <AccordionItem key={order.id} value={`order-${order.id}`} className="border rounded-lg mb-3 px-4">
                    <AccordionTrigger className="hover:no-underline">
                      <div className="flex items-center justify-between w-full pr-4">
                        <div className="flex items-center gap-4">
                          <div className="text-left">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-lg">#{order.orderNumber}</span>
                              {order.isDownstairs && (
                                <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200">
                                  <MapPin className="h-3 w-3 mr-1" />
                                  Downstairs
                                </Badge>
                              )}
                            </div>
                            <div className="text-sm text-gray-600 mt-1">{order.customerName}</div>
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
          )}
        </CardContent>
      </Card>

      {/* Section 2: Other Orders (with filters) */}
      <Card>
        <CardHeader>
          <CardTitle>Other Orders ({otherOrders.length})</CardTitle>
          <CardDescription>Orders ready for collection, collected, or overdue</CardDescription>
        </CardHeader>
        <CardContent>
          {/* Filters */}
          <div className="flex flex-col md:flex-row gap-4 mb-6">
            <div className="flex-1">
              <Input
                placeholder="Search by order number, name, or phone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                data-testid="input-search-orders"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full md:w-48" data-testid="select-status-filter">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="ready_for_collection">Ready for Collection</SelectItem>
                <SelectItem value="collected">Collected</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => refetch()} data-testid="button-refresh">
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>

          {/* Status Summary */}
          <div className="mb-4 flex items-center gap-4 text-sm">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-green-500"></div>
              <span>Ready ({otherOrders.filter(o => o.status === 'ready_for_collection').length})</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-red-500"></div>
              <span>Overdue ({otherOrders.filter(o => o.status === 'overdue').length})</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-gray-500"></div>
              <span>Collected ({otherOrders.filter(o => o.status === 'collected').length})</span>
            </div>
          </div>

          {/* Orders List */}
          {filteredOtherOrders.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No orders found</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOtherOrders.map((order) => {
                const orderDetails = orderDetailsMap[order.bigcommerceOrderId];
                return (
                  <Card key={order.id} className="border-l-4" style={{ borderLeftColor: statusColors[order.status] || '#6b7280' }}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="font-semibold text-lg">Order #{order.orderNumber}</h3>
                            <Badge className={statusColors[order.status]}>
                              {statusLabels[order.status] || order.status}
                            </Badge>
                            {order.isDownstairs && (
                              <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200">
                                <MapPin className="h-3 w-3 mr-1" />
                                Downstairs
                              </Badge>
                            )}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-sm">
                            <div className="flex items-center gap-2 text-gray-600">
                              <User className="h-4 w-4" />
                              <span>{order.customerName}</span>
                            </div>
                            <div className="flex items-center gap-2 text-gray-600">
                              <Phone className="h-4 w-4" />
                              <span>{order.customerPhone || 'N/A'}</span>
                            </div>
                            <div className="flex items-center gap-2 text-gray-600">
                              <Calendar className="h-4 w-4" />
                              <span>{format(new Date(order.createdAt), 'dd/MM/yyyy')}</span>
                            </div>
                            {orderDetails && (
                              <div className="flex items-center gap-2 text-green-600 font-semibold">
                                <DollarSign className="h-4 w-4" />
                                <span>${parseFloat(orderDetails.total_inc_tax).toFixed(2)}</span>
                              </div>
                            )}
                          </div>

                          {order.collectedAt && (
                            <div className="mt-2 text-xs text-gray-500">
                              Collected {format(new Date(order.collectedAt), 'dd/MM/yyyy HH:mm')}
                            </div>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
