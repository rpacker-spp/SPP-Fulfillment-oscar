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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { apiRequest, queryClient } from '@/lib/queryClient';
import {
  Search,
  Package,
  Clock,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Phone,
  Mail,
  MapPin,
  Calendar,
  User,
  FileSignature,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Monitor,
  Settings,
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

interface Activity {
  id: number;
  orderId: number;
  action: string;
  performedByEmail: string;
  performedAt: string;
  details: any;
}

const statusColors: Record<string, string> = {
  order_confirmed: 'bg-blue-500',
  ready_for_collection: 'bg-green-500',
  collected: 'bg-gray-500',
  overdue: 'bg-red-500',
  reminder_sent: 'bg-yellow-500',
};

const statusLabels: Record<string, string> = {
  order_confirmed: 'Order Confirmed',
  ready_for_collection: 'Ready for Collection',
  collected: 'Collected',
  overdue: 'Overdue',
  reminder_sent: 'Reminder Sent',
};

export default function ClickCollectManagement() {
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [expandedOrder, setExpandedOrder] = useState<number | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<ClickCollectOrder | null>(null);
  const [showUpdateDialog, setShowUpdateDialog] = useState(false);
  const [showNoteDialog, setShowNoteDialog] = useState(false);
  const [newNote, setNewNote] = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [downstairsFlag, setDownstairsFlag] = useState(false);

  // Fetch all Click & Collect orders
  const { data: orders = [], isLoading, refetch } = useQuery<ClickCollectOrder[]>({
    queryKey: ['/api/click-collect/orders'],
  });

  // Fetch activities for selected order
  const { data: activities = [] } = useQuery<Activity[]>({
    queryKey: ['/api/click-collect/activities', selectedOrder?.id],
    enabled: !!selectedOrder,
  });

  // Update order mutation
  const updateOrderMutation = useMutation({
    mutationFn: async ({ orderId, data }: { orderId: number; data: any }) => {
      return apiRequest('PATCH', `/api/click-collect/orders/${orderId}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/orders'] });
      toast({ title: 'Order updated successfully' });
      setShowUpdateDialog(false);
      setSelectedOrder(null);
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to update order',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Add note mutation
  const addNoteMutation = useMutation({
    mutationFn: async ({ orderId, note }: { orderId: number; note: string }) => {
      return apiRequest('POST', '/api/click-collect/activities', {
        orderId,
        action: 'note_added',
        performedByEmail: 'current-user@example.com', // Will be replaced by backend
        details: { noteContent: note },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/click-collect/activities'] });
      toast({ title: 'Note added successfully' });
      setShowNoteDialog(false);
      setNewNote('');
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to add note',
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

  // Filter orders
  const filteredOrders = orders.filter((order) => {
    const matchesSearch =
      order.orderNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.customerPhone.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'all' || order.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const handleUpdateOrder = () => {
    if (!selectedOrder) return;

    updateOrderMutation.mutate({
      orderId: selectedOrder.id,
      data: {
        status: newStatus,
        isDownstairs: downstairsFlag,
      },
    });
  };

  const handleAddNote = () => {
    if (!selectedOrder || !newNote.trim()) return;

    addNoteMutation.mutate({
      orderId: selectedOrder.id,
      note: newNote,
    });
  };

  const openUpdateDialog = (order: ClickCollectOrder) => {
    setSelectedOrder(order);
    setNewStatus(order.status);
    setDownstairsFlag(order.isDownstairs);
    setShowUpdateDialog(true);
  };

  const openNoteDialog = (order: ClickCollectOrder) => {
    setSelectedOrder(order);
    setShowNoteDialog(true);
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

      {/* Filters and Search */}
      <Card className="mb-6">
        <CardContent className="pt-6">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search by order number, customer name, or phone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                  data-testid="input-search-orders"
                />
              </div>
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full md:w-48" data-testid="select-status-filter">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="order_confirmed">Order Confirmed</SelectItem>
                <SelectItem value="ready_for_collection">Ready for Collection</SelectItem>
                <SelectItem value="collected">Collected</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              onClick={() => refetch()}
              data-testid="button-refresh"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>

          <div className="mt-4 flex items-center gap-4 text-sm">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-blue-500"></div>
              <span>Order Confirmed ({orders.filter(o => o.status === 'order_confirmed').length})</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-green-500"></div>
              <span>Ready ({orders.filter(o => o.status === 'ready_for_collection').length})</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-red-500"></div>
              <span>Overdue ({orders.filter(o => o.status === 'overdue').length})</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-gray-500"></div>
              <span>Collected ({orders.filter(o => o.status === 'collected').length})</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Orders List */}
      <Card>
        <CardHeader>
          <CardTitle>Orders ({filteredOrders.length})</CardTitle>
          <CardDescription>View and manage Click & Collect orders</CardDescription>
        </CardHeader>
        <CardContent>
          {filteredOrders.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No orders found</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => (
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

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                          <div className="flex items-center gap-2 text-gray-600">
                            <User className="h-4 w-4" />
                            <span>{order.customerName}</span>
                          </div>
                          <div className="flex items-center gap-2 text-gray-600">
                            <Phone className="h-4 w-4" />
                            <span>{order.customerPhone || 'N/A'}</span>
                          </div>
                          <div className="flex items-center gap-2 text-gray-600">
                            <Mail className="h-4 w-4" />
                            <span className="truncate">{order.customerEmail || 'N/A'}</span>
                          </div>
                        </div>

                        <div className="mt-2 flex items-center gap-4 text-xs text-gray-500">
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            Created {format(new Date(order.createdAt), 'dd/MM/yyyy HH:mm')}
                          </span>
                          {order.collectedAt && (
                            <span className="flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3" />
                              Collected {format(new Date(order.collectedAt), 'dd/MM/yyyy HH:mm')}
                            </span>
                          )}
                          {order.remindersSent > 0 && (
                            <span className="flex items-center gap-1">
                              <MessageSquare className="h-3 w-3" />
                              {order.remindersSent} reminder{order.remindersSent !== 1 ? 's' : ''} sent
                            </span>
                          )}
                        </div>

                        {expandedOrder === order.id && (
                          <div className="mt-4 pt-4 border-t">
                            <h4 className="font-semibold mb-2 text-sm">Activity Log</h4>
                            {activities.length === 0 ? (
                              <p className="text-sm text-gray-500">No activities recorded</p>
                            ) : (
                              <div className="space-y-2">
                                {activities.map((activity) => (
                                  <div key={activity.id} className="text-sm bg-gray-50 p-2 rounded">
                                    <div className="flex items-center justify-between">
                                      <span className="font-medium">{activity.action.replace(/_/g, ' ').toUpperCase()}</span>
                                      <span className="text-xs text-gray-500">
                                        {format(new Date(activity.performedAt), 'dd/MM/yyyy HH:mm')}
                                      </span>
                                    </div>
                                    <div className="text-gray-600 mt-1">
                                      By: {activity.performedByEmail}
                                      {activity.details?.noteContent && (
                                        <p className="mt-1 italic">{activity.details.noteContent}</p>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col gap-2 ml-4">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openUpdateDialog(order)}
                          data-testid={`button-update-${order.id}`}
                        >
                          Update Status
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openNoteDialog(order)}
                          data-testid={`button-add-note-${order.id}`}
                        >
                          <MessageSquare className="h-4 w-4 mr-1" />
                          Add Note
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setExpandedOrder(expandedOrder === order.id ? null : order.id)}
                          data-testid={`button-toggle-details-${order.id}`}
                        >
                          {expandedOrder === order.id ? (
                            <>
                              <ChevronUp className="h-4 w-4 mr-1" />
                              Hide
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-4 w-4 mr-1" />
                              Details
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Update Order Dialog */}
      <Dialog open={showUpdateDialog} onOpenChange={setShowUpdateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Order #{selectedOrder?.orderNumber}</DialogTitle>
            <DialogDescription>
              Update the status and other details for this Click & Collect order
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Status</Label>
              <Select value={newStatus} onValueChange={setNewStatus}>
                <SelectTrigger data-testid="select-new-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="order_confirmed">Order Confirmed</SelectItem>
                  <SelectItem value="ready_for_collection">Ready for Collection</SelectItem>
                  <SelectItem value="collected">Collected</SelectItem>
                  <SelectItem value="overdue">Overdue</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="downstairs"
                checked={downstairsFlag}
                onCheckedChange={(checked) => setDownstairsFlag(checked as boolean)}
                data-testid="checkbox-downstairs"
              />
              <Label htmlFor="downstairs" className="cursor-pointer">
                Mark as Downstairs location
              </Label>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowUpdateDialog(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleUpdateOrder}
                disabled={updateOrderMutation.isPending}
                data-testid="button-confirm-update"
              >
                {updateOrderMutation.isPending ? 'Updating...' : 'Update Order'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Note Dialog */}
      <Dialog open={showNoteDialog} onOpenChange={setShowNoteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Note - Order #{selectedOrder?.orderNumber}</DialogTitle>
            <DialogDescription>
              Add a note or comment about this order
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Textarea
              placeholder="Enter your note here..."
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              rows={4}
              data-testid="textarea-note"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowNoteDialog(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleAddNote}
                disabled={addNoteMutation.isPending || !newNote.trim()}
                data-testid="button-submit-note"
              >
                {addNoteMutation.isPending ? 'Adding...' : 'Add Note'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
