import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useState, useMemo, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { format, subDays, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfYesterday, endOfYesterday } from "date-fns";
import MobileHeader from "@/components/mobile-header";
import { useIsMobile } from "@/hooks/use-mobile";
import { Eye, Package, Search, Download, ChevronDown } from "lucide-react";
import { exportSkuSummaryToCSV, getSupplierFromBinPickingNumber } from "@/utils/supplier-mapping";
import { apiRequest } from "@/lib/queryClient";

type DateRange = 'today' | 'yesterday' | 'thisWeek' | 'lastWeek' | 'last7Days' | 'last14Days' | 'last30Days' | 'lastMonth' | 'thisMonth' | 'last60Days' | 'last90Days' | 'allTime';
type SortField = 'sku' | 'productName' | 'quantity' | 'orderCount';
type SortDirection = 'asc' | 'desc';
type ManualOrderFilter = 'all' | 'needs-ordering' | 'ordered' | 'dropship' | 'no-flag';

interface SkuSummaryItem {
  sku: string;
  productName: string;
  quantity: number;
  orderIds: string[];
  binPickingNumber?: string;
  manualOrderFlag?: 'needs-ordering' | 'ordered' | 'dropship' | 'mixed' | null;
  hasManualOrderFlag?: boolean;
  flagCounts?: {
    'needs-ordering': number;
    'ordered': number;
    'dropship': number;
    'none': number;
  };
  processedOrderFlags?: Map<string, string | null>;
  bcStatuses?: string[];
}

interface SkuSummaryResult {
  items: SkuSummaryItem[];
  orderCount: number;
}

// Simple CSV export function for all table data
const exportToCSV = (items: SkuSummaryItem[], binPickingNumbers: Record<string, string>, meta?: { dateRange: string; logStatuses: string[] }) => {
  if (!items || items.length === 0) {
    alert('No data to export');
    return;
  }

  const metaRows = meta ? [
    `"# Partial SKU Summary"`,
    `"Date Range","${meta.dateRange}"`,
    `"Fulfilment Status","${meta.logStatuses.map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(', ')}"`,
    `"Total SKUs","${items.length}"`,
    `"Total Units","${items.reduce((sum, i) => sum + i.quantity, 0)}"`,
    ``,
  ] : [];

  // Define CSV headers matching the table columns
  const headers = [
    'SKU',
    'Product Name', 
    'Bin Picking Number',
    'Supplier',
    'Quantity',
    'Order Count',
    'Order IDs',
    'Manual Order Status'
  ];

  // Convert items to CSV rows
  const csvRows = items.map(item => {
    const binPickingNumber = binPickingNumbers[item.sku] || '';
    const supplier = getSupplierFromBinPickingNumber(binPickingNumber);
    const orderIds = item.orderIds.join(', ');
    const manualStatus = item.manualOrderFlag || 'No Flag';

    return [
      `"${item.sku}"`,
      `"${item.productName}"`,
      `"${binPickingNumber}"`,
      `"${supplier}"`,
      item.quantity,
      item.orderIds.length,
      `"${orderIds}"`,
      `"${manualStatus}"`
    ].join(',');
  });

  // Combine meta, headers and rows
  const csvContent = [...metaRows, headers.join(','), ...csvRows].join('\n');

  // Create and download the CSV file
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  if (link.download !== undefined) {
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    const dateStr = `${day}-${month}-${year}`;
    link.setAttribute('download', `partial-sku-summary-${dateStr}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
};

export default function PartialSkuSummary() {
  const [, setLocation] = useLocation();
  const isMobile = useIsMobile();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [dateRange, setDateRange] = useState<DateRange>('last30Days');
  const [sortField, setSortField] = useState<SortField>('quantity');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [showOrdersModal, setShowOrdersModal] = useState(false);
  const [selectedSku, setSelectedSku] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [binPickingNumbers, setBinPickingNumbers] = useState<Record<string, string>>({});
  const [manualOrderFilter, setManualOrderFilter] = useState<ManualOrderFilter>('all');
  const [selectedSkus, setSelectedSkus] = useState<Set<string>>(new Set());
  const [isAllSelected, setIsAllSelected] = useState(false);
  const [supplierFilter, setSupplierFilter] = useState<string>('all');
  const [binPickingFilter, setBinPickingFilter] = useState<string>('');
  const [bcStatusFilter, setBcStatusFilter] = useState<string>('all');
  const [logStatusFilter, setLogStatusFilter] = useState<Set<string>>(new Set(['partial', 'incomplete', 'new']));

  // Bulk manual order flag update mutation
  const bulkUpdateMutation = useMutation({
    mutationFn: async ({ updates }: { updates: { sku: string; flag: 'needs-ordering' | 'ordered' | 'dropship' | null }[] }) => {
      return await apiRequest('PATCH', '/api/fulfillment-logs/bulk-manual-order-flags', {
        updates
      });
    },
    onSuccess: async (_, variables) => {
      setSelectedSkus(new Set());
      setIsAllSelected(false);
      await queryClient.invalidateQueries({ queryKey: ["/api/partial-orders/sku-summary"] });
      await queryClient.invalidateQueries({ queryKey: ["/api/partial-orders/sku-orders"] });
      toast({
        title: "Bulk Update Complete", 
        description: `Successfully updated ${variables.updates.length} SKU(s). Data refreshed automatically.`,
      });
    },
    onError: (error) => {
      console.error('Failed to bulk update manual order flags:', error);
      toast({
        title: "Bulk Update Failed",
        description: "Failed to update order statuses. Please try again.",
        variant: "destructive",
      });
    }
  });

  // Manual order flag update mutation
  const updateManualOrderFlagMutation = useMutation({
    mutationFn: async ({ logId, sku, flag }: { logId: number; sku: string; flag: 'needs-ordering' | 'ordered' | null }) => {
      return await apiRequest('PATCH', `/api/fulfillment-logs/${logId}/item/${sku}/manual-order-flag`, {
        manualOrderFlag: flag
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["/api/partial-orders/sku-summary"] });
      await queryClient.invalidateQueries({ queryKey: ["/api/partial-orders/sku-orders"] });
      toast({
        title: "Status Updated", 
        description: "Manual order flag updated. Data refreshed automatically.",
      });
    },
    onError: (error) => {
      console.error('Failed to update manual order flag:', error);
      toast({
        title: "Update Failed",
        description: "Failed to update order status. Please try again.",
        variant: "destructive",
      });
    }
  });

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

  const { start: dateStart, end: dateEnd } = getDateRangeBounds(dateRange);

  const logStatusesKey = Array.from(logStatusFilter).sort().join(',');

  // Server-side SKU summary — includes date range and log statuses in query key so filter changes trigger re-fetch
  const { data: serverSkuRows = [], isLoading } = useQuery<SkuSummaryItem[]>({
    queryKey: ["/api/partial-orders/sku-summary", dateStart.toISOString(), dateEnd.toISOString(), logStatusesKey],
    queryFn: async () => {
      const params = new URLSearchParams({
        dateStart: dateStart.toISOString(),
        dateEnd: dateEnd.toISOString(),
        logStatuses: logStatusesKey || 'partial,incomplete,new',
      });
      const response = await fetch(`/api/partial-orders/sku-summary?${params}`, { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to fetch SKU summary');
      return response.json();
    },
    staleTime: 30_000,
  });

  // Fetch orders containing the selected SKU (for the orders modal)
  const { data: skuOrders = [], isLoading: skuOrdersLoading } = useQuery({
    queryKey: ["/api/partial-orders/sku-orders", selectedSku, dateStart.toISOString(), dateEnd.toISOString()],
    queryFn: async () => {
      if (!selectedSku) return [];
      const params = new URLSearchParams({
        dateStart: dateStart.toISOString(),
        dateEnd: dateEnd.toISOString(),
      });
      const response = await fetch(`/api/partial-orders/sku-orders/${encodeURIComponent(selectedSku)}?${params}`, { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to fetch SKU order details');
      return response.json();
    },
    enabled: !!selectedSku && showOrdersModal,
  });

  // Apply client-side filters and sorting to server-provided data
  const skuSummary: SkuSummaryResult = useMemo(() => {
    let items = [...serverSkuRows];

    // Search filter
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      items = items.filter(item =>
        (item.sku && item.sku.toLowerCase().includes(q)) ||
        (item.productName && item.productName.toLowerCase().includes(q))
      );
    }

    // Manual order flag filter
    if (manualOrderFilter !== 'all') {
      items = items.filter(item => {
        switch (manualOrderFilter) {
          case 'needs-ordering': return item.manualOrderFlag === 'needs-ordering' || item.manualOrderFlag === 'mixed';
          case 'ordered': return item.manualOrderFlag === 'ordered' || item.manualOrderFlag === 'mixed';
          case 'dropship': return item.manualOrderFlag === 'dropship' || item.manualOrderFlag === 'mixed';
          case 'no-flag': return !item.hasManualOrderFlag;
          default: return true;
        }
      });
    }

    // Sort
    items = items.sort((a, b) => {
      let aValue: any, bValue: any;
      switch (sortField) {
        case 'sku': aValue = a.sku; bValue = b.sku; break;
        case 'productName': aValue = a.productName; bValue = b.productName; break;
        case 'quantity': aValue = a.quantity; bValue = b.quantity; break;
        case 'orderCount': aValue = a.orderIds.length; bValue = b.orderIds.length; break;
        default: aValue = a.quantity; bValue = b.quantity;
      }
      if (sortDirection === 'asc') return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
      return aValue < bValue ? 1 : aValue > bValue ? -1 : 0;
    });

    const orderCount = new Set(items.flatMap(item => item.orderIds)).size;
    return { items, orderCount };
  }, [serverSkuRows, searchTerm, manualOrderFilter, sortField, sortDirection]);

  // Build bin picking number lookup from server data (bin_picking_number is included in the server response)
  useEffect(() => {
    if (serverSkuRows.length === 0) return;
    const binNums: Record<string, string> = {};
    serverSkuRows.forEach((item: any) => {
      if (item.binPickingNumber && typeof item.binPickingNumber === 'string') {
        binNums[item.sku] = item.binPickingNumber;
      }
    });
    setBinPickingNumbers(binNums);
  }, [serverSkuRows]);

  // Apply secondary filters (supplier, bin picking, BC status) — kept client-side to keep option lists stable
  const filteredItems = useMemo(() => {
    let items = skuSummary?.items || [];

    if (bcStatusFilter !== 'all') {
      items = items.filter(item =>
        item.bcStatuses && item.bcStatuses.includes(bcStatusFilter)
      );
    }

    if (binPickingFilter.trim()) {
      const filterLower = binPickingFilter.toLowerCase().trim();
      items = items.filter(item => {
        const binNum = binPickingNumbers[item.sku] || '';
        return binNum.toLowerCase().includes(filterLower);
      });
    }

    if (supplierFilter !== 'all') {
      items = items.filter(item => {
        const binNum = binPickingNumbers[item.sku] || '';
        const supplier = getSupplierFromBinPickingNumber(binNum);
        return supplier === supplierFilter;
      });
    }

    return items;
  }, [skuSummary?.items, binPickingNumbers, binPickingFilter, supplierFilter, bcStatusFilter]);

  const availableSuppliers = useMemo(() => {
    const supplierSet = new Set<string>();
    (skuSummary?.items || []).forEach(item => {
      const binNum = binPickingNumbers[item.sku] || '';
      const supplier = getSupplierFromBinPickingNumber(binNum);
      if (supplier) supplierSet.add(supplier);
    });
    return Array.from(supplierSet).sort();
  }, [skuSummary?.items, binPickingNumbers]);

  const availableBcStatuses = useMemo(() => {
    const statusSet = new Set<string>();
    (skuSummary?.items || []).forEach(item => {
      (item.bcStatuses || []).forEach(s => { if (s) statusSet.add(s); });
    });
    return Array.from(statusSet).sort();
  }, [skuSummary?.items]);

  const statCards = useMemo(() => {
    const items = filteredItems;
    return {
      totalSkus: items.length,
      totalUnits: items.reduce((sum, item) => sum + item.quantity, 0),
      needsOrdering: items.filter(item => item.manualOrderFlag === 'needs-ordering').length,
      ordered: items.filter(item => item.manualOrderFlag === 'ordered').length,
      dropship: items.filter(item => item.manualOrderFlag === 'dropship').length,
      noFlag: items.filter(item => !item.hasManualOrderFlag).length,
      filteredOrderCount: new Set(items.flatMap(item => item.orderIds)).size,
    };
  }, [filteredItems]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const handleViewOrders = (sku: string) => {
    setSelectedSku(sku);
    setShowOrdersModal(true);
  };

  const getSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <i className="fas fa-sort text-gray-400 ml-1"></i>;
    }
    return sortDirection === 'asc' 
      ? <i className="fas fa-sort-up text-blue-600 ml-1"></i>
      : <i className="fas fa-sort-down text-blue-600 ml-1"></i>;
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

  // Selection handlers
  const handleSelectAll = () => {
    if (isAllSelected) {
      setSelectedSkus(new Set());
      setIsAllSelected(false);
    } else {
      const allSkus = new Set(filteredItems.map(item => item.sku));
      setSelectedSkus(allSkus);
      setIsAllSelected(true);
    }
  };

  const handleSelectSku = (sku: string) => {
    const newSelection = new Set(selectedSkus);
    if (newSelection.has(sku)) {
      newSelection.delete(sku);
    } else {
      newSelection.add(sku);
    }
    setSelectedSkus(newSelection);
    setIsAllSelected(newSelection.size === filteredItems.length && newSelection.size > 0);
  };

  const handleBulkAction = (flag: 'needs-ordering' | 'ordered' | null) => {
    if (selectedSkus.size === 0) {
      toast({
        title: "No SKUs Selected",
        description: "Please select at least one SKU to update.",
        variant: "destructive",
      });
      return;
    }

    const updates = Array.from(selectedSkus).map(sku => ({ sku, flag }));
    bulkUpdateMutation.mutate({ updates });
  };

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const printContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Partial SKU Summary - ${getDateRangeLabel(dateRange)}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 10px; font-size: 12px; }
            h1 { color: #2563eb; margin: 0 0 8px 0; font-size: 18px; }
            .summary { margin-bottom: 12px; color: #666; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
            .summary-left, .summary-right { margin: 0; }
            .summary p { margin: 2px 0; font-size: 11px; }
            table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 11px; }
            th, td { border: 1px solid #ddd; padding: 4px; text-align: left; }
            th { background-color: #f8fafc; font-weight: bold; font-size: 10px; }
            tr:nth-child(even) { background-color: #f9f9f9; }
            .qty { text-align: center; font-weight: bold; }

            @media print { body { margin: 0; } }
          </style>
        </head>
        <body>
          <h1>Partial SKU Summary</h1>
          <div class="summary">
            <div class="summary-left">
              <p><strong>Date Range:</strong> ${getDateRangeLabel(dateRange)}</p>
              <p><strong>Fulfilment Status:</strong> ${Array.from(logStatusFilter).map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(', ')}</p>
              <p><strong>Total Items:</strong> ${filteredItems.length} unique SKUs</p>
            </div>
            <div class="summary-right">
              <p><strong>Total Quantity:</strong> ${filteredItems.reduce((sum, item) => sum + item.quantity, 0)} items</p>
              <p><strong>Generated:</strong> ${format(new Date(), "MMM dd, yyyy 'at' h:mm a")}</p>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Product Name</th>
                <th>BIN Picking Number</th>
                <th>Qty Needed</th>
              </tr>
            </thead>
            <tbody>
              ${filteredItems.map(item => `
                <tr>
                  <td>${item.sku}</td>
                  <td>${item.productName}</td>
                  <td>${binPickingNumbers[item.sku] || '-'}</td>
                  <td class="qty">${item.quantity}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </body>
      </html>
    `;

    printWindow.document.write(printContent);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  if (isMobile) {
    return (
      <div>
        <MobileHeader title="Partial SKU Summary" showBackButton />
        
        <div className="p-4">
          {/* Stat Cards Mobile - 2x3 grid */}
          <div className="grid grid-cols-2 gap-2 mb-4">
            <Card className="bg-white border border-gray-200">
              <CardContent className="p-3 text-center">
                <div className="text-xl font-bold text-gray-800">{statCards.totalSkus}</div>
                <div className="text-xs text-gray-500 uppercase tracking-wide">Total SKUs</div>
              </CardContent>
            </Card>
            <Card className="bg-white border border-gray-200">
              <CardContent className="p-3 text-center">
                <div className="text-xl font-bold text-blue-700">{statCards.totalUnits}</div>
                <div className="text-xs text-blue-500 uppercase tracking-wide">Total Units</div>
              </CardContent>
            </Card>
            <Card className="bg-amber-50 border border-amber-200">
              <CardContent className="p-3 text-center">
                <div className="text-xl font-bold text-amber-700">{statCards.needsOrdering}</div>
                <div className="text-xs text-amber-600 uppercase tracking-wide">Needs Ordering</div>
              </CardContent>
            </Card>
            <Card className="bg-green-50 border border-green-200">
              <CardContent className="p-3 text-center">
                <div className="text-xl font-bold text-green-700">{statCards.ordered}</div>
                <div className="text-xs text-green-600 uppercase tracking-wide">Ordered</div>
              </CardContent>
            </Card>
            <Card className="bg-blue-50 border border-blue-200">
              <CardContent className="p-3 text-center">
                <div className="text-xl font-bold text-blue-600">{statCards.dropship}</div>
                <div className="text-xs text-blue-500 uppercase tracking-wide">Dropship</div>
              </CardContent>
            </Card>
            <Card className="bg-gray-50 border border-gray-200">
              <CardContent className="p-3 text-center">
                <div className="text-xl font-bold text-gray-500">{statCards.noFlag}</div>
                <div className="text-xs text-gray-400 uppercase tracking-wide">No Flag</div>
              </CardContent>
            </Card>
          </div>

          {/* Controls */}
          <div className="mb-4 space-y-3">
            <Select value={dateRange} onValueChange={(value: DateRange) => setDateRange(value)}>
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
              </SelectContent>
            </Select>
            
            <Select value={manualOrderFilter} onValueChange={(value: ManualOrderFilter) => setManualOrderFilter(value)}>
              <SelectTrigger>
                <SelectValue placeholder="Manual Order Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Items</SelectItem>
                <SelectItem value="needs-ordering">Needs Ordering</SelectItem>
                <SelectItem value="ordered">Already Ordered</SelectItem>
                <SelectItem value="dropship">Dropship</SelectItem>
                <SelectItem value="no-flag">No Flag</SelectItem>
              </SelectContent>
            </Select>

            <Select value={bcStatusFilter} onValueChange={setBcStatusFilter}>
              <SelectTrigger>
                <SelectValue placeholder="BC Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All BC Statuses</SelectItem>
                {availableBcStatuses.map(status => (
                  <SelectItem key={status} value={status}>{status}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Log Status filter — server-side, triggers re-fetch */}
            <div className="space-y-1">
              <div className="text-xs text-gray-500 font-medium uppercase tracking-wide">Fulfilment Status</div>
              <div className="flex gap-2">
                {(['partial', 'incomplete', 'new'] as const).map(status => {
                  const checked = logStatusFilter.has(status);
                  const label = status.charAt(0).toUpperCase() + status.slice(1);
                  const colourClass = status === 'partial'
                    ? checked ? 'bg-orange-100 border-orange-400 text-orange-700' : 'border-gray-300 text-gray-400'
                    : status === 'incomplete'
                    ? checked ? 'bg-red-100 border-red-400 text-red-700' : 'border-gray-300 text-gray-400'
                    : checked ? 'bg-blue-100 border-blue-400 text-blue-700' : 'border-gray-300 text-gray-400';
                  return (
                    <button
                      key={status}
                      onClick={() => {
                        const next = new Set(logStatusFilter);
                        if (next.has(status)) {
                          if (next.size > 1) next.delete(status);
                        } else {
                          next.add(status);
                        }
                        setLogStatusFilter(next);
                      }}
                      className={`flex-1 text-xs font-medium py-1.5 px-2 rounded border transition-colors ${colourClass}`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <Select value={supplierFilter} onValueChange={setSupplierFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Supplier" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Suppliers</SelectItem>
                {availableSuppliers.map(supplier => (
                  <SelectItem key={supplier} value={supplier}>{supplier}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Input
              placeholder="Filter by bin picking number..."
              value={binPickingFilter}
              onChange={(e) => setBinPickingFilter(e.target.value)}
            />
            
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={16} />
              <Input
                type="text"
                placeholder="Search by SKU or product name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            
            <div className="flex space-x-2">
              <Button 
                onClick={() => {
                  if (filteredItems.length > 0) {
                    const itemsWithBin = filteredItems.map(item => ({
                      ...item,
                      binPickingNumber: binPickingNumbers[item.sku] || ''
                    }));
                    exportSkuSummaryToCSV(itemsWithBin);
                  }
                }} 
                variant="outline" 
                className="flex-1"
                disabled={filteredItems.length === 0}
              >
                <Download size={16} className="mr-2" />Export
              </Button>
              <Button onClick={handlePrint} variant="outline" className="flex-1">
                <i className="fas fa-print mr-2"></i>Print
              </Button>
              <Button onClick={() => setLocation("/partial-orders")} variant="outline" className="flex-1">
                <i className="fas fa-arrow-left mr-2"></i>Back
              </Button>
            </div>
            
            <div className="text-sm text-gray-500 text-center">
              <span className="font-semibold text-gray-700">{filteredItems.length}</span> SKUs &middot; <span className="font-semibold text-gray-700">{statCards.totalUnits}</span> units &middot; {getDateRangeLabel(dateRange)}
            </div>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center min-h-64">
              <div className="text-center">
                <i className="fas fa-spinner fa-spin text-4xl text-primary mb-4"></i>
                <p className="text-lg">Loading SKU summary...</p>
              </div>
            </div>
          ) : filteredItems.length === 0 ? (
            <Card className="bg-surface">
              <CardContent className="p-8 text-center">
                <i className="fas fa-clipboard-list text-6xl text-gray-200 mb-4"></i>
                <h3 className="text-xl font-semibold text-gray-500 mb-2">No Items Found</h3>
                <p className="text-gray-400 mb-4">
                  {(skuSummary?.items?.length || 0) > 0
                    ? 'No items match the current filters.'
                    : 'No outstanding items found for the selected date range.'}
                </p>
                <Button onClick={() => {
                  setSearchTerm('');
                  setSupplierFilter('all');
                  setBinPickingFilter('');
                  setBcStatusFilter('all');
                  setManualOrderFilter('all');
                  setLogStatusFilter(new Set(['partial', 'incomplete', 'new']));
                }} variant="outline" size="sm">
                  <i className="fas fa-times mr-2"></i>Clear Filters
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((item) => (
                <Card key={item.sku} className="bg-white border border-gray-200 rounded-lg shadow-sm">
                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-mono font-semibold text-gray-900">{item.sku}</div>
                      <div className="text-lg font-bold text-primary">{item.quantity}</div>
                    </div>
                    <div className="text-sm text-gray-600">{item.productName}</div>
                    {binPickingNumbers[item.sku] && (
                      <div>
                        <div className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-1 rounded">
                          <i className="fas fa-map-marker-alt mr-1"></i>
                          {binPickingNumbers[item.sku]}
                        </div>
                        {getSupplierFromBinPickingNumber(binPickingNumbers[item.sku]) && (
                          <div className="text-xs text-gray-400 mt-1 ml-1">
                            {getSupplierFromBinPickingNumber(binPickingNumbers[item.sku])}
                          </div>
                        )}
                      </div>
                    )}
                    {item.manualOrderFlag && (
                      <div>
                        {item.manualOrderFlag === 'needs-ordering' ? (
                          <Badge className="bg-amber-100 text-amber-800 border border-amber-300">
                            <i className="fas fa-exclamation-triangle mr-1 text-xs"></i>
                            Needs Ordering
                          </Badge>
                        ) : item.manualOrderFlag === 'ordered' ? (
                          <Badge className="bg-green-100 text-green-800 border border-green-300">
                            <i className="fas fa-check-circle mr-1 text-xs"></i>
                            Ordered
                          </Badge>
                        ) : item.manualOrderFlag === 'dropship' ? (
                          <Badge className="bg-blue-100 text-blue-800 border border-blue-300">
                            <i className="fas fa-shipping-fast mr-1 text-xs"></i>
                            Dropship
                          </Badge>
                        ) : item.manualOrderFlag === 'mixed' ? (
                          <Badge className="bg-purple-100 text-purple-800 border border-purple-300">
                            <i className="fas fa-layer-group mr-1 text-xs"></i>
                            Mixed
                          </Badge>
                        ) : null}
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-1">
                      <div className="text-xs text-gray-400">
                        {item.orderIds.length} order{item.orderIds.length > 1 ? 's' : ''}
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleViewOrders(item.sku)}
                        className="text-xs h-7 px-2 ml-2"
                      >
                        <Eye size={12} className="mr-1" />
                        View
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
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
          <h1 className="text-3xl font-bold text-secondary">Partial SKU Summary</h1>
          <p className="text-gray-600 mt-2">Outstanding items across all partial orders</p>
        </div>
        <div className="flex space-x-3">
          <Button 
            onClick={() => {
              if (filteredItems.length > 0) {
                exportToCSV(filteredItems, binPickingNumbers, {
                  dateRange: getDateRangeLabel(dateRange),
                  logStatuses: Array.from(logStatusFilter),
                });
              }
            }} 
            variant="outline"
            disabled={filteredItems.length === 0}
          >
            <Download size={16} className="mr-2" />Export CSV
          </Button>
          <Button 
            onClick={() => {
              if (filteredItems.length > 0) {
                const itemsWithBin = filteredItems.map(item => ({
                  ...item,
                  binPickingNumber: binPickingNumbers[item.sku] || ''
                }));
                exportSkuSummaryToCSV(itemsWithBin);
              }
            }} 
            variant="outline"
            disabled={filteredItems.length === 0}
          >
            <Download size={16} className="mr-2" />Export Excel
          </Button>
          <Button onClick={handlePrint} variant="outline">
            <i className="fas fa-print mr-2"></i>Print Summary
          </Button>
          <Button onClick={() => setLocation("/partial-orders")} variant="outline">
            <i className="fas fa-arrow-left mr-2"></i>Back to Partial Orders
          </Button>
        </div>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        <Card className="bg-white border border-gray-200">
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-gray-800">{statCards.totalSkus}</div>
            <div className="text-xs font-medium text-gray-500 mt-1 uppercase tracking-wide">Total SKUs</div>
          </CardContent>
        </Card>
        <Card className="bg-white border border-gray-200">
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-blue-700">{statCards.totalUnits}</div>
            <div className="text-xs font-medium text-blue-500 mt-1 uppercase tracking-wide">Total Units</div>
          </CardContent>
        </Card>
        <Card className="bg-amber-50 border border-amber-200">
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-amber-700">{statCards.needsOrdering}</div>
            <div className="text-xs font-medium text-amber-600 mt-1 uppercase tracking-wide">Needs Ordering</div>
          </CardContent>
        </Card>
        <Card className="bg-green-50 border border-green-200">
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-green-700">{statCards.ordered}</div>
            <div className="text-xs font-medium text-green-600 mt-1 uppercase tracking-wide">Ordered</div>
          </CardContent>
        </Card>
        <Card className="bg-blue-50 border border-blue-200">
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-blue-600">{statCards.dropship}</div>
            <div className="text-xs font-medium text-blue-500 mt-1 uppercase tracking-wide">Dropship</div>
          </CardContent>
        </Card>
        <Card className="bg-gray-50 border border-gray-200">
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-gray-500">{statCards.noFlag}</div>
            <div className="text-xs font-medium text-gray-400 mt-1 uppercase tracking-wide">No Flag</div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Bar */}
      <Card className="bg-surface mb-6 sticky top-0 z-10 shadow-sm">
        <CardContent className="p-4">
          {/* Row 1: Search + Date Range + Manual Order Status + BC Status */}
          <div className="flex flex-wrap gap-3 items-end mb-3">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs font-medium text-gray-500 mb-1">Search</label>
              <div className="relative">
                <Input
                  placeholder="SKU or product name..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 h-9 text-sm"
                />
                <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 text-xs"></i>
              </div>
            </div>

            <div className="min-w-[150px]">
              <label className="block text-xs font-medium text-gray-500 mb-1">Date Range</label>
              <Select value={dateRange} onValueChange={(value: DateRange) => setDateRange(value)}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Date range" />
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

            <div className="min-w-[150px]">
              <label className="block text-xs font-medium text-gray-500 mb-1">Manual Order Status</label>
              <Select value={manualOrderFilter} onValueChange={(value: ManualOrderFilter) => setManualOrderFilter(value)}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="All Items" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Items</SelectItem>
                  <SelectItem value="needs-ordering">Needs Ordering</SelectItem>
                  <SelectItem value="ordered">Already Ordered</SelectItem>
                  <SelectItem value="dropship">Dropship</SelectItem>
                  <SelectItem value="no-flag">No Flag</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-[150px]">
              <label className="block text-xs font-medium text-gray-500 mb-1">BC Status</label>
              <Select value={bcStatusFilter} onValueChange={setBcStatusFilter}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  {availableBcStatuses.map(status => (
                    <SelectItem key={status} value={status}>{status}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Log Status toggles — server-side filter, triggers re-fetch */}
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Fulfilment Status</label>
              <div className="flex gap-1.5 h-9 items-center">
                {(['partial', 'incomplete', 'new'] as const).map(status => {
                  const checked = logStatusFilter.has(status);
                  const label = status.charAt(0).toUpperCase() + status.slice(1);
                  const colourClass = status === 'partial'
                    ? checked ? 'bg-orange-100 border-orange-400 text-orange-700 hover:bg-orange-200' : 'border-gray-300 text-gray-400 hover:border-gray-400'
                    : status === 'incomplete'
                    ? checked ? 'bg-red-100 border-red-400 text-red-700 hover:bg-red-200' : 'border-gray-300 text-gray-400 hover:border-gray-400'
                    : checked ? 'bg-blue-100 border-blue-400 text-blue-700 hover:bg-blue-200' : 'border-gray-300 text-gray-400 hover:border-gray-400';
                  return (
                    <button
                      key={status}
                      onClick={() => {
                        const next = new Set(logStatusFilter);
                        if (next.has(status)) {
                          if (next.size > 1) next.delete(status);
                        } else {
                          next.add(status);
                        }
                        setLogStatusFilter(next);
                      }}
                      className={`text-xs font-medium py-1 px-2.5 rounded border transition-colors whitespace-nowrap ${colourClass}`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 2: Supplier + Bin Picking + Sort + Clear */}
          <div className="flex flex-wrap gap-3 items-end">
            <div className="min-w-[180px]">
              <label className="block text-xs font-medium text-gray-500 mb-1">Supplier</label>
              <Select value={supplierFilter} onValueChange={setSupplierFilter}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="All Suppliers" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Suppliers</SelectItem>
                  {availableSuppliers.map(supplier => (
                    <SelectItem key={supplier} value={supplier}>{supplier}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex-1 min-w-[180px]">
              <label className="block text-xs font-medium text-gray-500 mb-1">Bin Picking Number</label>
              <Input
                placeholder="Filter by bin picking..."
                value={binPickingFilter}
                onChange={(e) => setBinPickingFilter(e.target.value)}
                className="h-9 text-sm"
              />
            </div>

            <div className="min-w-[130px]">
              <label className="block text-xs font-medium text-gray-500 mb-1">Sort By</label>
              <Select value={sortField} onValueChange={(value: any) => setSortField(value)}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Sort by..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sku">SKU</SelectItem>
                  <SelectItem value="productName">Product Name</SelectItem>
                  <SelectItem value="quantity">Quantity</SelectItem>
                  <SelectItem value="orderCount">Order Count</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button
              onClick={() => setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')}
              variant="outline"
              size="sm"
              className="h-9 whitespace-nowrap"
            >
              <i className={`fas fa-sort-${sortDirection === 'asc' ? 'up' : 'down'} mr-2`}></i>
              {sortDirection === 'asc' ? 'Asc' : 'Desc'}
            </Button>

            <Button
              onClick={() => {
                setSearchTerm("");
                setSupplierFilter('all');
                setBinPickingFilter('');
                setBcStatusFilter('all');
                setManualOrderFilter('all');
                setLogStatusFilter(new Set(['partial', 'incomplete', 'new']));
              }}
              variant="outline"
              size="sm"
              className="h-9 whitespace-nowrap"
            >
              <i className="fas fa-times mr-2"></i>Clear All
            </Button>
          </div>

          {/* Result count row */}
          <div className="mt-3 flex items-center justify-between text-sm text-gray-500 border-t pt-3">
            <span>
              <span className="font-semibold text-gray-700">{filteredItems.length}</span> SKU{filteredItems.length !== 1 ? 's' : ''} &middot; <span className="font-semibold text-gray-700">{statCards.totalUnits}</span> units &middot; from <span className="font-semibold text-gray-700">{statCards.filteredOrderCount}</span> orders &middot; <span className="font-medium">{getDateRangeLabel(dateRange)}</span>
              {logStatusFilter.size < 3 && (
                <span className="ml-1 text-xs text-gray-400">
                  &middot; {Array.from(logStatusFilter).map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(', ')} only
                </span>
              )}
            </span>
            <span className="text-xs text-gray-400">
              Sorted by {sortField === 'sku' ? 'SKU' : sortField === 'productName' ? 'Product Name' : sortField === 'quantity' ? 'Quantity' : 'Order Count'} ({sortDirection === 'asc' ? 'asc' : 'desc'})
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Bulk Actions Toolbar */}
      {selectedSkus.size > 0 && (
        <Card className="bg-blue-50 border-blue-200 mb-4">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <span className="text-sm font-medium text-blue-800">
                  {selectedSkus.size} SKU{selectedSkus.size > 1 ? 's' : ''} selected
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelectedSkus(new Set());
                    setIsAllSelected(false);
                  }}
                  className="text-blue-600 border-blue-300 hover:bg-blue-100"
                >
                  Clear Selection
                </Button>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-sm text-blue-700 mr-2">Bulk Actions:</span>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="default"
                      size="sm"
                      disabled={bulkUpdateMutation.isPending}
                      className="bg-blue-600 hover:bg-blue-700 text-white"
                    >
                      {bulkUpdateMutation.isPending ? (
                        <>
                          <i className="fas fa-spinner fa-spin mr-2"></i>
                          Updating...
                        </>
                      ) : (
                        <>
                          Update Status
                          <ChevronDown className="w-4 h-4 ml-2" />
                        </>
                      )}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => handleBulkAction('needs-ordering')}>
                      <i className="fas fa-exclamation-triangle mr-2 text-orange-600"></i>
                      Needs Ordering
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleBulkAction('ordered')}>
                      <i className="fas fa-check-circle mr-2 text-green-600"></i>
                      Ordered
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleBulkAction('dropship')}>
                      <i className="fas fa-shipping-fast mr-2 text-blue-600"></i>
                      Dropship
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleBulkAction(null)}>
                      <i className="fas fa-times mr-2 text-gray-600"></i>
                      No Flag
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Table */}
      {isLoading ? (
        <div className="flex items-center justify-center min-h-64">
          <div className="text-center">
            <i className="fas fa-spinner fa-spin text-4xl text-primary mb-4"></i>
            <p className="text-lg">Loading SKU summary...</p>
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <Card className="bg-surface">
          <CardContent className="p-16 text-center">
            <i className="fas fa-clipboard-list text-6xl text-gray-200 mb-6"></i>
            <h3 className="text-xl font-semibold text-gray-500 mb-2">No Items Found</h3>
            <p className="text-gray-400 mb-6">
              {(skuSummary?.items?.length || 0) > 0
                ? 'No items match the current filters. Try adjusting or clearing filters.'
                : 'No outstanding items found in partial orders for the selected date range.'}
            </p>
            <div className="flex justify-center gap-3">
              <Button onClick={() => {
                setSearchTerm('');
                setSupplierFilter('all');
                setBinPickingFilter('');
                setBcStatusFilter('all');
                setManualOrderFilter('all');
                setLogStatusFilter(new Set(['partial', 'incomplete', 'new']));
              }} variant="outline">
                <i className="fas fa-times mr-2"></i>Clear Filters
              </Button>
              <Button onClick={() => setLocation("/partial-orders")} variant="outline">
                <i className="fas fa-arrow-left mr-2"></i>Return to Partial Orders
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    <Checkbox
                      checked={isAllSelected}
                      onCheckedChange={handleSelectAll}
                      aria-label="Select all SKUs"
                    />
                  </th>
                  <th 
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                    onClick={() => handleSort('sku')}
                  >
                    SKU {getSortIcon('sku')}
                  </th>
                  <th 
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                    onClick={() => handleSort('productName')}
                  >
                    Product Name {getSortIcon('productName')}
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    BIN / Supplier
                  </th>
                  <th 
                    className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                    onClick={() => handleSort('quantity')}
                  >
                    Qty {getSortIcon('quantity')}
                  </th>
                  <th 
                    className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                    onClick={() => handleSort('orderCount')}
                  >
                    Orders {getSortIcon('orderCount')}
                  </th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredItems.map((item, index) => (
                  <tr key={item.sku} className={`hover:bg-blue-50 transition-colors ${selectedSkus.has(item.sku) ? 'bg-blue-50' : index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                    <td className="px-6 py-3 whitespace-nowrap">
                      <Checkbox
                        checked={selectedSkus.has(item.sku)}
                        onCheckedChange={() => handleSelectSku(item.sku)}
                        aria-label={`Select SKU ${item.sku}`}
                      />
                    </td>
                    <td className="px-6 py-3 whitespace-nowrap">
                      <span className="text-sm font-mono font-medium text-gray-900">{item.sku}</span>
                    </td>
                    <td className="px-6 py-3">
                      <span className="text-sm text-gray-800">{item.productName}</span>
                    </td>
                    <td className="px-6 py-3">
                      <div>
                        <span className="text-xs font-medium text-blue-600">
                          {binPickingNumbers[item.sku] || '-'}
                        </span>
                        {binPickingNumbers[item.sku] && getSupplierFromBinPickingNumber(binPickingNumbers[item.sku]) && (
                          <div className="text-xs text-gray-400 mt-0.5">
                            {getSupplierFromBinPickingNumber(binPickingNumbers[item.sku])}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-3 whitespace-nowrap text-center">
                      <span className="text-base font-bold text-primary">{item.quantity}</span>
                    </td>
                    <td className="px-6 py-3 whitespace-nowrap text-center">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleViewOrders(item.sku)}
                        className="text-xs h-7 px-2"
                      >
                        <Eye size={12} className="mr-1" />
                        {item.orderIds.length}
                      </Button>
                    </td>
                    <td className="px-6 py-3 whitespace-nowrap text-center">
                      {item.manualOrderFlag === 'needs-ordering' ? (
                        <Badge className="bg-amber-100 text-amber-800 border border-amber-300 font-medium">
                          <i className="fas fa-exclamation-triangle mr-1 text-xs"></i>
                          Needs Ordering
                        </Badge>
                      ) : item.manualOrderFlag === 'ordered' ? (
                        <Badge className="bg-green-100 text-green-800 border border-green-300 font-medium">
                          <i className="fas fa-check-circle mr-1 text-xs"></i>
                          Ordered
                        </Badge>
                      ) : item.manualOrderFlag === 'dropship' ? (
                        <Badge className="bg-blue-100 text-blue-800 border border-blue-300 font-medium">
                          <i className="fas fa-shipping-fast mr-1 text-xs"></i>
                          Dropship
                        </Badge>
                      ) : item.manualOrderFlag === 'mixed' ? (
                        <div className="flex flex-col items-center space-y-1">
                          <Badge className="bg-purple-100 text-purple-800 border border-purple-300 font-medium">
                            <i className="fas fa-layer-group mr-1 text-xs"></i>
                            Mixed
                          </Badge>
                          {item.flagCounts && (
                            <div className="text-xs text-gray-400">
                              {[
                                item.flagCounts['needs-ordering'] > 0 && `${item.flagCounts['needs-ordering']} ordering`,
                                item.flagCounts['ordered'] > 0 && `${item.flagCounts['ordered']} ordered`,
                                item.flagCounts['none'] > 0 && `${item.flagCounts['none']} unflagged`,
                              ].filter(Boolean).join(', ')}
                            </div>
                          )}
                        </div>
                      ) : (
                        <Badge variant="outline" className="text-gray-400 border-gray-200 font-normal">
                          No Flag
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              {filteredItems.length > 0 && (
                <tfoot className="bg-gray-50 border-t-2 border-gray-300 sticky bottom-0">
                  <tr>
                    <td colSpan={4} className="px-6 py-3 text-sm font-semibold text-gray-700">
                      Totals ({filteredItems.length} SKUs)
                    </td>
                    <td className="px-6 py-3 text-center">
                      <span className="text-base font-bold text-primary">
                        {filteredItems.reduce((sum, item) => sum + item.quantity, 0)}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-center text-sm text-gray-500">
                      {statCards.filteredOrderCount} orders
                    </td>
                    <td className="px-6 py-3"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </Card>
      )}

      {/* Orders Modal */}
      <Dialog open={showOrdersModal} onOpenChange={setShowOrdersModal}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Orders containing SKU: {selectedSku}</DialogTitle>
            <DialogDescription>
              Partial orders in {getDateRangeLabel(dateRange)} that contain this SKU
            </DialogDescription>
          </DialogHeader>
          
          {skuOrdersLoading ? (
            <div className="flex items-center justify-center min-h-64">
              <div className="text-center">
                <Package className="mx-auto h-12 w-12 text-gray-400 animate-pulse mb-4" />
                <p className="text-lg">Loading orders...</p>
              </div>
            </div>
          ) : skuOrders.length === 0 ? (
            <div className="text-center py-8">
              <Package className="mx-auto h-12 w-12 text-gray-400 mb-4" />
              <p className="text-lg text-gray-600">No orders found containing this SKU</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="text-sm text-gray-600 mb-4">
                Found {skuOrders.length} partial order{skuOrders.length > 1 ? 's' : ''} containing SKU {selectedSku}
              </div>
              
              <Accordion type="multiple" className="w-full">
                {skuOrders.map((order: any) => (
                  <AccordionItem key={order.orderId} value={order.orderId}>
                    <AccordionTrigger className="hover:no-underline">
                      <div className="flex items-center justify-between w-full pr-4">
                        <div className="flex items-center space-x-3">
                          <a 
                            href={`https://store-js3ghti4c3.mybigcommerce.com/manage/orders/${order.orderId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-blue-600 hover:text-blue-800 hover:underline transition-colors"
                          >
                            Order #{order.orderId}
                          </a>
                          <span className="text-sm text-gray-500">{order.customerName}</span>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Badge variant="outline">
                            {order.completedItems}/{order.totalItems} items
                          </Badge>
                          <span className="text-xs text-gray-500">
                            {format(new Date(order.timestamp), "MMM dd, h:mm a")}
                          </span>
                        </div>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="pt-4">
                        <div className="overflow-x-auto">
                          <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                              <tr>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  SKU
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Product Name
                                </th>
                                <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Expected
                                </th>
                                <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Fulfilled
                                </th>
                                <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Remaining
                                </th>
                                <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Status
                                </th>
                                <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Order Status
                                </th>
                              </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                              {order.items.map((item: any) => (
                                <tr key={item.sku} className={item.sku === selectedSku ? 'bg-blue-50' : ''}>
                                  <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                    {item.sku}
                                    {item.sku === selectedSku && (
                                      <Badge variant="default" className="ml-2 text-xs">
                                        Selected
                                      </Badge>
                                    )}
                                  </td>
                                  <td className="px-4 py-2 text-sm text-gray-900">
                                    {item.name}
                                  </td>
                                  <td className="px-4 py-2 whitespace-nowrap text-center text-sm text-gray-900">
                                    {item.expectedQty}
                                  </td>
                                  <td className="px-4 py-2 whitespace-nowrap text-center text-sm text-gray-900">
                                    {item.fulfilledQty}
                                  </td>
                                  <td className="px-4 py-2 whitespace-nowrap text-center text-sm font-medium">
                                    <span className={item.remainingQty > 0 ? 'text-orange-600' : 'text-green-600'}>
                                      {item.remainingQty}
                                    </span>
                                  </td>
                                  <td className="px-4 py-2 whitespace-nowrap text-center">
                                    {item.remainingQty === 0 ? (
                                      <Badge variant="default" className="bg-green-100 text-green-800">
                                        Complete
                                      </Badge>
                                    ) : (
                                      <Badge variant="outline" className="text-orange-600 border-orange-200">
                                        {Math.round(item.progress)}%
                                      </Badge>
                                    )}
                                  </td>
                                  <td className="px-4 py-2 whitespace-nowrap text-center">
                                    {item.remainingQty > 0 ? (
                                      <Select
                                        value={item.manualOrderFlag || 'none'}
                                        onValueChange={(value) => {
                                          const flag = value === 'none' ? null : value as 'needs-ordering' | 'ordered';
                                          console.log(`Updating flag for SKU ${item.sku} in order ${order.orderId} (logId: ${order.logId}) to: ${flag}`);
                                          updateManualOrderFlagMutation.mutate({
                                            logId: order.logId,
                                            sku: item.sku,
                                            flag
                                          });
                                        }}
                                        disabled={updateManualOrderFlagMutation.isPending}
                                      >
                                        <SelectTrigger className="w-32 h-8 text-xs">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="none">
                                            <span className="text-gray-500">No flag</span>
                                          </SelectItem>
                                          <SelectItem value="needs-ordering">
                                            <span className="text-orange-600">Needs Ordering</span>
                                          </SelectItem>
                                          <SelectItem value="ordered">
                                            <span className="text-green-600">Ordered</span>
                                          </SelectItem>
                                          <SelectItem value="dropship">
                                            <span className="text-blue-600">Dropship</span>
                                          </SelectItem>
                                        </SelectContent>
                                      </Select>
                                    ) : (
                                      <span className="text-xs text-gray-400">Complete</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}