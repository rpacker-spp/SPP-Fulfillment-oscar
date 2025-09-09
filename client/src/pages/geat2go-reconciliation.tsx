import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { 
  Accordion, 
  AccordionContent, 
  AccordionItem, 
  AccordionTrigger 
} from "@/components/ui/accordion";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Upload, FileSpreadsheet, RefreshCw, CheckCircle, XCircle, AlertCircle, Loader2, ExternalLink, Package, Download, DollarSign, Trash2, Info } from "lucide-react";
import { format } from "date-fns";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { Link } from "wouter";

interface Geat2goStatement {
  id: number;
  fileName: string;
  uploadDate: string;
  periodStart: string | null;
  periodEnd: string | null;
  totalAmount: string | null;
  processedAt: string | null;
  uploadedBy: number | null;
  status: string | null;
  notes: string | null;
}

interface Geat2goTransaction {
  id: number;
  statementId: number;
  transactionDate: string;
  orderId: string | null;
  customerName: string | null;
  amount: string;
  paymentMethod: string | null;
  reference: string | null;
  description: string | null;
  bigcommerceOrderId: string | null;
  matched: boolean | null;
  matchedAt: string | null;
  notes: string | null;
}

interface BigCommerceOrder {
  id: number;
  date_created: string;
  date_modified: string;
  customer_id: number;
  billing_address: any;
  shipping_addresses: any[];
  products: any;
  total_inc_tax: string;
  status: string;
  status_id: number;
  shipmentDate: string | null;
  shipments: any[];
}

export default function Geat2GoReconciliation() {
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedStatementId, setSelectedStatementId] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [dateRange, setDateRange] = useState<string>("lastMonth");
  const [matchResults, setMatchResults] = useState<any>(null);
  const [csvRows, setCsvRows] = useState<any[]>([]);
  const [historicalData, setHistoricalData] = useState<any>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [fetchedOrders, setFetchedOrders] = useState<any>(null);
  
  // Date filtering for matching (dispatch date filtering)
  const [filterStartDate, setFilterStartDate] = useState<string>("");
  const [filterEndDate, setFilterEndDate] = useState<string>("");
  const [useCustomDateFilter, setUseCustomDateFilter] = useState(false);
  
  // Delete confirmation state
  const [deleteStatementId, setDeleteStatementId] = useState<number | null>(null);
  const [showDeleteAllDialog, setShowDeleteAllDialog] = useState(false);

  if (!isAuthenticated || (user as any)?.role !== 'admin') {
    window.location.href = '/';
    return null;
  }

  // Fetch historical unmatched orders on mount
  useEffect(() => {
    const fetchHistoricalData = async () => {
      setIsLoadingHistory(true);
      try {
        const response = await fetch('/api/admin/geat2go/historical-unmatched', {
          credentials: 'include'
        });
        if (response.ok) {
          const data = await response.json();
          setHistoricalData(data);
        }
      } catch (error) {
        console.error('Failed to fetch historical data:', error);
      } finally {
        setIsLoadingHistory(false);
      }
    };
    
    fetchHistoricalData();
  }, []);

  // Fetch statements
  const { data: statements = [], isLoading: statementsLoading } = useQuery<Geat2goStatement[]>({
    queryKey: ["/api/admin/geat2go/statements"],
  });

  // Fetch transactions for selected statement
  const { data: transactions = [], isLoading: transactionsLoading } = useQuery<Geat2goTransaction[]>({
    queryKey: [`/api/admin/geat2go/transactions/${selectedStatementId}`],
    enabled: !!selectedStatementId,
  });

  // Upload CSV mutation
  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const reader = new FileReader();
      const csvContent = await new Promise<string>((resolve) => {
        reader.onload = (e) => resolve(e.target?.result as string);
        reader.readAsText(file);
      });

      // Parse CSV to extract rows for later use
      const lines = csvContent.split('\n');
      const parsedRows: any[] = [];
      
      for (let i = 1; i < lines.length; i++) { // Skip header
        const line = lines[i].trim();
        if (line) {
          const cols = line.split(',').map(col => col.trim().replace(/^"|"$/g, ''));
          if (cols.length >= 8) {
            parsedRows.push({
              supplierDate: cols[0] || null,
              supplierReference: cols[1] || null,
              supplierNote: cols[2] || null,
              supplierInvoiceNumber: cols[3] || null, // Order ID for matching
              paymentMethod: cols[4] || null,
              debitAmount: parseFloat(cols[5]) || null,
              creditAmount: parseFloat(cols[6]) || null,
              netAmount: parseFloat(cols[7]) || null
            });
          }
        }
      }
      
      setCsvRows(parsedRows);

      return apiRequest("POST", "/api/admin/geat2go/upload", { 
        csvContent,
        fileName: file.name
      });
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Statement uploaded successfully",
      });
      setSelectedFile(null);
      queryClient.invalidateQueries({ queryKey: ["/api/admin/geat2go/statements"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to upload statement",
        variant: "destructive",
      });
    },
  });

  // Match orders mutation
  const matchOrdersMutation = useMutation({
    mutationFn: async (statementId: number) => {
      return apiRequest("POST", "/api/admin/geat2go/match-orders", { 
        statementId,
        dateRange,
        csvRows,
        fileName: selectedFile?.name || 'geat2go_upload.csv',
        filterStartDate: useCustomDateFilter ? filterStartDate : null,
        filterEndDate: useCustomDateFilter ? filterEndDate : null
      });
    },
    onSuccess: async (response) => {
      const data = await response.json();
      setMatchResults(data);
      const totalGeat2GoOrders = data.orders ? data.orders.length : 0;
      const csvNotInBc = data.csvOrdersNotInBigcommerce || 0;
      
      let description = `Found ${totalGeat2GoOrders} Geat2Go orders in BigCommerce. ${data.matchedCount} orders were in the CSV, ${data.unmatchedOrders} orders were NOT in the CSV.`;
      if (csvNotInBc > 0) {
        description += ` Also found ${csvNotInBc} CSV orders not in BigCommerce.`;
      }
      
      toast({
        title: "Matching Complete",
        description,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/geat2go/statements"] });
      queryClient.invalidateQueries({ queryKey: [`/api/admin/geat2go/transactions/${selectedStatementId}`] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to match orders",
        variant: "destructive",
      });
    },
  });

  // Fetch Geat2Go orders mutation
  const fetchOrdersMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", "/api/admin/geat2go/fetch-orders", { 
        dateRange
      });
    },
    onSuccess: async (response) => {
      const data = await response.json();
      setFetchedOrders(data);
      toast({
        title: "Orders Fetched",
        description: `Found ${data.totalOrders} Geat2Go orders from BigCommerce`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to fetch Geat2Go orders",
        variant: "destructive",
      });
    },
  });

  // Update transaction mutation
  const updateTransactionMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: number; updates: any }) => {
      return apiRequest("PUT", `/api/admin/geat2go/transaction/${id}`, updates);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Transaction updated successfully",
      });
      queryClient.invalidateQueries({ queryKey: [`/api/admin/geat2go/transactions/${selectedStatementId}`] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update transaction",
        variant: "destructive",
      });
    },
  });

  // Delete individual statement mutation
  const deleteStatementMutation = useMutation({
    mutationFn: async (statementId: number) => {
      return apiRequest("DELETE", `/api/admin/geat2go/statement/${statementId}`);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Statement deleted successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/geat2go/statements"] });
      setDeleteStatementId(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete statement",
        variant: "destructive",
      });
    },
  });

  // Delete all statements mutation
  const deleteAllStatementsMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("DELETE", "/api/admin/geat2go/statements/all");
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "All statements deleted successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/geat2go/statements"] });
      setShowDeleteAllDialog(false);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete all statements",
        variant: "destructive",
      });
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Accept both CSV and Excel files
      if (file.type === "text/csv" || file.name.endsWith('.csv') || 
          file.type.includes("spreadsheet") || file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        setSelectedFile(file);
      } else {
        toast({
          title: "Invalid file",
          description: "Please select a CSV or Excel file",
          variant: "destructive",
        });
      }
    }
  };

  const handleUpload = async () => {
    if (selectedFile) {
      setIsUploading(true);
      
      // If it's an Excel file, we'll need to handle it differently in the backend
      if (selectedFile.name.endsWith('.xlsx') || selectedFile.name.endsWith('.xls')) {
        toast({
          title: "Excel Support Coming Soon",
          description: "Currently only CSV files are supported. Please export your Excel file as CSV.",
          variant: "destructive",
        });
        setIsUploading(false);
        return;
      }
      
      uploadMutation.mutate(selectedFile);
      setIsUploading(false);
    }
  };

  const handleMatchOrders = (statementId: number) => {
    setMatchResults(null); // Clear previous results
    matchOrdersMutation.mutate(statementId);
  };

  const handleFetchOrders = (statementId: number) => {
    setFetchedOrders(null); // Clear previous results
    
    // Use the selected date range or filter dates
    let startDate: Date;
    let endDate: Date;
    
    if (useCustomDateFilter && filterStartDate && filterEndDate) {
      // Use custom filter dates if set
      startDate = new Date(filterStartDate);
      endDate = new Date(filterEndDate);
    } else {
      // Use the general date range
      endDate = new Date();
      startDate = new Date();
      
      if (dateRange === 'lastMonth') {
        startDate.setMonth(startDate.getMonth() - 1);
      } else {
        // Default to last 3 months
        startDate.setMonth(startDate.getMonth() - 3);
      }
    }
    
    // Call the API to fetch orders directly from BigCommerce and sync to local cache
    apiRequest("POST", "/api/admin/geat2go/sync-orders-range", {
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      forceSync: true // Force fetching all orders, not just modified ones
    }).then((response) => {
      return response.json();
    }).then((data) => {
      toast({
        title: "Orders Cache Refreshed",
        description: `Force synced ${data.totalOrders || 0} Geat2Go orders from BigCommerce. Cache is now up to date.`,
      });
      // After sync, run the match again
      handleMatchOrders(statementId);
    }).catch((error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to refresh cache",
        variant: "destructive",
      });
    });
  };

  const getBigCommerceOrderUrl = (orderId: string) => {
    // Using the correct store hash for BigCommerce
    const storeHash = 'js3ghti4c3'; // Store hash from server environment
    return `https://store-${storeHash}.mybigcommerce.com/manage/orders/${orderId}`;
  };

  const handleExportUnmatched = async () => {
    if (!matchResults?.unmatchedOrdersList || matchResults.unmatchedOrdersList.length === 0) {
      toast({
        title: "No Data",
        description: "No unmatched orders to export",
        variant: "destructive",
      });
      return;
    }

    try {
      const response = await fetch("/api/admin/geat2go/export-unmatched", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ unmatchedOrders: matchResults.unmatchedOrdersList }),
      });

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `unmatched_geat2go_orders_${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
        
        toast({
          title: "Export Successful",
          description: `Exported ${matchResults.unmatchedOrdersList.length} unmatched orders`,
        });
      } else {
        throw new Error("Export failed");
      }
    } catch (error) {
      console.error("Export error:", error);
      toast({
        title: "Export Failed",
        description: "Failed to export unmatched orders",
        variant: "destructive",
      });
    }
  };

  const getStatusBadge = (status: string | null) => {
    switch (status) {
      case "processed":
        return <Badge className="bg-green-500 text-white">Processed</Badge>;
      case "pending":
        return <Badge className="bg-yellow-500 text-white">Pending</Badge>;
      case "error":
        return <Badge className="bg-red-500 text-white">Error</Badge>;
      default:
        return <Badge variant="outline">Unknown</Badge>;
    }
  };

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Geat2Go Reconciliation</h1>
        <p className="text-gray-600">
          Fetch orders from BigCommerce for geat2go2@superpharmacyplus.com.au and geat2go3@superpharmacyplus.com.au and upload Geat2Go CSV files to identify orders missing from their statements.
        </p>
      </div>

      {/* Fetch Orders Section */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle>Fetch Geat2Go Orders</CardTitle>
          <CardDescription>Retrieve all orders from BigCommerce for geat2go2@superpharmacyplus.com.au and geat2go3@superpharmacyplus.com.au</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex gap-4 items-end">
              <div className="flex items-center gap-2">
                <Label htmlFor="fetch-date-range">Date Range:</Label>
                <Select value={dateRange} onValueChange={setDateRange}>
                  <SelectTrigger id="fetch-date-range" className="w-[180px]">
                    <SelectValue placeholder="Select date range" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="lastMonth">Last Month</SelectItem>
                    <SelectItem value="lastMonthShipped">Last Month (Shipped)</SelectItem>
                    <SelectItem value="last3Months">Last 3 Months</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                onClick={() => fetchOrdersMutation.mutate()}
                disabled={fetchOrdersMutation.isPending}
                className="flex items-center gap-2"
              >
                {fetchOrdersMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Fetch Geat2Go Orders
              </Button>
            </div>
            
            {/* Display fetched orders */}
            {fetchedOrders && fetchedOrders.orders && (
              <div className="mt-4 p-4 bg-blue-50 rounded-lg">
                <div className="flex items-center gap-2 mb-3">
                  <Package className="h-5 w-5 text-blue-600" />
                  <h3 className="font-semibold text-blue-900">Fetched Orders</h3>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div>
                    <span className="text-gray-600">Total Orders:</span>
                    <p className="font-medium text-lg">{fetchedOrders.totalOrders}</p>
                  </div>
                  <div>
                    <span className="text-gray-600">Date Range:</span>
                    <p className="font-medium">
                      {fetchedOrders.dateRange && 
                        `${format(new Date(fetchedOrders.dateRange.start), "dd/MM/yyyy")} - 
                         ${format(new Date(fetchedOrders.dateRange.end), "dd/MM/yyyy")}`
                      }
                    </p>
                  </div>
                  <div>
                    <span className="text-gray-600">Total Value:</span>
                    <p className="font-medium text-lg">
                      ${fetchedOrders.orders
                        .reduce((sum: number, order: any) => sum + parseFloat(order.total_inc_tax || 0), 0)
                        .toFixed(2)}
                    </p>
                  </div>
                  <div>
                    <span className="text-gray-600">Ready to Match:</span>
                    <p className="font-medium text-green-600">✓ Upload CSV to reconcile</p>
                  </div>
                </div>
                {fetchedOrders.orders.length > 0 && (
                  <div className="mt-4">
                    <p className="text-sm text-gray-600">
                      Orders fetched successfully. Now upload a Geat2Go CSV statement to identify which orders are missing from their records.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Upload Section */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle>Upload Payment Statement</CardTitle>
          <CardDescription>Upload a CSV file containing Geat2Go payment transactions</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-4 items-end">
            <div className="flex-1">
              <Label htmlFor="csv-upload">Select CSV or Excel File</Label>
              <Input
                id="csv-upload"
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleFileSelect}
                className="cursor-pointer"
              />
            </div>
            <Button
              onClick={handleUpload}
              disabled={!selectedFile || uploadMutation.isPending || isUploading}
              className="flex items-center gap-2"
            >
              {(uploadMutation.isPending || isUploading) ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              Upload Statement
            </Button>
          </div>
          {selectedFile && (
            <p className="text-sm text-gray-600 mt-2">
              Selected: {selectedFile.name}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Statements List */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Payment Statements</CardTitle>
            <CardDescription>View and process uploaded payment statements</CardDescription>
          </div>
          {statements && statements.length > 0 && (
            <Button
              onClick={() => setShowDeleteAllDialog(true)}
              variant="destructive"
              size="sm"
              className="flex items-center gap-2"
            >
              <Trash2 className="h-4 w-4" />
              Clear All
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {statementsLoading ? (
            <div className="text-center py-8">Loading statements...</div>
          ) : statements.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No statements uploaded yet
            </div>
          ) : (
            <Accordion type="single" collapsible className="w-full">
              {statements.map((statement) => (
                <AccordionItem key={statement.id} value={`statement-${statement.id}`}>
                  <div className="flex items-center">
                    <AccordionTrigger
                      onClick={() => setSelectedStatementId(statement.id)}
                      className="hover:no-underline flex-1"
                    >
                      <div className="flex items-center justify-between w-full pr-4">
                        <div className="flex items-center gap-4">
                          <FileSpreadsheet className="h-4 w-4" />
                          <div>
                            <p className="font-medium">{statement.fileName}</p>
                            <p className="text-sm text-gray-500">
                              Uploaded: {format(new Date(statement.uploadDate), "dd/MM/yyyy HH:mm")}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          {statement.totalAmount && (
                            <span className="font-medium">
                              ${parseFloat(statement.totalAmount).toFixed(2)}
                            </span>
                          )}
                          {getStatusBadge(statement.status)}
                        </div>
                      </div>
                    </AccordionTrigger>
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteStatementId(statement.id);
                      }}
                      variant="ghost"
                      size="sm"
                      className="text-red-600 hover:text-red-700 hover:bg-red-50 mr-4"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <AccordionContent>
                    <div className="pt-4">
                      {/* Statement Details */}
                      <div className="mb-4 p-4 bg-gray-50 rounded-lg">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                          {statement.periodStart && (
                            <div>
                              <span className="text-gray-600">Period Start:</span>
                              <p className="font-medium">
                                {format(new Date(statement.periodStart), "dd/MM/yyyy")}
                              </p>
                            </div>
                          )}
                          {statement.periodEnd && (
                            <div>
                              <span className="text-gray-600">Period End:</span>
                              <p className="font-medium">
                                {format(new Date(statement.periodEnd), "dd/MM/yyyy")}
                              </p>
                            </div>
                          )}
                          {statement.processedAt && (
                            <div>
                              <span className="text-gray-600">Processed:</span>
                              <p className="font-medium">
                                {format(new Date(statement.processedAt), "dd/MM/yyyy HH:mm")}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Date Range and Action Buttons */}
                      <div className="mb-4 space-y-4">
                        {/* Auto-fetch information */}
                        <div className="p-3 bg-blue-50 rounded-lg flex items-start gap-2">
                          <Info className="h-4 w-4 text-blue-600 mt-0.5" />
                          <div className="text-sm text-blue-900">
                            <p className="font-medium">Automatic Order Fetching</p>
                            <p className="text-blue-700 mt-1">
                              Orders are automatically fetched from BigCommerce and cached locally when you click "Match Orders". 
                              Use "Force Refresh Cache" only if you need to refresh existing cached orders.
                            </p>
                          </div>
                        </div>
                        
                        <div className="flex flex-col sm:flex-row gap-4">
                          <div className="flex items-center gap-2">
                            <Label htmlFor="date-range">Date Range:</Label>
                            <Select value={dateRange} onValueChange={setDateRange}>
                              <SelectTrigger id="date-range" className="w-[180px]">
                                <SelectValue placeholder="Select date range" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="lastMonth">Last Month</SelectItem>
                                <SelectItem value="lastMonthShipped">Last Month (Shipped)</SelectItem>
                                <SelectItem value="last3Months">Last 3 Months</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <Button
                            onClick={() => handleMatchOrders(statement.id)}
                            disabled={matchOrdersMutation.isPending}
                            variant="outline"
                            size="sm"
                            className="flex items-center gap-2"
                          >
                            <RefreshCw className={`h-4 w-4 ${matchOrdersMutation.isPending ? "animate-spin" : ""}`} />
                            Match Orders with BigCommerce
                          </Button>
                          <Button
                            onClick={() => handleFetchOrders(statement.id)}
                            disabled={fetchOrdersMutation.isPending}
                            variant="outline"
                            size="sm"
                            className="flex items-center gap-2"
                          >
                            <RefreshCw className={`h-4 w-4 ${fetchOrdersMutation.isPending ? "animate-spin" : ""}`} />
                            Force Refresh Cache
                          </Button>
                        </div>
                        
                        {/* Custom Date Filtering for Dispatch Dates */}
                        <div className="p-4 bg-gray-50 rounded-lg space-y-3">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              id="use-custom-filter"
                              checked={useCustomDateFilter}
                              onChange={(e) => setUseCustomDateFilter(e.target.checked)}
                              className="h-4 w-4"
                            />
                            <Label htmlFor="use-custom-filter" className="cursor-pointer">
                              Use custom dispatch date filter (only match orders dispatched in specific date range)
                            </Label>
                          </div>
                          
                          {useCustomDateFilter && (
                            <div className="flex flex-col sm:flex-row gap-4 mt-3">
                              <div className="flex-1">
                                <Label htmlFor="filter-start">Dispatch Start Date</Label>
                                <Input
                                  type="date"
                                  id="filter-start"
                                  value={filterStartDate}
                                  onChange={(e) => setFilterStartDate(e.target.value)}
                                  className="mt-1"
                                />
                              </div>
                              <div className="flex-1">
                                <Label htmlFor="filter-end">Dispatch End Date</Label>
                                <Input
                                  type="date"
                                  id="filter-end"
                                  value={filterEndDate}
                                  onChange={(e) => setFilterEndDate(e.target.value)}
                                  className="mt-1"
                                />
                              </div>
                            </div>
                          )}
                          
                          {useCustomDateFilter && filterStartDate && filterEndDate && (
                            <p className="text-sm text-blue-600 mt-2">
                              Will only match orders dispatched between {format(new Date(filterStartDate), "dd/MM/yyyy")} and {format(new Date(filterEndDate), "dd/MM/yyyy")}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Match Results Display */}
                      {matchResults && (
                        <div className="mb-4 space-y-4">
                          {/* Summary */}
                          <div className="p-4 bg-blue-50 rounded-lg">
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <AlertCircle className="h-5 w-5 text-blue-600" />
                                <h3 className="font-semibold text-blue-900">Geat2Go Order Reconciliation Results</h3>
                              </div>
                              {matchResults.unmatchedOrdersList && matchResults.unmatchedOrdersList.length > 0 && (
                                <Button
                                  onClick={handleExportUnmatched}
                                  variant="outline"
                                  size="sm"
                                  className="flex items-center gap-2"
                                >
                                  <Download className="h-4 w-4" />
                                  Export Unmatched ({matchResults.unmatchedOrdersList.length})
                                </Button>
                              )}
                            </div>
                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 text-sm">
                              <div>
                                <span className="text-gray-600">Geat2Go Orders in BC:</span>
                                <p className="font-medium text-lg">{matchResults.orders?.length || 0}</p>
                              </div>
                              <div>
                                <span className="text-gray-600">✓ Found in CSV:</span>
                                <p className="font-medium text-green-600 text-lg">
                                  {matchResults.matchedCount} items ({(() => {
                                    if (matchResults.matchedOrders) {
                                      const uniqueOrders = new Set(matchResults.matchedOrders.map((m: any) => m.order.id.toString()));
                                      return uniqueOrders.size;
                                    }
                                    return 0;
                                  })()} orders)
                                </p>
                              </div>
                              <div>
                                <span className="text-gray-600">✗ NOT in CSV:</span>
                                <p className="font-medium text-orange-600 text-lg">{matchResults.unmatchedOrders}</p>
                              </div>
                              <div>
                                <span className="text-gray-600">CSV not in BC:</span>
                                <p className="font-medium text-red-600 text-lg">{matchResults.csvOrdersNotInBigcommerce || 0}</p>
                              </div>
                              <div>
                                <span className="text-gray-600">CSV Rows:</span>
                                <p className="font-medium">{matchResults.totalTransactions}</p>
                              </div>
                              <div>
                                <span className="text-gray-600">Total Value:</span>
                                <p className="font-bold text-lg">
                                  ${matchResults.orders?.reduce((sum: number, order: any) => 
                                    sum + parseFloat(order.total_inc_tax || 0), 0).toFixed(2) || "0.00"}
                                </p>
                              </div>
                            </div>
                          </div>

                          {/* Matched Orders */}
                          {matchResults.matchedOrders && matchResults.matchedOrders.length > 0 && (() => {
                            // Group matched orders by BigCommerce order ID to show multiple line items together
                            const groupedOrders = new Map();
                            matchResults.matchedOrders.forEach((match: any) => {
                              const orderId = match.order.id.toString();
                              if (!groupedOrders.has(orderId)) {
                                groupedOrders.set(orderId, {
                                  order: match.order,
                                  transactions: []
                                });
                              }
                              groupedOrders.get(orderId).transactions.push(match.transaction);
                            });
                            
                            return (
                              <div>
                                <h4 className="font-semibold mb-2 flex items-center gap-2">
                                  <CheckCircle className="h-4 w-4 text-green-500" />
                                  Matched Orders ({groupedOrders.size}) - {matchResults.matchedOrders.length} Line Items
                                </h4>
                                <Accordion type="single" collapsible className="w-full border rounded-lg">
                                  {Array.from(groupedOrders.entries()).map(([orderId, group]: [string, any], idx: number) => {
                                    const totalCsvAmount = group.transactions.reduce((sum: number, t: any) => sum + parseFloat(t.amount || 0), 0);
                                    return (
                                      <AccordionItem key={idx} value={`matched-${idx}`}>
                                        <AccordionTrigger className="px-4 hover:no-underline">
                                          <div className="flex justify-between items-center w-full pr-4">
                                            <div className="flex items-center gap-3">
                                              <Package className="h-4 w-4 text-green-500" />
                                              <span className="font-medium">Order #{orderId}</span>
                                              <span className="text-sm text-gray-500">
                                                {format(new Date(group.order.date_created), "dd/MM/yyyy")}
                                              </span>
                                              {group.transactions.length > 1 && (
                                                <Badge variant="secondary" className="text-xs">
                                                  {group.transactions.length} items
                                                </Badge>
                                              )}
                                            </div>
                                            <div className="flex items-center gap-3">
                                              <div className="flex items-center gap-1 bg-green-100 px-2 py-1 rounded">
                                                <DollarSign className="h-4 w-4 text-green-700" />
                                                <span className="font-bold text-green-700">${group.order.total_inc_tax}</span>
                                              </div>
                                              <a
                                                href={getBigCommerceOrderUrl(orderId)}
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
                                                <span className="text-gray-700 font-medium">Total Order Value:</span>
                                                <span className="text-xl font-bold text-green-700">${group.order.total_inc_tax}</span>
                                              </div>
                                              <div className="flex items-center justify-between mt-1">
                                                <span className="text-gray-700 text-sm">Total CSV Amount:</span>
                                                <span className="text-lg font-semibold text-green-600">${totalCsvAmount.toFixed(2)}</span>
                                              </div>
                                            </div>
                                            <div>
                                              <span className="text-gray-600">Order Date:</span>
                                              <p className="font-medium">
                                                {format(new Date(group.order.date_created), "dd/MM/yyyy")}
                                              </p>
                                            </div>
                                            <div>
                                              <span className="text-gray-600">Shipment Date:</span>
                                              <p className="font-medium">
                                                {group.order.shipmentDate 
                                                  ? format(new Date(group.order.shipmentDate), "dd/MM/yyyy")
                                                  : "No shipment"}
                                              </p>
                                            </div>
                                            <div>
                                              <span className="text-gray-600">Status:</span>
                                              <p className="font-medium">{group.order.status}</p>
                                            </div>
                                          </div>

                                          {/* CSV Line Items */}
                                          <div className="mt-4">
                                            <h5 className="font-medium text-gray-800 mb-2">CSV Line Items ({group.transactions.length}):</h5>
                                            <div className="space-y-2">
                                              {group.transactions.map((transaction: any, transIdx: number) => (
                                                <div key={transIdx} className="p-3 bg-gray-50 rounded border-l-4 border-green-500">
                                                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm">
                                                    <div>
                                                      <span className="text-gray-600">Product:</span>
                                                      <p className="font-medium">{transaction.description || "-"}</p>
                                                    </div>
                                                    <div>
                                                      <span className="text-gray-600">Customer:</span>
                                                      <p className="font-medium">{transaction.customerName || "-"}</p>
                                                    </div>
                                                    <div>
                                                      <span className="text-gray-600">Line Amount:</span>
                                                      <p className="font-medium text-green-700">${transaction.amount}</p>
                                                    </div>
                                                  </div>
                                                </div>
                                              ))}
                                            </div>
                                          </div>
                                        </AccordionContent>
                                      </AccordionItem>
                                    );
                                  })}
                                </Accordion>
                              </div>
                            );
                          })()}

                          {/* Unmatched Orders (Missing from Upload) */}
                          {matchResults.unmatchedOrdersList && matchResults.unmatchedOrdersList.length > 0 && (
                            <div>
                              <h4 className="font-semibold mb-2 flex items-center gap-2">
                                <XCircle className="h-4 w-4 text-orange-500" />
                                Orders Missing from Upload ({matchResults.unmatchedOrdersList.length})
                              </h4>
                              <Accordion type="single" collapsible className="w-full border rounded-lg">
                                {matchResults.unmatchedOrdersList.map((order: any, idx: number) => (
                                  <AccordionItem key={idx} value={`unmatched-${idx}`}>
                                    <AccordionTrigger className="px-4 hover:no-underline">
                                      <div className="flex justify-between items-center w-full pr-4">
                                        <div className="flex items-center gap-3">
                                          <Package className="h-4 w-4 text-orange-500" />
                                          <span className="font-medium">Order #{order.id}</span>
                                          <span className="text-sm text-gray-500">
                                            {format(new Date(order.date_created), "dd/MM/yyyy")}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-3">
                                          <div className="flex items-center gap-1 bg-orange-100 px-2 py-1 rounded">
                                            <DollarSign className="h-4 w-4 text-orange-700" />
                                            <span className="font-bold text-orange-700">{order.total_inc_tax}</span>
                                          </div>
                                          <a
                                            href={getBigCommerceOrderUrl(order.id.toString())}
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
                                      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                                        <div className="col-span-2 md:col-span-3 p-3 bg-orange-50 rounded mb-2">
                                          <div className="flex items-center justify-between">
                                            <span className="text-gray-700 font-medium">Total Order Value:</span>
                                            <span className="text-xl font-bold text-orange-700">${order.total_inc_tax}</span>
                                          </div>
                                        </div>
                                        <div>
                                          <span className="text-gray-600">Order Date:</span>
                                          <p className="font-medium">
                                            {format(new Date(order.date_created), "dd/MM/yyyy")}
                                          </p>
                                        </div>
                                        <div>
                                          <span className="text-gray-600">Shipment Date:</span>
                                          <p className="font-medium">
                                            {order.shipmentDate 
                                              ? format(new Date(order.shipmentDate), "dd/MM/yyyy")
                                              : "No shipment"}
                                          </p>
                                        </div>
                                        <div>
                                          <span className="text-gray-600">Status:</span>
                                          <p className="font-medium">{order.status}</p>
                                        </div>
                                        <div>
                                          <span className="text-gray-600">Subtotal:</span>
                                          <p className="font-medium">${order.subtotal_inc_tax}</p>
                                        </div>
                                        <div>
                                          <span className="text-gray-600">Shipping:</span>
                                          <p className="font-medium">${order.shipping_cost_inc_tax}</p>
                                        </div>
                                        <div>
                                          <span className="text-gray-600">Tax:</span>
                                          <p className="font-medium">${order.total_tax}</p>
                                        </div>
                                        {order.billing_address && (
                                          <div>
                                            <span className="text-gray-600">Customer:</span>
                                            <p className="font-medium">
                                              {order.billing_address.first_name} {order.billing_address.last_name}
                                            </p>
                                          </div>
                                        )}
                                        {order.shipments && order.shipments.length > 0 && (
                                          <div>
                                            <span className="text-gray-600">Tracking:</span>
                                            <p className="font-medium">
                                              {order.shipments[0].tracking_number || "No tracking"}
                                            </p>
                                          </div>
                                        )}
                                      </div>
                                      <div className="mt-3 p-3 bg-orange-100 rounded">
                                        <p className="text-sm text-orange-800 font-medium">
                                          ⚠️ This order was not found in the uploaded CSV file. 
                                          Please verify if it should be included in the Geat2Go statement.
                                        </p>
                                      </div>
                                    </AccordionContent>
                                  </AccordionItem>
                                ))}
                              </Accordion>
                            </div>
                          )}

                          {/* CSV Orders NOT in BigCommerce (Reverse Matching) */}
                          {matchResults.csvNotInBigcommerceList && matchResults.csvNotInBigcommerceList.length > 0 && (
                            <div>
                              <h4 className="font-semibold mb-2 flex items-center gap-2">
                                <AlertCircle className="h-4 w-4 text-red-500" />
                                CSV Orders NOT in BigCommerce ({matchResults.csvNotInBigcommerceList.length})
                              </h4>
                              <div className="p-4 bg-red-50 rounded-lg mb-2">
                                <p className="text-sm text-red-700">
                                  These orders appear in the Geat2Go CSV statement but were NOT found in BigCommerce. 
                                  This could indicate orders that were deleted, cancelled, or entered incorrectly.
                                </p>
                              </div>
                              <Accordion type="single" collapsible className="w-full border rounded-lg">
                                {matchResults.csvNotInBigcommerceList.map((csvOrder: any, idx: number) => (
                                  <AccordionItem key={idx} value={`csv-not-in-bc-${idx}`}>
                                    <AccordionTrigger className="px-4 hover:no-underline">
                                      <div className="flex justify-between items-center w-full pr-4">
                                        <div className="flex items-center gap-3">
                                          <XCircle className="h-4 w-4 text-red-500" />
                                          <span className="font-medium">CSV Order #{csvOrder.csvOrderId || "Unknown"}</span>
                                          <span className="text-sm text-gray-500">
                                            {csvOrder.supplierDate || "No date"}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-3">
                                          <div className="flex items-center gap-1 bg-red-100 px-2 py-1 rounded">
                                            <DollarSign className="h-4 w-4 text-red-700" />
                                            <span className="font-bold text-red-700">
                                              {csvOrder.netAmount || csvOrder.creditAmount || csvOrder.debitAmount || "0.00"}
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    </AccordionTrigger>
                                    <AccordionContent className="px-4">
                                      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                                        <div className="col-span-2 md:col-span-3 p-3 bg-red-50 rounded mb-2">
                                          <div className="flex items-center justify-between">
                                            <span className="text-gray-700 font-medium">CSV Amount:</span>
                                            <span className="text-xl font-bold text-red-700">
                                              ${csvOrder.netAmount || csvOrder.creditAmount || csvOrder.debitAmount || "0.00"}
                                            </span>
                                          </div>
                                        </div>
                                        {csvOrder.supplierDate && (
                                          <div>
                                            <span className="text-gray-600">Supplier Date:</span>
                                            <p className="font-medium">{csvOrder.supplierDate}</p>
                                          </div>
                                        )}
                                        {csvOrder.supplierReference && (
                                          <div>
                                            <span className="text-gray-600">Reference:</span>
                                            <p className="font-medium">{csvOrder.supplierReference}</p>
                                          </div>
                                        )}
                                        {csvOrder.supplierNote && (
                                          <div>
                                            <span className="text-gray-600">Note:</span>
                                            <p className="font-medium">{csvOrder.supplierNote}</p>
                                          </div>
                                        )}
                                        {csvOrder.paymentMethod && (
                                          <div>
                                            <span className="text-gray-600">Payment Method:</span>
                                            <p className="font-medium">{csvOrder.paymentMethod}</p>
                                          </div>
                                        )}
                                        {csvOrder.debitAmount && (
                                          <div>
                                            <span className="text-gray-600">Debit:</span>
                                            <p className="font-medium">${csvOrder.debitAmount}</p>
                                          </div>
                                        )}
                                        {csvOrder.creditAmount && (
                                          <div>
                                            <span className="text-gray-600">Credit:</span>
                                            <p className="font-medium">${csvOrder.creditAmount}</p>
                                          </div>
                                        )}
                                      </div>
                                    </AccordionContent>
                                  </AccordionItem>
                                ))}
                              </Accordion>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Historical Unmatched Orders Section */}
                      {historicalData && historicalData.unmatchedOrders && historicalData.unmatchedOrders.length > 0 && (
                        <div className="mt-8">
                          <div className="bg-blue-50 p-4 rounded-lg mb-4">
                            <h3 className="text-lg font-semibold text-blue-900 mb-2">
                              📊 Historical Unmatched Orders
                            </h3>
                            <p className="text-sm text-blue-700">
                              These orders were not found in previous CSV uploads across all date ranges.
                            </p>
                          </div>
                          
                          <div className="bg-white rounded-lg border">
                            <Accordion type="single" collapsible className="w-full">
                              {historicalData.unmatchedOrders.map((order: any, idx: number) => (
                                <AccordionItem key={`historical-${idx}`} value={`historical-${idx}`}>
                                  <AccordionTrigger className="px-4 hover:no-underline">
                                    <div className="flex justify-between items-center w-full pr-4">
                                      <div className="flex items-center gap-3">
                                        <Package className="h-4 w-4 text-blue-500" />
                                        <span className="font-medium">Order #{order.bigcommerceOrderId}</span>
                                        <span className="text-sm text-gray-500">
                                          {order.orderDate ? format(new Date(order.orderDate), "dd/MM/yyyy") : "N/A"}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-3">
                                        <div className="flex items-center gap-1 bg-blue-100 px-2 py-1 rounded">
                                          <DollarSign className="h-4 w-4 text-blue-700" />
                                          <span className="font-bold text-blue-700">{order.totalIncTax || "0.00"}</span>
                                        </div>
                                      </div>
                                    </div>
                                  </AccordionTrigger>
                                  <AccordionContent className="px-4">
                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                                      <div>
                                        <span className="text-gray-600">Customer:</span>
                                        <p className="font-medium">{order.customerName || "N/A"}</p>
                                      </div>
                                      <div>
                                        <span className="text-gray-600">Email:</span>
                                        <p className="font-medium">{order.customerEmail || "N/A"}</p>
                                      </div>
                                      <div>
                                        <span className="text-gray-600">Status:</span>
                                        <p className="font-medium">{order.status || "N/A"}</p>
                                      </div>
                                      <div>
                                        <span className="text-gray-600">Upload Date:</span>
                                        <p className="font-medium">
                                          {format(new Date(order.createdAt), "dd/MM/yyyy HH:mm")}
                                        </p>
                                      </div>
                                      {order.trackingNumber && (
                                        <div>
                                          <span className="text-gray-600">Tracking:</span>
                                          <p className="font-medium">{order.trackingNumber}</p>
                                        </div>
                                      )}
                                    </div>
                                    <div className="mt-3 p-3 bg-blue-50 rounded">
                                      <p className="text-sm text-blue-800">
                                        This order was not matched in a previous CSV upload and may need investigation.
                                      </p>
                                    </div>
                                  </AccordionContent>
                                </AccordionItem>
                              ))}
                            </Accordion>
                          </div>
                          
                          {/* Upload History Summary */}
                          {historicalData.uploadHistory && historicalData.uploadHistory.length > 0 && (
                            <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                              <h4 className="font-medium text-gray-700 mb-2">Recent Upload History</h4>
                              <div className="space-y-2">
                                {historicalData.uploadHistory.slice(0, 5).map((upload: any, idx: number) => (
                                  <div key={idx} className="text-sm flex justify-between">
                                    <span className="text-gray-600">
                                      {upload.fileName} - {format(new Date(upload.uploadedAt), "dd/MM/yyyy HH:mm")}
                                    </span>
                                    <span className="text-gray-700">
                                      Matched: <span className="font-medium text-green-600">{upload.matchedCount}</span> | 
                                      Unmatched: <span className="font-medium text-orange-600">{upload.unmatchedCount}</span>
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Original Transactions Table (shown when no match results) */}
                      {!matchResults && (
                        transactionsLoading ? (
                          <div className="text-center py-4">Loading transactions...</div>
                        ) : transactions.length === 0 ? (
                          <div className="text-center py-4 text-gray-500">No transactions found</div>
                        ) : (
                          <div className="overflow-x-auto">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Dispatch Date</TableHead>
                                  <TableHead>Supplier Invoice #</TableHead>
                                  <TableHead>Customer</TableHead>
                                  <TableHead>Product</TableHead>
                                  <TableHead>Amount</TableHead>
                                  <TableHead>Status</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {transactions.map((transaction) => (
                                  <TableRow key={transaction.id}>
                                    <TableCell>
                                      {format(new Date(transaction.transactionDate), "dd/MM/yyyy")}
                                    </TableCell>
                                    <TableCell className="font-medium">
                                      {transaction.orderId || "-"}
                                    </TableCell>
                                    <TableCell>{transaction.customerName || "-"}</TableCell>
                                    <TableCell>{transaction.description || "-"}</TableCell>
                                    <TableCell className="font-medium">
                                      ${parseFloat(transaction.amount).toFixed(2)}
                                    </TableCell>
                                    <TableCell>
                                      {transaction.matched ? (
                                        <Badge className="bg-green-500 text-white">Matched</Badge>
                                      ) : (
                                        <Badge className="bg-gray-400 text-white">Unmatched</Badge>
                                      )}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        )
                      )}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}
        </CardContent>
      </Card>

      <div className="mt-8">
        <Link href="/admin-tools">
          <Button variant="ghost">← Back to Admin Tools</Button>
        </Link>
      </div>

      {/* Delete Confirmation Dialogs */}
      <AlertDialog open={deleteStatementId !== null} onOpenChange={() => setDeleteStatementId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this statement and all associated transactions. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteStatementId && deleteStatementMutation.mutate(deleteStatementId)}
              className="bg-red-600 hover:bg-red-700"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showDeleteAllDialog} onOpenChange={setShowDeleteAllDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete All Statements?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete ALL Geat2Go statements and their associated data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteAllStatementsMutation.mutate()}
              className="bg-red-600 hover:bg-red-700"
            >
              Delete All
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}