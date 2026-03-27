import { useState, useMemo, useCallback } from 'react';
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
  RefreshCw,
  Monitor,
  Settings,
  DollarSign,
  AlertCircle,
  Search,
  CreditCard,
  FileText,
  History,
  MessageSquare,
  Download,
  PhoneOff,
} from 'lucide-react';
import { format } from 'date-fns';
import { Link } from 'wouter';
import {
  type ClickCollectOrder,
  type OrderDetails,
  type Activity,
  type SmsLog,
  statusColors,
  statusLabels,
  OrderLogsDialog,
} from '@/components/click-collect-shared';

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

  const { data: orders = [], isLoading, refetch } = useQuery<ClickCollectOrder[]>({
    queryKey: ['/api/click-collect/orders'],
  });

  const { data: orderDetailsMap = {}, isLoading: isLoadingDetails } = useQuery<Record<string, OrderDetails>>({
    queryKey: ['/api/click-collect/order-details'],
    enabled: orders.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: 2,
  });

  const { data: activities = [] } = useQuery<Activity[]>({
    queryKey: ['/api/click-collect/activities', viewingLogsOrderId],
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/click-collect/activities/${viewingLogsOrderId}`, { signal });
      if (!response.ok) throw new Error('Failed to fetch activities');
      return response.json();
    },
    enabled: viewingLogsOrderId !== null,
  });

  const { data: smsLogs = [] } = useQuery<SmsLog[]>({
    queryKey: ['/api/click-collect/sms-logs-order', viewingLogsOrderId],
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/click-collect/orders/${viewingLogsOrderId}/sms-logs`, { signal });
      if (!response.ok) throw new Error('Failed to fetch SMS logs');
      return response.json();
    },
    enabled: viewingLogsOrderId !== null,
  });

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

  const toggleDownstairsMutation = useMutation({
    mutationFn: async ({ orderId, isDownstairs }: { orderId: number; isDownstairs: boolean }) => {
      return apiRequest('PATCH', `/api/click-collect/orders/${orderId}`, { isDownstairs });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/orders'] });
      toast({ title: 'Downstairs flag updated' });
    },
  });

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

  const ordersToFulfill = useMemo(() => orders.filter((order) => order.status === 'order_confirmed'), [orders]);
  const readyOrders = useMemo(() => orders.filter((order) => order.status === 'ready_for_collection' || order.status === 'overdue'), [orders]);
  const completedOrders = useMemo(() => orders.filter((order) => ['collected', 'refunded', 'cancelled', 'shipped'].includes(order.status)), [orders]);

  const filteredOrdersToFulfill = useMemo(() => ordersToFulfill.filter((order) =>
    order.orderNumber.toLowerCase().includes(searchTerm1.toLowerCase()) ||
    order.customerName.toLowerCase().includes(searchTerm1.toLowerCase()) ||
    order.customerPhone?.toLowerCase().includes(searchTerm1.toLowerCase())
  ), [ordersToFulfill, searchTerm1]);

  const filteredReadyOrders = useMemo(() => readyOrders.filter((order) =>
    order.orderNumber.toLowerCase().includes(searchTerm2.toLowerCase()) ||
    order.customerName.toLowerCase().includes(searchTerm2.toLowerCase()) ||
    order.customerPhone?.toLowerCase().includes(searchTerm2.toLowerCase())
  ), [readyOrders, searchTerm2]);

  const filteredCompletedOrders = useMemo(() => completedOrders.filter((order) =>
    order.orderNumber.toLowerCase().includes(searchTerm3.toLowerCase()) ||
    order.customerName.toLowerCase().includes(searchTerm3.toLowerCase()) ||
    order.customerPhone?.toLowerCase().includes(searchTerm3.toLowerCase())
  ), [completedOrders, searchTerm3]);

  const handleUpdateStatus = useCallback((order: ClickCollectOrder, newStatus: string) => {
    updateOrderMutation.mutate({
      orderId: order.id,
      data: { status: newStatus },
    });
  }, [updateOrderMutation]);

  const toggleSelectOrder = useCallback((orderId: number) => {
    const newSelected = new Set(selectedOrders);
    if (newSelected.has(orderId)) {
      newSelected.delete(orderId);
    } else {
      newSelected.add(orderId);
    }
    setSelectedOrders(newSelected);
  }, [selectedOrders]);

  const selectAllInSection = useCallback((orderList: ClickCollectOrder[]) => {
    const newSelected = new Set(selectedOrders);
    orderList.forEach(order => newSelected.add(order.id));
    setSelectedOrders(newSelected);
  }, [selectedOrders]);

  const deselectAllInSection = useCallback((orderList: ClickCollectOrder[]) => {
    const newSelected = new Set(selectedOrders);
    orderList.forEach(order => newSelected.delete(order.id));
    setSelectedOrders(newSelected);
  }, [selectedOrders]);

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

  const renderSearchBar = (
    searchTerm: string,
    setSearchTerm: (v: string) => void,
    orderList: ClickCollectOrder[],
    testIdPrefix: string,
    showRefresh?: boolean
  ) => (
    <div className="space-y-2 mb-4">
      <div className="relative">
        <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
        <Input
          placeholder="Search by order number, name, or phone..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-10 w-full"
          data-testid={`input-search-${testIdPrefix}`}
        />
      </div>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1 sm:flex-none"
          onClick={() => selectAllInSection(orderList)}
          data-testid={`button-select-all-${testIdPrefix}`}
        >
          Select All
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="flex-1 sm:flex-none"
          onClick={() => deselectAllInSection(orderList)}
          data-testid={`button-deselect-all-${testIdPrefix}`}
        >
          Deselect All
        </Button>
        {showRefresh && (
          <Button
            variant="outline"
            size="sm"
            className="flex-1 sm:flex-none"
            onClick={() => refetch()}
            data-testid="button-refresh"
          >
            <RefreshCw className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        )}
      </div>
    </div>
  );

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
            <AccordionItem key={order.id} value={`${sectionId}-${order.id}`} className="border rounded-lg mb-3 px-3 sm:px-4">
              <AccordionTrigger className="hover:no-underline py-3 sm:py-4">
                <div className="flex items-center w-full pr-2 sm:pr-4 gap-2 sm:gap-3 min-w-0">
                  <Checkbox
                    checked={isSelected}
                    onCheckedChange={() => toggleSelectOrder(order.id)}
                    onClick={(e) => e.stopPropagation()}
                    data-testid={`checkbox-order-${order.id}`}
                    className="shrink-0"
                  />
                  <div className="flex-1 text-left min-w-0 space-y-0.5">
                    {/* Row 1: order number + customer name */}
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="font-bold text-sm sm:text-base shrink-0 cursor-pointer hover:text-blue-600 transition-colors"
                        title="Click to copy order number"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigator.clipboard.writeText(order.orderNumber);
                          toast({ title: `Order #${order.orderNumber} copied` });
                        }}
                      >
                        #{order.orderNumber}
                      </span>
                      <span className="text-gray-400 shrink-0">–</span>
                      <span className="font-medium text-gray-700 text-sm truncate min-w-0">
                        {formatCustomerName(order, orderDetails)}
                      </span>
                    </div>
                    {/* Row 2: date + badges */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs text-gray-500 flex items-center gap-1 shrink-0">
                        <Calendar className="h-3 w-3" />
                        {format(new Date(order.createdAt), 'dd/MM/yy')}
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
                      {!order.customerPhone && (
                        <Badge variant="outline" className="bg-red-50 text-red-600 border-red-200 text-xs" title="No phone number — SMS cannot be sent">
                          <PhoneOff className="h-3 w-3 mr-1" />
                          No Phone
                        </Badge>
                      )}
                      {/* Extra detail badges — visible on desktop only */}
                      {orderDetails && (
                        <span className="hidden sm:flex items-center gap-2 text-xs text-gray-600 flex-wrap">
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
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </AccordionTrigger>

              <AccordionContent>
                <div className="space-y-3 pt-2">

                  {/* Mobile-only customer detail row (visible on phones, hidden on sm+) */}
                  {orderDetails && (
                    <div className="sm:hidden flex flex-col gap-1 text-xs text-gray-600 bg-gray-50 rounded-md p-3 border">
                      <div className="flex items-center gap-1.5">
                        <DollarSign className="h-3.5 w-3.5 text-green-600" />
                        <span className="font-semibold text-green-600 text-sm">
                          ${parseFloat(orderDetails.total_inc_tax).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5" />
                        <span>BC Status: {orderDetails.status}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <CreditCard className="h-3.5 w-3.5" />
                        <span>{orderDetails.payment_method}</span>
                      </div>
                      {order.customerPhone && (
                        <div className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5" />
                          <a href={`tel:${order.customerPhone}`} className="text-blue-600 underline">
                            {order.customerPhone}
                          </a>
                        </div>
                      )}
                      {order.customerEmail && (
                        <div className="flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5" />
                          <span className="truncate">{order.customerEmail}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Order Items */}
                  {isLoadingDetails ? (
                    <div className="flex items-center justify-center py-8 text-gray-500">
                      <RefreshCw className="h-5 w-5 animate-spin mr-2" />
                      Loading order details...
                    </div>
                  ) : orderDetails && orderDetails.products ? (
                    <div>
                      {/* Desktop table */}
                      <div className="hidden sm:block">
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

                      {/* Mobile product card list */}
                      <div className="sm:hidden space-y-2">
                        {orderDetails.products.map((product) => (
                          <div key={product.id} className="flex items-start justify-between gap-2 py-2 border-b last:border-b-0">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-900 leading-snug">{product.name}</p>
                              <p className="text-xs text-gray-500 mt-0.5">{product.sku}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-sm font-semibold text-gray-900">
                                ${parseFloat(product.total_inc_tax).toFixed(2)}
                              </p>
                              <p className="text-xs text-gray-500">
                                {product.quantity} × ${parseFloat(product.base_price).toFixed(2)}
                              </p>
                            </div>
                          </div>
                        ))}
                        <div className="flex justify-between items-center pt-1 font-bold text-sm">
                          <span>Order Total</span>
                          <span className="text-green-600 text-base">
                            ${parseFloat(orderDetails.total_inc_tax).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm text-gray-500 py-4">
                      No order items available
                    </div>
                  )}

                  {/* Actions */}
                  <div className="space-y-2 pt-2 border-t">
                    {/* Primary status actions */}
                    <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2">
                      {order.status === 'order_confirmed' && (
                        <Button
                          variant="default"
                          size="sm"
                          onClick={() => handleUpdateStatus(order, 'ready_for_collection')}
                          className="bg-green-600 hover:bg-green-700 w-full sm:w-auto"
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
                          className="bg-gray-600 hover:bg-gray-700 w-full sm:w-auto"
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
                        className="w-full sm:w-auto"
                        data-testid={`button-toggle-downstairs-${order.id}`}
                      >
                        <MapPin className="h-4 w-4 mr-2" />
                        {order.isDownstairs ? 'Move Upstairs' : 'Move Downstairs'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openLogsDialog(order.id)}
                        className="w-full sm:w-auto"
                        data-testid={`button-view-logs-${order.id}`}
                      >
                        <History className="h-4 w-4 mr-2" />
                        View Logs
                      </Button>
                    </div>

                    {/* SMS actions */}
                    {order.status !== 'collected' && (
                      <div className="grid grid-cols-2 sm:flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleSendDelayedSms(order)}
                          disabled={!order.customerPhone || sendSmsMutation.isPending}
                          className="bg-orange-50 hover:bg-orange-100 border-orange-300 text-orange-700 w-full sm:w-auto"
                          data-testid={`button-sms-delayed-${order.id}`}
                        >
                          <MessageSquare className="h-4 w-4 mr-1 sm:mr-2" />
                          <span className="text-xs sm:text-sm">SMS Delayed</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openCustomSmsDialog(order)}
                          disabled={!order.customerPhone}
                          className="bg-blue-50 hover:bg-blue-100 border-blue-300 text-blue-700 w-full sm:w-auto"
                          data-testid={`button-custom-sms-${order.id}`}
                        >
                          <MessageSquare className="h-4 w-4 mr-1 sm:mr-2" />
                          <span className="text-xs sm:text-sm">Custom SMS</span>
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
      <div className="container mx-auto p-4 sm:p-6">
        <div className="flex items-center justify-center h-64">
          <RefreshCw className="h-8 w-8 animate-spin text-blue-500" />
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 sm:p-6">
      {/* ── Page Header ── */}
      <div className="mb-5 sm:mb-6">
        <div className="flex items-start justify-between gap-3 sm:items-center">
          <div>
            <h1 className="text-xl sm:text-3xl font-bold flex items-center gap-2">
              <Package className="h-6 w-6 sm:h-8 sm:w-8 text-blue-600 shrink-0" />
              Click &amp; Collect Management
            </h1>
            <p className="text-gray-600 mt-1 text-sm hidden sm:block">Manage in-store pickup orders</p>
          </div>

          {/* Desktop: full-label buttons */}
          <div className="hidden sm:flex gap-2 shrink-0">
            <Link href="/click-collect-kiosk">
              <Button variant="outline" data-testid="button-view-kiosk">
                <Monitor className="h-4 w-4 mr-2" />
                View Kiosk Mode
              </Button>
            </Link>
            <Link href="/click-collect-settings">
              <Button variant="outline" data-testid="button-settings">
                <Settings className="h-4 w-4 mr-2" />
                Settings
              </Button>
            </Link>
            <Button
              variant="outline"
              data-testid="button-export-csv"
              onClick={async () => {
                try {
                  const statuses = 'ready_for_collection,order_confirmed';
                  const response = await fetch(`/api/click-collect/export?statuses=${statuses}`, { credentials: 'include' });
                  if (!response.ok) throw new Error('Export failed');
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

          {/* Mobile: icon-only buttons */}
          <div className="flex sm:hidden gap-1.5 shrink-0">
            <Link href="/click-collect-kiosk">
              <Button variant="outline" size="icon" title="View Kiosk Mode" data-testid="button-view-kiosk-mobile">
                <Monitor className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/click-collect-settings">
              <Button variant="outline" size="icon" title="Settings" data-testid="button-settings-mobile">
                <Settings className="h-4 w-4" />
              </Button>
            </Link>
            <Button
              variant="outline"
              size="icon"
              title="Export CSV"
              data-testid="button-export-csv-mobile"
              onClick={async () => {
                try {
                  const statuses = 'ready_for_collection,order_confirmed';
                  const response = await fetch(`/api/click-collect/export?statuses=${statuses}`, { credentials: 'include' });
                  if (!response.ok) throw new Error('Export failed');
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
              <Download className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* ── Bulk Actions Bar ── */}
      {selectedOrders.size > 0 && (
        <Card className="mb-5 sm:mb-6 bg-blue-50 dark:bg-blue-950 border-blue-200">
          <CardContent className="p-3 sm:p-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                <span className="font-semibold text-blue-700 dark:text-blue-300 text-sm">
                  {selectedOrders.size} order(s) selected
                </span>
                <Select value={bulkAction} onValueChange={setBulkAction}>
                  <SelectTrigger className="w-full sm:w-64" data-testid="select-bulk-action">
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
                  className="w-full sm:w-auto"
                  data-testid="button-apply-bulk-action"
                >
                  {bulkUpdateMutation.isPending ? 'Updating...' : 'Apply'}
                </Button>
              </div>
              <Button
                variant="outline"
                onClick={() => setSelectedOrders(new Set())}
                className="w-full sm:w-auto"
                data-testid="button-clear-selection"
              >
                Clear Selection
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Section 1: Orders to Fulfill ── */}
      <Card className="mb-5 sm:mb-6">
        <CardHeader className="bg-blue-50 dark:bg-blue-950 pb-3 sm:pb-6">
          <div className="flex items-start sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg sm:text-xl flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-blue-600 shrink-0" />
                Orders Awaiting Fulfillment
              </CardTitle>
              <CardDescription className="hidden sm:block">Orders confirmed and waiting to be picked</CardDescription>
            </div>
            <Badge className="bg-blue-600 text-white text-sm sm:text-lg sm:px-4 sm:py-2 shrink-0">
              {ordersToFulfill.length}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-4 sm:pt-6">
          {renderSearchBar(searchTerm1, setSearchTerm1, filteredOrdersToFulfill, 'section1')}
          {renderOrderAccordion(filteredOrdersToFulfill, 'section1')}
        </CardContent>
      </Card>

      {/* ── Section 2: Ready / Overdue ── */}
      <Card className="mb-5 sm:mb-6">
        <CardHeader className="bg-green-50 dark:bg-green-950 pb-3 sm:pb-6">
          <div className="flex items-start sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg sm:text-xl flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                Ready for Collection &amp; Overdue
              </CardTitle>
              <CardDescription className="hidden sm:block">Orders ready to be collected by customers</CardDescription>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge className="bg-green-600 text-white text-xs sm:text-sm">
                {readyOrders.filter(o => o.status === 'ready_for_collection').length} Ready
              </Badge>
              <Badge className="bg-red-600 text-white text-xs sm:text-sm">
                {readyOrders.filter(o => o.status === 'overdue').length} Overdue
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-4 sm:pt-6">
          {renderSearchBar(searchTerm2, setSearchTerm2, filteredReadyOrders, 'section2')}
          {renderOrderAccordion(filteredReadyOrders, 'section2')}
        </CardContent>
      </Card>

      {/* ── Section 3: Completed Orders ── */}
      <Card>
        <CardHeader className="bg-gray-50 dark:bg-gray-950 pb-3 sm:pb-6">
          <div className="flex items-start sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg sm:text-xl flex items-center gap-2">
                <Package className="h-5 w-5 text-gray-600 shrink-0" />
                Completed Orders
              </CardTitle>
              <CardDescription className="hidden sm:block">Orders that have been collected, refunded, cancelled, or shipped</CardDescription>
            </div>
            <Badge className="bg-gray-600 text-white text-sm sm:text-lg sm:px-4 sm:py-2 shrink-0">
              {completedOrders.length}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-4 sm:pt-6">
          {renderSearchBar(searchTerm3, setSearchTerm3, filteredCompletedOrders, 'section3', true)}
          {renderOrderAccordion(filteredCompletedOrders, 'section3')}
        </CardContent>
      </Card>

      <OrderLogsDialog
        open={showLogsDialog}
        onOpenChange={setShowLogsDialog}
        activities={activities}
        smsLogs={smsLogs}
      />

      {/* Custom SMS Dialog */}
      <Dialog open={showCustomSmsDialog} onOpenChange={setShowCustomSmsDialog}>
        <DialogContent className="max-w-lg mx-4 sm:mx-auto">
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
            <div className="flex flex-col sm:flex-row justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setShowCustomSmsDialog(false)}
                className="w-full sm:w-auto"
                data-testid="button-cancel-custom-sms"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSendCustomSms}
                disabled={sendSmsMutation.isPending || !customSmsMessage.trim()}
                className="w-full sm:w-auto"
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
