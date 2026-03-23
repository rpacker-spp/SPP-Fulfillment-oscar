import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useState, useMemo, useRef, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { StickyNote, MoreVertical, Check, Edit, Trash2, ChevronUp, ChevronDown, MessageSquare, DollarSign, AlertTriangle, CheckCircle, ShoppingCart, X, ArrowUpDown, ArrowUp, ArrowDown, Loader2, ClipboardList, Search, BarChart, AlertCircle, User, Calendar, Clock, Package, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ArrowLeft, Square, CheckSquare, FileText, Zap, CircleDot, CircleAlert, Filter } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { format, subDays, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfYesterday, endOfYesterday } from "date-fns";
import MobileHeader from "@/components/mobile-header";
import { useIsMobile } from "@/hooks/use-mobile";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/queryClient";
import { getCommunicationStatusColor, getCommunicationStatusBadgeColor } from "@/utils/communication-status";
import type { OrderItem, FulfillmentItem } from "@shared/schema";
import { useTitle } from "@/hooks/useTitle";

interface PartialOrderItemOrderData {
  id: number;
  bigcommerceOrderId: string;
  customerName: string | null;
  orderStatus: string | null;
  createdAt: string;
  updatedAt: string;
  orderTotal: string | null;
  shippingMethod: string | null;
  communicationStatus: string | null;
  items: OrderItem[];
}

interface PartialOrderItem {
  id: number;
  orderId: string;
  status: string;
  timestamp: string;
  items: FulfillmentItem[];
  notes: string | null;
  completedBy: string | null;
  orderData: PartialOrderItemOrderData;
}

type DateRange = 'today' | 'yesterday' | 'thisWeek' | 'lastWeek' | 'last7Days' | 'last14Days' | 'last30Days' | 'lastMonth' | 'thisMonth' | 'last60Days' | 'last90Days' | 'allTime' | 'custom';
type SortField = 'orderId' | 'customerName' | 'createdAt' | 'lastUpdated' | 'progress' | 'orderTotal';
type SortDirection = 'asc' | 'desc';
type PageSize = 20 | 40 | 60 | 100;

export default function PartialOrders() {
  const [, setLocation] = useLocation();
  const isMobile = useIsMobile();
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [dateRange, setDateRange] = useState<DateRange>('allTime');
  // Editing states for custom date - shown in inputs but not applied to query until debounced
  const [customDateStartEditing, setCustomDateStartEditing] = useState(() => format(subDays(new Date(), 30), 'yyyy-MM-dd'));
  const [customDateEndEditing, setCustomDateEndEditing] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  // Applied states for custom date - used in query key, updated after debounce
  const [customDateStartApplied, setCustomDateStartApplied] = useState(() => format(subDays(new Date(), 30), 'yyyy-MM-dd'));
  const [customDateEndApplied, setCustomDateEndApplied] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [skuSearchOrderIds, setSkuSearchOrderIds] = useState<string[]>([]);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const customDateTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(20);
  
  // Filter states
  const [shippingMethodFilter, setShippingMethodFilter] = useState<string>('all');
  const [fulfillmentStatusFilter, setFulfillmentStatusFilter] = useState<string>('active');
  const [bcStatusFilter, setBcStatusFilter] = useState<string>('all');
  
  // Modal states
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<PartialOrderItem | null>(null);
  const [editNoteText, setEditNoteText] = useState("");
  
  // Item note modal states
  const [itemNoteModalOpen, setItemNoteModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<{ logId: number; sku: string; notes?: string } | null>(null);
  const [editItemNoteText, setEditItemNoteText] = useState("");
  
  // Communication status modal states
  const [communicationModalOpen, setCommunicationModalOpen] = useState(false);
  const [selectedCommunicationStatus, setSelectedCommunicationStatus] = useState("");

  // System log modal state
  const [systemLogModalOpen, setSystemLogModalOpen] = useState(false);
  const [systemLogOrder, setSystemLogOrder] = useState<PartialOrderItem | null>(null);

  // Show/hide auto-created 'new' orders toggle
  const [showNewOrders, setShowNewOrders] = useState(false);

  // Mark as Partially Shipped modal states
  const [partiallyShippedModalOpen, setPartiallyShippedModalOpen] = useState(false);
  const [partiallyShippedOrderId, setPartiallyShippedOrderId] = useState<string | null>(null);
  
  // Accordion state
  const [openAccordions, setOpenAccordions] = useState<string[]>([]);
  
  // Mobile expandable orders state
  const [expandedMobileOrders, setExpandedMobileOrders] = useState<Set<number>>(new Set());
  
  // Bulk selection state
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [bulkActionInProgress, setBulkActionInProgress] = useState(false);

  // B2B filter state
  const [showB2BOnly, setShowB2BOnly] = useState(false);

  // Mobile filter collapse state
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Track BC status updates
  const [bcStatuses, setBcStatuses] = useState<Record<string, string>>({});
  const [fetchingBcStatus, setFetchingBcStatus] = useState(false);

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { isAuthenticated } = useAuth();
  
  useTitle("Partial Orders");

  // Fetch B2B order IDs for display badges (lightweight - 5-min cache, not used for filtering)
  const { data: b2bOrderData } = useQuery<{ orderIds: number[] }>({
    queryKey: ["/api/b2b-admin/b2b-order-ids"],
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
  });

  // Used only for badge display, not for filtering (filtering is done server-side)
  const b2bOrderIds = useMemo(() => new Set(b2bOrderData?.orderIds || []), [b2bOrderData]);

  // Status logs for View Logs modal
  interface StatusLog {
    id: number;
    orderId: string;
    previousStatus: string | null;
    newStatus: string;
    source: string;
    metadata: { notes?: string; webhookEventId?: number; userId?: string; userName?: string } | null;
    createdAt: string;
  }
  const { data: statusLogs, isLoading: statusLogsLoading } = useQuery<StatusLog[]>({
    queryKey: ["/api/fulfillment-logs/order", systemLogOrder?.orderId, "status-logs"],
    queryFn: async () => {
      const res = await fetch(`/api/fulfillment-logs/order/${systemLogOrder!.orderId}/status-logs`);
      if (!res.ok) throw new Error('Failed to fetch status logs');
      return res.json();
    },
    enabled: systemLogModalOpen && !!systemLogOrder?.orderId,
    staleTime: 30 * 1000,
  });

  // Get date range bounds
  const getDateRangeBounds = (range: DateRange): { start: Date; end: Date } => {
    const today = new Date();
    switch (range) {
      case 'today':
        return { start: startOfDay(today), end: endOfDay(today) };
      case 'yesterday':
        return { start: startOfYesterday(), end: endOfYesterday() };
      case 'thisWeek':
        return { start: startOfWeek(today, { weekStartsOn: 1 }), end: endOfWeek(today, { weekStartsOn: 1 }) };
      case 'lastWeek': {
        const lastWeekStart = startOfWeek(subDays(today, 7), { weekStartsOn: 1 });
        const lastWeekEnd = endOfWeek(subDays(today, 7), { weekStartsOn: 1 });
        return { start: lastWeekStart, end: lastWeekEnd };
      }
      case 'last7Days':
        return { start: startOfDay(subDays(today, 7)), end: endOfDay(today) };
      case 'last14Days':
        return { start: startOfDay(subDays(today, 14)), end: endOfDay(today) };
      case 'last30Days':
        return { start: startOfDay(subDays(today, 30)), end: endOfDay(today) };
      case 'lastMonth': {
        const lastMonth = subDays(today, today.getDate());
        return { start: startOfDay(new Date(lastMonth.getFullYear(), lastMonth.getMonth(), 1)), 
                 end: endOfDay(new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)) };
      }
      case 'thisMonth':
        return { start: startOfDay(new Date(today.getFullYear(), today.getMonth(), 1)), 
                 end: endOfDay(today) };
      case 'last60Days':
        return { start: startOfDay(subDays(today, 60)), end: endOfDay(today) };
      case 'last90Days':
        return { start: startOfDay(subDays(today, 90)), end: endOfDay(today) };
      case 'allTime':
        return { start: new Date(2020, 0, 1), end: endOfDay(today) };
      case 'custom':
        return {
          start: customDateStartApplied ? startOfDay(new Date(customDateStartApplied + 'T00:00:00')) : startOfDay(subDays(today, 30)),
          end: customDateEndApplied ? endOfDay(new Date(customDateEndApplied + 'T00:00:00')) : endOfDay(today),
        };
      default:
        return { start: startOfDay(subDays(today, 30)), end: endOfDay(today) };
    }
  };

  const { start: dateStart, end: dateEnd } = getDateRangeBounds(dateRange);

  // Single optimized query - all filtering done server-side
  const { data: partialOrdersData, isLoading } = useQuery<{
    data: PartialOrderItem[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  }>({
    queryKey: ["/api/partial-orders", {
      dateStart: dateStart.toISOString(),
      dateEnd: dateEnd.toISOString(),
      page: currentPage,
      pageSize,
      search: debouncedSearch,
      shippingMethod: shippingMethodFilter,
      fulfillmentStatus: fulfillmentStatusFilter,
      sortField,
      sortDirection,
      showB2BOnly,
      skuOrderIds: skuSearchOrderIds.join(','),
    }],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('dateStart', dateStart.toISOString());
      params.set('dateEnd', dateEnd.toISOString());
      params.set('page', String(currentPage));
      params.set('pageSize', String(pageSize));
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (shippingMethodFilter !== 'all') params.set('shippingMethod', shippingMethodFilter);
      if (fulfillmentStatusFilter !== 'all') params.set('fulfillmentStatus', fulfillmentStatusFilter);
      params.set('sortField', sortField);
      params.set('sortDirection', sortDirection);
      if (showB2BOnly) params.set('showB2BOnly', 'true');
      if (skuSearchOrderIds.length > 0) params.set('skuOrderIds', skuSearchOrderIds.join(','));
      const res = await fetch(`/api/partial-orders?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch partial orders');
      return res.json();
    },
    enabled: isAuthenticated,
    staleTime: 30 * 1000,
  });

  const paginatedOrders: PartialOrderItem[] = partialOrdersData?.data || [];
  const totalCount = partialOrdersData?.total || 0;
  const totalPages = partialOrdersData?.totalPages || 1;

  // BC status filter - applied client-side since it comes from an external API
  // Note: this only filters within the current page; use the date range + other server-side filters
  // to narrow down results before applying BC status filter
  const filteredByBcStatus = useMemo((): PartialOrderItem[] => {
    if (bcStatusFilter === 'all') return paginatedOrders;
    return paginatedOrders.filter((item) => {
      const orderStatus = bcStatuses[item.orderId] || item.orderData?.orderStatus || '';
      return orderStatus === bcStatusFilter;
    });
  }, [paginatedOrders, bcStatusFilter, bcStatuses]);

  // Hide auto-created 'new' orders (status=new, completedBy=system) unless toggle is on
  const autoNewOrders = useMemo(
    () => filteredByBcStatus.filter((item) => item.status === 'new' && item.completedBy === 'system'),
    [filteredByBcStatus]
  );
  const hiddenNewCount = showNewOrders ? 0 : autoNewOrders.length;

  const displayedOrders: PartialOrderItem[] = useMemo(
    () => showNewOrders
      ? filteredByBcStatus
      : filteredByBcStatus.filter((item) => !(item.status === 'new' && item.completedBy === 'system')),
    [filteredByBcStatus, showNewOrders]
  );

  // Fetch BC statuses for currently displayed orders
  useEffect(() => {
    if (!isLoading && paginatedOrders.length > 0) {
      const fetchBcStatuses = async () => {
        setFetchingBcStatus(true);
        try {
          const orderIds = paginatedOrders.map((order) => order.orderId);
          const response = await fetch('/api/orders/bc-status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderIds }),
          });
          if (response.ok) {
            const data = await response.json();
            setBcStatuses(prev => ({ ...prev, ...(data.statuses || {}) }));
          }
        } catch (error) {
          console.error('Failed to fetch BC statuses:', error);
        } finally {
          setFetchingBcStatus(false);
        }
      };
      const timer = setTimeout(fetchBcStatuses, 500);
      return () => clearTimeout(timer);
    }
  }, [isLoading, paginatedOrders.length, currentPage]);

  const uniqueBcStatuses = useMemo(() => {
    const statuses = new Set<string>();
    Object.values(bcStatuses).forEach(status => { if (status) statuses.add(status); });
    paginatedOrders.forEach((item) => {
      if (item.orderData?.orderStatus) statuses.add(item.orderData.orderStatus);
    });
    return Array.from(statuses).sort();
  }, [bcStatuses, paginatedOrders]);

  // Fetch shipping methods
  const { data: uniqueShippingMethods = [] } = useQuery<string[]>({
    queryKey: ["/api/shipping-methods"],
    staleTime: 5 * 60 * 1000,
  });

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Mutation for marking an order as complete
  const markCompleteMutation = useMutation({
    mutationFn: async (orderId: string) => {
      return apiRequest("POST", `/api/fulfillment-logs/mark-complete/${orderId}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/partial-orders"] });
      toast({ title: "Order Marked Complete", description: "Order has been marked as complete with all items fulfilled." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to mark order as complete", variant: "destructive" });
    }
  });

  const deleteOrderMutation = useMutation({
    mutationFn: async (orderId: string) => {
      return apiRequest("DELETE", `/api/fulfillment-logs/order/${orderId}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/partial-orders"] });
      toast({ title: "Order Deleted", description: "All fulfillment records for this order have been deleted." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to delete order", variant: "destructive" });
    }
  });

  const updateNoteMutation = useMutation({
    mutationFn: async ({ orderId, notes }: { orderId: string; notes: string }) => {
      return apiRequest("PATCH", `/api/fulfillment-logs/order/${orderId}/notes`, { notes });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/partial-orders"] });
      toast({ title: "Note Updated", description: "Order note has been updated successfully." });
      setNoteModalOpen(false);
      setSelectedOrder(null);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to update note", variant: "destructive" });
    }
  });

  const markRefundedMutation = useMutation({
    mutationFn: async (orderId: string) => {
      return apiRequest("POST", `/api/orders/${orderId}/refund`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/partial-orders"] });
      toast({ title: "Order Marked as Refunded", description: "Order has been marked as refunded successfully." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to mark order as refunded", variant: "destructive" });
    }
  });

  // Mutation for marking an order as Partially Shipped in BigCommerce
  const markPartiallyShippedMutation = useMutation({
    mutationFn: async (orderId: string) => {
      return apiRequest("POST", `/api/orders/${orderId}/mark-partially-shipped`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      toast({
        title: "Order Marked as Partially Shipped",
        description: "BigCommerce order status has been updated to Partially Shipped.",
        variant: "default"
      });
      setPartiallyShippedModalOpen(false);
      setPartiallyShippedOrderId(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to mark order as Partially Shipped",
        variant: "destructive"
      });
    }
  });

  // Mutation for updating communication status
  const updateCommunicationStatusMutation = useMutation({
    mutationFn: async ({ orderId, status }: { orderId: string; status: string }) => {
      return apiRequest("PATCH", `/api/orders/${orderId}/communication-status`, { status });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/partial-orders"] });
      toast({ title: "Communication Status Updated", description: "Communication status has been updated successfully." });
      setCommunicationModalOpen(false);
      setSelectedOrder(null);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to update communication status", variant: "destructive" });
    }
  });

  const updateItemNoteMutation = useMutation({
    mutationFn: async ({ logId, sku, notes }: { logId: number; sku: string; notes: string }) => {
      return apiRequest("PATCH", `/api/fulfillment-logs/${logId}/item/${sku}/notes`, { notes });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/partial-orders"] });
      toast({ title: "Item Note Updated", description: "Line item note has been updated successfully." });
      setItemNoteModalOpen(false);
      setSelectedItem(null);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to update item note", variant: "destructive" });
    }
  });

  const toggleManualOrderFlagMutation = useMutation({
    mutationFn: async ({ logId, sku, manualOrderFlag }: { logId: number; sku: string; manualOrderFlag: 'needs-ordering' | 'ordered' | null }) => {
      return apiRequest("PATCH", `/api/fulfillment-logs/${logId}/item/${sku}/manual-order-flag`, { manualOrderFlag });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/partial-orders"] });
      const message = variables.manualOrderFlag === 'needs-ordering' 
        ? "Item flagged for manual ordering"
        : variables.manualOrderFlag === 'ordered'
        ? "Item marked as ordered"
        : "Manual order flag removed";
      toast({ title: "Status Updated", description: message });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to update manual order flag", variant: "destructive" });
    }
  });

  const bulkMarkCompleteMutation = useMutation({
    mutationFn: async (orderIds: string[]) => {
      return apiRequest("POST", `/api/fulfillment-logs/bulk-mark-complete`, { orderIds });
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/partial-orders"] });
      setSelectedOrderIds(new Set());
      toast({ title: "Bulk Action Complete", description: data.message || `${data.successCount} orders marked as complete` });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to bulk mark orders as complete", variant: "destructive" });
    }
  });

  const bulkMarkRefundedMutation = useMutation({
    mutationFn: async (orderIds: string[]) => {
      return apiRequest("POST", `/api/fulfillment-logs/bulk-mark-refunded`, { orderIds });
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/partial-orders"] });
      setSelectedOrderIds(new Set());
      toast({ title: "Bulk Action Complete", description: data.message || `${data.successCount} orders marked as refunded` });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to bulk mark orders as refunded", variant: "destructive" });
    }
  });

  // Bulk selection handlers
  const handleSelectOrder = (orderId: string, selected: boolean) => {
    setSelectedOrderIds(prev => {
      const newSet = new Set(prev);
      if (selected) newSet.add(orderId);
      else newSet.delete(orderId);
      return newSet;
    });
  };

  const handleSelectAll = (selected: boolean) => {
    if (selected) {
      const allOrderIds = displayedOrders.map((item) => item.orderId);
      setSelectedOrderIds(new Set(allOrderIds));
    } else {
      setSelectedOrderIds(new Set());
    }
  };

  const handleBulkMarkComplete = async () => {
    const orderIds = Array.from(selectedOrderIds);
    if (orderIds.length === 0) return;
    if (confirm(`Are you sure you want to mark ${orderIds.length} orders as complete?`)) {
      setBulkActionInProgress(true);
      try { await bulkMarkCompleteMutation.mutateAsync(orderIds); }
      finally { setBulkActionInProgress(false); }
    }
  };

  const handleBulkMarkRefunded = async () => {
    const orderIds = Array.from(selectedOrderIds);
    if (orderIds.length === 0) return;
    if (confirm(`Are you sure you want to mark ${orderIds.length} orders as refunded?`)) {
      setBulkActionInProgress(true);
      try { await bulkMarkRefundedMutation.mutateAsync(orderIds); }
      finally { setBulkActionInProgress(false); }
    }
  };

  // Detect auto-generated webhook system notes (legacy DB records created before the fix)
  const isSystemNote = (notes: string | null): boolean => {
    if (!notes || !notes.trim()) return false;
    return /^Auto-created from webhook/i.test(notes.trim());
  };

  // Returns true only when there's a real user-written note
  const hasUserNote = (notes: string | null): boolean => {
    return !!notes && !!notes.trim() && !isSystemNote(notes);
  };

  const openNoteModal = (order: PartialOrderItem) => {
    setSelectedOrder(order);
    // Don't pre-fill with system notes — user should start fresh
    setEditNoteText(hasUserNote(order.notes) ? order.notes! : "");
    setNoteModalOpen(true);
  };

  const openItemNoteModal = (logId: number, sku: string, notes?: string) => {
    setSelectedItem({ logId, sku, notes });
    setEditItemNoteText(notes || "");
    setItemNoteModalOpen(true);
  };

  const handleToggleManualOrderFlag = (logId: number, sku: string, currentFlag: 'needs-ordering' | 'ordered' | null | undefined) => {
    let newFlag: 'needs-ordering' | 'ordered' | null;
    if (!currentFlag) newFlag = 'needs-ordering';
    else if (currentFlag === 'needs-ordering') newFlag = 'ordered';
    else newFlag = null;
    toggleManualOrderFlagMutation.mutate({ logId, sku, manualOrderFlag: newFlag });
  };

  const handleMarkComplete = async (orderId: string) => {
    if (confirm("Are you sure you want to mark this order as complete?")) {
      markCompleteMutation.mutate(orderId);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (confirm("Are you sure you want to delete all fulfillment records for this order? This action cannot be undone.")) {
      deleteOrderMutation.mutate(orderId);
    }
  };

  const handleMarkRefunded = async (orderId: string) => {
    if (confirm("Are you sure you want to mark this order as refunded?")) {
      markRefundedMutation.mutate(orderId);
    }
  };

  const openCommunicationModal = (order: PartialOrderItem) => {
    setSelectedOrder(order);
    setSelectedCommunicationStatus(order.orderData?.communicationStatus || "Not Contacted");
    setCommunicationModalOpen(true);
  };

  const handleUpdateCommunicationStatus = () => {
    if (selectedOrder) {
      updateCommunicationStatusMutation.mutate({
        orderId: selectedOrder.orderId,
        status: selectedCommunicationStatus
      });
    }
  };

  const isSkuOrBarcode = (query: string) => {
    if (!query.trim()) return false;
    const trimmed = query.trim();
    const alphanumericPattern = /^[A-Za-z0-9\-_]+$/;
    const isAlphanumeric = alphanumericPattern.test(trimmed);
    const commonWords = ['order', 'customer', 'name', 'user', 'warehouse'];
    const containsCommonWords = commonWords.some(word => trimmed.toLowerCase().includes(word.toLowerCase()));
    return isAlphanumeric && !containsCommonWords;
  };

  const searchOrdersBySku = async (identifier: string) => {
    try {
      const response = await fetch(`/api/orders/search-by-sku/${encodeURIComponent(identifier)}`);
      if (response.ok) {
        const data = await response.json();
        return data.orderIds || [];
      }
    } catch (error) {
      console.error('Error searching orders by SKU:', error);
    }
    return [];
  };

  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);

    if (isSkuOrBarcode(query) && query.length >= 3) {
      searchTimeoutRef.current = setTimeout(async () => {
        const orderIds = await searchOrdersBySku(query);
        setSkuSearchOrderIds(orderIds);
        setCurrentPage(1);
      }, 500);
    } else {
      setSkuSearchOrderIds([]);
    }
  };

  const handleOrderClick = (orderId: string) => {
    setLocation(`/order/${orderId}?from=partial`);
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
    setCurrentPage(1);
  };

  const getTotalItems = (log: PartialOrderItem) => {
    if (!log.items || !Array.isArray(log.items)) return 0;
    return log.items.reduce((total: number, item) => total + (item.scanned || 0) + (item.manual || 0), 0);
  };

  const getExpectedItems = (log: PartialOrderItem) => {
    if (!log.items || !Array.isArray(log.items)) return 0;
    return log.items.reduce((total: number, item) => total + (item.expected || 0), 0);
  };

  const getUserInitials = (completedBy: string | null | undefined) => {
    if (!completedBy) return "??";
    const parts = completedBy.split(' ');
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return completedBy.substring(0, 2).toUpperCase();
  };

  type EnrichedOrderItem = OrderItem & {
    expected: number;
    scanned: number;
    manual: number;
    notes: string;
    total: number;
    variantOptions?: Array<{ optionName: string; value: string }>;
  };

  const getOrderItemsWithStatus = (orderData: PartialOrderItemOrderData | null | undefined, log: PartialOrderItem): EnrichedOrderItem[] => {
    if (!orderData?.items) return [];
    return (orderData.items as EnrichedOrderItem[]).map((orderItem) => {
      const fulfillmentItem = log.items?.find((item) => item.sku === orderItem.sku);
      return {
        ...orderItem,
        expected: fulfillmentItem?.expected || 0,
        scanned: fulfillmentItem?.scanned || 0,
        manual: fulfillmentItem?.manual || 0,
        notes: fulfillmentItem?.notes || "",
        total: (fulfillmentItem?.scanned || 0) + (fulfillmentItem?.manual || 0)
      };
    });
  };

  const getLineItemPrice = (orderData: PartialOrderItemOrderData | null | undefined, sku: string): string => {
    if (orderData?.items) {
      const item = orderData.items.find((i) => i.sku === sku);
      if (item && item.price_inc_tax) return `$${parseFloat(item.price_inc_tax).toFixed(2)}`;
      if (item && item.base_price) return `$${parseFloat(item.base_price).toFixed(2)}`;
    }
    return "—";
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (shippingMethodFilter !== 'all') count++;
    if (fulfillmentStatusFilter !== 'active') count++;
    if (bcStatusFilter !== 'all') count++;
    if (showB2BOnly) count++;
    if (dateRange !== 'allTime') count++;
    return count;
  }, [shippingMethodFilter, fulfillmentStatusFilter, bcStatusFilter, showB2BOnly, dateRange]);

  const getStatusBadge = (status: string, size: 'sm' | 'xs' = 'sm') => {
    const iconSize = size === 'xs' ? 10 : 12;
    if (status === 'new') {
      return (
        <Badge className="bg-blue-600 text-white border-0 font-semibold gap-1 px-2 py-0.5">
          <Zap size={iconSize} />
          New
        </Badge>
      );
    }
    if (status === 'incomplete') {
      return (
        <Badge className="bg-red-600 text-white border-0 font-semibold gap-1 px-2 py-0.5">
          <CircleAlert size={iconSize} />
          Incomplete
        </Badge>
      );
    }
    return (
      <Badge className="bg-amber-500 text-white border-0 font-semibold gap-1 px-2 py-0.5">
        <CircleDot size={iconSize} />
        Partial
      </Badge>
    );
  };

  const getProgressBar = (scanned: number, expected: number, compact = false) => {
    const pct = Math.min(100, Math.round((scanned / Math.max(1, expected)) * 100));
    const barColor = pct >= 100 ? 'bg-green-500' : pct >= 50 ? 'bg-amber-500' : 'bg-red-500';
    return (
      <div className={`flex items-center gap-1.5 ${compact ? '' : 'w-full'}`}>
        <span className="text-xs font-semibold tabular-nums text-gray-700 whitespace-nowrap">{scanned} / {expected}</span>
        <div className={`${compact ? 'w-10' : 'w-14'} bg-gray-200 rounded-full h-1.5 flex-shrink-0`}>
          <div className={`${barColor} h-1.5 rounded-full transition-all`} style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  };

  const getDateRangeLabel = (range: DateRange) => {
    switch (range) {
      case 'today': return 'Today';
      case 'yesterday': return 'Yesterday';
      case 'thisWeek': return 'This Week';
      case 'lastWeek': return 'Last Week';
      case 'last7Days': return 'Last 7 Days';
      case 'last14Days': return 'Last 14 Days';
      case 'last30Days': return 'Last 30 Days';
      case 'lastMonth': return 'Last Month';
      case 'thisMonth': return 'This Month';
      case 'last60Days': return 'Last 60 Days';
      case 'last90Days': return 'Last 90 Days';
      case 'allTime': return 'All Time';
      case 'custom': return `${customDateStartApplied} – ${customDateEndApplied}`;
      default: return 'Last 30 Days';
    }
  };

  const getSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown size={14} className="text-gray-400 ml-1 inline" />;
    return sortDirection === 'asc'
      ? <ArrowUp size={14} className="text-blue-600 ml-1 inline" />
      : <ArrowDown size={14} className="text-blue-600 ml-1 inline" />;
  };

  // Refs to track latest editing values so the debounce callback always sees current state
  const pendingStartRef = useRef(customDateStartEditing);
  const pendingEndRef = useRef(customDateEndEditing);

  const handleCustomDateChange = (field: 'start' | 'end', value: string) => {
    // Update the editing/display state immediately and sync ref
    if (field === 'start') {
      setCustomDateStartEditing(value);
      pendingStartRef.current = value;
    } else {
      setCustomDateEndEditing(value);
      pendingEndRef.current = value;
    }
    // Debounce: apply BOTH start and end together after 300ms of inactivity
    if (customDateTimeoutRef.current) clearTimeout(customDateTimeoutRef.current);
    customDateTimeoutRef.current = setTimeout(() => {
      setCustomDateStartApplied(pendingStartRef.current);
      setCustomDateEndApplied(pendingEndRef.current);
      setCurrentPage(1);
    }, 300);
  };

  const DateRangeSelect = ({ value, onChange }: { value: DateRange; onChange: (v: DateRange) => void }) => (
    <>
      <Select value={value} onValueChange={(v: DateRange) => { onChange(v); setCurrentPage(1); }}>
        <SelectTrigger>
          <SelectValue placeholder="Select date range" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="today">Today</SelectItem>
          <SelectItem value="yesterday">Yesterday</SelectItem>
          <SelectItem value="thisWeek">This Week</SelectItem>
          <SelectItem value="lastWeek">Last Week</SelectItem>
          <SelectItem value="last7Days">Last 7 Days</SelectItem>
          <SelectItem value="last14Days">Last 14 Days</SelectItem>
          <SelectItem value="last30Days">Last 30 Days</SelectItem>
          <SelectItem value="lastMonth">Last Month</SelectItem>
          <SelectItem value="thisMonth">This Month</SelectItem>
          <SelectItem value="last60Days">Last 60 Days</SelectItem>
          <SelectItem value="last90Days">Last 90 Days</SelectItem>
          <SelectItem value="allTime">All Time</SelectItem>
          <SelectItem value="custom">Custom Range</SelectItem>
        </SelectContent>
      </Select>
      {value === 'custom' && (
        <div className="flex gap-2 mt-2">
          <div className="flex-1">
            <label className="text-xs text-gray-500 mb-1 block">Start</label>
            <Input
              type="date"
              value={customDateStartEditing}
              onChange={e => handleCustomDateChange('start', e.target.value)}
              className="text-sm"
            />
          </div>
          <div className="flex-1">
            <label className="text-xs text-gray-500 mb-1 block">End</label>
            <Input
              type="date"
              value={customDateEndEditing}
              onChange={e => handleCustomDateChange('end', e.target.value)}
              className="text-sm"
            />
          </div>
        </div>
      )}
    </>
  );

  if (isMobile) {
    return (
      <div>
        <MobileHeader title="Partial Orders" showBackButton />
        
        <div className="p-4">
          <div className="mb-4 space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  placeholder="Search orders, customers, or scan SKU/barcode..."
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="pl-9"
                />
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              </div>
              <Button onClick={() => handleSearchChange("")} variant="outline" size="sm" className="px-3">
                <X size={16} />
              </Button>
            </div>

            {/* Filter collapse toggle */}
            <button
              onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
              className="w-full flex items-center justify-between px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors text-sm font-medium text-gray-700"
            >
              <span className="flex items-center gap-2">
                <Filter size={15} />
                Filters
                {activeFilterCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 bg-blue-600 text-white text-xs font-bold rounded-full">
                    {activeFilterCount}
                  </span>
                )}
              </span>
              {mobileFiltersOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {mobileFiltersOpen && (
              <div className="space-y-2 px-1">
                <DateRangeSelect value={dateRange} onChange={setDateRange} />
                
                <Select value={shippingMethodFilter} onValueChange={(value) => { setShippingMethodFilter(value); setCurrentPage(1); }}>
                  <SelectTrigger className={shippingMethodFilter !== 'all' ? "border-blue-500 ring-1 ring-blue-200 bg-blue-50" : ""}><SelectValue placeholder="All shipping methods" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Shipping Methods</SelectItem>
                    {uniqueShippingMethods.map(method => (
                      <SelectItem key={method} value={method}>{method}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                
                <Select value={fulfillmentStatusFilter} onValueChange={(value) => { setFulfillmentStatusFilter(value); setCurrentPage(1); }}>
                  <SelectTrigger className={fulfillmentStatusFilter !== 'active' ? "border-blue-500 ring-1 ring-blue-200 bg-blue-50" : ""}><SelectValue placeholder="All statuses" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active (Partial + Incomplete)</SelectItem>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="new">New (auto-created)</SelectItem>
                    <SelectItem value="partial">Partial</SelectItem>
                    <SelectItem value="incomplete">Incomplete</SelectItem>
                  </SelectContent>
                </Select>
                
                <Select value={bcStatusFilter} onValueChange={(value) => { setBcStatusFilter(value); setCurrentPage(1); }}>
                  <SelectTrigger className={bcStatusFilter !== 'all' ? "border-blue-500 ring-1 ring-blue-200 bg-blue-50" : ""} title="BC Status filter applies to current page only"><SelectValue placeholder="All BC statuses" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All BC Statuses</SelectItem>
                    {uniqueBcStatuses.map(status => (
                      <SelectItem key={status} value={status}>{status}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <div className="flex gap-2">
                  <Button
                    variant={showB2BOnly ? "default" : "outline"}
                    size="sm"
                    onClick={() => { setShowB2BOnly(!showB2BOnly); setCurrentPage(1); }}
                    className={`flex-1 ${showB2BOnly ? "bg-indigo-600 hover:bg-indigo-700 border-indigo-600" : ""}`}
                  >
                    {showB2BOnly ? <CheckSquare size={14} className="mr-1.5" /> : <Square size={14} className="mr-1.5" />}
                    B2B Only
                  </Button>
                  <Select value={pageSize.toString()} onValueChange={(value) => { setPageSize(Number(value) as PageSize); setCurrentPage(1); }}>
                    <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="20">20 per page</SelectItem>
                      <SelectItem value="40">40 per page</SelectItem>
                      <SelectItem value="60">60 per page</SelectItem>
                      <SelectItem value="100">100 per page</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
            
            {!mobileFiltersOpen && (
              <Select value={pageSize.toString()} onValueChange={(value) => { setPageSize(Number(value) as PageSize); setCurrentPage(1); }}>
                <SelectTrigger className="h-8 text-xs w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="20">20 per page</SelectItem>
                  <SelectItem value="40">40 per page</SelectItem>
                  <SelectItem value="60">60 per page</SelectItem>
                  <SelectItem value="100">100 per page</SelectItem>
                </SelectContent>
              </Select>
            )}
            
            <div className="flex items-center justify-between text-sm text-gray-600">
              <div>
                <AlertCircle size={16} className="mr-1 inline" />
                {bcStatusFilter !== 'all'
                  ? <>{displayedOrders.length} orders on this page matching BC status filter<span className="text-xs text-amber-600 ml-1">(page-only)</span></>
                  : <>{totalCount} orders ({getDateRangeLabel(dateRange)})</>
                }
                {hiddenNewCount > 0 && !showNewOrders && (
                  <button
                    onClick={() => setShowNewOrders(true)}
                    className="block text-xs text-blue-600 hover:text-blue-800 underline underline-offset-2 mt-1"
                  >
                    {hiddenNewCount} new unprocessed hidden — show
                  </button>
                )}
                {showNewOrders && autoNewOrders.length > 0 && (
                  <button
                    onClick={() => setShowNewOrders(false)}
                    className="block text-xs text-gray-500 hover:text-gray-700 underline underline-offset-2 mt-1"
                  >
                    Hide {autoNewOrders.length} new unprocessed
                  </button>
                )}
              </div>
              <Select value={`${sortField}-${sortDirection}`} onValueChange={(value) => {
                const [field, direction] = value.split('-') as [SortField, SortDirection];
                setSortField(field);
                setSortDirection(direction);
                setCurrentPage(1);
              }}>
                <SelectTrigger className="w-40 h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="lastUpdated-desc">Latest First</SelectItem>
                  <SelectItem value="lastUpdated-asc">Oldest First</SelectItem>
                  <SelectItem value="orderId-desc">Order ID (High-Low)</SelectItem>
                  <SelectItem value="orderId-asc">Order ID (Low-High)</SelectItem>
                  <SelectItem value="customerName-asc">Customer (A-Z)</SelectItem>
                  <SelectItem value="customerName-desc">Customer (Z-A)</SelectItem>
                  <SelectItem value="createdAt-desc">BC Created (Newest)</SelectItem>
                  <SelectItem value="createdAt-asc">BC Created (Oldest)</SelectItem>
                  <SelectItem value="progress-desc">Progress (High-Low)</SelectItem>
                  <SelectItem value="progress-asc">Progress (Low-High)</SelectItem>
                  <SelectItem value="orderTotal-desc">Order Total (High-Low)</SelectItem>
                  <SelectItem value="orderTotal-asc">Order Total (Low-High)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <Button 
              onClick={() => setLocation("/partial-sku-summary")}
              className="w-full bg-purple-600 hover:bg-purple-700 text-white mt-4"
            >
              <BarChart size={16} className="mr-2 inline" />Partial SKU Summary
            </Button>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center min-h-64">
              <div className="text-center">
                <Loader2 size={48} className="animate-spin text-primary mb-4" />
                <p className="text-lg">Loading partial orders...</p>
              </div>
            </div>
          ) : displayedOrders.length === 0 ? (
            <Card className="bg-surface">
              <CardContent className="p-8 text-center">
                <ClipboardList size={72} className="text-gray-300 mb-4" />
                <h3 className="text-xl font-semibold text-gray-600 mb-2">No Partial Orders</h3>
                <p className="text-gray-500 mb-6">No partial orders found for the selected date range.</p>
                <Button onClick={() => setLocation("/search")} className="bg-primary hover:bg-primary-dark text-white">
                  <Search size={16} className="mr-2 inline" />Search Orders
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3 px-2 py-2 bg-gray-50 rounded-lg">
                <Checkbox
                  checked={displayedOrders.length > 0 && displayedOrders.every((item) => selectedOrderIds.has(item.orderId))}
                  onCheckedChange={(checked) => handleSelectAll(checked === true)}
                  aria-label="Select all orders"
                />
                <span className="text-sm text-gray-600">Select all ({displayedOrders.length} orders)</span>
              </div>
              {displayedOrders.map((item) => (
                <Card key={item.id} className={`${getCommunicationStatusColor(item.orderData?.communicationStatus || "Not Contacted")} border-2 ${b2bOrderIds.has(parseInt(item.orderId)) ? "border-l-4 border-l-indigo-500" : ""}`}>
                  <CardContent className="p-3">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Checkbox
                          checked={selectedOrderIds.has(item.orderId)}
                          onCheckedChange={(checked) => handleSelectOrder(item.orderId, checked === true)}
                          aria-label={`Select order ${item.orderId}`}
                          className="mt-1"
                        />
                        <div className="min-w-0">
                          <button 
                            onClick={() => handleOrderClick(item.orderId)}
                            className="font-bold text-xl text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-2 leading-tight"
                          >
                            #{item.orderId}
                            {b2bOrderIds.has(parseInt(item.orderId)) && (
                              <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200 text-xs">B2B</Badge>
                            )}
                          </button>
                          {item.orderData?.customerName && (
                            <div className="font-semibold text-gray-800 text-sm mt-0.5">{item.orderData.customerName}</div>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 flex-shrink-0 ml-2">
                        {getStatusBadge(item.status)}
                        <div className="flex items-center gap-1">
                        {item.items?.some((fi: FulfillmentItem) => fi.manualOrderFlag === 'needs-ordering') && (
                          <Badge className="bg-orange-500 text-white border-0" title="Items need manual ordering">
                            <AlertTriangle size={10} className="mr-1" />Order
                          </Badge>
                        )}
                        {item.items?.some((fi: FulfillmentItem) => fi.manualOrderFlag === 'ordered') && (
                          <Badge className="bg-green-500 text-white border-0" title="Items have been ordered">
                            <CheckCircle size={10} className="mr-1" />Ordered
                          </Badge>
                        )}
                        {hasUserNote(item.notes) ? (
                          <button onClick={() => openNoteModal(item)} className="text-amber-600 hover:text-amber-800 transition-colors p-1" title="View order notes">
                            <StickyNote size={18} className="fill-current" />
                          </button>
                        ) : (
                          <span className="text-gray-300 p-1"><StickyNote size={18} /></span>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0 text-gray-600 hover:text-gray-900">
                              <span className="sr-only">Open menu</span>
                              <MoreVertical size={18} />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleMarkComplete(item.orderId)} disabled={markCompleteMutation.isPending}>
                              <Check size={16} className="mr-2" />Mark Complete
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openCommunicationModal(item)}>
                              <MessageSquare size={16} className="mr-2" />Update Communication Status
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openNoteModal(item)}>
                              <Edit size={16} className="mr-2" />Edit Note
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setSystemLogOrder(item); setSystemLogModalOpen(true); }} className="text-gray-600">
                              <FileText size={16} className="mr-2" />View Logs
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { item.items?.forEach((fi: FulfillmentItem) => { if (fi.manualOrderFlag !== 'needs-ordering') handleToggleManualOrderFlag(item.id, fi.sku, null); }); }} className="text-orange-600">
                              <AlertTriangle size={16} className="mr-2" />Flag All Items Need Ordering
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { item.items?.forEach((fi: FulfillmentItem) => { if (fi.manualOrderFlag !== 'ordered') handleToggleManualOrderFlag(item.id, fi.sku, 'needs-ordering'); }); }} className="text-green-600">
                              <CheckCircle size={16} className="mr-2" />Mark All Items Ordered
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { item.items?.forEach((fi: FulfillmentItem) => { if (fi.manualOrderFlag) handleToggleManualOrderFlag(item.id, fi.sku, 'ordered'); }); }} className="text-gray-600">
                              <X size={16} className="mr-2" />Clear All Manual Order Flags
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setPartiallyShippedOrderId(item.orderId);
                                setPartiallyShippedModalOpen(true);
                              }}
                              className="text-blue-600"
                            >
                              <Package size={16} className="mr-2" />
                              Mark as Partially Shipped
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleMarkRefunded(item.orderId)} disabled={markRefundedMutation.isPending} className="text-orange-600">
                              <DollarSign size={16} className="mr-2" />Mark as Refunded
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleDeleteOrder(item.orderId)} disabled={deleteOrderMutation.isPending} className="text-red-600">
                              <Trash2 size={16} className="mr-2" />Delete Order
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        </div>
                      </div>
                    </div>

                    {/* Inline user note — visible directly in the card */}
                    {hasUserNote(item.notes) && (
                      <div className="mb-2 px-3 py-2 bg-amber-100 border-l-4 border-amber-500 rounded-r-md flex items-start gap-2">
                        <StickyNote size={14} className="text-amber-700 mt-0.5 flex-shrink-0 fill-current" />
                        <p className="text-sm font-medium text-amber-900 break-words">{item.notes}</p>
                      </div>
                    )}

                    {/* Progress bar - always visible */}
                    <div className="mb-2">
                      {getProgressBar(getTotalItems(item), getExpectedItems(item))}
                    </div>
                    
                    <div className="text-xs text-gray-500 mb-2 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        {item.orderData?.communicationStatus && (
                          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${getCommunicationStatusBadgeColor(item.orderData.communicationStatus)}`}>
                            <MessageSquare size={10} />
                            {item.orderData.communicationStatus}
                          </span>
                        )}
                        {item.orderData?.createdAt && (
                          <span className="flex items-center gap-1"><Calendar size={11} className="text-gray-400" />{format(new Date(item.orderData.createdAt), "MMM dd, yyyy")}</span>
                        )}
                      </div>
                      {(bcStatuses[item.orderId] || item.orderData?.orderStatus) && (
                        <div className="flex items-center gap-1.5">
                          <ShoppingCart size={11} className="text-gray-400" />
                          <span>BC: {bcStatuses[item.orderId] || item.orderData?.orderStatus}</span>
                          {fetchingBcStatus && !bcStatuses[item.orderId] && <Loader2 size={10} className="animate-spin text-gray-400" />}
                        </div>
                      )}
                      <div className="flex items-center gap-3">
                        <span className="flex items-center gap-1"><Clock size={11} className="text-gray-400" />{format(new Date(item.timestamp), "MMM dd, h:mm a")}</span>
                        <span className="flex items-center gap-1"><Edit size={11} className="text-gray-400" />{getUserInitials(item.completedBy)}</span>
                        {item.orderData?.orderTotal && (
                          <span className="flex items-center gap-1"><DollarSign size={11} className="text-gray-400" />${parseFloat(item.orderData.orderTotal).toFixed(2)}</span>
                        )}
                      </div>
                    </div>
                    
                    <div className="mt-3 pt-3 border-t">
                      <button
                        onClick={() => {
                          const newExpanded = new Set(expandedMobileOrders);
                          if (newExpanded.has(item.id)) newExpanded.delete(item.id);
                          else newExpanded.add(item.id);
                          setExpandedMobileOrders(newExpanded);
                        }}
                        className="w-full flex items-center justify-center text-sm text-gray-600 hover:text-gray-800"
                      >
                        {expandedMobileOrders.has(item.id) ? <ChevronUp size={16} className="mr-2" /> : <ChevronDown size={16} className="mr-2" />}
                        {expandedMobileOrders.has(item.id) ? 'Hide' : 'Show'} Items
                      </button>
                      
                      {expandedMobileOrders.has(item.id) && (
                        <div className="mt-3 space-y-2">
                          {(item.orderData?.items || []).map((orderItem) => {
                            const fulfillmentItem = item.items?.find((fi: FulfillmentItem) => fi.sku === orderItem.sku);
                            const scanned = fulfillmentItem?.scanned || 0;
                            const manual = fulfillmentItem?.manual || 0;
                            const total = scanned + manual;
                            const expected = fulfillmentItem?.expected || 0;
                            const manualOrderFlag = fulfillmentItem?.manualOrderFlag;
                            return (
                              <div key={orderItem.sku} className="bg-gray-50 rounded p-3">
                                <div className="flex items-start justify-between mb-2">
                                  <div className="flex-1">
                                    <div className="font-medium text-sm">{orderItem.sku}</div>
                                    <div className="text-xs text-gray-600">{orderItem.name}</div>
                                  </div>
                                  <Badge className={`text-xs ${total === expected ? 'bg-green-100 text-green-800' : total > expected ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'}`}>
                                    {total}/{expected}
                                  </Badge>
                                </div>
                                <div className="flex items-center justify-between mt-2">
                                  <button
                                    onClick={(e) => { e.stopPropagation(); handleToggleManualOrderFlag(item.id, orderItem.sku, manualOrderFlag); }}
                                    className={`flex items-center gap-2 px-3 py-1.5 rounded-md transition-all ${manualOrderFlag === 'needs-ordering' ? 'bg-orange-100 text-orange-700 hover:bg-orange-200' : manualOrderFlag === 'ordered' ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                                  >
                                    {manualOrderFlag === 'ordered' ? <CheckCircle size={16} /> : manualOrderFlag === 'needs-ordering' ? <AlertTriangle size={16} /> : <ShoppingCart size={16} />}
                                    <span className="text-xs font-medium">
                                      {manualOrderFlag === 'needs-ordering' ? 'Needs Order' : manualOrderFlag === 'ordered' ? 'Ordered' : 'Flag for Order'}
                                    </span>
                                  </button>
                                  <button
                                    onClick={(e) => { e.stopPropagation(); openItemNoteModal(item.id, orderItem.sku, fulfillmentItem?.notes || ""); }}
                                    className={`p-2 ${fulfillmentItem?.notes ? 'text-blue-600' : 'text-gray-400'}`}
                                  >
                                    <StickyNote size={16} className={fulfillmentItem?.notes ? "fill-current" : ""} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
          
          {totalCount > 0 && totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between">
              <Button onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))} disabled={currentPage === 1} variant="outline" size="sm">
                <ChevronLeft size={16} className="mr-1" />Previous
              </Button>
              <div className="text-sm text-gray-600">Page {currentPage} of {totalPages}</div>
              <Button onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))} disabled={currentPage === totalPages} variant="outline" size="sm">
                Next<ChevronRight size={16} className="ml-1" />
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold text-secondary">Partial Orders</h1>
          <p className="text-gray-600 mt-2">Orders that have been partially scanned and need completion</p>
        </div>
        <div className="flex space-x-3">
          <Button onClick={() => setLocation("/partial-sku-summary")} className="bg-purple-600 hover:bg-purple-700 text-white">
            <BarChart size={16} className="mr-2" />Partial SKU Summary
          </Button>
          <Button onClick={() => setLocation("/search")} variant="outline" className="text-secondary border-secondary/20 hover:bg-secondary/5">
            <ArrowLeft size={16} className="mr-2" />Back to Search
          </Button>
        </div>
      </div>

      <Card className="bg-surface mb-4">
        <CardContent className="p-4">
          <div className="flex gap-3 items-center mb-3">
            <div className="relative flex-1">
              <Input
                placeholder="Search by order number, customer name, user, or scan SKU/barcode..."
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="pl-9 h-9"
              />
              <Search size={15} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
            </div>
            <Button
              onClick={() => { handleSearchChange(""); setShowB2BOnly(false); setShippingMethodFilter('all'); setFulfillmentStatusFilter('active'); setBcStatusFilter('all'); setDateRange('allTime'); setCurrentPage(1); }}
              variant="outline"
              size="sm"
              className="h-9 px-3 whitespace-nowrap"
            >
              <X size={14} className="mr-1.5" />Clear All
            </Button>
          </div>
          
          <div className="flex flex-wrap gap-2 items-end">
            <div className="flex-1 min-w-[140px]">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Date Range</label>
              <DateRangeSelect value={dateRange} onChange={setDateRange} />
            </div>
            
            <div className="flex-1 min-w-[140px]">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Shipping</label>
              <Select value={shippingMethodFilter} onValueChange={(value) => { setShippingMethodFilter(value); setCurrentPage(1); }}>
                <SelectTrigger className={shippingMethodFilter !== 'all' ? "border-blue-500 ring-1 ring-blue-200 bg-blue-50" : ""}><SelectValue placeholder="All methods" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Shipping Methods</SelectItem>
                  {uniqueShippingMethods.map(method => (
                    <SelectItem key={method} value={method}>{method}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="flex-1 min-w-[140px]">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Fulfillment Status</label>
              <Select value={fulfillmentStatusFilter} onValueChange={(value) => { setFulfillmentStatusFilter(value); setCurrentPage(1); }}>
                <SelectTrigger className={fulfillmentStatusFilter !== 'active' ? "border-blue-500 ring-1 ring-blue-200 bg-blue-50" : ""}><SelectValue placeholder="All statuses" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active (Partial + Incomplete)</SelectItem>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="new">New (auto-created)</SelectItem>
                  <SelectItem value="partial">Partial</SelectItem>
                  <SelectItem value="incomplete">Incomplete</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="flex-1 min-w-[140px]">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">BC Status <span className="text-amber-600 normal-case font-normal">(page only)</span></label>
              <Select value={bcStatusFilter} onValueChange={(value) => { setBcStatusFilter(value); setCurrentPage(1); }}>
                <SelectTrigger className={bcStatusFilter !== 'all' ? "border-blue-500 ring-1 ring-blue-200 bg-blue-50" : ""} title="BC Status filter applies to current page only"><SelectValue placeholder="All BC statuses" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All BC Statuses</SelectItem>
                  {uniqueBcStatuses.map(status => (
                    <SelectItem key={status} value={status}>{status}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">B2B</label>
              <Button
                variant={showB2BOnly ? "default" : "outline"}
                size="sm"
                onClick={() => { setShowB2BOnly(!showB2BOnly); setCurrentPage(1); }}
                className={`whitespace-nowrap h-9 ${showB2BOnly ? "bg-indigo-600 hover:bg-indigo-700 border-indigo-600" : ""}`}
              >
                {showB2BOnly ? <CheckSquare size={14} className="mr-1.5" /> : <Square size={14} className="mr-1.5" />}
                B2B Only
              </Button>
            </div>
          </div>
          
          <div className="mt-3 flex items-center justify-between text-xs text-gray-500 border-t pt-2.5">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-1.5">
                <Filter size={13} className="text-gray-400" />
                {bcStatusFilter !== 'all'
                  ? <><strong>{displayedOrders.length}</strong> orders on page matching BC filter <span className="text-amber-600">(page-only)</span></>
                  : <><strong>{totalCount}</strong> orders — <span className="text-gray-600">{getDateRangeLabel(dateRange)}</span></>
                }
              </div>
              {hiddenNewCount > 0 && !showNewOrders && (
                <button
                  onClick={() => setShowNewOrders(true)}
                  className="text-blue-600 hover:text-blue-800 underline underline-offset-2"
                >
                  {hiddenNewCount} new unprocessed hidden — show
                </button>
              )}
              {showNewOrders && autoNewOrders.length > 0 && (
                <button
                  onClick={() => setShowNewOrders(false)}
                  className="text-gray-500 hover:text-gray-700 underline underline-offset-2"
                >
                  Hide {autoNewOrders.length} new unprocessed
                </button>
              )}
            </div>
            <div className="flex items-center gap-1 text-gray-500">
              <ArrowUpDown size={12} />
              <span>
                {sortField === 'orderId' && 'Order ID'}
                {sortField === 'customerName' && 'Customer'}
                {sortField === 'createdAt' && 'BC Created'}
                {sortField === 'lastUpdated' && 'Last Updated'}
                {sortField === 'progress' && 'Progress'}
                {sortField === 'orderTotal' && 'Total'}
              </span>
              <span className="text-gray-400">({sortDirection === 'asc' ? '↑' : '↓'})</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex items-center justify-center min-h-64">
          <div className="text-center">
            <Loader2 size={48} className="animate-spin text-primary mb-4" />
            <p className="text-lg">Loading partial orders...</p>
          </div>
        </div>
      ) : displayedOrders.length === 0 ? (
        <Card className="bg-surface">
          <CardContent className="p-12 text-center">
            <ClipboardList size={96} className="text-gray-300 mb-6" />
            <h3 className="text-2xl font-semibold text-gray-600 mb-4">No Partial Orders</h3>
            <p className="text-gray-500 text-lg mb-8">No partial orders found for the selected date range.</p>
            <Button onClick={() => setLocation("/search")} className="bg-primary hover:bg-primary-dark text-white px-8 py-3 text-lg">
              <Search size={16} className="mr-2" />Search Orders
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="bg-surface">
          <CardContent className="p-6">
            <div className="w-full">
              <div className="grid grid-cols-12 gap-2 px-4 py-3 border-b border-gray-200 text-sm font-semibold text-gray-700">
                <div className="col-span-1 flex items-center justify-center">
                  <Checkbox
                    checked={displayedOrders.length > 0 && displayedOrders.every((item) => selectedOrderIds.has(item.orderId))}
                    onCheckedChange={(checked) => handleSelectAll(checked === true)}
                    aria-label="Select all orders"
                  />
                </div>
                <div className="col-span-1">
                  <button onClick={() => handleSort('orderId')} className="flex items-center hover:text-blue-600 transition-colors text-left">
                    Order ID{getSortIcon('orderId')}
                  </button>
                </div>
                <div className="col-span-1">B2B</div>
                <div className="col-span-1">
                  <button onClick={() => handleSort('customerName')} className="flex items-center hover:text-blue-600 transition-colors text-left">
                    Customer{getSortIcon('customerName')}
                  </button>
                </div>
                <div className="col-span-1">
                  <button onClick={() => handleSort('createdAt')} className="flex items-center hover:text-blue-600 transition-colors text-left">
                    BC Created{getSortIcon('createdAt')}
                  </button>
                </div>
                <div className="col-span-1">BC Status</div>
                <div className="col-span-1 text-center">Status</div>
                <div className="col-span-1">
                  <button onClick={() => handleSort('lastUpdated')} className="flex items-center hover:text-blue-600 transition-colors text-left">
                    Last Updated{getSortIcon('lastUpdated')}
                  </button>
                </div>
                <div className="col-span-1 text-center">
                  <button onClick={() => handleSort('progress')} className="flex items-center justify-center hover:text-blue-600 transition-colors">
                    Progress{getSortIcon('progress')}
                  </button>
                </div>
                <div className="col-span-1 text-center">
                  <button onClick={() => handleSort('orderTotal')} className="flex items-center justify-center hover:text-blue-600 transition-colors">
                    Total{getSortIcon('orderTotal')}
                  </button>
                </div>
                <div className="col-span-1 text-center">By</div>
                <div className="col-span-1 text-center">Notes</div>
                <div className="col-span-1 text-center">Actions</div>
              </div>
            </div>
            <Accordion type="multiple" value={openAccordions} onValueChange={setOpenAccordions} className="space-y-2">
              {displayedOrders.map((item) => {
                const order = item.orderData;
                const items = getOrderItemsWithStatus(order, item);
                
                return (
                  <AccordionItem key={item.id} value={item.id.toString()}>
                    <div className={`relative hover:bg-gray-50 ${getCommunicationStatusColor(order?.communicationStatus || "Not Contacted")}`}>
                      <div className="flex items-center">
                        <div className="flex items-center justify-center px-4" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={selectedOrderIds.has(item.orderId)}
                            onCheckedChange={(checked) => handleSelectOrder(item.orderId, checked === true)}
                            aria-label={`Select order ${item.orderId}`}
                          />
                        </div>
                        <AccordionTrigger className="flex-1 hover:no-underline py-2.5">
                          <div className="grid grid-cols-12 gap-2 w-full pr-16 text-sm">
                            <div className="col-span-1">
                              <span
                                onClick={(e) => { e.stopPropagation(); handleOrderClick(item.orderId); }}
                                className="font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer text-base"
                              >
                                #{item.orderId}
                              </span>
                            </div>
                            <div className="col-span-1">
                              {b2bOrderIds.has(parseInt(item.orderId)) && (
                                <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200 text-xs">B2B</Badge>
                              )}
                            </div>
                            <div className="col-span-1 font-semibold text-gray-800 truncate" title={order?.customerName || "—"}>
                              {order?.customerName || "—"}
                            </div>
                            <div className="col-span-1 text-gray-500 text-xs">
                              {order?.createdAt ? format(new Date(order.createdAt), "MMM dd, yyyy") : "—"}
                            </div>
                            <div className="col-span-1 text-gray-500 text-xs truncate" title={bcStatuses[item.orderId] || order?.orderStatus || "—"}>
                              {bcStatuses[item.orderId] || order?.orderStatus || "—"}
                              {fetchingBcStatus && !bcStatuses[item.orderId] && <Loader2 size={12} className="animate-spin ml-2 text-gray-400 inline" />}
                            </div>
                            <div className="col-span-1 text-center">
                              <div className="flex items-center justify-center gap-1">
                                {getStatusBadge(item.status, 'xs')}
                                {item.items?.some((fi: FulfillmentItem) => fi.manualOrderFlag === 'needs-ordering') && (
                                  <Badge className="bg-orange-500 text-white border-0 text-xs p-0.5" title="Items need manual ordering"><AlertTriangle size={10} /></Badge>
                                )}
                                {item.items?.some((fi: FulfillmentItem) => fi.manualOrderFlag === 'ordered') && (
                                  <Badge className="bg-green-500 text-white border-0 text-xs p-0.5" title="Items have been ordered"><CheckCircle size={10} /></Badge>
                                )}
                              </div>
                            </div>
                            <div className="col-span-1 text-gray-500 text-xs">
                              {format(new Date(item.timestamp), "MMM dd, h:mm a")}
                            </div>
                            <div className="col-span-1">
                              {getProgressBar(getTotalItems(item), getExpectedItems(item), true)}
                            </div>
                            <div className="col-span-1 text-center text-gray-500 text-xs font-medium">
                              {order?.orderTotal ? `$${parseFloat(order.orderTotal).toFixed(2)}` : "—"}
                            </div>
                            <div className="col-span-1 text-center">
                              <span className="inline-flex items-center justify-center w-6 h-6 bg-gray-100 text-gray-600 rounded-full text-xs font-medium">
                                {getUserInitials(item.completedBy)}
                              </span>
                            </div>
                          </div>
                        </AccordionTrigger>
                      </div>
                      <div className="absolute right-4 top-0 h-full flex items-center gap-1.5">
                        <button
                          onClick={(e) => { e.stopPropagation(); openCommunicationModal(item); }}
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold transition-opacity hover:opacity-80 ${getCommunicationStatusBadgeColor(order?.communicationStatus || "Not Contacted")}`}
                          title={`Comm: ${order?.communicationStatus || "Not Contacted"}`}
                        >
                          <MessageSquare size={11} />
                        </button>
                        {hasUserNote(item.notes) ? (
                          <button onClick={(e) => { e.stopPropagation(); openNoteModal(item); }} className="text-amber-600 hover:text-amber-800 transition-colors p-1" title="View order notes">
                            <StickyNote size={16} className="fill-current" />
                          </button>
                        ) : (
                          <span className="text-gray-300 p-1"><StickyNote size={16} /></span>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-7 w-7 p-0 text-gray-600 hover:text-gray-900" onClick={(e) => e.stopPropagation()}>
                              <span className="sr-only">Open menu</span>
                              <MoreVertical size={14} />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleMarkComplete(item.orderId)} disabled={markCompleteMutation.isPending}>
                              <Check size={16} className="mr-2" />Mark Complete
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openCommunicationModal(item)}>
                              <MessageSquare size={16} className="mr-2" />Update Communication Status
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openNoteModal(item)}>
                              <Edit size={16} className="mr-2" />Edit Note
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setSystemLogOrder(item); setSystemLogModalOpen(true); }} className="text-gray-600">
                              <FileText size={16} className="mr-2" />View Logs
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { item.items?.forEach((fi: FulfillmentItem) => { if (fi.manualOrderFlag !== 'needs-ordering') handleToggleManualOrderFlag(item.id, fi.sku, null); }); }} className="text-orange-600">
                              <AlertTriangle size={16} className="mr-2" />Flag All Items Need Ordering
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { item.items?.forEach((fi: FulfillmentItem) => { if (fi.manualOrderFlag !== 'ordered') handleToggleManualOrderFlag(item.id, fi.sku, 'needs-ordering'); }); }} className="text-green-600">
                              <CheckCircle size={16} className="mr-2" />Mark All Items Ordered
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { item.items?.forEach((fi: FulfillmentItem) => { if (fi.manualOrderFlag) handleToggleManualOrderFlag(item.id, fi.sku, 'ordered'); }); }} className="text-gray-600">
                              <X size={16} className="mr-2" />Clear All Manual Order Flags
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setPartiallyShippedOrderId(item.orderId);
                                setPartiallyShippedModalOpen(true);
                              }}
                              className="text-blue-600"
                            >
                              <Package size={16} className="mr-2" />
                              Mark as Partially Shipped
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleMarkRefunded(item.orderId)} disabled={markRefundedMutation.isPending} className="text-orange-600">
                              <DollarSign size={16} className="mr-2" />Mark as Refunded
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleDeleteOrder(item.orderId)} disabled={deleteOrderMutation.isPending} className="text-red-600">
                              <Trash2 size={16} className="mr-2" />Delete Order
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                    <AccordionContent>
                      <div className="px-4 pb-4">
                        {/* Inline user note in desktop accordion */}
                        {hasUserNote(item.notes) && (
                          <div className="mb-3 px-3 py-2.5 bg-amber-100 border-l-4 border-amber-500 rounded-r-md flex items-start gap-2">
                            <StickyNote size={16} className="text-amber-700 mt-0.5 flex-shrink-0 fill-current" />
                            <p className="text-sm font-medium text-amber-900 break-words">{item.notes}</p>
                          </div>
                        )}
                        <div className="overflow-x-auto">
                          <table className="w-full">
                            <thead>
                              <tr className="border-b border-gray-200">
                                <th className="text-left py-2 px-3 text-sm font-semibold text-gray-700">SKU</th>
                                <th className="text-left py-2 px-3 text-sm font-semibold text-gray-700">Product Name</th>
                                <th className="text-center py-2 px-3 text-sm font-semibold text-gray-700">Expected</th>
                                <th className="text-center py-2 px-3 text-sm font-semibold text-gray-700">Scanned</th>
                                <th className="text-center py-2 px-3 text-sm font-semibold text-gray-700">Status</th>
                                <th className="text-right py-2 px-3 text-sm font-semibold text-gray-700">Price</th>
                                <th className="text-center py-2 px-3 text-sm font-semibold text-gray-700">Notes</th>
                                <th className="text-center py-2 px-3 text-sm font-semibold text-gray-700">Manual Order</th>
                              </tr>
                            </thead>
                            <tbody>
                              {items.map((orderItem) => {
                                const fulfillmentItem = item.items?.find((fi: FulfillmentItem) => fi.sku === orderItem.sku);
                                const scanned = fulfillmentItem?.scanned || 0;
                                const manual = fulfillmentItem?.manual || 0;
                                const total = scanned + manual;
                                const expected = fulfillmentItem?.expected || 0;
                                const itemNotes = fulfillmentItem?.notes || "";
                                const manualOrderFlag = fulfillmentItem?.manualOrderFlag;
                                
                                return (
                                  <tr key={orderItem.sku} className="border-b border-gray-100">
                                    <td className="py-2 px-3 text-sm text-gray-900">{orderItem.sku}</td>
                                    <td className="py-2 px-3 text-sm text-gray-600">
                                      {orderItem.name}
                                      {orderItem.variantOptions && orderItem.variantOptions.length > 0 && (
                                        <div className="flex flex-wrap gap-1 mt-1">
                                          {orderItem.variantOptions.map((opt, idx) => (
                                            <span key={idx} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                                              {opt.optionName}: {opt.value}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-2 px-3 text-center text-sm text-gray-900">{expected}</td>
                                    <td className="py-2 px-3 text-center text-sm text-gray-900">
                                      {total}
                                      {manual > 0 && <span className="text-xs text-gray-500 ml-1">({scanned}+{manual}*)</span>}
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                      <Badge className={`text-xs ${total === expected ? 'bg-green-100 text-green-800' : total > expected ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'}`}>
                                        {total === expected ? 'Complete' : total > expected ? 'Error' : 'Pending'}
                                      </Badge>
                                    </td>
                                    <td className="py-2 px-3 text-right text-sm text-gray-900">
                                      {getLineItemPrice(order, orderItem.sku)}
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                      <button
                                        onClick={() => openItemNoteModal(item.id, orderItem.sku, itemNotes)}
                                        className={`transition-colors p-1 ${itemNotes ? 'text-blue-600 hover:text-blue-800' : 'text-gray-300 hover:text-gray-500'}`}
                                        title={itemNotes ? "View/Edit item note" : "Add item note"}
                                      >
                                        <StickyNote size={16} className={itemNotes ? "fill-current" : ""} />
                                      </button>
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                      <div className="flex flex-col items-center gap-1">
                                        <button
                                          onClick={() => handleToggleManualOrderFlag(item.id, orderItem.sku, manualOrderFlag)}
                                          className={`transition-all p-2 rounded hover:bg-gray-100 ${manualOrderFlag === 'needs-ordering' ? 'text-orange-600 hover:text-orange-800' : manualOrderFlag === 'ordered' ? 'text-green-600 hover:text-green-800' : 'text-gray-400 hover:text-gray-600'}`}
                                          title={manualOrderFlag === 'needs-ordering' ? "Item needs manual ordering (click to mark as ordered)" : manualOrderFlag === 'ordered' ? "Item has been ordered (click to clear)" : "Click to mark for manual order"}
                                        >
                                          {manualOrderFlag === 'ordered' ? <CheckCircle size={20} className="fill-current" /> : manualOrderFlag === 'needs-ordering' ? <AlertTriangle size={20} className="fill-current" /> : <ShoppingCart size={20} />}
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
            
            {totalCount > 0 && (
              <div className="mt-6 flex items-center justify-between px-4 border-t pt-4">
                <div className="flex items-center space-x-4">
                  <Select value={pageSize.toString()} onValueChange={(value) => { setPageSize(Number(value) as PageSize); setCurrentPage(1); }}>
                    <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="20">20 per page</SelectItem>
                      <SelectItem value="40">40 per page</SelectItem>
                      <SelectItem value="60">60 per page</SelectItem>
                      <SelectItem value="100">100 per page</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-sm text-gray-500">
                    Showing {((currentPage - 1) * pageSize) + 1} - {Math.min(currentPage * pageSize, totalCount)} of {totalCount} results
                  </span>
                </div>
                
                {totalPages > 1 && (
                  <div className="flex items-center space-x-2">
                    <Button onClick={() => setCurrentPage(1)} disabled={currentPage === 1} variant="outline" size="sm" aria-label="First page" title="First page">
                      <ChevronsLeft size={16} />
                    </Button>
                    <Button onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))} disabled={currentPage === 1} variant="outline" size="sm">
                      <ChevronLeft size={16} className="mr-2" />Previous
                    </Button>
                    <span className="text-sm text-gray-600 px-4">Page {currentPage} of {totalPages}</span>
                    <Button onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))} disabled={currentPage === totalPages} variant="outline" size="sm">
                      Next<ChevronRight size={16} className="ml-2" />
                    </Button>
                    <Button onClick={() => setCurrentPage(totalPages)} disabled={currentPage === totalPages} variant="outline" size="sm" aria-label="Last page" title="Last page">
                      <ChevronsRight size={16} />
                    </Button>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}
      
      {/* Note View/Edit Modal */}
      <Dialog open={noteModalOpen} onOpenChange={setNoteModalOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Order Note</DialogTitle>
            <DialogDescription>Order #{selectedOrder?.orderId} - {selectedOrder?.completedBy}</DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <Textarea
              value={editNoteText}
              onChange={(e) => setEditNoteText(e.target.value)}
              placeholder="Enter order notes..."
              className="min-h-[120px]"
              maxLength={500}
            />
            <div className="flex justify-between items-center mt-2">
              <span className="text-sm text-gray-500">{editNoteText.length}/500 characters</span>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => { setEditNoteText(hasUserNote(selectedOrder?.notes ?? null) ? selectedOrder!.notes! : ""); setNoteModalOpen(false); }} disabled={updateNoteMutation.isPending}>
                  Cancel
                </Button>
                <Button onClick={() => { if (selectedOrder) { updateNoteMutation.mutate({ orderId: selectedOrder.orderId, notes: editNoteText }); setNoteModalOpen(false); } }} disabled={updateNoteMutation.isPending}>
                  {updateNoteMutation.isPending ? "Saving..." : "Save Note"}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Item Note View/Edit Modal */}
      <Dialog open={itemNoteModalOpen} onOpenChange={setItemNoteModalOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Item Note</DialogTitle>
            <DialogDescription>SKU: {selectedItem?.sku}</DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <Textarea
              value={editItemNoteText}
              onChange={(e) => setEditItemNoteText(e.target.value)}
              placeholder="Enter item notes..."
              className="min-h-[100px]"
              maxLength={500}
            />
            <div className="flex justify-between items-center mt-2">
              <span className="text-sm text-gray-500">{editItemNoteText.length}/500 characters</span>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => { setEditItemNoteText(selectedItem?.notes || ""); setItemNoteModalOpen(false); }} disabled={updateItemNoteMutation.isPending}>
                  Cancel
                </Button>
                <Button onClick={() => { if (selectedItem) { updateItemNoteMutation.mutate({ logId: selectedItem.logId, sku: selectedItem.sku, notes: editItemNoteText }); } }} disabled={updateItemNoteMutation.isPending}>
                  {updateItemNoteMutation.isPending ? "Saving..." : "Save Note"}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Communication Status Modal */}
      <Dialog open={communicationModalOpen} onOpenChange={setCommunicationModalOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Update Communication Status</DialogTitle>
            <DialogDescription>Order #{selectedOrder?.orderId}</DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <Select value={selectedCommunicationStatus} onValueChange={setSelectedCommunicationStatus}>
              <SelectTrigger className="mt-2"><SelectValue placeholder="Select communication status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Not Contacted">Not Contacted</SelectItem>
                <SelectItem value="Customer Contacted">Customer Contacted</SelectItem>
                <SelectItem value="Awaiting Response">Awaiting Response</SelectItem>
                <SelectItem value="Manual Verification Required">Manual Verification Required</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex gap-2 mt-4">
              <Button variant="outline" onClick={() => { setCommunicationModalOpen(false); setSelectedOrder(null); }} disabled={updateCommunicationStatusMutation.isPending}>
                Cancel
              </Button>
              <Button onClick={handleUpdateCommunicationStatus} disabled={updateCommunicationStatusMutation.isPending}>
                {updateCommunicationStatusMutation.isPending ? "Updating..." : "Update Status"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* System Log Modal */}
      <Dialog open={systemLogModalOpen} onOpenChange={setSystemLogModalOpen}>
        <DialogContent className="sm:max-w-[560px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText size={18} className="text-gray-600" />
              Order Logs
            </DialogTitle>
            <DialogDescription>Order #{systemLogOrder?.orderId} — status change history</DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-2">
            {statusLogsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 size={24} className="animate-spin text-gray-400 mr-2" />
                <span className="text-sm text-gray-500">Loading logs...</span>
              </div>
            ) : !statusLogs || statusLogs.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-6">No status change history found for this order.</p>
            ) : (
              statusLogs.map((log) => (
                <div key={log.id} className="flex items-start gap-3 p-3 bg-gray-50 border border-gray-200 rounded-md">
                  <Clock size={14} className="text-gray-400 mt-0.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-gray-700">
                        {log.previousStatus ? (
                          <><span className="text-gray-500">{log.previousStatus}</span> → <span className="text-gray-900">{log.newStatus}</span></>
                        ) : (
                          <span className="text-gray-900">Set to: {log.newStatus}</span>
                        )}
                      </span>
                      <Badge className="text-xs bg-blue-50 text-blue-700 border-blue-200">{log.source}</Badge>
                    </div>
                    {log.metadata?.notes && (
                      <p className="text-xs text-gray-500 mt-1">{log.metadata.notes}</p>
                    )}
                    {log.metadata?.userName && (
                      <p className="text-xs text-gray-500 mt-0.5">By: {log.metadata.userName}</p>
                    )}
                    <p className="text-xs text-gray-400 mt-1">
                      {format(new Date(log.createdAt), "MMM dd yyyy, h:mm a")}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="flex justify-end mt-4">
            <Button variant="outline" onClick={() => setSystemLogModalOpen(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Mark as Partially Shipped Warning Modal */}
      <Dialog open={partiallyShippedModalOpen} onOpenChange={(open) => {
        setPartiallyShippedModalOpen(open);
        if (!open) setPartiallyShippedOrderId(null);
      }}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Mark as Partially Shipped</DialogTitle>
            <DialogDescription>
              Order #{partiallyShippedOrderId}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2">
            <p className="text-sm text-gray-700">
              <strong>Warning:</strong> Before proceeding, confirm that this order has already been shipped and the label has been manifested in Ready to Ship. If the label has not been manifested, the shipment will not be tracked correctly. Do you want to continue?
            </p>
            <div className="flex gap-2 mt-5 justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  setPartiallyShippedModalOpen(false);
                  setPartiallyShippedOrderId(null);
                }}
                disabled={markPartiallyShippedMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                onClick={() => {
                  if (partiallyShippedOrderId) {
                    markPartiallyShippedMutation.mutate(partiallyShippedOrderId);
                  }
                }}
                disabled={markPartiallyShippedMutation.isPending}
              >
                {markPartiallyShippedMutation.isPending ? "Updating..." : "Yes, Mark as Partially Shipped"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Floating Bulk Action Bar */}
      {selectedOrderIds.size > 0 && (
        <div className="fixed bottom-4 left-1/2 transform -translate-x-1/2 bg-gray-900 text-white px-6 py-3 rounded-lg shadow-xl z-50 flex items-center gap-4">
          <span className="font-medium">{selectedOrderIds.size} order{selectedOrderIds.size !== 1 ? 's' : ''} selected</span>
          <div className="h-6 w-px bg-gray-600" />
          <Button size="sm" variant="secondary" onClick={handleBulkMarkComplete} disabled={bulkActionInProgress} className="bg-green-600 hover:bg-green-700 text-white">
            {bulkActionInProgress ? <Loader2 size={14} className="animate-spin mr-2" /> : <Check size={14} className="mr-2" />}
            Mark Complete
          </Button>
          <Button size="sm" variant="secondary" onClick={handleBulkMarkRefunded} disabled={bulkActionInProgress} className="bg-orange-600 hover:bg-orange-700 text-white">
            {bulkActionInProgress ? <Loader2 size={14} className="animate-spin mr-2" /> : <DollarSign size={14} className="mr-2" />}
            Mark Refunded
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelectedOrderIds(new Set())} className="text-gray-300 hover:text-white hover:bg-gray-800">
            <X size={14} className="mr-1" />Clear
          </Button>
        </div>
      )}

    </div>
  );
}
