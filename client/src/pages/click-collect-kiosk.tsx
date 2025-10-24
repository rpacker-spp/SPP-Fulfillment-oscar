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

interface SignatureData {
  orderId: number;
  signatureBase64: string;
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
    mutationFn: async ({ orderId, signatureData, collectedByEmail }: { orderId: number; signatureData?: SignatureData; collectedByEmail?: string }) => {
      // Update order status
      await apiRequest('PATCH', `/api/click-collect/orders/${orderId}`, {
        status: 'collected',
        isDownstairs,
        collectedAt: new Date().toISOString(),
        collectedByEmail: collectedByEmail || null,
      });

      // Save signature if provided
      if (signatureData) {
        await apiRequest('POST', '/api/click-collect/signatures', signatureData);
      }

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
    setShowCollectionDialog(true);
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

    const signatureData: SignatureData | undefined = signature
      ? {
          orderId: selectedOrder.id,
          signatureBase64: signature,
        }
      : undefined;

    collectOrderMutation.mutate({
      orderId: selectedOrder.id,
      signatureData,
      collectedByEmail: `kiosk-${staffInitials}`,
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

    if ('touches' in e) {
      // Touch event
      const touch = e.touches[0];
      return {
        offsetX: touch.clientX - rect.left,
        offsetY: touch.clientY - rect.top,
      };
    } else {
      // Mouse event
      return {
        offsetX: e.nativeEvent.offsetX,
        offsetY: e.nativeEvent.offsetY,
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
              {searchResults.map((order) => (
                <Card
                  key={order.id}
                  className="border-l-4 cursor-pointer hover:shadow-lg transition-shadow"
                  style={{ borderLeftColor: statusColors[order.status] || '#6b7280' }}
                  onClick={() => order.status !== 'collected' && openCollectionDialog(order)}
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

                        {order.status === 'collected' && order.collectedAt && (
                          <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                            <div className="flex items-center gap-2 text-green-700">
                              <CheckCircle2 className="h-5 w-5" />
                              <span className="font-medium">
                                Collected on {format(new Date(order.collectedAt), 'dd/MM/yyyy HH:mm')}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>

                      {order.status !== 'collected' && (
                        <Button
                          size="lg"
                          className="ml-4"
                          data-testid={`button-collect-${order.id}`}
                        >
                          <CheckCircle2 className="h-5 w-5 mr-2" />
                          Collect Order
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Collection Dialog */}
      <Dialog open={showCollectionDialog} onOpenChange={setShowCollectionDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl">Collect Order #{selectedOrder?.orderNumber}</DialogTitle>
            <DialogDescription>
              Confirm collection details and capture customer signature
            </DialogDescription>
          </DialogHeader>

          {selectedOrder && (
            <div className="space-y-6">
              {/* Customer Details */}
              <div className="bg-gray-50 p-4 rounded-lg space-y-2">
                <div className="flex items-center gap-2">
                  <User className="h-5 w-5 text-gray-600" />
                  <span className="font-medium">{selectedOrder.customerName}</span>
                </div>
                {selectedOrder.customerPhone && (
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Phone className="h-4 w-4" />
                    <span>{selectedOrder.customerPhone}</span>
                  </div>
                )}
              </div>

              {/* Alternate Collector Name */}
              <div>
                <Label htmlFor="alternate-collector" className="text-base font-medium mb-2 block">
                  Third Party Collector Name (Optional)
                </Label>
                <Input
                  id="alternate-collector"
                  placeholder="Enter name if collecting on behalf of customer..."
                  value={alternateCollectorName}
                  onChange={(e) => setAlternateCollectorName(e.target.value)}
                  data-testid="input-alternate-collector"
                />
                <p className="text-xs text-gray-500 mt-1">Leave blank if customer is collecting in person</p>
              </div>

              {/* Downstairs Flag */}
              <div className="flex items-center space-x-3 p-4 border rounded-lg">
                <Checkbox
                  id="kiosk-downstairs"
                  checked={isDownstairs}
                  onCheckedChange={(checked) => setIsDownstairs(checked as boolean)}
                  data-testid="checkbox-kiosk-downstairs"
                />
                <Label htmlFor="kiosk-downstairs" className="cursor-pointer text-base flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-purple-600" />
                  Mark as Downstairs location
                </Label>
              </div>

              {/* Disclaimer */}
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <p className="text-sm font-medium text-amber-900 mb-2">Important Notice:</p>
                <p className="text-xs text-amber-800">
                  By confirming this collection, you acknowledge that you have verified the customer's identity 
                  and that the order items match the order details. Customers collecting on behalf of others 
                  must provide valid identification. All collections are logged for security purposes.
                </p>
              </div>

              {/* Staff Initials */}
              <div>
                <Label htmlFor="staff-initials" className="text-base font-medium mb-2 block">
                  Staff Initials <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="staff-initials"
                  placeholder="Enter your initials (required)..."
                  value={staffInitials}
                  onChange={(e) => setStaffInitials(e.target.value.toUpperCase())}
                  maxLength={4}
                  className="uppercase"
                  data-testid="input-staff-initials"
                  required
                />
                <p className="text-xs text-gray-500 mt-1">Your initials are required to process this collection</p>
              </div>

              {/* Signature Pad */}
              <div>
                <Label className="text-base font-medium mb-2 block">Customer Signature (Optional)</Label>
                <div className="border-2 border-gray-300 rounded-lg p-2 bg-white">
                  <canvas
                    ref={canvasRef}
                    width={600}
                    height={200}
                    onMouseDown={startDrawing}
                    onMouseMove={draw}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing}
                    onTouchStart={startDrawing}
                    onTouchMove={draw}
                    onTouchEnd={stopDrawing}
                    className="border border-gray-200 rounded cursor-crosshair w-full touch-none"
                    style={{ touchAction: 'none' }}
                    data-testid="canvas-signature"
                  />
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={clearSignature}
                  className="mt-2"
                  data-testid="button-clear-signature"
                >
                  <XCircle className="h-4 w-4 mr-2" />
                  Clear Signature
                </Button>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-4">
                <Button
                  variant="outline"
                  onClick={() => setShowCollectionDialog(false)}
                  size="lg"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleCollectOrder}
                  disabled={collectOrderMutation.isPending}
                  size="lg"
                  data-testid="button-confirm-collection"
                >
                  {collectOrderMutation.isPending ? (
                    <>
                      <RefreshCw className="h-5 w-5 mr-2 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-5 w-5 mr-2" />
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
