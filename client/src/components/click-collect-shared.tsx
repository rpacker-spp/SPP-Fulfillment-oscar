import { memo, useState, useCallback } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import {
  History,
  MessageSquare,
  CheckCircle,
  XCircle,
  Clock,
  Send,
  AlertCircle,
  FileText,
  RefreshCw,
} from 'lucide-react';
import { format } from 'date-fns';

export interface ClickCollectOrder {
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

export interface OrderDetails {
  id: number;
  total_inc_tax: string;
  items_total: number;
  status_id?: number;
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

export interface Activity {
  id: number;
  orderId: number;
  action: string;
  performedByEmail: string;
  details: any;
  timestamp: string;
}

export interface SmsLog {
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

export const statusColors: Record<string, string> = {
  order_confirmed: 'bg-blue-500',
  ready_for_collection: 'bg-green-500',
  collected: 'bg-gray-500',
  overdue: 'bg-red-500',
  refunded: 'bg-orange-500',
  cancelled: 'bg-red-600',
  shipped: 'bg-indigo-500',
};

export const statusLabels: Record<string, string> = {
  order_confirmed: 'Order Confirmed',
  ready_for_collection: 'Ready for Collection',
  collected: 'Collected',
  overdue: 'Overdue',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
  shipped: 'Shipped',
};

interface ClickCollectProductTableProps {
  orderDetails?: OrderDetails | undefined;
  bigcommerceOrderId?: string;
  onDemand?: boolean;
}

function ProductDetailsTable({ orderDetails }: { orderDetails: OrderDetails }) {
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
}

export const ClickCollectProductTable = memo(function ClickCollectProductTable({ orderDetails, bigcommerceOrderId, onDemand }: ClickCollectProductTableProps) {
  const [loadedDetails, setLoadedDetails] = useState<OrderDetails | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchOrderDetails = useCallback(async () => {
    if (!bigcommerceOrderId) return;
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/click-collect/order-details/${bigcommerceOrderId}`);
      if (!response.ok) {
        throw new Error('Failed to fetch order details');
      }
      const data = await response.json();
      setLoadedDetails(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load order details');
    } finally {
      setIsLoading(false);
    }
  }, [bigcommerceOrderId]);

  if (onDemand && bigcommerceOrderId) {
    if (loadedDetails?.products && loadedDetails.products.length > 0) {
      return <ProductDetailsTable orderDetails={loadedDetails} />;
    }

    if (isLoading) {
      return (
        <div className="flex items-center justify-center py-4 text-gray-500">
          <RefreshCw className="h-4 w-4 animate-spin mr-2" />
          Loading order details...
        </div>
      );
    }

    if (error) {
      return (
        <div className="flex items-center gap-2 py-2 text-sm text-red-500">
          <AlertCircle className="h-4 w-4" />
          {error}
          <Button variant="outline" size="sm" onClick={fetchOrderDetails} className="ml-2">
            Retry
          </Button>
        </div>
      );
    }

    return (
      <Button
        variant="outline"
        size="sm"
        onClick={(e) => {
          e.stopPropagation();
          fetchOrderDetails();
        }}
        className="w-full"
      >
        <FileText className="h-4 w-4 mr-2" />
        Show Order Details
      </Button>
    );
  }

  if (!orderDetails?.products || orderDetails.products.length === 0) {
    return <p className="text-sm text-gray-500 py-2">No product details available</p>;
  }

  return <ProductDetailsTable orderDetails={orderDetails} />;
});

interface OrderLogsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activities: Activity[];
  smsLogs: SmsLog[];
}

export function OrderLogsDialog({ open, onOpenChange, activities, smsLogs }: OrderLogsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
  );
}
