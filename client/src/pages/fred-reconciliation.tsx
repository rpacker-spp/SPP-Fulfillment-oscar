import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { AlertCircle, CheckCircle, Upload, Download, FileText, Calendar, Package, DollarSign, ExternalLink } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface ReconciliationResult {
  id: number;
  runId: number;
  bigcommerceOrderId: string;
  orderTotal: string;
  shippingCost: string;
  csvExtRetail: string;
  discrepancyType: string;
  discrepancyAmount: string | null;
  flaggedForReview: boolean;
  orderDetails: {
    csvTransactionDate?: string;
    customerName: string;
    orderStatus: string;
    dateCreated?: string;
    items?: any[];
  } | null;
}

interface ReconciliationRun {
  id: number;
  runDate: string;
  dateRangeStart: string;
  dateRangeEnd: string;
  csvFileName: string;
  totalOrdersInBigCommerce: number;
  totalOrdersInCsv: number;
  matchedCount: number;
  mismatchedCount: number;
  missingInCsvCount: number;
  missingInBigCommerceCount: number;
  performedBy: string;
  status: string;
  createdAt: string;
}

interface RunDetails {
  run: ReconciliationRun;
  results: ReconciliationResult[];
}

export default function FredReconciliation() {
  const { toast } = useToast();
  const [dateRange, setDateRange] = useState<"last30" | "lastMonth" | "custom">("last30");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvData, setCsvData] = useState("");
  const [currentRunId, setCurrentRunId] = useState<number | null>(null);
  
  // Results filtering
  const [filterStartDate, setFilterStartDate] = useState("");
  const [filterEndDate, setFilterEndDate] = useState("");
  const [showOnlyMissingInCsv, setShowOnlyMissingInCsv] = useState(true); // Default to showing only BC orders not in CSV
  const [filterShipped, setFilterShipped] = useState(true); // Status 2: Shipped
  const [filterCompleted, setFilterCompleted] = useState(true); // Status 10: Completed
  const [filterAwaitingShipment, setFilterAwaitingShipment] = useState(true); // Status 9: Awaiting Shipment
  const [filterAwaitingFulfillment, setFilterAwaitingFulfillment] = useState(true); // Status 11: Awaiting Fulfillment
  
  // Mismatch type filters
  const [filterMatched, setFilterMatched] = useState(true);
  const [filterTotalMismatch, setFilterTotalMismatch] = useState(true);
  const [filterMissingInCsv, setFilterMissingInCsv] = useState(true);
  const [filterMissingInBc, setFilterMissingInBc] = useState(true);

  // Calculate date ranges
  const getDateRange = () => {
    const now = new Date();
    let start: Date;
    let end: Date;

    if (dateRange === "last30") {
      start = new Date(now);
      start.setDate(start.getDate() - 30);
      start.setHours(0, 0, 0, 0); // Start of day
      end = new Date(now);
      end.setHours(23, 59, 59, 999); // End of day
    } else if (dateRange === "lastMonth") {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      start.setHours(0, 0, 0, 0); // Start of day
      end = new Date(now.getFullYear(), now.getMonth(), 0);
      end.setHours(23, 59, 59, 999); // End of day
    } else {
      start = new Date(startDate);
      start.setHours(0, 0, 0, 0); // Start of day
      end = new Date(endDate);
      end.setHours(23, 59, 59, 999); // End of day
    }

    return { start, end };
  };

  // Handle CSV file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.csv')) {
      toast({
        title: "Invalid File",
        description: "Please upload a CSV file",
        variant: "destructive",
      });
      return;
    }

    setCsvFile(file);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setCsvData(text);
    };
    reader.readAsText(file);
  };

  // Run reconciliation mutation
  const reconcileMutation = useMutation({
    mutationFn: async () => {
      if (!csvData) {
        throw new Error("Please upload a CSV file");
      }

      const { start, end } = getDateRange();

      const response = await apiRequest("POST", "/api/fred-reconciliation/run", {
        dateRangeStart: start.toISOString(),
        dateRangeEnd: end.toISOString(),
        csvData,
        csvFileName: csvFile?.name || "upload.csv"
      });

      return response.json();
    },
    onSuccess: (data) => {
      setCurrentRunId(data.runId);
      toast({
        title: "Reconciliation Complete",
        description: `Matched: ${data.summary.matched}, Mismatched: ${data.summary.mismatched}, Missing: ${data.summary.missingInCsv}`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/fred-reconciliation/runs"] });
    },
    onError: (error: any) => {
      toast({
        title: "Reconciliation Failed",
        description: error.message || "An error occurred",
        variant: "destructive",
      });
    },
  });

  // Fetch reconciliation run details
  const { data: runDetails } = useQuery<RunDetails>({
    queryKey: [`/api/fred-reconciliation/runs/${currentRunId}`],
    enabled: !!currentRunId,
  });

  // Export flagged orders to CSV
  const exportFlaggedOrders = () => {
    if (!runDetails?.results) return;

    // Export only filtered results that are flagged
    const resultsToExport = filteredResults.filter((r: any) => r.flaggedForReview);

    if (resultsToExport.length === 0) {
      toast({
        title: "No Flagged Orders",
        description: "There are no flagged orders matching your current filters",
      });
      return;
    }

    // Create CSV content (LINE-BY-LINE format with SKU)
    const headers = [
      "Order ID",
      "SKU",
      "Product Name",
      "Discrepancy Type",
      "BC Qty",
      "CSV Qty",
      "BC Price (Inc Tax)",
      "CSV Ext Retail",
      "Discrepancy Amount",
      "Customer Name",
      "Order Status",
      "BC Date Created",
      "CSV Transaction Date",
    ];

    const rows = resultsToExport.map((result: ReconciliationResult) => [
      result.bigcommerceOrderId,
      result.sku || "N/A",
      result.productName || "N/A",
      result.discrepancyType.replace(/_/g, " ").toUpperCase(),
      result.bcQuantity !== null ? result.bcQuantity : "N/A",
      result.csvQuantity !== null ? result.csvQuantity : "N/A",
      result.bcPriceIncTax !== null ? parseFloat(result.bcPriceIncTax as any).toFixed(2) : "N/A",
      result.csvExtRetail !== null ? parseFloat(result.csvExtRetail as any).toFixed(2) : "N/A",
      result.discrepancyAmount || "N/A",
      result.orderDetails?.customerName || "N/A",
      result.orderDetails?.orderStatus || "N/A",
      result.orderDetails?.dateCreated ? new Date(result.orderDetails.dateCreated).toLocaleDateString() : "N/A",
      result.orderDetails?.csvTransactionDate || "N/A",
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((row: any[]) => row.join(",")),
    ].join("\n");

    // Download CSV
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `flagged-orders-${currentRunId}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast({
      title: "Export Complete",
      description: `Exported ${resultsToExport.length} filtered flagged orders`,
    });
  };

  // Filter results based on user filters
  const filteredResults = runDetails?.results?.filter((r: ReconciliationResult) => {
    // Legacy filter for backwards compatibility
    if (showOnlyMissingInCsv && r.discrepancyType !== 'missing_in_csv') {
      return false;
    }
    
    // Mismatch type filtering
    if (!filterMatched && r.discrepancyType === 'matched') return false;
    if (!filterTotalMismatch && r.discrepancyType === 'total_mismatch') return false;
    if (!filterMissingInCsv && r.discrepancyType === 'missing_in_csv') return false;
    if (!filterMissingInBc && r.discrepancyType === 'missing_in_bigcommerce') return false;
    
    // Status filtering by status ID (applied after fetching ALL orders)
    const orderStatusId = r.orderDetails?.orderStatusId;
    if (orderStatusId !== undefined) {
      // Filter based on selected statuses
      const allowedStatuses = [];
      if (filterAwaitingFulfillment) allowedStatuses.push(11);
      if (filterAwaitingShipment) allowedStatuses.push(9);
      if (filterShipped) allowedStatuses.push(2);
      if (filterCompleted) allowedStatuses.push(10);
      
      // If none selected, show all
      if (allowedStatuses.length > 0 && !allowedStatuses.includes(orderStatusId)) {
        return false;
      }
    }
    
    // Date filtering (if filter dates are set)
    if (filterStartDate && filterEndDate && r.orderDetails?.dateCreated) {
      const orderDate = new Date(r.orderDetails.dateCreated);
      const filterStart = new Date(filterStartDate);
      filterStart.setHours(0, 0, 0, 0);
      const filterEnd = new Date(filterEndDate);
      filterEnd.setHours(23, 59, 59, 999);
      
      if (orderDate < filterStart || orderDate > filterEnd) {
        return false;
      }
    }
    
    return true;
  }) || [];

  const flaggedResults = filteredResults.filter((r) => r.flaggedForReview);
  const matchedResults = filteredResults.filter((r) => !r.flaggedForReview);

  return (
    <div className="container mx-auto p-6 max-w-7xl">
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-2">FRED POS Reconciliation</h1>
        <p className="text-muted-foreground">
          Reconcile BigCommerce orders with FRED POS transactions
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 mb-6">
        {/* Configuration Card */}
        <Card>
          <CardHeader>
            <CardTitle>Setup Reconciliation</CardTitle>
            <CardDescription>
              Select date range and upload FRED POS CSV export
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="date-range">Date Range</Label>
              <Select value={dateRange} onValueChange={(value: any) => setDateRange(value)}>
                <SelectTrigger id="date-range" data-testid="select-date-range">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="last30">Last 30 Days</SelectItem>
                  <SelectItem value="lastMonth">Last Month</SelectItem>
                  <SelectItem value="custom">Custom Range</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {dateRange === "custom" && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="start-date">Start Date</Label>
                  <Input
                    id="start-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    data-testid="input-start-date"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="end-date">End Date</Label>
                  <Input
                    id="end-date"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    data-testid="input-end-date"
                  />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="csv-upload">Upload FRED POS CSV</Label>
              <div className="flex gap-2">
                <Input
                  id="csv-upload"
                  type="file"
                  accept=".csv"
                  onChange={handleFileUpload}
                  data-testid="input-csv-file"
                />
                {csvFile && (
                  <div className="flex items-center text-sm text-muted-foreground">
                    <FileText className="h-4 w-4 mr-1" />
                    {csvFile.name}
                  </div>
                )}
              </div>
            </div>

            <Button
              onClick={() => reconcileMutation.mutate()}
              disabled={!csvData || reconcileMutation.isPending}
              className="w-full"
              data-testid="button-run-reconciliation"
            >
              {reconcileMutation.isPending ? (
                "Running Reconciliation..."
              ) : (
                <>
                  <Upload className="mr-2 h-4 w-4" />
                  Run Reconciliation
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Summary Card */}
        {runDetails?.run && (
          <Card>
            <CardHeader>
              <CardTitle>Reconciliation Summary</CardTitle>
              <CardDescription>
                Run #{currentRunId} - {new Date(runDetails.run.createdAt).toLocaleString()}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">BigCommerce Orders</p>
                  <p className="text-2xl font-bold">{runDetails.run.totalOrdersInBigCommerce}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">CSV Orders</p>
                  <p className="text-2xl font-bold">{runDetails.run.totalOrdersInCsv}</p>
                </div>
                <div className="space-y-1 flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-600" />
                  <div>
                    <p className="text-sm text-muted-foreground">Matched</p>
                    <p className="text-xl font-bold text-green-600">
                      {runDetails.run.matchedCount}
                    </p>
                  </div>
                </div>
                <div className="space-y-1 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-red-600" />
                  <div>
                    <p className="text-sm text-muted-foreground">Needs Review</p>
                    <p className="text-xl font-bold text-red-600">
                      {runDetails.run.mismatchedCount + runDetails.run.missingInCsvCount}
                    </p>
                  </div>
                </div>
              </div>

              {flaggedResults.length > 0 && (
                <Button
                  onClick={exportFlaggedOrders}
                  variant="outline"
                  className="w-full"
                  data-testid="button-export-flagged"
                >
                  <Download className="mr-2 h-4 w-4" />
                  Export Flagged Orders ({flaggedResults.length})
                </Button>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Results Filtering */}
      {runDetails?.run && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Filter Results</CardTitle>
            <CardDescription>
              Filter displayed reconciliation results ({filteredResults.length} of {runDetails.results.length} total)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="show-missing-in-csv"
                  checked={showOnlyMissingInCsv}
                  onChange={(e) => setShowOnlyMissingInCsv(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300"
                />
                <Label htmlFor="show-missing-in-csv" className="cursor-pointer">
                  Show only BigCommerce orders NOT in CSV ({runDetails.results.filter(r => r.discrepancyType === 'missing_in_csv').length} orders)
                </Label>
              </div>
              
              <div className="space-y-2">
                <Label className="text-sm font-medium">Order Status (filter results after fetching):</Label>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      id="filter-awaiting-fulfillment"
                      checked={filterAwaitingFulfillment}
                      onChange={(e) => setFilterAwaitingFulfillment(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    <Label htmlFor="filter-awaiting-fulfillment" className="cursor-pointer font-normal">
                      Awaiting Fulfillment (11)
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      id="filter-awaiting-shipment"
                      checked={filterAwaitingShipment}
                      onChange={(e) => setFilterAwaitingShipment(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    <Label htmlFor="filter-awaiting-shipment" className="cursor-pointer font-normal">
                      Awaiting Shipment (9)
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      id="filter-shipped"
                      checked={filterShipped}
                      onChange={(e) => setFilterShipped(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    <Label htmlFor="filter-shipped" className="cursor-pointer font-normal">
                      Shipped (2)
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      id="filter-completed"
                      checked={filterCompleted}
                      onChange={(e) => setFilterCompleted(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    <Label htmlFor="filter-completed" className="cursor-pointer font-normal">
                      Completed (10)
                    </Label>
                  </div>
                </div>
              </div>
              
              <div className="space-y-2">
                <Label className="text-sm font-medium">Mismatch Types:</Label>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      id="filter-matched"
                      checked={filterMatched}
                      onChange={(e) => setFilterMatched(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    <Label htmlFor="filter-matched" className="cursor-pointer font-normal">
                      ✓ Matched ({runDetails.results.filter(r => r.discrepancyType === 'matched').length})
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      id="filter-total-mismatch"
                      checked={filterTotalMismatch}
                      onChange={(e) => setFilterTotalMismatch(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    <Label htmlFor="filter-total-mismatch" className="cursor-pointer font-normal">
                      ⚠ Total Mismatch ({runDetails.results.filter(r => r.discrepancyType === 'total_mismatch').length})
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      id="filter-missing-csv"
                      checked={filterMissingInCsv}
                      onChange={(e) => setFilterMissingInCsv(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    <Label htmlFor="filter-missing-csv" className="cursor-pointer font-normal">
                      ❌ Missing in CSV ({runDetails.results.filter(r => r.discrepancyType === 'missing_in_csv').length})
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      id="filter-missing-bc"
                      checked={filterMissingInBc}
                      onChange={(e) => setFilterMissingInBc(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    <Label htmlFor="filter-missing-bc" className="cursor-pointer font-normal">
                      📋 CSV Only ({runDetails.results.filter(r => r.discrepancyType === 'missing_in_bigcommerce').length})
                    </Label>
                  </div>
                </div>
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="filter-start-date">Filter by Order Date (Start)</Label>
                <Input
                  id="filter-start-date"
                  type="date"
                  value={filterStartDate}
                  onChange={(e) => setFilterStartDate(e.target.value)}
                  data-testid="input-filter-start-date"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="filter-end-date">Filter by Order Date (End)</Label>
                <Input
                  id="filter-end-date"
                  type="date"
                  value={filterEndDate}
                  onChange={(e) => setFilterEndDate(e.target.value)}
                  data-testid="input-filter-end-date"
                />
              </div>
            </div>
            
            {(filterStartDate || filterEndDate || !showOnlyMissingInCsv || !filterShipped || !filterCompleted || !filterAwaitingShipment || !filterAwaitingFulfillment || !filterMatched || !filterTotalMismatch || !filterMissingInCsv || !filterMissingInBc) && (
              <Button
                onClick={() => {
                  setFilterStartDate("");
                  setFilterEndDate("");
                  setShowOnlyMissingInCsv(true);
                  setFilterShipped(true);
                  setFilterCompleted(true);
                  setFilterAwaitingShipment(true);
                  setFilterAwaitingFulfillment(true);
                  setFilterMatched(true);
                  setFilterTotalMismatch(true);
                  setFilterMissingInCsv(true);
                  setFilterMissingInBc(true);
                }}
                variant="outline"
                size="sm"
              >
                Reset to Default Filters
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Results Display */}
      {runDetails?.run && flaggedResults.length > 0 && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-red-600" />
              Flagged Orders - Manual Review Required
            </CardTitle>
            <CardDescription>
              These orders require manual verification ({flaggedResults.length} total)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Accordion type="single" collapsible className="w-full">
              {flaggedResults.map((result: any, index: number) => (
                <AccordionItem key={result.id} value={`item-${index}`}>
                  <AccordionTrigger data-testid={`accordion-order-${result.bigcommerceOrderId}`}>
                    <div className="flex items-center justify-between w-full pr-4">
                      <div className="flex items-center gap-4">
                        <span className="font-mono font-semibold">
                          Order #{result.bigcommerceOrderId}
                        </span>
                        <span className="text-xs font-mono bg-gray-100 px-2 py-1 rounded">
                          {result.sku}
                        </span>
                        <span className="text-sm text-muted-foreground truncate max-w-xs">
                          {result.productName}
                        </span>
                        {result.discrepancyType === "missing_in_csv" && (
                          <span className="px-2 py-1 text-xs font-medium bg-red-100 text-red-700 rounded">
                            ❌ Missing in CSV
                          </span>
                        )}
                        {result.discrepancyType === "total_mismatch" && (
                          <span className="px-2 py-1 text-xs font-medium bg-yellow-100 text-yellow-700 rounded">
                            ⚠ Qty/Price Mismatch
                          </span>
                        )}
                        {result.discrepancyType === "missing_in_bigcommerce" && (
                          <span className="px-2 py-1 text-xs font-medium bg-blue-100 text-blue-700 rounded">
                            📋 CSV Only
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-4 text-sm">
                        <span>BC Qty: {result.bcQuantity !== null ? result.bcQuantity : 'N/A'}</span>
                        <span>CSV Qty: {result.csvQuantity !== null ? result.csvQuantity : 'N/A'}</span>
                        {result.discrepancyAmount && Math.abs(parseFloat(result.discrepancyAmount)) > 0.01 && (
                          <span className="text-red-600 font-semibold">
                            Δ ${Math.abs(parseFloat(result.discrepancyAmount)).toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-4 pt-4">
                      {/* Order Info */}
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <span className="text-muted-foreground">Customer:</span>{" "}
                          {result.orderDetails?.customerName || "N/A"}
                        </div>
                        <div>
                          <span className="text-muted-foreground">Status:</span>{" "}
                          {result.orderDetails?.orderStatus || "N/A"}
                        </div>
                        {result.orderDetails?.dateCreated && (
                          <div>
                            <span className="text-muted-foreground">BC Created:</span>{" "}
                            {new Date(result.orderDetails.dateCreated).toLocaleDateString()}
                          </div>
                        )}
                        {result.orderDetails?.csvTransactionDate && (
                          <div>
                            <span className="text-muted-foreground">CSV Trans Date:</span>{" "}
                            {result.orderDetails.csvTransactionDate}
                          </div>
                        )}
                      </div>

                      {/* Items Table */}
                      {result.orderDetails?.items && result.orderDetails.items.length > 0 && (
                        <div className="border rounded-lg overflow-hidden">
                          <table className="w-full text-sm">
                            <thead className="bg-muted">
                              <tr>
                                <th className="text-left p-2">SKU</th>
                                <th className="text-left p-2">Description</th>
                                <th className="text-right p-2">Qty</th>
                                <th className="text-right p-2">Price (Ex Tax)</th>
                                <th className="text-right p-2">Price (Inc Tax)</th>
                              </tr>
                            </thead>
                            <tbody>
                              {result.orderDetails.items.map((item: any, itemIndex: number) => (
                                <tr key={itemIndex} className="border-t">
                                  <td className="p-2 font-mono text-xs">{item.sku}</td>
                                  <td className="p-2">{item.name}</td>
                                  <td className="p-2 text-right">{item.quantity}</td>
                                  <td className="p-2 text-right">
                                    ${parseFloat(item.priceExTax || 0).toFixed(2)}
                                  </td>
                                  <td className="p-2 text-right">
                                    ${parseFloat(item.priceIncTax || 0).toFixed(2)}
                                  </td>
                                </tr>
                              ))}
                              {/* Shipping Row */}
                              <tr className="border-t bg-muted/50">
                                <td colSpan={3} className="p-2 font-semibold">
                                  Shipping
                                </td>
                                <td className="p-2 text-right"></td>
                                <td className="p-2 text-right font-semibold">
                                  ${parseFloat(result.shippingCost || 0).toFixed(2)}
                                </td>
                              </tr>
                              {/* Total Row */}
                              <tr className="border-t bg-muted">
                                <td colSpan={3} className="p-2 font-bold">
                                  Order Total
                                </td>
                                <td className="p-2 text-right"></td>
                                <td className="p-2 text-right font-bold">
                                  ${parseFloat(result.orderTotal || 0).toFixed(2)}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </CardContent>
        </Card>
      )}

      {/* Matched Orders - Show ALL orders in full accordion */}
      {runDetails?.run && matchedResults.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-green-600" />
              Matched Orders ({matchedResults.length})
            </CardTitle>
            <CardDescription>
              Orders that matched successfully between BigCommerce and FRED POS
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Accordion type="single" collapsible className="w-full border rounded-lg">
              {matchedResults.map((result: any, index: number) => (
                <AccordionItem key={result.id} value={`matched-${index}`}>
                  <AccordionTrigger 
                    data-testid={`accordion-matched-${result.bigcommerceOrderId}`}
                    className="px-4 hover:no-underline"
                  >
                    <div className="flex items-center justify-between w-full pr-4">
                      <div className="flex items-center gap-3">
                        <Package className="h-4 w-4 text-green-500" />
                        <span className="font-medium">Order #{result.bigcommerceOrderId}</span>
                        <span className="px-2 py-1 text-xs font-medium bg-green-100 text-green-700 rounded">
                          ✓ Matched
                        </span>
                        <span className="text-sm text-gray-500">
                          {result.orderDetails?.customerName || "N/A"}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1 bg-green-100 px-2 py-1 rounded">
                          <DollarSign className="h-4 w-4 text-green-700" />
                          <span className="font-bold text-green-700">
                            ${parseFloat(result.orderTotal || 0).toFixed(2)}
                          </span>
                        </div>
                        <a
                          href={`https://store-${process.env.BC_STORE_HASH || 'js3ghti4c3'}.mybigcommerce.com/manage/orders/${result.bigcommerceOrderId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-blue-600 hover:underline flex items-center gap-1"
                        >
                          View in BC
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-4">
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm mb-4">
                      <div className="col-span-2 md:col-span-3 p-3 bg-green-50 rounded mb-2">
                        <div className="flex items-center justify-between">
                          <span className="text-gray-700 font-medium">BigCommerce Total:</span>
                          <span className="text-xl font-bold text-green-700">
                            ${parseFloat(result.orderTotal || 0).toFixed(2)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-1">
                          <span className="text-gray-700 text-sm">FRED CSV Total:</span>
                          <span className="text-lg font-semibold text-green-600">
                            {result.csvExtRetail && parseFloat(result.csvExtRetail) > 0 ? `$${parseFloat(result.csvExtRetail).toFixed(2)}` : 'N/A'}
                          </span>
                        </div>
                      </div>
                      <div>
                        <span className="text-gray-600">Customer:</span>
                        <p className="font-medium">{result.orderDetails?.customerName || "N/A"}</p>
                      </div>
                      <div>
                        <span className="text-gray-600">Status:</span>
                        <p className="font-medium">{result.orderDetails?.orderStatus || "N/A"}</p>
                      </div>
                      {result.orderDetails?.dateCreated && (
                        <div>
                          <span className="text-gray-600">BC Created:</span>
                          <p className="font-medium">{new Date(result.orderDetails.dateCreated).toLocaleDateString()}</p>
                        </div>
                      )}
                      {result.orderDetails?.csvTransactionDate && (
                        <div>
                          <span className="text-gray-600">CSV Trans Date:</span>
                          <p className="font-medium">{result.orderDetails.csvTransactionDate}</p>
                        </div>
                      )}
                      <div>
                        <span className="text-gray-600">Shipping:</span>
                        <p className="font-medium">${parseFloat(result.shippingCost || 0).toFixed(2)}</p>
                      </div>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
