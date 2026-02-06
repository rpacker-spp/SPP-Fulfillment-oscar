import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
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
  History,
  MessageSquare,
  CheckCircle,
  XCircle,
  Clock,
  Send,
  Download,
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
  shipping_first_name?: string;
  shipping_last_name?: string;
  shipping_company?: string;
  products: Array<{
    id: number;
    name: string;
    quantity: number;
    base_price: string;
    total_inc_tax: string;
    sku: string;
  }>;
}

// Helper function to format customer name with company (using shipping details)
const formatCustomerName = (order: ClickCollectOrder, orderDetails?: OrderDetails): string => {
  if (orderDetails?.shipping_first_name || orderDetails?.shipping_last_name) {
    const firstName = orderDetails.shipping_first_name?.trim() || '';
    const lastName = orderDetails.shipping_last_name?.trim() || '';
    const company = orderDetails.shipping_company?.trim() || '';
    const fullName = `${firstName} ${lastName}`.trim();
    
    if (company && fullName) {
      return `${fullName} (${company})`;
    } else if (company) {
      return company;
    } else if (fullName) {
      return fullName;
    }
  }
  return order.customerName;
};

interface Activity {
  id: number;
  orderId: number;
  action: string;
  performedByEmail: string;
  details: any;
  timestamp: string;
}

interface SmsLog {
  id: number;
  orderId: number;
  phoneNumber: string;
  message: string;
  provider: string;
  status: string;
  sentAt: string;
  deliveredAt: string | null;
  failedAt: string | null;
  errorMessage: string | null;
  providerResponse: any;
}

const statusColors: Record<string, string> = {
  order_confirmed: 'bg-blue-500',
  ready_for_collection: 'bg-green-500',
  collected: 'bg-gray-500',
  overdue: 'bg-red-500',
  refunded: 'bg-orange-500',
  cancelled: 'bg-red-600',
  shipped: 'bg-indigo-500',
};

const statusLabels: Record<string, string> = {
  order_confirmed: 'Order Confirmed',
  ready_for_collection: 'Ready for Collection',
  collected: 'Collected',
  overdue: 'Overdue',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
  shipped: 'Shipped',
};

export default function ClickCollectManagement() {
  const { toast } = useToast();
  const [searchTerm1, setSearchTerm1] = useState('');
  const [searchTerm2, setSearchTerm2] = useState('');
  const [searchTerm3, setSearchTerm3] = useState('');
  const [selectedOrders, setSelectedOrders] = useState<Set<number>>(new Set());
  const [bulkAction, setBulkAction] = useState('');
  const [viewingLogsOrderId, setViewingLogsOrderId] = useState<number | null>(null);
  const [showLogsDialog, setShowLogsDialog] = useState(false);
  const [showCustomSmsDialog, setShowCustomSmsDialog] = useState(false);
  const [smsOrderId, setSmsOrderId] = useState<number | null>(null);
  const [customSmsMessage, setCustomSmsMessage] = useState('');

  // Fetch all Click & Collect orders
  const { data: orders = [], isLoading, refetch } = useQuery<ClickCollectOrder[]>({
    queryKey: ['/api/click-collect/orders'],
  });

  // Fetch order details from BigCommerce
  const { data: orderDetailsMap = {}, isLoading: isLoadingDetails } = useQuery<Record<string, OrderDetails>>({
    queryKey: ['/api/click-collect/order-details'],
    enabled: orders.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: 2,
  });

  // Fetch activity logs for selected order
  const { data: activities = [] } = useQuery<Activity[]>({
    queryKey: ['/api/click-collect/activities', viewingLogsOrderId],
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/click-collect/activities/${viewingLogsOrderId}`, { signal });
      if (!response.ok) throw new Error('Failed to fetch activities');
      return response.json();
    },
    enabled: viewingLogsOrderId !== null,
  });

  // Fetch SMS logs for selected order
  const { data: smsLogs = [] } = useQuery<SmsLog[]>({
    queryKey: ['/api/click-collect/sms-logs-order', viewingLogsOrderId],
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/click-collect/orders/${viewingLogsOrderId}/sms-logs`, { signal });
      if (!response.ok) throw new Error('Failed to fetch SMS logs');
      return response.json();
    },
    enabled: viewingLogsOrderId !== null,
  });

  // Bulk update mutation
  const bulkUpdateMutation = useMutation({
    mutationFn: async ({ orderIds, updates }: { orderIds: number[]; updates: any }) => {
      const res = await apiRequest('POST', '/api/click-collect/orders/bulk-update', { orderIds, updates });
      return res.json();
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

  // Send SMS mutation
  const sendSmsMutation = useMutation({
    mutationFn: async ({ orderId, message }: { orderId: number; message: string }) => {
      return apiRequest('POST', '/api/click-collect/send-sms', { orderId, message });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/activities', variables.orderId] });
      toast({ 
        title: 'SMS sent successfully', 
        description: 'Customer has been notified' 
      });
      setShowCustomSmsDialog(false);
      setCustomSmsMessage('');
      setSmsOrderId(null);
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to send SMS',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Separate orders by status
  const ordersToFulfill = orders.filter((order) => order.status === 'order_confirmed');
  const readyOrders = orders.filter((order) => order.status === 'ready_for_collection' || order.status === 'overdue');
  const completedOrders = orders.filter((order) => ['collected', 'refunded', 'cancelled', 'shipped'].includes(order.status));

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
    } else if (bulkAction === 'refunded') {
      updates = { status: 'refunded' };
    } else if (bulkAction === 'cancelled') {
      updates = { status: 'cancelled' };
    } else if (bulkAction === 'shipped') {
      updates = { status: 'shipped' };
    } else if (bulkAction === 'downstairs') {
      updates = { isDownstairs: true };
    } else if (bulkAction === 'upstairs') {
      updates = { isDownstairs: false };
    }

    bulkUpdateMutation.mutate({ orderIds, updates });
  };

  const openLogsDialog = (orderId: number) => {
    setViewingLogsOrderId(orderId);
    setShowLogsDialog(true);
  };

  const handleSendDelayedSms = (order: ClickCollectOrder) => {
    if (!order.customerPhone) {
      toast({
        title: 'Cannot send SMS',
        description: 'No phone number on file for this customer',
        variant: 'destructive',
      });
      return;
    }

    const message = `Your order is being processed, but is awaiting stock. Please contact us if urgent. - SuperPharmacyPlus NOREPLY`;
    sendSmsMutation.mutate({ orderId: order.id, message });
  };

  const openCustomSmsDialog = (order: ClickCollectOrder) => {
    if (!order.customerPhone) {
      toast({
        title: 'Cannot send SMS',
        description: 'No phone number on file for this customer',
        variant: 'destructive',
      });
      return;
    }

    setSmsOrderId(order.id);
    setCustomSmsMessage('');
    setShowCustomSmsDialog(true);
  };

  const handleSendCustomSms = () => {
    if (!customSmsMessage.trim()) {
      toast({
        title: 'Message required',
        description: 'Please enter a message to send',
        variant: 'destructive',
      });
      return;
    }

    if (smsOrderId === null) return;

    const messageWithSuffix = `${customSmsMessage.trim()} - SuperPharmacyPlus NOREPLY`;
    sendSmsMutation.mutate({ orderId: smsOrderId, message: messageWithSuffix });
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
              <AccordionTrigger className="hover:no-underline py-4">
                <div className="flex items-center justify-between w-full pr-4">
                  <div className="flex items-center gap-3">
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => toggleSelectOrder(order.id)}
                      onClick={(e) => e.stopPropagation()}
                      data-testid={`checkbox-order-${order.id}`}
                    />
                    <div className="text-left space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span 
                          className="font-bold text-base cursor-pointer hover:text-blue-600 transition-colors"
                          title="Click to copy order number"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard.writeText(order.orderNumber);
                            toast({ title: `Order #${order.orderNumber} copied` });
                          }}
                        >#{order.orderNumber}</span>
                        <span className="text-gray-400">-</span>
                        <span className="font-medium text-gray-700">{formatCustomerName(order, orderDetails)}</span>
                        <span className="text-gray-400 hidden sm:inline">|</span>
                        <span className="text-xs text-gray-500 flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {format(new Date(order.createdAt), 'dd/MM/yyyy')}
                        </span>
                        {['collected', 'refunded', 'cancelled', 'shipped'].includes(order.status) && (
                          <Badge className={`${statusColors[order.status] || 'bg-gray-500'} text-white text-xs`}>
                            {statusLabels[order.status] || order.status}
                          </Badge>
                        )}
                        {order.isDownstairs && (
                          <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200 text-xs">
                            <MapPin className="h-3 w-3 mr-1" />
                            Downstairs
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap text-xs text-gray-600">
                        {orderDetails && (
                          <>
                            <span className="flex items-center gap-1">
                              <FileText className="h-3 w-3" />
                              BC: {orderDetails.status}
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <CreditCard className="h-3 w-3" />
                              {orderDetails.payment_method}
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Phone className="h-3 w-3" />
                              {order.customerPhone || 'N/A'}
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Mail className="h-3 w-3" />
                              {order.customerEmail || 'N/A'}
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1 font-semibold text-green-600">
                              <DollarSign className="h-3 w-3" />
                              {parseFloat(orderDetails.total_inc_tax).toFixed(2)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2 pt-2">
                  {/* Order Items */}
                  {isLoadingDetails ? (
                    <div className="flex items-center justify-center py-8 text-gray-500">
                      <RefreshCw className="h-5 w-5 animate-spin mr-2" />
                      Loading order details...
                    </div>
                  ) : orderDetails && orderDetails.products ? (
                    <div>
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
                  <div className="space-y-2 pt-2 border-t">
                    <div className="flex gap-2">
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
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openLogsDialog(order.id)}
                        data-testid={`button-view-logs-${order.id}`}
                      >
                        <History className="h-4 w-4 mr-2" />
                        View Logs
                      </Button>
                    </div>
                    {order.status !== 'collected' && (
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleSendDelayedSms(order)}
                          disabled={!order.customerPhone || sendSmsMutation.isPending}
                          className="bg-orange-50 hover:bg-orange-100 border-orange-300 text-orange-700"
                          data-testid={`button-sms-delayed-${order.id}`}
                        >
                          <MessageSquare className="h-4 w-4 mr-2" />
                          SMS Delayed
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openCustomSmsDialog(order)}
                          disabled={!order.customerPhone}
                          className="bg-blue-50 hover:bg-blue-100 border-blue-300 text-blue-700"
                          data-testid={`button-custom-sms-${order.id}`}
                        >
                          <MessageSquare className="h-4 w-4 mr-2" />
                          Custom SMS
                        </Button>
                      </div>
                    )}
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
          <Button 
            variant="outline" 
            data-testid="button-export-csv"
            onClick={async () => {
              try {
                const statuses = 'ready_for_collection,order_confirmed';
                const response = await fetch(`/api/click-collect/export?statuses=${statuses}`, {
                  credentials: 'include'
                });
                if (!response.ok) {
                  throw new Error('Export failed');
                }
                const blob = await response.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `click-collect-export-${new Date().toISOString().split('T')[0]}.csv`;
                document.body.appendChild(a);
                a.click();
                window.URL.revokeObjectURL(url);
                document.body.removeChild(a);
              } catch (error) {
                console.error('Export failed:', error);
              }
            }}
          >
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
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
                    <SelectItem value="refunded">Mark as Refunded</SelectItem>
                    <SelectItem value="cancelled">Mark as Cancelled</SelectItem>
                    <SelectItem value="shipped">Mark as Shipped</SelectItem>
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
              <CardDescription>Orders that have been collected, refunded, cancelled, or shipped</CardDescription>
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

      {/* Logs Dialog */}
      <Dialog open={showLogsDialog} onOpenChange={setShowLogsDialog}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Order Logs</DialogTitle>
            <DialogDescription>View activity history and SMS delivery status</DialogDescription>
          </DialogHeader>
          
          <Tabs defaultValue="activities" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="activities" data-testid="tab-activities">
                <History className="h-4 w-4 mr-2" />
                Activities ({activities.length})
              </TabsTrigger>
              <TabsTrigger value="sms" data-testid="tab-sms">
                <MessageSquare className="h-4 w-4 mr-2" />
                SMS Logs ({smsLogs.length})
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="activities" className="mt-4">
              <div className="space-y-3">
                {activities.length === 0 ? (
                  <p className="text-gray-500 text-center py-8">No activity logs found</p>
                ) : (
                  activities.map((activity) => {
                    const getActivityDescription = () => {
                      const details = activity.details || {};
                      
                      switch (activity.action) {
                        case 'order_created':
                          return `Order created with status: ${statusLabels[details.newStatus] || details.newStatus}`;
                        
                        case 'status_updated':
                          return `Status changed from "${statusLabels[details.previousStatus] || details.previousStatus}" to "${statusLabels[details.newStatus] || details.newStatus}"`;
                        
                        case 'downstairs_flag_updated':
                          return `Location changed from ${details.previousStatus} to ${details.newStatus}`;
                        
                        case 'order_collected':
                          const collectorInfo = [];
                          if (details.collectorName) {
                            collectorInfo.push(`Collected by: ${details.collectorName}${details.isThirdParty ? ' (Third Party)' : ''}`);
                          }
                          if (details.staffInitials) {
                            collectorInfo.push(`Staff: ${details.staffInitials}`);
                          }
                          if (details.signatureId) {
                            collectorInfo.push(`✓ Signature captured (ID: ${details.signatureId})`);
                          }
                          return `Order collected${collectorInfo.length > 0 ? ' - ' + collectorInfo.join(' • ') : ''}`;
                        
                        case 'sms_sent':
                          return `Automated SMS reminder sent (Template: ${details.smsTemplate || 'N/A'})`;
                        
                        case 'manual_sms_sent':
                          return `Manual SMS sent: "${details.smsContent || 'N/A'}"`;
                        
                        case 'manual_sms_failed':
                          return `Manual SMS failed: ${details.error || 'Unknown error'}`;
                        
                        case 'marked_overdue':
                          return details.noteContent || 'Order marked as overdue';
                        
                        default:
                          return activity.action.replace(/_/g, ' ');
                      }
                    };

                    return (
                      <Card key={activity.id} className="p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="font-medium text-sm text-gray-900 capitalize">
                              {activity.action.replace(/_/g, ' ')}
                            </div>
                            <div className="text-sm text-gray-700 mt-1">
                              {getActivityDescription()}
                            </div>
                            <div className="text-xs text-gray-500 mt-2">
                              {activity.performedByEmail === 'system' ? 'System' : activity.performedByEmail} • {format(new Date(activity.timestamp), 'dd/MM/yyyy h:mm a')}
                            </div>
                          </div>
                        </div>
                      </Card>
                    );
                  })
                )}
              </div>
            </TabsContent>
            
            <TabsContent value="sms" className="mt-4">
              <div className="space-y-3">
                {smsLogs.length === 0 ? (
                  <p className="text-gray-500 text-center py-8">No SMS logs found for this order</p>
                ) : (
                  smsLogs.map((log) => {
                    const getStatusIcon = () => {
                      switch (log.status) {
                        case 'sent':
                        case 'delivered':
                          return <CheckCircle className="h-5 w-5 text-green-500" />;
                        case 'failed':
                          return <XCircle className="h-5 w-5 text-red-500" />;
                        case 'pending':
                          return <Clock className="h-5 w-5 text-yellow-500" />;
                        default:
                          return <Send className="h-5 w-5 text-gray-400" />;
                      }
                    };

                    const getStatusBadge = () => {
                      switch (log.status) {
                        case 'sent':
                          return <Badge className="bg-green-100 text-green-800">Sent</Badge>;
                        case 'delivered':
                          return <Badge className="bg-green-100 text-green-800">Delivered</Badge>;
                        case 'failed':
                          return <Badge variant="destructive">Failed</Badge>;
                        case 'pending':
                          return <Badge className="bg-yellow-100 text-yellow-800">Pending</Badge>;
                        default:
                          return <Badge variant="secondary">{log.status}</Badge>;
                      }
                    };

                    return (
                      <Card key={log.id} className="p-4">
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5">{getStatusIcon()}</div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              {getStatusBadge()}
                              <span className="text-xs text-gray-500">
                                via {log.provider === 'smsglobal' ? 'SMSGlobal' : log.provider}
                              </span>
                            </div>
                            <div className="text-sm text-gray-600 mt-2">
                              <span className="font-medium">To:</span> {log.phoneNumber}
                            </div>
                            <div className="text-sm text-gray-700 mt-1 bg-gray-50 p-2 rounded border">
                              {log.message}
                            </div>
                            {log.errorMessage && (
                              <div className="text-sm text-red-600 mt-2 flex items-center gap-1">
                                <AlertCircle className="h-4 w-4" />
                                {log.errorMessage}
                              </div>
                            )}
                            <div className="text-xs text-gray-500 mt-2">
                              {format(new Date(log.sentAt), 'dd/MM/yyyy h:mm:ss a')}
                            </div>
                          </div>
                        </div>
                      </Card>
                    );
                  })
                )}
              </div>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* Custom SMS Dialog */}
      <Dialog open={showCustomSmsDialog} onOpenChange={setShowCustomSmsDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Send Custom SMS</DialogTitle>
            <DialogDescription>
              Send a personalized message to the customer. The message will automatically end with "- SuperPharmacyPlus NOREPLY"
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Your Message</label>
              <Textarea
                value={customSmsMessage}
                onChange={(e) => setCustomSmsMessage(e.target.value)}
                placeholder="Type your message here..."
                rows={5}
                className="w-full"
                data-testid="textarea-custom-sms"
              />
              <p className="text-xs text-gray-500 mt-2">
                Preview: {customSmsMessage.trim() || '[Your message]'} - SuperPharmacyPlus NOREPLY
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setShowCustomSmsDialog(false)}
                data-testid="button-cancel-custom-sms"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSendCustomSms}
                disabled={sendSmsMutation.isPending || !customSmsMessage.trim()}
                data-testid="button-send-custom-sms"
              >
                {sendSmsMutation.isPending ? (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <MessageSquare className="h-4 w-4 mr-2" />
                    Send SMS
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
