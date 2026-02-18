import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Printer, TrendingUp, TrendingDown, Package, DollarSign, Calendar, AlertTriangle, RefreshCw } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface FastMover {
  sku: string;
  name: string;
  quantitySold: number;
  valueSold: number;
  ratePerMonth: number;
  ratePer90Days: number;
  soh: number | null;
  binPickingNumber: string | null;
  percentChange: number | null;
  prevQuantitySold: number;
}

type PresetRange = 'last30days' | 'lastmonth' | 'thismonth' | 'ytd' | 'alltime' | 'custom';

export default function FastMovers() {
  const { toast } = useToast();
  const [fredSohData, setFredSohData] = useState<Record<string, number | null>>({});
  const [fredSohLoaded, setFredSohLoaded] = useState(false);

  const loadFredSohMutation = useMutation({
    mutationFn: async (skus: string[]) => {
      const response = await apiRequest("POST", "/api/admin/fred/stock/by-skus", { skus });
      return response.json();
    },
    onSuccess: (data) => {
      if (data.stockLevels) {
        setFredSohData(data.stockLevels);
        setFredSohLoaded(true);
        toast({
          title: "Fred SOH Loaded",
          description: `Stock levels loaded for ${Object.keys(data.stockLevels).length} products`
        });
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to load Fred SOH",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Calculate preset date ranges
  const getPresetRange = (preset: PresetRange) => {
    const end = new Date();
    const start = new Date();
    
    switch (preset) {
      case 'last30days':
        start.setDate(start.getDate() - 30);
        break;
      case 'lastmonth':
        start.setMonth(start.getMonth() - 1);
        start.setDate(1);
        end.setDate(0); // Last day of previous month
        break;
      case 'thismonth':
        start.setDate(1);
        break;
      case 'ytd':
        start.setMonth(0);
        start.setDate(1);
        break;
      case 'alltime':
        start.setFullYear(2020, 0, 1); // BigCommerce start date
        break;
      default:
        start.setMonth(start.getMonth() - 1);
    }
    
    return {
      start: start.toISOString().split('T')[0],
      end: end.toISOString().split('T')[0]
    };
  };

  const defaultRange = getPresetRange('lastmonth');
  const [selectedPreset, setSelectedPreset] = useState<PresetRange>('lastmonth');
  const [startDate, setStartDate] = useState(defaultRange.start);
  const [endDate, setEndDate] = useState(defaultRange.end);
  const [appliedDateRange, setAppliedDateRange] = useState({
    start: defaultRange.start,
    end: defaultRange.end
  });
  const [itemsPerPage, setItemsPerPage] = useState<number>(50);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Fetch fast movers data
  const { data, isLoading, refetch } = useQuery<{
    success: boolean;
    products: FastMover[];
    totalProducts: number;
    dateRange: { start: string; end: string; days: number };
    previousPeriod: { start: string; end: string };
  }>({
    queryKey: ['/api/admin/fast-movers', appliedDateRange.start, appliedDateRange.end],
    queryFn: async () => {
      const params = new URLSearchParams({
        startDate: appliedDateRange.start,
        endDate: appliedDateRange.end
      });
      const response = await fetch(`/api/admin/fast-movers?${params}`);
      if (!response.ok) throw new Error('Failed to fetch fast movers data');
      return response.json();
    },
    enabled: !!appliedDateRange.start && !!appliedDateRange.end
  });

  const handlePresetChange = (preset: PresetRange) => {
    setSelectedPreset(preset);
    if (preset !== 'custom') {
      const range = getPresetRange(preset);
      setStartDate(range.start);
      setEndDate(range.end);
      setAppliedDateRange(range);
    }
  };

  const handleApplyFilter = () => {
    setSelectedPreset('custom');
    setAppliedDateRange({ start: startDate, end: endDate });
    setCurrentPage(1);
  };

  const handlePrint = () => {
    window.print();
  };

  const products = data?.products || [];
  const totalPages = Math.ceil(products.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const displayedProducts = products.slice(startIndex, endIndex);
  
  // For print: always limit to 50 items from current view
  const printProducts = displayedProducts.slice(0, 50);

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-blue-600">Fast Movers Analytics</h1>
          <p className="text-muted-foreground mt-1">
            Track top-selling products to optimize ordering and picking
          </p>
        </div>
      </div>

      {/* Filters Card - Hide on print */}
      <Card className="print:hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            Date Range Filter
          </CardTitle>
          <CardDescription>
            Select a date range to analyze product sales
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <Label htmlFor="preset-range">Quick Select</Label>
              <Select value={selectedPreset} onValueChange={handlePresetChange}>
                <SelectTrigger id="preset-range" className="mt-1">
                  <SelectValue placeholder="Select a preset range" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="last30days">Last 30 Days</SelectItem>
                  <SelectItem value="lastmonth">Last Month</SelectItem>
                  <SelectItem value="thismonth">This Month</SelectItem>
                  <SelectItem value="ytd">Year to Date</SelectItem>
                  <SelectItem value="alltime">All Time</SelectItem>
                  <SelectItem value="custom">Custom Range</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="start-date">Start Date</Label>
                <Input
                  id="start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="end-date">End Date</Label>
                <Input
                  id="end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div className="flex items-end gap-2">
                <Button 
                  onClick={handleApplyFilter}
                  className="flex-1"
                  data-testid="button-apply-filter"
                >
                  Apply Filter
                </Button>
                <Button
                  onClick={() => {
                    const skus = products.map(p => p.sku);
                    if (skus.length > 0) loadFredSohMutation.mutate(skus);
                  }}
                  variant="outline"
                  className="flex items-center gap-2"
                  disabled={loadFredSohMutation.isPending || products.length === 0}
                  data-testid="button-load-fred-soh"
                >
                  {loadFredSohMutation.isPending ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  Load Fred SOH
                </Button>
                <Button 
                  onClick={handlePrint}
                  variant="outline"
                  className="flex items-center gap-2"
                  data-testid="button-print"
                >
                  <Printer className="h-4 w-4" />
                  Print
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary Stats - Hide on print */}
      {data && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 print:hidden">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Package className="h-4 w-4" />
                Total Products
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{data.totalProducts}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <TrendingUp className="h-4 w-4" />
                Total Units Sold
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {products.reduce((sum, p) => sum + p.quantitySold, 0).toLocaleString()}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <DollarSign className="h-4 w-4" />
                Total Value
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                ${products.reduce((sum, p) => sum + p.valueSold, 0).toFixed(2)}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Date Range Header for Print */}
      <div className="hidden print:block text-center mb-2">
        <h2 className="text-lg font-bold">Fast Movers Report</h2>
        <p className="text-sm text-gray-600">
          {appliedDateRange.start} to {appliedDateRange.end}
        </p>
      </div>

      {/* Products Table */}
      <Card className="print:shadow-none print:border-0">
        <CardHeader className="print:pb-2 print:pt-2 print:px-0">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 print:text-base">
                <TrendingUp className="h-5 w-5 print:hidden" />
                Top Products by Sales Volume
              </CardTitle>
              <CardDescription className="print:hidden">
                Ranked by quantity sold (highest to lowest)
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 print:hidden">
              <Label htmlFor="items-per-page" className="text-sm">Show:</Label>
              <Select 
                value={itemsPerPage.toString()} 
                onValueChange={(value) => {
                  setItemsPerPage(Number(value));
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger id="items-per-page" className="w-24">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="print:px-0">
          {isLoading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : products.length === 0 ? (
            <div className="text-center p-8 text-muted-foreground">
              No sales data found for the selected date range
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">Rank</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead>Product Name</TableHead>
                      <TableHead className="text-right">Qty Sold</TableHead>
                      <TableHead className="text-right">% Change</TableHead>
                      <TableHead className="text-right">SOH</TableHead>
                      <TableHead className="text-right">Fred SOH</TableHead>
                      <TableHead>Bin #</TableHead>
                      <TableHead className="text-right">Value Sold</TableHead>
                      <TableHead className="text-right">Rate/Month</TableHead>
                      <TableHead className="text-right">Rate/90 Days</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {displayedProducts.map((product, index) => {
                      const actualRank = startIndex + index + 1;
                      const hiddenOnPrint = index >= 50;
                      const isLowStock = product.soh !== null && product.soh <= 5;
                      return (
                        <TableRow 
                          key={product.sku} 
                          data-testid={`row-product-${index}`}
                          className={hiddenOnPrint ? 'print:hidden' : ''}
                        >
                          <TableCell className="font-medium">#{actualRank}</TableCell>
                          <TableCell className="font-mono text-sm">{product.sku}</TableCell>
                          <TableCell>{product.name}</TableCell>
                          <TableCell className="text-right font-semibold">
                            {product.quantitySold.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right">
                            {product.percentChange !== null ? (
                              <span className={`inline-flex items-center gap-1 font-medium ${product.percentChange > 0 ? 'text-green-600' : product.percentChange < 0 ? 'text-red-600' : 'text-muted-foreground'}`}>
                                {product.percentChange > 0 ? (
                                  <TrendingUp className="h-3.5 w-3.5" />
                                ) : product.percentChange < 0 ? (
                                  <TrendingDown className="h-3.5 w-3.5" />
                                ) : null}
                                {product.percentChange > 0 ? '+' : ''}{product.percentChange.toFixed(0)}%
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-xs">New</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            {product.soh !== null ? (
                              <span className={`inline-flex items-center gap-1 font-medium ${isLowStock ? 'text-red-600' : ''}`}>
                                {isLowStock && <AlertTriangle className="h-3.5 w-3.5" />}
                                {product.soh}
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-xs">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            {fredSohLoaded ? (
                              fredSohData[product.sku] !== null && fredSohData[product.sku] !== undefined ? (
                                <span className={`inline-flex items-center gap-1 font-medium ${fredSohData[product.sku]! <= 5 ? 'text-red-600' : 'text-purple-600'}`}>
                                  {fredSohData[product.sku]! <= 5 && <AlertTriangle className="h-3.5 w-3.5" />}
                                  {fredSohData[product.sku]}
                                </span>
                              ) : (
                                <span className="text-muted-foreground text-xs">N/A</span>
                              )
                            ) : (
                              <span className="text-muted-foreground text-xs">-</span>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-sm text-muted-foreground">
                            {product.binPickingNumber || '-'}
                          </TableCell>
                          <TableCell className="text-right">
                            ${product.valueSold.toFixed(2)}
                          </TableCell>
                          <TableCell className="text-right text-blue-600">
                            {product.ratePerMonth.toFixed(1)} units
                          </TableCell>
                          <TableCell className="text-right text-green-600">
                            {product.ratePer90Days.toFixed(1)} units
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              
              {/* Pagination Controls - Hide on print */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-4 print:hidden">
                  <div className="text-sm text-muted-foreground">
                    Showing {startIndex + 1} to {Math.min(endIndex, products.length)} of {products.length} products
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      disabled={currentPage === 1}
                      data-testid="button-previous-page"
                    >
                      Previous
                    </Button>
                    <div className="text-sm">
                      Page {currentPage} of {totalPages}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      disabled={currentPage === totalPages}
                      data-testid="button-next-page"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Print Styles */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .container, .container * {
            visibility: visible;
          }
          .container {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 0.5rem !important;
          }
          .print\\:hidden {
            display: none !important;
          }
          .print\\:block {
            display: block !important;
          }
          .space-y-6 {
            gap: 0.5rem !important;
          }
          table {
            page-break-inside: auto;
            width: 100% !important;
            font-size: 0.85rem;
          }
          tr {
            page-break-inside: avoid;
            page-break-after: auto;
          }
          th {
            padding: 0.3rem 0.5rem !important;
            font-size: 0.75rem;
          }
          td {
            padding: 0.25rem 0.5rem !important;
            font-size: 0.85rem;
          }
          .overflow-x-auto {
            overflow: visible !important;
          }
          @page {
            size: A4;
            margin: 0.75cm;
          }
        }
      `}</style>
    </div>
  );
}
