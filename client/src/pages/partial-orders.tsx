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
import { StickyNote, MoreVertical, Check, Edit, Trash2, ChevronUp, ChevronDown, MessageSquare, DollarSign, AlertTriangle, CheckCircle, ShoppingCart, X, ArrowUpDown, ArrowUp, ArrowDown, Loader2, ClipboardList, Search, BarChart, AlertCircle, User, Calendar, Clock, Package, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ArrowLeft, Square, CheckSquare } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { format, subDays, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfYesterday, endOfYesterday } from "date-fns";
import MobileHeader from "@/components/mobile-header";
import { useIsMobile } from "@/hooks/use-mobile";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/queryClient";
import { getCommunicationStatusColor, getCommunicationStatusBadgeColor } from "@/utils/communication-status";
import type { FulfillmentLog, Order, OrderItem, FulfillmentItem } from "@shared/schema";
import { useTitle } from "@/hooks/useTitle";

type DateRange = 'today' | 'yesterday' | 'thisWeek' | 'lastWeek' | 'last7Days' | 'last14Days' | 'last30Days' | 'lastMonth' | 'thisMonth' | 'last60Days' | 'last90Days' | 'allTime';
type SortField = 'orderId' | 'customerName' | 'createdAt' | 'lastUpdated' | 'progress' | 'bigcommerceStatus' | 'orderTotal';
type SortDirection = 'asc' | 'desc';
type PageSize = 20 | 40 | 60 | 100;

export default function PartialOrders() {
  const [, setLocation] = useLocation();
  const isMobile = useIsMobile();
  const [searchQuery, setSearchQuery] = useState("");
  const [dateRange, setDateRange] = useState<DateRange>('last30Days');
  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [skuSearchOrderIds, setSkuSearchOrderIds] = useState<string[]>([]);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(20);
  
  // Filter states
  const [shippingMethodFilter, setShippingMethodFilter] = useState<string>('all');
  const [fulfillmentStatusFilter, setFulfillmentStatusFilter] = useState<string>('all');
  const [bcStatusFilter, setBcStatusFilter] = useState<string>('all');
  
  // Modal states
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<FulfillmentLog | null>(null);
  const [editNoteText, setEditNoteText] = useState("");
  
  // Item note modal states
  const [itemNoteModalOpen, setItemNoteModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<{ logId: number; sku: string; notes?: string } | null>(null);
  const [editItemNoteText, setEditItemNoteText] = useState("");
  
  // Communication status modal states
  const [communicationModalOpen, setCommunicationModalOpen] = useState(false);
  const [selectedCommunicationStatus, setSelectedCommunicationStatus] = useState("");
  
  // Accordion state
  const [openAccordions, setOpenAccordions] = useState<string[]>([]);
  
  // Mobile expandable orders state
  const [expandedMobileOrders, setExpandedMobileOrders] = useState<Set<number>>(new Set());
  
  // Bulk selection state
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [bulkActionInProgress, setBulkActionInProgress] = useState(false);

  // B2B filter state
  const [showB2BOnly, setShowB2BOnly] = useState(false);

  
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { isAuthenticated } = useAuth();
  
  useTitle("Partial Orders");

  const { data: fulfillmentLogs = [], isLoading: logsLoading } = useQuery<FulfillmentLog[]>({
    queryKey: ["/api/fulfillment-logs?limit=5000"],
    enabled: isAuthenticated,
  });

  const { data: orders = [], isLoading: ordersLoading } = useQuery<Order[]>({
    queryKey: ["/api/orders"],
    enabled: isAuthenticated,
  });

  // Fetch products data for pricing fallback
  const { data: products = [] } = useQuery<any[]>({
    queryKey: ["/api/products"],
    enabled: isAuthenticated,
  });

  // Fetch B2B order IDs
  const { data: b2bOrderData } = useQuery<{ orderIds: number[] }>({
    queryKey: ["/api/b2b-admin/b2b-order-ids"],
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
  });

  const b2bOrderIds = useMemo(() => new Set(b2bOrderData?.orderIds || []), [b2bOrderData]);

  // Track BC status updates
  const [bcStatuses, setBcStatuses] = useState<Record<string, string>>({});
  const [fetchingBcStatus, setFetchingBcStatus] = useState(false);
  
  // Combined loading state - only show loading if BOTH are loading initially
  const isLoading = logsLoading && ordersLoading;

  // We'll move the BC status fetching after filteredPartialOrders is defined

  // Mutation for marking an order as complete
  const markCompleteMutation = useMutation({
    mutationFn: async (orderId: string) => {
      return apiRequest("POST", `/api/fulfillment-logs/mark-complete/${orderId}`, {});
    },
    onSuccess: () => {
      // Invalidate all relevant queries to ensure UI updates everywhere
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs/partial"] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      toast({
        title: "Order Marked Complete",
        description: "Order has been marked as complete with all items fulfilled.",
        variant: "default"
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to mark order as complete",
        variant: "destructive"
      });
    }
  });

  // Mutation for deleting an order
  const deleteOrderMutation = useMutation({
    mutationFn: async (orderId: string) => {
      return apiRequest("DELETE", `/api/fulfillment-logs/order/${orderId}`, {});
    },
    onSuccess: () => {
      // Invalidate all relevant queries to ensure UI updates everywhere
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs/partial"] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      toast({
        title: "Order Deleted",
        description: "All fulfillment records for this order have been deleted.",
        variant: "default"
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete order",
        variant: "destructive"
      });
    }
  });

  // Mutation for updating order notes
  const updateNoteMutation = useMutation({
    mutationFn: async ({ orderId, notes }: { orderId: string; notes: string }) => {
      return apiRequest("PATCH", `/api/fulfillment-logs/order/${orderId}/notes`, { notes });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      toast({
        title: "Note Updated",
        description: "Order note has been updated successfully.",
        variant: "default"
      });
      setNoteModalOpen(false);
      setSelectedOrder(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update note",
        variant: "destructive"
      });
    }
  });

  // Mutation for marking order as refunded
  const markRefundedMutation = useMutation({
    mutationFn: async (orderId: string) => {
      return apiRequest("POST", `/api/orders/${orderId}/refund`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      toast({
        title: "Order Marked as Refunded",
        description: "Order has been marked as refunded successfully.",
        variant: "default"
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to mark order as refunded",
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
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      toast({
        title: "Communication Status Updated",
        description: "Communication status has been updated successfully.",
        variant: "default"
      });
      setCommunicationModalOpen(false);
      setSelectedOrder(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update communication status",
        variant: "destructive"
      });
    }
  });

  // Mutation for updating line item notes
  const updateItemNoteMutation = useMutation({
    mutationFn: async ({ logId, sku, notes }: { logId: number; sku: string; notes: string }) => {
      return apiRequest("PATCH", `/api/fulfillment-logs/${logId}/item/${sku}/notes`, { notes });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      toast({
        title: "Item Note Updated",
        description: "Line item note has been updated successfully.",
        variant: "default"
      });
      setItemNoteModalOpen(false);
      setSelectedItem(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update item note",
        variant: "destructive"
      });
    }
  });

  // Mutation for toggling manual order flag
  const toggleManualOrderFlagMutation = useMutation({
    mutationFn: async ({ logId, sku, manualOrderFlag }: { logId: number; sku: string; manualOrderFlag: 'needs-ordering' | 'ordered' | null }) => {
      return apiRequest("PATCH", `/api/fulfillment-logs/${logId}/item/${sku}/manual-order-flag`, { manualOrderFlag });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      const message = variables.manualOrderFlag === 'needs-ordering' 
        ? "Item flagged for manual ordering"
        : variables.manualOrderFlag === 'ordered'
        ? "Item marked as ordered"
        : "Manual order flag removed";
      toast({
        title: "Status Updated",
        description: message,
        variant: "default"
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update manual order flag",
        variant: "destructive"
      });
    }
  });

  // Bulk mark complete mutation
  const bulkMarkCompleteMutation = useMutation({
    mutationFn: async (orderIds: string[]) => {
      return apiRequest("POST", `/api/fulfillment-logs/bulk-mark-complete`, { orderIds });
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      setSelectedOrderIds(new Set());
      toast({
        title: "Bulk Action Complete",
        description: data.message || `${data.successCount} orders marked as complete`,
        variant: "default"
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to bulk mark orders as complete",
        variant: "destructive"
      });
    }
  });

  // Bulk mark refunded mutation
  const bulkMarkRefundedMutation = useMutation({
    mutationFn: async (orderIds: string[]) => {
      return apiRequest("POST", `/api/fulfillment-logs/bulk-mark-refunded`, { orderIds });
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/fulfillment-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      setSelectedOrderIds(new Set());
      toast({
        title: "Bulk Action Complete",
        description: data.message || `${data.successCount} orders marked as refunded`,
        variant: "default"
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to bulk mark orders as refunded",
        variant: "destructive"
      });
    }
  });

  // Bulk selection handlers
  const handleSelectOrder = (orderId: string, selected: boolean) => {
    setSelectedOrderIds(prev => {
      const newSet = new Set(prev);
      if (selected) {
        newSet.add(orderId);
      } else {
        newSet.delete(orderId);
      }
      return newSet;
    });
  };

  const handleSelectAll = (selected: boolean) => {
    if (selected) {
      const allOrderIds = paginatedOrders.map((item: any) => item.orderId);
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
      try {
        await bulkMarkCompleteMutation.mutateAsync(orderIds);
      } finally {
        setBulkActionInProgress(false);
      }
    }
  };

  const handleBulkMarkRefunded = async () => {
    const orderIds = Array.from(selectedOrderIds);
    if (orderIds.length === 0) return;
    
    if (confirm(`Are you sure you want to mark ${orderIds.length} orders as refunded?`)) {
      setBulkActionInProgress(true);
      try {
        await bulkMarkRefundedMutation.mutateAsync(orderIds);
      } finally {
        setBulkActionInProgress(false);
      }
    }
  };

  // Helper functions for modals and actions
  const openNoteModal = (order: FulfillmentLog) => {
    setSelectedOrder(order);
    setEditNoteText(order.notes || "");
    setNoteModalOpen(true);
  };

  const openItemNoteModal = (logId: number, sku: string, notes?: string) => {
    setSelectedItem({ logId, sku, notes });
    setEditItemNoteText(notes || "");
    setItemNoteModalOpen(true);
  };

  const handleToggleManualOrderFlag = (logId: number, sku: string, currentFlag: 'needs-ordering' | 'ordered' | null | undefined) => {
    // Cycle through states: null -> needs-ordering -> ordered -> null
    let newFlag: 'needs-ordering' | 'ordered' | null;
    if (!currentFlag) {
      newFlag = 'needs-ordering';
    } else if (currentFlag === 'needs-ordering') {
      newFlag = 'ordered';
    } else {
      newFlag = null;
    }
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

  const openCommunicationModal = (order: any) => {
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



  // Function to detect if search query looks like a SKU or barcode
  const isSkuOrBarcode = (query: string) => {
    if (!query.trim()) return false;
    // Basic patterns for SKU/barcode detection:
    // - Contains only alphanumeric characters (and maybe dashes/underscores)
    // - Doesn't contain common words
    const trimmed = query.trim();
    const alphanumericPattern = /^[A-Za-z0-9\-_]+$/;
    const isAlphanumeric = alphanumericPattern.test(trimmed);
    const commonWords = ['order', 'customer', 'name', 'user', 'warehouse'];
    const containsCommonWords = commonWords.some(word => 
      trimmed.toLowerCase().includes(word.toLowerCase())
    );
    
    return isAlphanumeric && !containsCommonWords;
  };

  // Function to search orders by SKU/barcode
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

  // Handle search query changes with debouncing for SKU search
  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
    
    // Clear previous timeout
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    
    if (isSkuOrBarcode(query) && query.length >= 3) {
      // Debounce SKU/barcode search to avoid too many API calls
      searchTimeoutRef.current = setTimeout(async () => {
        console.log(`Searching for SKU/barcode: ${query}`);
        const orderIds = await searchOrdersBySku(query);
        console.log(`Found orders containing SKU ${query}:`, orderIds);
        console.log(`Available partial orders:`, filteredPartialOrders.map(o => o.orderId));
        setSkuSearchOrderIds(orderIds);
      }, 500); // Wait 500ms after user stops typing
    } else {
      // Regular text search or short query, clear SKU search results immediately
      setSkuSearchOrderIds([]);
    }
  };

  // Get date range bounds
  const getDateRangeBounds = (range: DateRange) => {
    const today = new Date();
    switch (range) {
      case 'today':
        return { start: startOfDay(today), end: endOfDay(today) };
      case 'yesterday':
        return { start: startOfYesterday(), end: endOfYesterday() };
      case 'thisWeek':
        return { start: startOfWeek(today, { weekStartsOn: 1 }), end: endOfWeek(today, { weekStartsOn: 1 }) };
      case 'lastWeek':
        const lastWeekStart = startOfWeek(subDays(today, 7), { weekStartsOn: 1 });
        const lastWeekEnd = endOfWeek(subDays(today, 7), { weekStartsOn: 1 });
        return { start: lastWeekStart, end: lastWeekEnd };
      case 'last7Days':
        return { start: startOfDay(subDays(today, 7)), end: endOfDay(today) };
      case 'last14Days':
        return { start: startOfDay(subDays(today, 14)), end: endOfDay(today) };
      case 'last30Days':
        return { start: startOfDay(subDays(today, 30)), end: endOfDay(today) };
      case 'lastMonth':
        const lastMonth = subDays(today, today.getDate());
        return { start: startOfDay(new Date(lastMonth.getFullYear(), lastMonth.getMonth(), 1)), 
                 end: endOfDay(new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)) };
      case 'thisMonth':
        return { start: startOfDay(new Date(today.getFullYear(), today.getMonth(), 1)), 
                 end: endOfDay(today) };
      case 'last60Days':
        return { start: startOfDay(subDays(today, 60)), end: endOfDay(today) };
      case 'last90Days':
        return { start: startOfDay(subDays(today, 90)), end: endOfDay(today) };
      case 'allTime':
        return { start: new Date(2020, 0, 1), end: endOfDay(today) };
      default:
        return { start: startOfDay(subDays(today, 30)), end: endOfDay(today) };
    }
  };

  // Filter and process partial orders
  const filteredPartialOrders = useMemo(() => {
    const { start, end } = getDateRangeBounds(dateRange);
    
    console.log(`Date range: ${start.toISOString()} to ${end.toISOString()}`);
    console.log(`Total fulfillment logs: ${fulfillmentLogs.length}`);
    
    // Get the most recent log for each order first, and attach order data
    const mostRecentLogs = fulfillmentLogs
      .reduce((acc, log) => {
        const existingLog = acc[log.orderId];
        if (!existingLog || new Date(log.timestamp) > new Date(existingLog.timestamp)) {
          // Attach order data while we're processing
          const orderData = orders.find(order => order.bigcommerceOrderId === log.orderId);
          acc[log.orderId] = {
            ...log,
            orderData
          };
        }
        return acc;
      }, {} as Record<string, FulfillmentLog & { orderData?: any }>);

    // Filter for orders where the most recent status is partial/incomplete (exclude refunded orders)
    const partialLogs = Object.values(mostRecentLogs)
      .filter(log => {
        // Only show orders that are CURRENTLY partial or incomplete
        return (log.status === 'partial' || log.status === 'incomplete' || log.status === 'new');
      });
    
    console.log(`Orders currently partial/incomplete: ${partialLogs.length}`);
    
    // Then filter by order date (not fulfillment log date) for display
    const filteredLogs = partialLogs.filter(log => {
      // Use order creation date for filtering, not fulfillment log date
      const orderDate = log.orderData?.createdAt ? new Date(log.orderData.createdAt) : new Date(log.timestamp);
      return orderDate >= start && orderDate <= end;
    });
    
    console.log(`Partial orders in date range: ${filteredLogs.length}`);

    // The logs already have order data attached, so we can work with them directly
    const uniqueOrders = filteredLogs
      .filter(item => {
        // Exclude cancelled orders (orders with empty/null orderStatus)
        if (!item.orderData?.orderStatus || item.orderData.orderStatus.trim() === '') {
          return false;
        }
        
        // Apply shipping method filter
        if (shippingMethodFilter !== 'all' && item.orderData?.shippingMethod !== shippingMethodFilter) {
          return false;
        }
        
        // Apply fulfillment status filter
        if (fulfillmentStatusFilter !== 'all' && item.status !== fulfillmentStatusFilter) {
          return false;
        }
        
        // Apply BC status filter
        if (bcStatusFilter !== 'all') {
          const orderStatus = bcStatuses[item.orderId] || item.orderData?.orderStatus || '';
          if (orderStatus !== bcStatusFilter) {
            return false;
          }
        }

        // Apply B2B filter
        if (showB2BOnly && !b2bOrderIds.has(parseInt(item.orderId))) {
          return false;
        }
        
        // Apply search filter
        if (!searchQuery.trim()) return true;
        
        // If we have SKU search results, only show orders that contain the SKU
        if (skuSearchOrderIds.length > 0) {
          console.log(`Checking if order ${item.orderId} is in SKU search results:`, skuSearchOrderIds);
          return skuSearchOrderIds.includes(item.orderId);
        }
        
        // Otherwise do regular text search
        const query = searchQuery.toLowerCase();
        return (
          item.orderId.toLowerCase().includes(query) ||
          (item.orderData?.customerName?.toLowerCase().includes(query)) ||
          (item.completedBy?.toLowerCase().includes(query))
        );
      })
      .sort((a, b) => {
        let aValue: any, bValue: any;
        
        switch (sortField) {
          case 'orderId':
            aValue = parseInt(a.orderId);
            bValue = parseInt(b.orderId);
            break;
          case 'customerName':
            aValue = a.orderData?.customerName || '';
            bValue = b.orderData?.customerName || '';
            break;
          case 'createdAt':
            aValue = a.orderData?.createdAt ? new Date(a.orderData.createdAt).getTime() : 0;
            bValue = b.orderData?.createdAt ? new Date(b.orderData.createdAt).getTime() : 0;
            break;
          case 'lastUpdated':
            aValue = new Date(a.timestamp).getTime();
            bValue = new Date(b.timestamp).getTime();
            break;
          case 'progress':
            const aProgress = getExpectedItems(a) > 0 ? getTotalItems(a) / getExpectedItems(a) : 0;
            const bProgress = getExpectedItems(b) > 0 ? getTotalItems(b) / getExpectedItems(b) : 0;
            aValue = aProgress;
            bValue = bProgress;
            break;
          case 'bigcommerceStatus':
            aValue = a.orderData?.orderStatus || '';
            bValue = b.orderData?.orderStatus || '';
            break;
          case 'orderTotal':
            aValue = parseFloat(a.orderData?.orderTotal || '0');
            bValue = parseFloat(b.orderData?.orderTotal || '0');
            break;
          default:
            aValue = new Date(a.timestamp).getTime();
            bValue = new Date(b.timestamp).getTime();
        }

        if (typeof aValue === 'string') {
          aValue = aValue.toLowerCase();
          bValue = bValue.toLowerCase();
        }

        if (sortDirection === 'asc') {
          return aValue > bValue ? 1 : aValue < bValue ? -1 : 0;
        } else {
          return aValue < bValue ? 1 : aValue > bValue ? -1 : 0;
        }
      });

    return uniqueOrders;
  }, [fulfillmentLogs, orders, dateRange, searchQuery, sortField, sortDirection, skuSearchOrderIds, shippingMethodFilter, fulfillmentStatusFilter, bcStatusFilter, bcStatuses, showB2BOnly, b2bOrderIds]);

  // Fetch shipping methods from API
  const { data: uniqueShippingMethods = [] } = useQuery<string[]>({
    queryKey: ["/api/shipping-methods"],
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });

  const uniqueBcStatuses = useMemo(() => {
    const statuses = new Set<string>();
    // Safely handle orders array
    if (orders && Array.isArray(orders)) {
      orders.forEach(order => {
        if (order.orderStatus) {
          statuses.add(order.orderStatus);
        }
      });
    }
    // Also add statuses from BC status updates
    if (bcStatuses && typeof bcStatuses === 'object') {
      Object.values(bcStatuses).forEach(status => {
        if (status) statuses.add(status);
      });
    }
    return Array.from(statuses).sort();
  }, [orders, bcStatuses]);

  // Paginate the filtered results
  const paginatedOrders = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    return filteredPartialOrders.slice(startIndex, endIndex);
  }, [filteredPartialOrders, currentPage, pageSize]);

  const totalPages = Math.ceil(filteredPartialOrders.length / pageSize);

  // Fetch BC status updates after initial load
  useEffect(() => {
    if (!logsLoading && !ordersLoading && filteredPartialOrders.length > 0) {
      const fetchBcStatuses = async () => {
        setFetchingBcStatus(true);
        try {
          // Get order IDs from currently displayed partial orders
          const orderIds = filteredPartialOrders.map(order => order.orderId);
          
          const response = await fetch('/api/orders/bc-status', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ orderIds }),
          });
          
          if (response.ok) {
            const data = await response.json();
            setBcStatuses(data.statuses || {});
          }
        } catch (error) {
          console.error('Failed to fetch BC statuses:', error);
        } finally {
          setFetchingBcStatus(false);
        }
      };
      
      // Delay BC status fetch slightly to ensure UI renders first
      const timer = setTimeout(fetchBcStatuses, 500);
      return () => clearTimeout(timer);
    }
  }, [logsLoading, ordersLoading, filteredPartialOrders.length]);



  const handleOrderClick = (orderId: string) => {
    setLocation(`/order/${orderId}?from=partial`);
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      // Toggle direction if same field
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      // Set new field with default direction
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const getTotalItems = (log: FulfillmentLog) => {
    if (!log.items || !Array.isArray(log.items)) return 0;
    return log.items.reduce((total: number, item: any) => total + (item.scanned || 0) + (item.manual || 0), 0);
  };

  const getExpectedItems = (log: FulfillmentLog) => {
    if (!log.items || !Array.isArray(log.items)) return 0;
    return log.items.reduce((total: number, item: any) => total + (item.expected || 0), 0);
  };

  const getUserInitials = (completedBy: string | null | undefined) => {
    if (!completedBy) return "??";
    const parts = completedBy.split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return completedBy.substring(0, 2).toUpperCase();
  };

  // Get items with their details from order and fulfillment data
  const getOrderItemsWithStatus = (order: Order | undefined, log: FulfillmentLog) => {
    if (!order?.items) return [];
    
    return order.items.map((orderItem: OrderItem) => {
      const fulfillmentItem = log.items.find(item => item.sku === orderItem.sku);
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

  // Calculate line item price from locally stored order data
  const getLineItemPrice = (orderData: any, sku: string): string => {
    // First try to get price from order items data
    if (orderData?.items) {
      const item = orderData.items.find((i: any) => i.sku === sku);
      if (item && item.price_inc_tax) {
        const price = parseFloat(item.price_inc_tax);
        return `$${price.toFixed(2)}`;
      }
      if (item && item.base_price) {
        const price = parseFloat(item.base_price);
        return `$${price.toFixed(2)}`;
      }
    }
    
    // Fallback: try to get price from products data (for older orders without pricing)
    if (products && Array.isArray(products)) {
      const product = products.find((p: any) => p.sku === sku);
      if (product) {
        // Try multiple price fields from BigCommerce product data
        if (product.price) {
          const price = parseFloat(product.price);
          return `$${price.toFixed(2)}`;
        }
        if (product.salePrice && product.salePrice > 0) {
          const price = parseFloat(product.salePrice);
          return `$${price.toFixed(2)}`;
        }
        if (product.calculatedPrice) {
          const price = parseFloat(product.calculatedPrice);
          return `$${price.toFixed(2)}`;
        }
      }
    }
    
    return "—";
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
      default: return 'Last 30 Days';
    }
  };

  const getSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown size={14} className="text-gray-400 ml-1 inline" />;
    }
    return sortDirection === 'asc' 
      ? <ArrowUp size={14} className="text-blue-600 ml-1 inline" />
      : <ArrowDown size={14} className="text-blue-600 ml-1 inline" />;
  };

  if (isMobile) {
    return (
      <div>
        <MobileHeader title="Partial Orders" showBackButton />
        
        <div className="p-4">
          {/* Search and Filter Controls - Mobile */}
          <div className="mb-6 space-y-4">
            <div className="flex space-x-3">
              <Input
                placeholder="Search orders, customers, or scan SKU/barcode..."
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="flex-1"
              />
              <Button
                onClick={() => handleSearchChange("")}
                variant="outline"
                size="sm"
                className="px-3"
              >
                <X size={16} />
              </Button>
            </div>
            
            <Select value={dateRange} onValueChange={(value: DateRange) => {
              setDateRange(value);
              setCurrentPage(1);
            }}>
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
              </SelectContent>
            </Select>
            
            {/* Filters */}
            <div className="grid grid-cols-1 gap-2">
              <Select value={shippingMethodFilter} onValueChange={(value) => {
                setShippingMethodFilter(value);
                setCurrentPage(1);
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="All shipping methods" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Shipping Methods</SelectItem>
                  {uniqueShippingMethods.map(method => (
                    <SelectItem key={method} value={method}>{method}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              <Select value={fulfillmentStatusFilter} onValueChange={(value) => {
                setFulfillmentStatusFilter(value);
                setCurrentPage(1);
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="new">New</SelectItem>
                  <SelectItem value="partial">Partial</SelectItem>
                  <SelectItem value="incomplete">Incomplete</SelectItem>
                </SelectContent>
              </Select>
              
              <Select value={bcStatusFilter} onValueChange={(value) => {
                setBcStatusFilter(value);
                setCurrentPage(1);
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="All BC statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All BC Statuses</SelectItem>
                  {uniqueBcStatuses.map(status => (
                    <SelectItem key={status} value={status}>{status}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            {/* Page size selector */}
            <Select value={pageSize.toString()} onValueChange={(value) => {
              setPageSize(Number(value) as PageSize);
              setCurrentPage(1);
            }}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="20">20 per page</SelectItem>
                <SelectItem value="40">40 per page</SelectItem>
                <SelectItem value="60">60 per page</SelectItem>
                <SelectItem value="100">100 per page</SelectItem>
              </SelectContent>
            </Select>
            
            <div className="flex items-center justify-between text-sm text-gray-600">
              <div>
                <AlertCircle size={16} className="mr-1 inline" />
                {filteredPartialOrders.length} orders ({getDateRangeLabel(dateRange)})
              </div>
              <Select value={`${sortField}-${sortDirection}`} onValueChange={(value) => {
                const [field, direction] = value.split('-') as [SortField, SortDirection];
                setSortField(field);
                setSortDirection(direction);
              }}>
                <SelectTrigger className="w-40 h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="lastUpdated-desc">Latest First</SelectItem>
                  <SelectItem value="lastUpdated-asc">Oldest First</SelectItem>
                  <SelectItem value="orderId-desc">Order ID (High-Low)</SelectItem>
                  <SelectItem value="orderId-asc">Order ID (Low-High)</SelectItem>
                  <SelectItem value="customerName-asc">Customer (A-Z)</SelectItem>
                  <SelectItem value="customerName-desc">Customer (Z-A)</SelectItem>
                  <SelectItem value="createdAt-desc">BC Created (Newest)</SelectItem>
                  <SelectItem value="createdAt-asc">BC Created (Oldest)</SelectItem>
                  <SelectItem value="bigcommerceStatus-asc">BC Status (A-Z)</SelectItem>
                  <SelectItem value="bigcommerceStatus-desc">BC Status (Z-A)</SelectItem>
                  <SelectItem value="progress-desc">Progress (High-Low)</SelectItem>
                  <SelectItem value="progress-asc">Progress (Low-High)</SelectItem>
                  <SelectItem value="orderTotal-desc">Order Total (High-Low)</SelectItem>
                  <SelectItem value="orderTotal-asc">Order Total (Low-High)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            {/* Partial SKU Summary Button - Mobile */}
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
          ) : filteredPartialOrders.length === 0 ? (
            <Card className="bg-surface">
              <CardContent className="p-8 text-center">
                <ClipboardList size={72} className="text-gray-300 mb-4" />
                <h3 className="text-xl font-semibold text-gray-600 mb-2">No Partial Orders</h3>
                <p className="text-gray-500 mb-6">No partial orders found for the selected date range.</p>
                <Button 
                  onClick={() => setLocation("/search")}
                  className="bg-primary hover:bg-primary-dark text-white"
                >
                  <Search size={16} className="mr-2 inline" />Search Orders
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {/* Mobile Select All */}
              <div className="flex items-center gap-3 px-2 py-2 bg-gray-50 rounded-lg">
                <Checkbox
                  checked={paginatedOrders.length > 0 && paginatedOrders.every((item: any) => selectedOrderIds.has(item.orderId))}
                  onCheckedChange={(checked) => handleSelectAll(checked === true)}
                  aria-label="Select all orders"
                />
                <span className="text-sm text-gray-600">
                  Select all ({paginatedOrders.length} orders)
                </span>
              </div>
              {paginatedOrders.map((item: any) => (
                <Card key={item.id} className={`${getCommunicationStatusColor(item.orderData?.communicationStatus || "Not Contacted")} border-2 ${b2bOrderIds.has(parseInt(item.orderId)) ? "border-l-indigo-500" : ""}`}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <Checkbox
                          checked={selectedOrderIds.has(item.orderId)}
                          onCheckedChange={(checked) => handleSelectOrder(item.orderId, checked === true)}
                          aria-label={`Select order ${item.orderId}`}
                        />
                        <button 
                          onClick={() => handleOrderClick(item.orderId)}
                          className="font-semibold text-lg text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-2"
                        >
                          Order #{item.orderId}
                          {b2bOrderIds.has(parseInt(item.orderId)) && (
                            <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200">
                              B2B
                            </Badge>
                          )}
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge className={item.status === 'new' ? "bg-blue-100 text-blue-800" : "bg-yellow-100 text-yellow-800"}>
                          {item.status === 'new' ? 'New' : 'Partial'}
                        </Badge>
                        {item.items.some((fi: FulfillmentItem) => fi.manualOrderFlag === 'needs-ordering') && (
                          <Badge className="bg-orange-100 text-orange-800" title="Items need manual ordering">
                            <AlertTriangle size={12} className="inline mr-1" />Order
                          </Badge>
                        )}
                        {item.items.some((fi: FulfillmentItem) => fi.manualOrderFlag === 'ordered') && (
                          <Badge className="bg-green-100 text-green-800" title="Items have been ordered">
                            <CheckCircle size={12} className="inline mr-1" />Ordered
                          </Badge>
                        )}
                        
                        {/* Note icon */}
                        {item.notes && item.notes.trim() ? (
                          <button
                            onClick={() => openNoteModal(item)}
                            className="text-blue-600 hover:text-blue-800 transition-colors p-1"
                            title="View order notes"
                          >
                            <StickyNote size={20} className="fill-current" />
                          </button>
                        ) : (
                          <span className="text-gray-300 p-1">
                            <StickyNote size={20} />
                          </span>
                        )}
                        
                        {/* Actions dropdown */}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0 text-gray-600 hover:text-gray-900">
                              <span className="sr-only">Open menu</span>
                              <MoreVertical size={18} />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => handleMarkComplete(item.orderId)}
                              disabled={markCompleteMutation.isPending}
                            >
                              <Check size={16} className="mr-2" />
                              Mark Complete
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => openCommunicationModal(item)}
                            >
                              <MessageSquare size={16} className="mr-2" />
                              Update Communication Status
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => openNoteModal(item)}
                            >
                              <Edit size={16} className="mr-2" />
                              Edit Note
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                // Mark all items as needing manual order
                                item.items.forEach((fulfillmentItem: FulfillmentItem) => {
                                  if (fulfillmentItem.manualOrderFlag !== 'needs-ordering') {
                                    handleToggleManualOrderFlag(item.id, fulfillmentItem.sku, null);
                                  }
                                });
                              }}
                              className="text-orange-600"
                            >
                              <AlertTriangle size={16} className="mr-2" />
                              Flag All Items Need Ordering
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                // Mark all items as ordered
                                item.items.forEach((fulfillmentItem: FulfillmentItem) => {
                                  if (fulfillmentItem.manualOrderFlag !== 'ordered') {
                                    handleToggleManualOrderFlag(item.id, fulfillmentItem.sku, 'needs-ordering');
                                  }
                                });
                              }}
                              className="text-green-600"
                            >
                              <CheckCircle size={16} className="mr-2" />
                              Mark All Items Ordered
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                // Clear all manual order flags
                                item.items.forEach((fulfillmentItem: FulfillmentItem) => {
                                  if (fulfillmentItem.manualOrderFlag) {
                                    handleToggleManualOrderFlag(item.id, fulfillmentItem.sku, 'ordered');
                                  }
                                });
                              }}
                              className="text-gray-600"
                            >
                              <X size={16} className="mr-2" />
                              Clear All Manual Order Flags
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleMarkRefunded(item.orderId)}
                              disabled={markRefundedMutation.isPending}
                              className="text-orange-600"
                            >
                              <DollarSign size={16} className="mr-2" />
                              Mark as Refunded
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleDeleteOrder(item.orderId)}
                              disabled={deleteOrderMutation.isPending}
                              className="text-red-600"
                            >
                              <Trash2 size={16} className="mr-2" />
                              Delete Order
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                    
                    <div className="text-sm text-gray-600 mb-3 space-y-1">
                      {item.orderData?.customerName && (
                        <div className="flex items-center">
                          <User size={16} className="mr-2 text-gray-400 w-4" />
                          {item.orderData.customerName}
                        </div>
                      )}
                      {item.orderData?.createdAt && (
                        <div className="flex items-center">
                          <Calendar size={16} className="mr-2 text-gray-400 w-4" />
                          {format(new Date(item.orderData.createdAt), "MMM dd, yyyy")}
                        </div>
                      )}
                      {(bcStatuses[item.orderId] || item.orderData?.orderStatus) && (
                        <div className="flex items-center">
                          <ShoppingCart size={16} className="mr-2 text-gray-400 w-4" />
                          BC Status: {bcStatuses[item.orderId] || item.orderData?.orderStatus}
                          {fetchingBcStatus && !bcStatuses[item.orderId] && (
                            <Loader2 size={12} className="animate-spin ml-2 text-xs text-gray-400" />
                          )}
                        </div>
                      )}
                      <div className="flex items-center">
                        <Clock size={16} className="mr-2 text-gray-400 w-4" />
                        Updated: {format(new Date(item.timestamp), "MMM dd, h:mm a")}
                      </div>
                      <div className="flex items-center">
                        <Edit size={16} className="mr-2 text-gray-400 w-4" />
                        By: {getUserInitials(item.completedBy)}
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center">
                          <Package size={16} className="mr-2 text-gray-400 w-4" />
                          {getTotalItems(item)}/{getExpectedItems(item)} items
                        </div>
                        <div className="text-xs text-gray-500">
                          {Math.round((getTotalItems(item) / getExpectedItems(item)) * 100)}%
                        </div>
                      </div>
                      {item.orderData?.orderTotal && (
                        <div className="flex items-center">
                          <DollarSign size={16} className="mr-2 text-gray-400 w-4" />
                          Total: ${parseFloat(item.orderData.orderTotal).toFixed(2)} AUD
                        </div>
                      )}
                    </div>
                    
                    {/* Expandable items section */}
                    <div className="mt-3 pt-3 border-t">
                      <button
                        onClick={() => {
                          const newExpanded = new Set(expandedMobileOrders);
                          if (newExpanded.has(item.id)) {
                            newExpanded.delete(item.id);
                          } else {
                            newExpanded.add(item.id);
                          }
                          setExpandedMobileOrders(newExpanded);
                        }}
                        className="w-full flex items-center justify-center text-sm text-gray-600 hover:text-gray-800"
                      >
                        {expandedMobileOrders.has(item.id) ? (
                          <ChevronUp size={16} className="mr-2" />
                        ) : (
                          <ChevronDown size={16} className="mr-2" />
                        )}
                        {expandedMobileOrders.has(item.id) ? 'Hide' : 'Show'} Items
                      </button>
                      
                      {expandedMobileOrders.has(item.id) && (
                        <div className="mt-3 space-y-2">
                          {(() => {
                            const order = orders.find((o: Order) => o.bigcommerceOrderId === item.orderId);
                            const items = order?.items || [];
                            
                            return items.map((orderItem: any) => {
                              const fulfillmentItem = item.items.find((fi: FulfillmentItem) => fi.sku === orderItem.sku);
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
                                    <Badge className={`text-xs ${
                                      total === expected 
                                        ? 'bg-green-100 text-green-800' 
                                        : total > expected 
                                        ? 'bg-red-100 text-red-800'
                                        : 'bg-yellow-100 text-yellow-800'
                                    }`}>
                                      {total}/{expected}
                                    </Badge>
                                  </div>
                                  
                                  {/* Manual order flag button for mobile */}
                                  <div className="flex items-center justify-between mt-2">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleToggleManualOrderFlag(item.id, orderItem.sku, manualOrderFlag);
                                      }}
                                      className={`flex items-center gap-2 px-3 py-1.5 rounded-md transition-all ${
                                        manualOrderFlag === 'needs-ordering' 
                                          ? 'bg-orange-100 text-orange-700 hover:bg-orange-200' 
                                          : manualOrderFlag === 'ordered'
                                          ? 'bg-green-100 text-green-700 hover:bg-green-200'
                                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                      }`}
                                    >
                                      {manualOrderFlag === 'ordered' ? (
                                        <CheckCircle size={16} />
                                      ) : manualOrderFlag === 'needs-ordering' ? (
                                        <AlertTriangle size={16} />
                                      ) : (
                                        <ShoppingCart size={16} />
                                      )}
                                      <span className="text-xs font-medium">
                                        {manualOrderFlag === 'needs-ordering' 
                                          ? 'Needs Order' 
                                          : manualOrderFlag === 'ordered'
                                          ? 'Ordered'
                                          : 'Flag for Order'}
                                      </span>
                                    </button>
                                    
                                    {/* Notes button */}
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openItemNoteModal(item.id, orderItem.sku, fulfillmentItem?.notes || "");
                                      }}
                                      className={`p-2 ${
                                        fulfillmentItem?.notes ? 'text-blue-600' : 'text-gray-400'
                                      }`}
                                    >
                                      <StickyNote size={16} className={fulfillmentItem?.notes ? "fill-current" : ""} />
                                    </button>
                                  </div>
                                </div>
                              );
                            });
                          })()}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
          
          {/* Pagination Controls - Mobile */}
          {filteredPartialOrders.length > 0 && totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between">
              <Button
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                variant="outline"
                size="sm"
              >
                <ChevronLeft size={16} className="mr-1" />
                Previous
              </Button>
              <div className="text-sm text-gray-600">
                Page {currentPage} of {totalPages}
              </div>
              <Button
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                variant="outline"
                size="sm"
              >
                Next
                <ChevronRight size={16} className="ml-1" />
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
          <Button 
            onClick={() => setLocation("/partial-sku-summary")}
            className="bg-purple-600 hover:bg-purple-700 text-white"
          >
            <BarChart size={16} className="mr-2" />Partial SKU Summary
          </Button>
          <Button 
            onClick={() => setLocation("/search")} 
            variant="outline"
            className="text-secondary border-secondary/20 hover:bg-secondary/5"
          >
            <ArrowLeft size={16} className="mr-2" />Back to Search
          </Button>
        </div>
      </div>

      {/* Search and Filter Controls - Desktop */}
      <Card className="bg-surface mb-6">
        <CardContent className="p-6">
          {/* Full-width search bar */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Search Orders</label>
            <div className="relative">
              <Input
                placeholder="Search by order number, customer name, user, or scan SKU/barcode..."
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="pl-10 w-full"
              />
              <Search size={16} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
            </div>
          </div>
          
          {/* Filters in a single line */}
          <div className="flex flex-wrap gap-4 items-end">
            <div className="flex-1 min-w-[150px]">
              <label className="block text-sm font-medium text-gray-700 mb-2">Date Range</label>
              <Select value={dateRange} onValueChange={(value: DateRange) => {
                setDateRange(value);
                setCurrentPage(1);
              }}>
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
                </SelectContent>
              </Select>
            </div>
            
            <div className="flex-1 min-w-[150px]">
              <label className="block text-sm font-medium text-gray-700 mb-2">Shipping Method</label>
              <Select value={shippingMethodFilter} onValueChange={(value) => {
                setShippingMethodFilter(value);
                setCurrentPage(1);
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="All shipping methods" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Shipping Methods</SelectItem>
                  {uniqueShippingMethods.map(method => (
                    <SelectItem key={method} value={method}>{method}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="flex-1 min-w-[150px]">
              <label className="block text-sm font-medium text-gray-700 mb-2">Fulfillment Status</label>
              <Select value={fulfillmentStatusFilter} onValueChange={(value) => {
                setFulfillmentStatusFilter(value);
                setCurrentPage(1);
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="new">New</SelectItem>
                  <SelectItem value="partial">Partial</SelectItem>
                  <SelectItem value="incomplete">Incomplete</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="flex-1 min-w-[150px]">
              <label className="block text-sm font-medium text-gray-700 mb-2">BC Status</label>
              <Select value={bcStatusFilter} onValueChange={(value) => {
                setBcStatusFilter(value);
                setCurrentPage(1);
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="All BC statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All BC Statuses</SelectItem>
                  {uniqueBcStatuses.map(status => (
                    <SelectItem key={status} value={status}>{status}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col mb-[1px]">
              <label className="block text-sm font-medium text-gray-700 mb-2">B2B Only</label>
              <Button
                variant={showB2BOnly ? "default" : "outline"}
                onClick={() => {
                  setShowB2BOnly(!showB2BOnly);
                  setCurrentPage(1);
                }}
                className="whitespace-nowrap"
              >
                {showB2BOnly ? <CheckSquare size={16} className="mr-2" /> : <Square size={16} className="mr-2" />}
                B2B Only
              </Button>
            </div>
            
            <Button
              onClick={() => {
                handleSearchChange("");
                setShowB2BOnly(false);
              }}
              variant="outline"
              className="whitespace-nowrap"
            >
              <X size={16} className="mr-2" />Clear Search
            </Button>
          </div>
          
          <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
            <div>
              <AlertCircle size={16} className="mr-1" />
              {filteredPartialOrders.length} partial orders found - 
              Showing results for: <span className="font-medium">{getDateRangeLabel(dateRange)}</span>
            </div>
            <div className="flex items-center">
              <ArrowUpDown size={16} className="mr-1" />
              Sorted by: <span className="font-medium ml-1">
                {sortField === 'orderId' && 'Order ID'}
                {sortField === 'customerName' && 'Customer'}
                {sortField === 'createdAt' && 'BC Created'}
                {sortField === 'lastUpdated' && 'Last Updated'}
                {sortField === 'progress' && 'Progress'}
                {sortField === 'bigcommerceStatus' && 'BC Status'}
                {sortField === 'orderTotal' && 'Order Total'}
              </span>
              <span className="text-xs ml-1">
                ({sortDirection === 'asc' ? 'ascending' : 'descending'})
              </span>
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
      ) : filteredPartialOrders.length === 0 ? (
        <Card className="bg-surface">
          <CardContent className="p-12 text-center">
            <ClipboardList size={96} className="text-gray-300 mb-6" />
            <h3 className="text-2xl font-semibold text-gray-600 mb-4">No Partial Orders</h3>
            <p className="text-gray-500 text-lg mb-8">No partial orders found for the selected date range.</p>
            <Button 
              onClick={() => setLocation("/search")}
              className="bg-primary hover:bg-primary-dark text-white px-8 py-3 text-lg"
            >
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
                    checked={paginatedOrders.length > 0 && paginatedOrders.every((item: any) => selectedOrderIds.has(item.orderId))}
                    onCheckedChange={(checked) => handleSelectAll(checked === true)}
                    aria-label="Select all orders"
                  />
                </div>
                <div className="col-span-1">
                  <button
                    onClick={() => handleSort('orderId')}
                    className="flex items-center hover:text-blue-600 transition-colors text-left"
                  >
                    Order ID
                    {getSortIcon('orderId')}
                  </button>
                </div>
                <div className="col-span-1">
                  B2B
                </div>
                <div className="col-span-1">
                  <button
                    onClick={() => handleSort('customerName')}
                    className="flex items-center hover:text-blue-600 transition-colors text-left"
                  >
                    Customer
                    {getSortIcon('customerName')}
                  </button>
                </div>
                <div className="col-span-1">
                  <button
                    onClick={() => handleSort('createdAt')}
                    className="flex items-center hover:text-blue-600 transition-colors text-left"
                  >
                    BC Created
                    {getSortIcon('createdAt')}
                  </button>
                </div>
                <div className="col-span-1">
                  <button
                    onClick={() => handleSort('bigcommerceStatus')}
                    className="flex items-center hover:text-blue-600 transition-colors text-left"
                  >
                    BC Status
                    {getSortIcon('bigcommerceStatus')}
                  </button>
                </div>
                <div className="col-span-1 text-center">Status</div>
                <div className="col-span-1">
                  <button
                    onClick={() => handleSort('lastUpdated')}
                    className="flex items-center hover:text-blue-600 transition-colors text-left"
                  >
                    Last Updated
                    {getSortIcon('lastUpdated')}
                  </button>
                </div>
                <div className="col-span-1 text-center">
                  <button
                    onClick={() => handleSort('progress')}
                    className="flex items-center justify-center hover:text-blue-600 transition-colors"
                  >
                    Progress
                    {getSortIcon('progress')}
                  </button>
                </div>
                <div className="col-span-1 text-center">
                  <button
                    onClick={() => handleSort('orderTotal')}
                    className="flex items-center justify-center hover:text-blue-600 transition-colors"
                  >
                    Total
                    {getSortIcon('orderTotal')}
                  </button>
                </div>
                <div className="col-span-1 text-center">By</div>
                <div className="col-span-1 text-center">Notes</div>
                <div className="col-span-1 text-center">Actions</div>
              </div>
            </div>
            <Accordion 
              type="multiple" 
              value={openAccordions} 
              onValueChange={setOpenAccordions}
              className="space-y-2"
            >
              {paginatedOrders.map((item: any) => {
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
                        <AccordionTrigger className="flex-1 py-3 pr-12">
                          <div className="grid grid-cols-10 gap-3 w-full text-left items-center">
                            <div className="col-span-1">
                              <span
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOrderClick(item.orderId);
                                }}
                                className="font-medium text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                              >
                                #{item.orderId}
                              </span>
                            </div>
                            <div className="col-span-1">
                              {b2bOrderIds.has(parseInt(item.orderId)) && (
                                <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200">
                                  B2B
                                </Badge>
                              )}
                            </div>
                          <div className="col-span-1 text-gray-600 truncate" title={order?.customerName || "—"}>
                            {order?.customerName || "—"}
                          </div>
                          <div className="col-span-1 text-gray-600 text-sm">
                            {order?.createdAt 
                              ? format(new Date(order.createdAt), "MMM dd, yyyy")
                              : "—"
                            }
                          </div>
                          <div className="col-span-1 text-gray-600 text-sm truncate" title={bcStatuses[item.orderId] || order?.orderStatus || "—"}>
                            {bcStatuses[item.orderId] || order?.orderStatus || "—"}
                            {fetchingBcStatus && !bcStatuses[item.orderId] && (
                              <Loader2 size={12} className="animate-spin ml-2 text-gray-400 inline" />
                            )}
                          </div>
                          <div className="col-span-1 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Badge className={item.status === 'new' ? "bg-blue-100 text-blue-800 text-xs" : "bg-yellow-100 text-yellow-800 text-xs"}>
                                {item.status === 'new' ? 'New' : item.status === 'incomplete' ? 'Incomplete' : 'Partial'}
                              </Badge>
                              {item.items.some((fi: FulfillmentItem) => fi.manualOrderFlag === 'needs-ordering') && (
                                <Badge className="bg-orange-100 text-orange-800 text-xs" title="Items need manual ordering">
                                  <AlertTriangle size={12} />
                                </Badge>
                              )}
                              {item.items.some((fi: FulfillmentItem) => fi.manualOrderFlag === 'ordered') && (
                                <Badge className="bg-green-100 text-green-800 text-xs" title="Items have been ordered">
                                  <CheckCircle size={12} />
                                </Badge>
                              )}
                            </div>
                          </div>
                          <div className="col-span-1 text-gray-600 text-sm">
                            {format(new Date(item.timestamp), "MMM dd, h:mm a")}
                          </div>
                          <div className="col-span-1">
                            <div className="flex items-center justify-center space-x-1">
                              <span className="text-xs text-gray-600">
                                {getTotalItems(item)}/{getExpectedItems(item)}
                              </span>
                              <div className="w-8 bg-gray-200 rounded-full h-1.5">
                                <div 
                                  className="bg-yellow-500 h-1.5 rounded-full" 
                                  style={{
                                    width: `${Math.round((getTotalItems(item) / getExpectedItems(item)) * 100)}%`
                                  }}
                                ></div>
                              </div>
                              <span className="text-xs text-gray-500">
                                {Math.round((getTotalItems(item) / getExpectedItems(item)) * 100)}%
                              </span>
                            </div>
                          </div>
                          <div className="col-span-1 text-center text-gray-600 font-medium text-sm">
                            {order?.orderTotal 
                              ? `$${parseFloat(order.orderTotal).toFixed(2)}` 
                              : "—"
                            }
                          </div>
                          <div className="col-span-1 text-center">
                            <span className="inline-flex items-center justify-center w-7 h-7 bg-gray-100 text-gray-600 rounded-full text-xs font-medium">
                              {getUserInitials(item.completedBy)}
                            </span>
                          </div>
                          </div>
                        </AccordionTrigger>
                      </div>
                      <div className="absolute right-4 top-0 h-full flex items-center gap-2">
                        {item.notes && item.notes.trim() ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openNoteModal(item);
                            }}
                            className="text-blue-600 hover:text-blue-800 transition-colors p-1"
                            title="View order notes"
                          >
                            <StickyNote size={16} className="fill-current" />
                          </button>
                        ) : (
                          <span className="text-gray-300 p-1">
                            <StickyNote size={16} />
                          </span>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button 
                              variant="ghost" 
                              className="h-7 w-7 p-0 text-gray-600 hover:text-gray-900"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span className="sr-only">Open menu</span>
                              <MoreVertical size={14} />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => handleMarkComplete(item.orderId)}
                              disabled={markCompleteMutation.isPending}
                            >
                              <Check size={16} className="mr-2" />
                              Mark Complete
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => openCommunicationModal(item)}
                            >
                              <MessageSquare size={16} className="mr-2" />
                              Update Communication Status
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => openNoteModal(item)}
                            >
                              <Edit size={16} className="mr-2" />
                              Edit Note
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                // Mark all items as needing manual order
                                item.items.forEach((fulfillmentItem: FulfillmentItem) => {
                                  if (fulfillmentItem.manualOrderFlag !== 'needs-ordering') {
                                    handleToggleManualOrderFlag(item.id, fulfillmentItem.sku, null);
                                  }
                                });
                              }}
                              className="text-orange-600"
                            >
                              <AlertTriangle size={16} className="mr-2" />
                              Flag All Items Need Ordering
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                // Mark all items as ordered
                                item.items.forEach((fulfillmentItem: FulfillmentItem) => {
                                  if (fulfillmentItem.manualOrderFlag !== 'ordered') {
                                    handleToggleManualOrderFlag(item.id, fulfillmentItem.sku, 'needs-ordering');
                                  }
                                });
                              }}
                              className="text-green-600"
                            >
                              <CheckCircle size={16} className="mr-2" />
                              Mark All Items Ordered
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                // Clear all manual order flags
                                item.items.forEach((fulfillmentItem: FulfillmentItem) => {
                                  if (fulfillmentItem.manualOrderFlag) {
                                    handleToggleManualOrderFlag(item.id, fulfillmentItem.sku, 'ordered');
                                  }
                                });
                              }}
                              className="text-gray-600"
                            >
                              <X size={16} className="mr-2" />
                              Clear All Manual Order Flags
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleMarkRefunded(item.orderId)}
                              disabled={markRefundedMutation.isPending}
                              className="text-orange-600"
                            >
                              <DollarSign size={16} className="mr-2" />
                              Mark as Refunded
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleDeleteOrder(item.orderId)}
                              disabled={deleteOrderMutation.isPending}
                              className="text-red-600"
                            >
                              <Trash2 size={16} className="mr-2" />
                              Delete Order
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                    <AccordionContent>
                      <div className="px-4 pb-4">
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
                              {items.map((orderItem: any) => {
                                const fulfillmentItem = item.items.find((fi: FulfillmentItem) => fi.sku === orderItem.sku);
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
                                          {orderItem.variantOptions.map((opt: any, idx: number) => (
                                            <span 
                                              key={idx} 
                                              className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800"
                                            >
                                              {opt.optionName}: {opt.value}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-2 px-3 text-center text-sm text-gray-900">{expected}</td>
                                    <td className="py-2 px-3 text-center text-sm text-gray-900">
                                      {total}
                                      {manual > 0 && (
                                        <span className="text-xs text-gray-500 ml-1">
                                          ({scanned}+{manual}*)
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                      <Badge className={`text-xs ${
                                        total === expected 
                                          ? 'bg-green-100 text-green-800' 
                                          : total > expected 
                                          ? 'bg-red-100 text-red-800'
                                          : 'bg-yellow-100 text-yellow-800'
                                      }`}>
                                        {total === expected ? 'Complete' : total > expected ? 'Error' : 'Pending'}
                                      </Badge>
                                    </td>
                                    <td className="py-2 px-3 text-right text-sm text-gray-900">
                                      {getLineItemPrice(order, orderItem.sku)}
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                      <button
                                        onClick={() => openItemNoteModal(item.id, orderItem.sku, itemNotes)}
                                        className={`transition-colors p-1 ${
                                          itemNotes ? 'text-blue-600 hover:text-blue-800' : 'text-gray-300 hover:text-gray-500'
                                        }`}
                                        title={itemNotes ? "View/Edit item note" : "Add item note"}
                                      >
                                        <StickyNote size={16} className={itemNotes ? "fill-current" : ""} />
                                      </button>
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                      <div className="flex flex-col items-center gap-1">
                                        <button
                                          onClick={() => handleToggleManualOrderFlag(item.id, orderItem.sku, manualOrderFlag)}
                                          className={`transition-all p-2 rounded hover:bg-gray-100 ${
                                            manualOrderFlag === 'needs-ordering' 
                                              ? 'text-orange-600 hover:text-orange-800' 
                                              : manualOrderFlag === 'ordered'
                                              ? 'text-green-600 hover:text-green-800'
                                              : 'text-gray-400 hover:text-gray-600'
                                          }`}
                                          title={
                                            manualOrderFlag === 'needs-ordering' 
                                              ? "Item needs manual ordering (click to mark as ordered)" 
                                              : manualOrderFlag === 'ordered'
                                              ? "Item has been ordered (click to clear)"
                                              : "Click to mark for manual order"
                                          }
                                        >
                                          {manualOrderFlag === 'ordered' ? (
                                            <CheckCircle size={20} className="fill-current" />
                                          ) : manualOrderFlag === 'needs-ordering' ? (
                                            <AlertTriangle size={20} className="fill-current" />
                                          ) : (
                                            <ShoppingCart size={20} />
                                          )}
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
            
            {/* Pagination Controls - Desktop */}
            {filteredPartialOrders.length > 0 && (
              <div className="mt-6 flex items-center justify-between px-4 border-t pt-4">
                <div className="flex items-center space-x-4">
                  <Select value={pageSize.toString()} onValueChange={(value) => {
                    setPageSize(Number(value) as PageSize);
                    setCurrentPage(1);
                  }}>
                    <SelectTrigger className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="20">20 per page</SelectItem>
                      <SelectItem value="40">40 per page</SelectItem>
                      <SelectItem value="60">60 per page</SelectItem>
                      <SelectItem value="100">100 per page</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-sm text-gray-500">
                    Showing {((currentPage - 1) * pageSize) + 1} - {Math.min(currentPage * pageSize, filteredPartialOrders.length)} of {filteredPartialOrders.length} results
                  </span>
                </div>
                
                {totalPages > 1 && (
                  <div className="flex items-center space-x-2">
                    <Button
                      onClick={() => setCurrentPage(1)}
                      disabled={currentPage === 1}
                      variant="outline"
                      size="sm"
                      aria-label="First page"
                      title="First page"
                    >
                      <ChevronsLeft size={16} />
                    </Button>
                    <Button
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      disabled={currentPage === 1}
                      variant="outline"
                      size="sm"
                    >
                      <ChevronLeft size={16} className="mr-2" />
                      Previous
                    </Button>
                    
                    <span className="text-sm text-gray-600 px-4">
                      Page {currentPage} of {totalPages}
                    </span>
                    
                    <Button
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      disabled={currentPage === totalPages}
                      variant="outline"
                      size="sm"
                    >
                      Next
                      <ChevronRight size={16} className="ml-2" />
                    </Button>
                    <Button
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={currentPage === totalPages}
                      variant="outline"
                      size="sm"
                      aria-label="Last page"
                      title="Last page"
                    >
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
            <DialogDescription>
              Order #{selectedOrder?.orderId} - {selectedOrder?.completedBy}
            </DialogDescription>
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
              <span className="text-sm text-gray-500">
                {editNoteText.length}/500 characters
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditNoteText(selectedOrder?.notes || "");
                    setNoteModalOpen(false);
                  }}
                  disabled={updateNoteMutation.isPending}
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    if (selectedOrder) {
                      updateNoteMutation.mutate({
                        orderId: selectedOrder.orderId,
                        notes: editNoteText
                      });
                      setNoteModalOpen(false);
                    }
                  }}
                  disabled={updateNoteMutation.isPending}
                >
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
            <DialogDescription>
              SKU: {selectedItem?.sku}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <Textarea
              value={editItemNoteText}
              onChange={(e) => setEditItemNoteText(e.target.value)}
              placeholder="Enter item notes..."
              className="min-h-[120px]"
              maxLength={500}
            />
            <div className="flex justify-between items-center mt-2">
              <span className="text-sm text-gray-500">
                {editItemNoteText.length}/500 characters
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditItemNoteText("");
                    setItemNoteModalOpen(false);
                  }}
                  disabled={updateItemNoteMutation.isPending}
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    if (selectedItem) {
                      updateItemNoteMutation.mutate({
                        logId: selectedItem.logId,
                        sku: selectedItem.sku,
                        notes: editItemNoteText
                      });
                    }
                  }}
                  disabled={updateItemNoteMutation.isPending}
                >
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
            <DialogDescription>
              Order #{selectedOrder?.orderId}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <Label htmlFor="communication-status">Communication Status</Label>
            <Select
              value={selectedCommunicationStatus}
              onValueChange={setSelectedCommunicationStatus}
            >
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="Select communication status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Not Contacted">Not Contacted</SelectItem>
                <SelectItem value="Customer Contacted">Customer Contacted</SelectItem>
                <SelectItem value="Awaiting Response">Awaiting Response</SelectItem>
                <SelectItem value="Manual Verification Required">Manual Verification Required</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex gap-2 mt-4">
              <Button
                variant="outline"
                onClick={() => {
                  setCommunicationModalOpen(false);
                  setSelectedOrder(null);
                }}
                disabled={updateCommunicationStatusMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                onClick={handleUpdateCommunicationStatus}
                disabled={updateCommunicationStatusMutation.isPending}
              >
                {updateCommunicationStatusMutation.isPending ? "Updating..." : "Update Status"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Floating Bulk Action Bar */}
      {selectedOrderIds.size > 0 && (
        <div className="fixed bottom-4 left-1/2 transform -translate-x-1/2 bg-gray-900 text-white px-6 py-3 rounded-lg shadow-xl z-50 flex items-center gap-4">
          <span className="font-medium">
            {selectedOrderIds.size} order{selectedOrderIds.size !== 1 ? 's' : ''} selected
          </span>
          <div className="h-6 w-px bg-gray-600" />
          <Button
            size="sm"
            variant="secondary"
            onClick={handleBulkMarkComplete}
            disabled={bulkActionInProgress}
            className="bg-green-600 hover:bg-green-700 text-white"
          >
            {bulkActionInProgress ? (
              <Loader2 size={14} className="animate-spin mr-2" />
            ) : (
              <Check size={14} className="mr-2" />
            )}
            Mark Complete
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={handleBulkMarkRefunded}
            disabled={bulkActionInProgress}
            className="bg-orange-600 hover:bg-orange-700 text-white"
          >
            {bulkActionInProgress ? (
              <Loader2 size={14} className="animate-spin mr-2" />
            ) : (
              <DollarSign size={14} className="mr-2" />
            )}
            Mark Refunded
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setSelectedOrderIds(new Set())}
            className="text-gray-300 hover:text-white hover:bg-gray-800"
          >
            <X size={14} className="mr-1" />
            Clear
          </Button>
        </div>
      )}

    </div>
  );
}