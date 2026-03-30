import { useState, useRef, useMemo } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useLocation } from 'wouter';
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
  CheckCircle,
  Clock,
  DollarSign,
  FileText,
  CreditCard,
  WifiOff,
} from 'lucide-react';
import { format } from 'date-fns';
import {
  type ClickCollectOrder,
  type Activity,
  type SmsLog,
  statusColors,
  statusLabels,
  ClickCollectProductTable,
  OrderLogsDialog,
} from '@/components/click-collect-shared';

interface SignatureData {
  orderId: number;
  signatureBase64: string;
}

class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NetworkError';
  }
}

class SessionExpiredError extends Error {
  constructor() {
    super('Session expired — please log in again');
    this.name = 'SessionExpiredError';
  }
}

export default function ClickCollectKiosk() {
  const { toast } = useToast();
  const [, navigate] = useLocation();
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
  const [searchNetworkError, setSearchNetworkError] = useState(false);
  const [lastFailedQuery, setLastFailedQuery] = useState('');

  const { data: orders = [] } = useQuery<ClickCollectOrder[]>({
    queryKey: ['/api/click-collect/orders'],
    staleTime: 0,
    refetchInterval: 60000,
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
      let response: Response;
      try {
        response = await fetch(`/api/click-collect/search?q=${encodeURIComponent(query)}`, { cache: 'no-store' });
      } catch (e) {
        throw new NetworkError('Connection issue — please try again');
      }
      if (!response.ok) {
        if (response.status === 401) {
          throw new SessionExpiredError();
        }
        if (response.status === 503) {
          throw new NetworkError('Connection issue — please try again');
        }
        throw new Error('Search failed');
      }
      return response.json() as Promise<ClickCollectOrder[]>;
    },
    onMutate: () => {
      setSearchResults([]);
      setSearchNetworkError(false);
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
    onError: (error: unknown, query: string) => {
      if (error instanceof SessionExpiredError) {
        toast({
          title: 'Session expired',
          description: (
            <span>
              Your session has expired.{' '}
              <button
                onClick={() => navigate('/login')}
                className="underline font-semibold"
              >
                Log in again
              </button>
            </span>
          ),
          variant: 'destructive',
        });
      } else if (error instanceof NetworkError) {
        setLastFailedQuery(query);
        setSearchNetworkError(true);
      } else {
        toast({
          title: 'Search failed',
          description: error instanceof Error ? error.message : 'An unexpected error occurred',
          variant: 'destructive',
        });
      }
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

  const ordersToFulfill = useMemo(() => orders.filter((order) => order.status === 'order_confirmed'), [orders]);
  const readyOrders = useMemo(() => orders.filter((order) => order.status === 'ready_for_collection' || order.status === 'overdue'), [orders]);
  const completedOrders = useMemo(() => orders.filter((order) => ['collected', 'refunded', 'cancelled', 'shipped'].includes(order.status)), [orders]);

  const filteredOrdersToFulfill = useMemo(() => ordersToFulfill.filter((order) =>
    order.orderNumber.toLowerCase().includes(fulfillSearchTerm.toLowerCase()) ||
    order.customerName.toLowerCase().includes(fulfillSearchTerm.toLowerCase()) ||
    order.customerPhone?.toLowerCase().includes(fulfillSearchTerm.toLowerCase())
  ), [ordersToFulfill, fulfillSearchTerm]);

  const filteredReadyOrders = useMemo(() => readyOrders.filter((order) =>
    order.orderNumber.toLowerCase().includes(readySearchTerm.toLowerCase()) ||
    order.customerName.toLowerCase().includes(readySearchTerm.toLowerCase()) ||
    order.customerPhone?.toLowerCase().includes(readySearchTerm.toLowerCase())
  ), [readyOrders, readySearchTerm]);

  const filteredCompletedOrders = useMemo(() => completedOrders.filter((order) =>
    order.orderNumber.toLowerCase().includes(completedSearchTerm.toLowerCase()) ||
    order.customerName.toLowerCase().includes(completedSearchTerm.toLowerCase()) ||
    order.customerPhone?.toLowerCase().includes(completedSearchTerm.toLowerCase())
  ), [completedOrders, completedSearchTerm]);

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

      {/* Network error retry banner — always shown when search fails due to connectivity */}
      {searchNetworkError && (
        <Card className="mb-6 border-orange-300 bg-orange-50 dark:bg-orange-950 dark:border-orange-700">
          <CardContent className="pt-6 pb-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-orange-700 dark:text-orange-300">
                <WifiOff className="h-5 w-5 flex-shrink-0" />
                <span className="font-medium">Connection issue — tap Retry to search again</span>
              </div>
              <Button
                variant="outline"
                onClick={() => searchMutation.mutate(lastFailedQuery)}
                disabled={searchMutation.isPending}
                className="border-orange-300 text-orange-700 hover:bg-orange-100 dark:border-orange-700 dark:text-orange-300 dark:hover:bg-orange-900 flex-shrink-0"
              >
                <RefreshCw className={`h-4 w-4 mr-2 ${searchMutation.isPending ? 'animate-spin' : ''}`} />
                Retry
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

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
                const canCollect = order.status === 'ready_for_collection' || order.status === 'overdue';
                const isCollected = order.status === 'collected';
                
                return (
                  <Card
                    key={order.id}
                    className={`border-l-4 ${canCollect ? 'cursor-pointer hover:shadow-lg' : 'cursor-default'} transition-shadow`}
                    style={{ borderLeftColor: statusColors[order.status] || '#6b7280' }}
                    onClick={() => canCollect && openCollectionDialog(order)}
                    data-testid={`card-order-${order.id}`}
                  >
                    <CardContent className="p-6">
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                        <div className="flex-1 min-w-0">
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
                          
                          {!isCollected && !canCollect && (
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
                            className="sm:ml-4 shrink-0"
                            disabled={!canCollect}
                            onClick={(e) => {
                              if (canCollect) {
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
                        <ClickCollectProductTable onDemand bigcommerceOrderId={order.bigcommerceOrderId} />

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
                        <ClickCollectProductTable onDemand bigcommerceOrderId={order.bigcommerceOrderId} />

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
                        <ClickCollectProductTable onDemand bigcommerceOrderId={order.bigcommerceOrderId} />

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
              <ClickCollectProductTable onDemand bigcommerceOrderId={selectedOrder.bigcommerceOrderId} />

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

      <OrderLogsDialog
        open={showLogsDialog}
        onOpenChange={setShowLogsDialog}
        activities={activities}
        smsLogs={smsLogs}
      />
    </div>
  );
}
