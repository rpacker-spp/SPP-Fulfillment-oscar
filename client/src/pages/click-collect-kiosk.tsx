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

  // Fetch order details for selected order
  const { data: orderDetailsMap = {} } = useQuery<Record<string, OrderDetails>>({
    queryKey: ['/api/click-collect/order-details'],
    enabled: searchResults.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  // Search mutation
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

  // Mark as collected mutation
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
      // Save signature first if provided
      let signatureId: number | null = null;
      if (signatureData) {
        const savedSignature: any = await apiRequest('POST', '/api/click-collect/signatures', signatureData);
        signatureId = savedSignature.id;
      }

      // Update order status with signature ID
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

  // Signature pad functions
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
      // Touch event
      const touch = e.touches[0];
      return {
        offsetX: (touch.clientX - rect.left) * scaleX,
        offsetY: (touch.clientY - rect.top) * scaleY,
      };
    } else {
      // Mouse event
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

      {/* Search Results */}
      {searchResults.length > 0 && (
        <Card>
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
    </div>
  );
}
