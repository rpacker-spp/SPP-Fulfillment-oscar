import { useState, useRef } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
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
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { apiRequest, queryClient } from '@/lib/queryClient';
import {
  Search,
  Package,
  CheckCircle2,
  User,
  Phone,
  Mail,
  Calendar,
  MapPin,
  FileSignature,
  XCircle,
  RefreshCw,
  History,
  MessageSquare,
  AlertCircle,
  CheckCircle,
  Clock,
  Send,
  DollarSign,
  FileText,
  CreditCard,
} from 'lucide-react';
import { format } from 'date-fns';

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
  status?: string;
  payment_method?: string;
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

interface SignatureData {
  orderId: number;
  signatureBase64: string;
}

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

export default function ClickCollectKiosk() {
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<ClickCollectOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<ClickCollectOrder | null>(null);
  const [showCollectionDialog, setShowCollectionDialog] = useState(false);
  const [isDownstairs, setIsDownstairs] = useState(false);
  const [signature, setSignature] = useState('');
  const [alternateCollectorName, setAlternateCollectorName] = useState('');
  const [staffInitials, setStaffInitials] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [fulfillSearchTerm, setFulfillSearchTerm] = useState('');
  const [readySearchTerm, setReadySearchTerm] = useState('');
  const [completedSearchTerm, setCompletedSearchTerm] = useState('');
  const [showReadyOrders, setShowReadyOrders] = useState(false);
  const [showCompletedOrders, setShowCompletedOrders] = useState(false);
  const [viewingLogsOrderId, setViewingLogsOrderId] = useState<number | null>(null);
  const [showLogsDialog, setShowLogsDialog] = useState(false);

  const { data: orders = [] } = useQuery<ClickCollectOrder[]>({
    queryKey: ['/api/click-collect/orders'],
  });

  const { data: orderDetailsMap = {} } = useQuery<Record<string, OrderDetails>>({
    queryKey: ['/api/click-collect/order-details'],
    enabled: orders.length > 0 || searchResults.length > 0,
    staleTime: 5 * 60 * 1000,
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

  const searchMutation = useMutation({
    mutationFn: async (query: string) => {
      const response = await fetch(`/api/click-collect/search?q=${encodeURIComponent(query)}`);
      if (!response.ok) {
        throw new Error('Search failed');
      }
      return response.json() as Promise<ClickCollectOrder[]>;
    },
    onSuccess: (data: ClickCollectOrder[]) => {
      setSearchResults(data);
      if (data.length === 0) {
        toast({
          title: 'No orders found',
          description: 'Try searching with order number, customer name, or phone number',
          variant: 'destructive',
        });
      }
    },
    onError: (error: any) => {
      toast({
        title: 'Search failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const collectOrderMutation = useMutation({
    mutationFn: async ({ 
      orderId, 
      signatureData, 
      collectedByEmail, 
      collectorName, 
      staffInitials 
    }: { 
      orderId: number; 
      signatureData?: SignatureData; 
      collectedByEmail?: string;
      collectorName?: string;
      staffInitials?: string;
    }) => {
      let signatureId: number | null = null;
      if (signatureData) {
        const savedSignature: any = await apiRequest('POST', '/api/click-collect/signatures', signatureData);
        signatureId = savedSignature.id;
      }

      await apiRequest('PATCH', `/api/click-collect/orders/${orderId}`, {
        status: 'collected',
        isDownstairs,
        collectedAt: new Date().toISOString(),
        collectedByEmail: collectedByEmail || null,
        collectorName: collectorName || null,
        collectorEmployeeInitials: staffInitials || null,
        signatureId: signatureId,
      });

      return true;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/orders'] });
      toast({
        title: 'Order collected successfully',
        description: 'The customer has collected their order',
      });
      setShowCollectionDialog(false);
      setSelectedOrder(null);
      setSearchResults([]);
      setSearchTerm('');
      setAlternateCollectorName('');
      setStaffInitials('');
      clearSignature();
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to mark order as collected',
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

  const ordersToFulfill = orders.filter((order) => order.status === 'order_confirmed');
  const readyOrders = orders.filter((order) => order.status === 'ready_for_collection' || order.status === 'overdue');
  const completedOrders = orders.filter((order) => ['collected', 'refunded', 'cancelled', 'shipped'].includes(order.status));

  const filteredOrdersToFulfill = ordersToFulfill.filter((order) =>
    order.orderNumber.toLowerCase().includes(fulfillSearchTerm.toLowerCase()) ||
    order.customerName.toLowerCase().includes(fulfillSearchTerm.toLowerCase()) ||
    order.customerPhone?.toLowerCase().includes(fulfillSearchTerm.toLowerCase())
  );

  const filteredReadyOrders = readyOrders.filter((order) =>
    order.orderNumber.toLowerCase().includes(readySearchTerm.toLowerCase()) ||
    order.customerName.toLowerCase().includes(readySearchTerm.toLowerCase()) ||
    order.customerPhone?.toLowerCase().includes(readySearchTerm.toLowerCase())
  );

  const filteredCompletedOrders = completedOrders.filter((order) =>
    order.orderNumber.toLowerCase().includes(completedSearchTerm.toLowerCase()) ||
    order.customerName.toLowerCase().includes(completedSearchTerm.toLowerCase()) ||
    order.customerPhone?.toLowerCase().includes(completedSearchTerm.toLowerCase())
  );

  const handleSearch = () => {
    if (!searchTerm.trim()) {
      toast({
        title: 'Please enter a search term',
        description: 'Enter order number, customer name, or phone number',
        variant: 'destructive',
      });
      return;
    }
    searchMutation.mutate(searchTerm);
  };

  const openCollectionDialog = (order: ClickCollectOrder) => {
    setSelectedOrder(order);
    setIsDownstairs(order.isDownstairs);
    setAlternateCollectorName('');
    setStaffInitials('');
    clearSignature();
    setShowCollectionDialog(true);
  };

  const closeCollectionDialog = () => {
    setShowCollectionDialog(false);
    clearSignature();
  };

  const handleCollectOrder = () => {
    if (!selectedOrder) return;

    if (!staffInitials.trim()) {
      toast({
        title: 'Staff initials required',
        description: 'Please enter your initials to confirm collection',
        variant: 'destructive',
      });
      return;
    }

    if (!signature) {
      toast({
        title: 'Signature required',
        description: 'Please provide a signature to confirm collection',
        variant: 'destructive',
      });
      return;
    }

    const signatureData: SignatureData = {
      orderId: selectedOrder.id,
      signatureBase64: signature,
    };

    collectOrderMutation.mutate({
      orderId: selectedOrder.id,
      signatureData,
      collectedByEmail: `kiosk-${staffInitials}`,
      collectorName: alternateCollectorName || selectedOrder.customerName,
      staffInitials: staffInitials,
    });
  };

  const openLogsDialog = (orderId: number) => {
    setViewingLogsOrderId(orderId);
    setShowLogsDialog(true);
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getContext('2d')!;
    rect.strokeStyle = '#000';
    rect.lineWidth = 2;
    rect.lineCap = 'round';

    setIsDrawing(true);
    const { offsetX, offsetY } = getCoordinates(e);
    rect.beginPath();
    rect.moveTo(offsetX, offsetY);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d')!;
    const { offsetX, offsetY } = getCoordinates(e);
    ctx.lineTo(offsetX, offsetY);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (isDrawing && canvasRef.current) {
      setSignature(canvasRef.current.toDataURL('image/png'));
    }
    setIsDrawing(false);
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setSignature('');
  };

  const getCoordinates = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { offsetX: 0, offsetY: 0 };

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    if ('touches' in e) {
      const touch = e.touches[0];
      return {
        offsetX: (touch.clientX - rect.left) * scaleX,
        offsetY: (touch.clientY - rect.top) * scaleY,
      };
    } else {
      return {
        offsetX: (e.clientX - rect.left) * scaleX,
        offsetY: (e.clientY - rect.top) * scaleY,
      };
    }
  };

  const renderProductTable = (orderDetails: OrderDetails | undefined) => {
    if (!orderDetails?.products || orderDetails.products.length === 0) {
      return <p className="text-sm text-gray-500 py-2">No product details available</p>;
    }

    return (
      <div className="border rounded overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead className="text-center">Qty</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orderDetails.products.map((product) => (
              <TableRow key={product.id}>
                <TableCell className="font-medium text-sm">{product.name}</TableCell>
                <TableCell className="text-sm text-gray-500">{product.sku}</TableCell>
                <TableCell className="text-center">{product.quantity}</TableCell>
                <TableCell className="text-right">${parseFloat(product.base_price).toFixed(2)}</TableCell>
                <TableCell className="text-right font-medium">${parseFloat(product.total_inc_tax).toFixed(2)}</TableCell>
              </TableRow>
            ))}
            <TableRow className="bg-gray-50 font-bold">
              <TableCell colSpan={4} className="text-right">Order Total:</TableCell>
              <TableCell className="text-right text-green-600">${parseFloat(orderDetails.total_inc_tax).toFixed(2)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    );
  };

  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-bold flex items-center justify-center gap-3">
          <Package className="h-10 w-10 text-blue-600" />
          Click & Collect Kiosk
        </h1>
        <p className="text-gray-600 mt-3 text-lg">Search and collect customer orders</p>
      </div>

      {/* Search Section */}
      <Card className="mb-6">
        <CardContent className="pt-6">
          <div className="flex gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-3.5 h-5 w-5 text-gray-400" />
                <Input
                  placeholder="Enter order number, customer name, or phone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  className="pl-10 text-lg h-12"
                  data-testid="input-kiosk-search"
                  autoFocus
                />
              </div>
            </div>
            <Button
              onClick={handleSearch}
              disabled={searchMutation.isPending}
              size="lg"
              data-testid="button-kiosk-search"
            >
              {searchMutation.isPending ? (
                <>
                  <RefreshCw className="h-5 w-5 mr-2 animate-spin" />
                  Searching...
                </>
              ) : (
                <>
                  <Search className="h-5 w-5 mr-2" />
                  Search
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Search Results */}
      {searchResults.length > 0 && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Search Results ({searchResults.length})</CardTitle>
            <CardDescription>Select an order to mark as collected</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {searchResults.map((order) => {
                const isReadyForCollection = order.status === 'ready_for_collection';
                const isCollected = order.status === 'collected';
                
                return (
                  <Card
                    key={order.id}
                    className={`border-l-4 ${isReadyForCollection ? 'cursor-pointer hover:shadow-lg' : 'cursor-default'} transition-shadow`}
                    style={{ borderLeftColor: statusColors[order.status] || '#6b7280' }}
                    onClick={() => isReadyForCollection && openCollectionDialog(order)}
                    data-testid={`card-order-${order.id}`}
                  >
                    <CardContent className="p-6">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-3">
                            <h3 className="font-bold text-2xl">Order #{order.orderNumber}</h3>
                            <Badge className={`${statusColors[order.status]} text-white`}>
                              {statusLabels[order.status] || order.status}
                            </Badge>
                            {order.isDownstairs && (
                              <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200">
                                <MapPin className="h-4 w-4 mr-1" />
                                Downstairs
                              </Badge>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-3 text-base">
                            <div className="flex items-center gap-3 text-gray-700">
                              <User className="h-5 w-5 text-blue-600" />
                              <span className="font-medium">{order.customerName}</span>
                            </div>
                            {order.customerPhone && (
                              <div className="flex items-center gap-3 text-gray-600">
                                <Phone className="h-5 w-5 text-blue-600" />
                                <span>{order.customerPhone}</span>
                              </div>
                            )}
                            {order.customerEmail && (
                              <div className="flex items-center gap-3 text-gray-600">
                                <Mail className="h-5 w-5 text-blue-600" />
                                <span className="truncate">{order.customerEmail}</span>
                              </div>
                            )}
                            <div className="flex items-center gap-3 text-gray-500 text-sm">
                              <Calendar className="h-4 w-4" />
                              <span>Ordered {format(new Date(order.createdAt), 'dd/MM/yyyy HH:mm')}</span>
                            </div>
                          </div>

                          {isCollected && order.collectedAt && (
                            <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                              <div className="flex items-center gap-2 text-green-700">
                                <CheckCircle2 className="h-5 w-5" />
                                <span className="font-medium">
                                  Collected on {format(new Date(order.collectedAt), 'dd/MM/yyyy HH:mm')}
                                </span>
                              </div>
                            </div>
                          )}
                          
                          {!isCollected && !isReadyForCollection && (
                            <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                              <div className="flex items-center gap-2 text-yellow-700">
                                <XCircle className="h-5 w-5" />
                                <span className="font-medium">
                                  Order must be marked as "Ready for Collection" before it can be collected
                                </span>
                              </div>
                            </div>
                          )}
                        </div>

                        {!isCollected && (
                          <Button
                            size="lg"
                            className="ml-4"
                            disabled={!isReadyForCollection}
                            onClick={(e) => {
                              if (isReadyForCollection) {
                                e.stopPropagation();
                                openCollectionDialog(order);
                              }
                            }}
                            data-testid={`button-collect-${order.id}`}
                          >
                            <CheckCircle2 className="h-5 w-5 mr-2" />
                            Collect Order
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Orders Awaiting Fulfillment */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-blue-500" />
            Orders Awaiting Fulfillment ({ordersToFulfill.length})
          </CardTitle>
          <CardDescription>Orders confirmed and waiting to be prepared for collection</CardDescription>
          <div className="relative mt-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search by order number, name, or phone..."
              value={fulfillSearchTerm}
              onChange={(e) => setFulfillSearchTerm(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
        </CardHeader>
        <CardContent>
          {filteredOrdersToFulfill.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <CheckCircle2 className="h-10 w-10 mx-auto mb-3 opacity-50 text-green-500" />
              <p className="font-medium">No orders awaiting fulfillment</p>
            </div>
          ) : (
            <Accordion type="single" collapsible className="w-full">
              {filteredOrdersToFulfill.map((order) => {
                const orderDetails = orderDetailsMap[order.bigcommerceOrderId];
                return (
                  <AccordionItem key={order.id} value={`fulfill-${order.id}`} className="border rounded-lg mb-3 px-4">
                    <AccordionTrigger className="hover:no-underline py-3">
                      <div className="flex items-center justify-between w-full pr-4">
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
                            <span className="font-medium text-gray-700">{order.customerName}</span>
                            <span className="text-gray-400 hidden sm:inline">|</span>
                            <span className="text-xs text-gray-500 flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {format(new Date(order.createdAt), 'dd/MM/yyyy')}
                            </span>
                            <Badge className={`${statusColors[order.status]} text-white text-xs`}>
                              {statusLabels[order.status] || order.status}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="space-y-4 pt-2">
                        {renderProductTable(orderDetails)}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                          <div className="flex items-center gap-2 text-gray-700">
                            <User className="h-4 w-4 text-blue-600" />
                            <span className="font-medium">{order.customerName}</span>
                          </div>
                          {order.customerPhone && (
                            <div className="flex items-center gap-2 text-gray-600">
                              <Phone className="h-4 w-4 text-blue-600" />
                              <span>{order.customerPhone}</span>
                            </div>
                          )}
                          {order.customerEmail && (
                            <div className="flex items-center gap-2 text-gray-600">
                              <Mail className="h-4 w-4 text-blue-600" />
                              <span className="truncate">{order.customerEmail}</span>
                            </div>
                          )}
                          <div className="flex items-center gap-2 text-gray-500">
                            <Calendar className="h-4 w-4" />
                            <span>{format(new Date(order.createdAt), 'dd/MM/yyyy HH:mm')}</span>
                          </div>
                        </div>

                        <div className="flex justify-end pt-2">
                          <Button
                            onClick={() => updateOrderMutation.mutate({ orderId: order.id, data: { status: 'ready_for_collection' } })}
                            disabled={updateOrderMutation.isPending}
                          >
                            {updateOrderMutation.isPending ? (
                              <>
                                <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                                Updating...
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="h-4 w-4 mr-2" />
                                Mark Ready for Collection
                              </>
                            )}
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

      {/* Ready for Collection */}
      <Card className="mb-6">
        <CardHeader 
          className="cursor-pointer select-none" 
          onClick={() => setShowReadyOrders(!showReadyOrders)}
        >
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Package className="h-5 w-5 text-green-500" />
              Ready for Collection ({readyOrders.length})
            </span>
            <span className={`text-gray-400 transition-transform ${showReadyOrders ? 'rotate-180' : ''}`}>
              ▼
            </span>
          </CardTitle>
          <CardDescription>Orders ready and waiting for customer pickup</CardDescription>
        </CardHeader>
        {showReadyOrders && (
        <>
        <CardHeader className="pt-0">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search by order number, name, or phone..."
              value={readySearchTerm}
              onChange={(e) => setReadySearchTerm(e.target.value)}
              className="pl-9 h-9"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </CardHeader>
        <CardContent>
          {filteredReadyOrders.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <Package className="h-10 w-10 mx-auto mb-3 opacity-50" />
              <p className="font-medium">No orders ready for collection</p>
            </div>
          ) : (
            <Accordion type="single" collapsible className="w-full">
              {filteredReadyOrders.map((order) => {
                const orderDetails = orderDetailsMap[order.bigcommerceOrderId];
                return (
                  <AccordionItem key={order.id} value={`ready-${order.id}`} className="border rounded-lg mb-3 px-4">
                    <AccordionTrigger className="hover:no-underline py-3">
                      <div className="flex items-center justify-between w-full pr-4">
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
                            <span className="font-medium text-gray-700">{order.customerName}</span>
                            <span className="text-gray-400 hidden sm:inline">|</span>
                            <span className="text-xs text-gray-500 flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {format(new Date(order.createdAt), 'dd/MM/yyyy')}
                            </span>
                            <Badge className={`${statusColors[order.status]} text-white text-xs`}>
                              {statusLabels[order.status] || order.status}
                            </Badge>
                            {order.isDownstairs && (
                              <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200 text-xs">
                                <MapPin className="h-3 w-3 mr-1" />
                                Downstairs
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="space-y-4 pt-2">
                        {renderProductTable(orderDetails)}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                          <div className="flex items-center gap-2 text-gray-700">
                            <User className="h-4 w-4 text-blue-600" />
                            <span className="font-medium">{order.customerName}</span>
                          </div>
                          {order.customerPhone && (
                            <div className="flex items-center gap-2 text-gray-600">
                              <Phone className="h-4 w-4 text-blue-600" />
                              <span>{order.customerPhone}</span>
                            </div>
                          )}
                          {order.customerEmail && (
                            <div className="flex items-center gap-2 text-gray-600">
                              <Mail className="h-4 w-4 text-blue-600" />
                              <span className="truncate">{order.customerEmail}</span>
                            </div>
                          )}
                          <div className="flex items-center gap-2 text-gray-500">
                            <Calendar className="h-4 w-4" />
                            <span>{format(new Date(order.createdAt), 'dd/MM/yyyy HH:mm')}</span>
                          </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openLogsDialog(order.id)}
                          >
                            <History className="h-4 w-4 mr-2" />
                            View Logs
                          </Button>
                          <Button
                            onClick={() => openCollectionDialog(order)}
                            className="bg-green-600 hover:bg-green-700"
                          >
                            <CheckCircle2 className="h-4 w-4 mr-2" />
                            Collect Order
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
        </>
        )}
      </Card>

      {/* Completed Orders */}
      <Card className="mb-6">
        <CardHeader 
          className="cursor-pointer select-none" 
          onClick={() => setShowCompletedOrders(!showCompletedOrders)}
        >
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-gray-500" />
              Completed Orders ({completedOrders.length})
            </span>
            <span className={`text-gray-400 transition-transform ${showCompletedOrders ? 'rotate-180' : ''}`}>
              ▼
            </span>
          </CardTitle>
          <CardDescription>Orders that have been collected, refunded, cancelled, or shipped</CardDescription>
        </CardHeader>
        {showCompletedOrders && (
        <>
        <CardHeader className="pt-0">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search by order number, name, or phone..."
              value={completedSearchTerm}
              onChange={(e) => setCompletedSearchTerm(e.target.value)}
              className="pl-9 h-9"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </CardHeader>
        <CardContent>
          {filteredCompletedOrders.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <Package className="h-10 w-10 mx-auto mb-3 opacity-50" />
              <p className="font-medium">No completed orders found</p>
            </div>
          ) : (
            <Accordion type="single" collapsible className="w-full">
              {filteredCompletedOrders.map((order) => {
                const orderDetails = orderDetailsMap[order.bigcommerceOrderId];
                return (
                  <AccordionItem key={order.id} value={`completed-${order.id}`} className="border rounded-lg mb-3 px-4">
                    <AccordionTrigger className="hover:no-underline py-3">
                      <div className="flex items-center justify-between w-full pr-4">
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
                            <span className="font-medium text-gray-700">{order.customerName}</span>
                            <span className="text-gray-400 hidden sm:inline">|</span>
                            <span className="text-xs text-gray-500 flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {format(new Date(order.createdAt), 'dd/MM/yyyy')}
                            </span>
                            <Badge className={`${statusColors[order.status] || 'bg-gray-500'} text-white text-xs`}>
                              {statusLabels[order.status] || order.status}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="space-y-4 pt-2">
                        {renderProductTable(orderDetails)}

                        <div className="flex items-center justify-between pt-2">
                          <Badge className={`${statusColors[order.status] || 'bg-gray-500'} text-white`}>
                            {statusLabels[order.status] || order.status}
                          </Badge>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openLogsDialog(order.id)}
                          >
                            <History className="h-4 w-4 mr-2" />
                            View Logs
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
        </>
        )}
      </Card>

      {/* Collection Dialog */}
      <Dialog open={showCollectionDialog} onOpenChange={setShowCollectionDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="pb-2">
            <DialogTitle className="text-lg">Collect Order #{selectedOrder?.orderNumber}</DialogTitle>
          </DialogHeader>

          {selectedOrder && (
            <div className="space-y-3">
              {/* Customer Details - Compact */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2 bg-gray-50 rounded text-sm">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-gray-600 flex-shrink-0" />
                  <div>
                    <div className="text-xs text-gray-500">Customer</div>
                    <div className="font-medium">{selectedOrder.customerName}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-gray-600 flex-shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs text-gray-500">Email</div>
                    <div className="font-medium text-xs truncate">{selectedOrder.customerEmail || 'N/A'}</div>
                  </div>
                </div>
              </div>

              {/* Order Items */}
              {orderDetailsMap[selectedOrder.bigcommerceOrderId]?.products && (
                <div className="border rounded overflow-hidden">
                  <div className="bg-gray-100 px-2 py-1 text-xs font-medium">
                    Order Items ({orderDetailsMap[selectedOrder.bigcommerceOrderId].products.length})
                  </div>
                  <div className="divide-y max-h-40 overflow-y-auto">
                    {orderDetailsMap[selectedOrder.bigcommerceOrderId].products.map((product) => (
                      <div key={product.id} className="p-2 grid grid-cols-[1fr,auto,auto] gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium truncate">{product.name}</div>
                          <div className="text-gray-500">SKU: {product.sku}</div>
                        </div>
                        <div className="text-right text-gray-600">
                          Qty: {product.quantity}
                        </div>
                        <div className="text-right font-medium">
                          ${parseFloat(product.total_inc_tax).toFixed(2)}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="bg-gray-50 px-2 py-1 flex justify-between items-center text-sm font-bold border-t">
                    <span>Total:</span>
                    <span className="text-green-600">
                      ${parseFloat(orderDetailsMap[selectedOrder.bigcommerceOrderId].total_inc_tax).toFixed(2)}
                    </span>
                  </div>
                </div>
              )}

              {/* Compact Form Fields */}
              <div className="space-y-2">
                {/* Alternate Collector */}
                <div>
                  <Label htmlFor="alternate-collector" className="text-sm font-medium">
                    Third Party Collector (Optional)
                  </Label>
                  <Input
                    id="alternate-collector"
                    placeholder="Leave blank if customer collecting..."
                    value={alternateCollectorName}
                    onChange={(e) => setAlternateCollectorName(e.target.value)}
                    data-testid="input-alternate-collector"
                    className="mt-1"
                  />
                </div>

                {/* Downstairs Flag */}
                <div className="flex items-center space-x-2 p-2 border rounded">
                  <Checkbox
                    id="kiosk-downstairs"
                    checked={isDownstairs}
                    onCheckedChange={(checked) => setIsDownstairs(checked as boolean)}
                    data-testid="checkbox-kiosk-downstairs"
                  />
                  <Label htmlFor="kiosk-downstairs" className="cursor-pointer text-sm flex items-center gap-1">
                    <MapPin className="h-4 w-4 text-purple-600" />
                    Downstairs location
                  </Label>
                </div>

                {/* Signature Pad */}
                <div>
                  <Label className="text-xs font-medium">Customer Signature <span className="text-red-600">*</span></Label>
                  <div className="border border-gray-300 rounded p-1 bg-white mt-1">
                    <canvas
                      ref={canvasRef}
                      width={600}
                      height={120}
                      onMouseDown={startDrawing}
                      onMouseMove={draw}
                      onMouseUp={stopDrawing}
                      onMouseLeave={stopDrawing}
                      onTouchStart={startDrawing}
                      onTouchMove={draw}
                      onTouchEnd={stopDrawing}
                      className="border border-gray-200 rounded cursor-crosshair w-full touch-none"
                      style={{ touchAction: 'none', maxHeight: '120px' }}
                      data-testid="canvas-signature"
                    />
                  </div>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-xs text-gray-600 italic">
                      By signing above, I confirm that I am the customer or an authorized representative with permission to collect this order on behalf of the customer. I acknowledge receipt of the order items in good condition.
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={clearSignature}
                      data-testid="button-clear-signature"
                    >
                      <XCircle className="h-3 w-3 mr-1" />
                      Clear
                    </Button>
                  </div>
                </div>

                {/* Staff Initials */}
                <div>
                  <Label htmlFor="staff-initials" className="text-sm font-medium">
                    Staff Initials <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="staff-initials"
                    placeholder="Enter initials..."
                    value={staffInitials}
                    onChange={(e) => setStaffInitials(e.target.value.toUpperCase())}
                    maxLength={4}
                    className="uppercase mt-1"
                    data-testid="input-staff-initials"
                    required
                  />
                </div>
              </div>

              {/* Action Buttons - Sticky at bottom on mobile */}
              <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2 border-t sticky bottom-0 bg-white pb-2">
                <Button
                  variant="outline"
                  onClick={closeCollectionDialog}
                  className="w-full sm:w-auto"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleCollectOrder}
                  disabled={collectOrderMutation.isPending}
                  className="w-full sm:w-auto"
                  data-testid="button-confirm-collection"
                >
                  {collectOrderMutation.isPending ? (
                    <>
                      <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4 mr-2" />
                      Confirm Collection
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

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
                          const collectorInfo: string[] = [];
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
    </div>
  );
}
