import React, { useState, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Download, Upload, Filter, FileSpreadsheet, Loader2, CheckCircle, XCircle, Home, ExternalLink } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { Link } from 'wouter';
import { format, parseISO } from 'date-fns';

interface OrderStatusItem {
  id: number;
  batchId: string;
  invoiceId: string;
  orderId: string;
  customerGroupId?: string;
  companyName?: string;
  issuedAt?: string;
  dueDate?: string;
  currency?: string;
  invoiceTotal?: number;
  amountDue?: number;
  status?: string;
  channel?: string;
  orderFound: boolean;
  orderData?: any;
  uploadedAt: string;
}

interface OrderStatusBatch {
  id: number;
  batchId: string;
  fileName: string;
  totalItems: number;
  processedItems: number;
  foundOrders: number;
  isCompleted?: boolean;
  completedBy?: number;
  completedAt?: string;
  uploadedBy?: number;
  createdAt: string;
}

export default function OrderStatus() {
  const [step, setStep] = useState(1);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [issuedDateFilter, setIssuedDateFilter] = useState<string>('');
  const [dueDateFilter, setDueDateFilter] = useState<string>('');
  const [sortField, setSortField] = useState<string>('orderId');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch batches
  const { data: batchesData, isLoading: batchesLoading } = useQuery({
    queryKey: ['/api/admin/order-status-batches'],
    enabled: step >= 2
  });

  // Fetch items for selected batch
  const { data: itemsData, isLoading: itemsLoading } = useQuery({
    queryKey: [`/api/admin/order-status-items/${selectedBatchId}`],
    enabled: !!selectedBatchId
  });

  // Upload CSV mutation
  const uploadCsvMutation = useMutation({
    mutationFn: async ({ csvContent, fileName }: { csvContent: string; fileName: string }) => {
      try {
        const response = await fetch('/api/admin/order-status-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ csvContent, fileName })
        });
        
        const responseText = await response.text();
        console.log('Response status:', response.status);
        console.log('Response headers:', response.headers.get('content-type'));
        console.log('Response text:', responseText);
        
        if (!response.ok) {
          throw new Error(`Server error: ${response.status} - ${responseText}`);
        }
        
        try {
          return JSON.parse(responseText);
        } catch (parseError) {
          console.error('JSON parse error:', parseError);
          throw new Error(`Invalid JSON response: ${responseText.substring(0, 200)}`);
        }
      } catch (error) {
        console.error('Upload error:', error);
        throw error;
      }
    },
    onSuccess: (data) => {
      toast({
        title: "Success", 
        description: `Processed ${data.totalItems} order records. Found ${data.foundOrders} matching orders.`
      });
      setSelectedBatchId(data.batchId);
      setStep(2);
      queryClient.invalidateQueries({ queryKey: ['/api/admin/order-status-batches'] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to process CSV",
        variant: "destructive"
      });
    }
  });

  const handleFileUpload = async (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      const csvContent = e.target?.result as string;
      uploadCsvMutation.mutate({ csvContent, fileName: file.name });
    };
    reader.readAsText(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCsvFile(file);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'N/A';
    try {
      // Handle various date formats from CSV
      const date = new Date(dateString);
      return isNaN(date.getTime()) ? dateString : format(date, 'MMM dd, yyyy');
    } catch (error) {
      return dateString;
    }
  };

  const formatCurrency = (amount?: number | string | null, currency?: string) => {
    if (!amount) return 'N/A';
    const numAmount = typeof amount === 'string' ? parseFloat(amount) : amount;
    if (isNaN(numAmount)) return 'N/A';
    return `$${numAmount.toFixed(2)}`;
  };

  const getBigCommerceOrderUrl = (orderId: string) => {
    // Construct BigCommerce admin URL
    return `https://store-j1nsp1e.mybigcommerce.com/manage/orders/${orderId}`;
  };

  const getFilteredAndSortedItems = (items: OrderStatusItem[]) => {
    if (!items) return [];

    let filtered = items;

    // Apply filters
    if (statusFilter !== 'all') {
      filtered = filtered.filter(item => item.status === statusFilter);
    }

    if (orderStatusFilter !== 'all') {
      filtered = filtered.filter(item => item.orderData?.orderStatus === orderStatusFilter);
    }

    if (issuedDateFilter) {
      filtered = filtered.filter(item => {
        if (!item.issuedAt) return false;
        const itemDate = new Date(item.issuedAt);
        const filterDate = new Date(issuedDateFilter);
        // Show items issued BEFORE or on the selected date (to find overdue items)
        return itemDate <= filterDate;
      });
    }

    if (dueDateFilter) {
      filtered = filtered.filter(item => {
        if (!item.dueDate) return false;
        const itemDate = new Date(item.dueDate);
        const filterDate = new Date(dueDateFilter);
        // Show items due BEFORE or on the selected date (to find overdue items)
        return itemDate <= filterDate;
      });
    }

    // Apply sorting
    filtered.sort((a, b) => {
      let aValue, bValue;

      switch (sortField) {
        case 'orderId':
          aValue = parseInt(a.orderId) || 0;
          bValue = parseInt(b.orderId) || 0;
          break;
        case 'companyName':
          aValue = a.companyName || '';
          bValue = b.companyName || '';
          break;
        case 'status':
          aValue = a.status || '';
          bValue = b.status || '';
          break;
        case 'issuedAt':
          aValue = new Date(a.issuedAt || 0);
          bValue = new Date(b.issuedAt || 0);
          break;
        case 'dueDate':
          aValue = new Date(a.dueDate || 0);
          bValue = new Date(b.dueDate || 0);
          break;
        case 'orderDate':
          aValue = a.orderData?.dateCreated ? new Date(a.orderData.dateCreated) : new Date(0);
          bValue = b.orderData?.dateCreated ? new Date(b.orderData.dateCreated) : new Date(0);
          break;
        case 'invoiceTotal':
          aValue = parseFloat(String(a.invoiceTotal || '0'));
          bValue = parseFloat(String(b.invoiceTotal || '0'));
          break;
        default:
          aValue = a.orderId;
          bValue = b.orderId;
      }

      if (sortDirection === 'asc') {
        return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
      } else {
        return aValue > bValue ? -1 : aValue < bValue ? 1 : 0;
      }
    });

    return filtered;
  };

  const uniqueStatuses = itemsData && Array.isArray(itemsData) ? Array.from(new Set((itemsData as OrderStatusItem[]).map((item: OrderStatusItem) => item.status).filter(Boolean))) as string[] : [];
  const uniqueOrderStatuses = itemsData && Array.isArray(itemsData) ? Array.from(new Set((itemsData as OrderStatusItem[]).map((item: OrderStatusItem) => item.orderData?.orderStatus).filter(Boolean))) as string[] : [];

  const exportToCSV = () => {
    if (!itemsData || !Array.isArray(itemsData)) return;
    
    const filteredItems = getFilteredAndSortedItems(itemsData as OrderStatusItem[]);
    
    // CSV headers
    const headers = [
      'Invoice ID',
      'Order ID', 
      'Customer Group ID',
      'Company Name',
      'Price',
      'Currency',
      'Issued At',
      'Due Date',
      'Invoice Status',
      'Channel',
      'BigCommerce Status',
      'Order Found',
      'Order Date'
    ];
    
    // Convert items to CSV rows
    const csvRows = filteredItems.map(item => [
      item.invoiceId || '',
      item.orderId || '',
      item.customerGroupId || '',
      item.companyName || '',
      item.invoiceTotal || '',
      item.currency || '',
      item.issuedAt || '',
      item.dueDate || '',
      item.status || '',
      item.channel || '',
      item.orderData?.orderStatus || 'Unknown',
      item.orderFound ? 'Yes' : 'No',
      item.orderData?.dateCreated ? format(new Date(item.orderData.dateCreated), 'dd/MM/yyyy') : 'N/A'
    ]);
    
    // Combine headers and rows
    const csvContent = [headers, ...csvRows]
      .map(row => row.map(field => `"${field}"`).join(','))
      .join('\n');
    
    // Create and download file
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `order-status-export-${format(new Date(), 'yyyy-MM-dd-HH-mm')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Order Status</h1>
              <p className="text-gray-600">Upload CSV files to check order status, dates, and company information</p>
            </div>
            <Link href="/admin-tools">
              <Button variant="outline">
                <Home className="h-4 w-4 mr-2" />
                Back to Admin Tools
              </Button>
            </Link>
          </div>
        </div>

        {/* Step 1: CSV Upload */}
        {step === 1 && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Upload className="h-5 w-5 mr-2" />
                Upload CSV File
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="csvFile">Select CSV file with order status data</Label>
                <div className="mt-2">
                  <Input
                    ref={fileInputRef}
                    id="csvFile"
                    type="file"
                    accept=".csv"
                    onChange={handleFileChange}
                  />
                </div>
              </div>
              
              <Alert>
                <FileSpreadsheet className="h-4 w-4" />
                <AlertDescription>
                  Expected CSV columns: Invoice ID, Order ID, Customer Group ID, Company Name, Issued At, Due Date, Currency, Invoice Total, Amount Due, Status, Channel
                </AlertDescription>
              </Alert>

              <Button 
                onClick={() => csvFile && handleFileUpload(csvFile)}
                disabled={!csvFile || uploadCsvMutation.isPending}
                className="w-full"
              >
                {uploadCsvMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Processing CSV...
                  </>
                ) : (
                  <>
                    <Upload className="mr-2 h-4 w-4" />
                    Process CSV File
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Step 2: Results */}
        {step >= 2 && (
          <div className="space-y-6">
            {/* Batch Selection */}
            <Card>
              <CardHeader>
                <CardTitle>Processing Batches</CardTitle>
              </CardHeader>
              <CardContent>
                {batchesLoading ? (
                  <div className="flex items-center justify-center p-4">
                    <Loader2 className="h-6 w-6 animate-spin mr-2" />
                    Loading batches...
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(batchesData as OrderStatusBatch[])?.map((batch: OrderStatusBatch) => (
                      <div
                        key={batch.id}
                        className={`p-3 border rounded-lg cursor-pointer hover:bg-gray-50 ${
                          selectedBatchId === batch.batchId ? 'border-blue-500 bg-blue-50' : ''
                        }`}
                        onClick={() => setSelectedBatchId(batch.batchId)}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-medium">{batch.fileName}</div>
                            <div className="text-sm text-gray-500">
                              {batch.totalItems} items • {batch.foundOrders} orders found
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm text-gray-500">
                              {format(new Date(batch.createdAt), 'MMM dd, yyyy HH:mm')}
                            </div>
                            <Badge variant={batch.isCompleted ? 'default' : 'secondary'}>
                              {batch.isCompleted ? 'Completed' : 'Processing'}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Filters and Results */}
            {selectedBatchId && (
              <div className="space-y-4">
                {/* Filters */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center">
                      <Filter className="h-5 w-5 mr-2" />
                      Filters & Sorting
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
                      <div>
                        <Label htmlFor="statusFilter">Invoice Status</Label>
                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                          <SelectTrigger>
                            <SelectValue placeholder="All statuses" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All statuses</SelectItem>
                            {uniqueStatuses.map((status: string) => (
                              <SelectItem key={status} value={status}>{status}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div>
                        <Label htmlFor="orderStatusFilter">Order Status</Label>
                        <Select value={orderStatusFilter} onValueChange={setOrderStatusFilter}>
                          <SelectTrigger>
                            <SelectValue placeholder="All order statuses" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All order statuses</SelectItem>
                            {uniqueOrderStatuses.map((status: string) => (
                              <SelectItem key={status} value={status}>{status}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div>
                        <Label htmlFor="issuedDateFilter">Issued Before (Overdue)</Label>
                        <Input
                          id="issuedDateFilter"
                          type="date"
                          value={issuedDateFilter}
                          onChange={(e) => setIssuedDateFilter(e.target.value)}
                        />
                      </div>

                      <div>
                        <Label htmlFor="dueDateFilter">Due Before (Overdue)</Label>
                        <Input
                          id="dueDateFilter"
                          type="date"
                          value={dueDateFilter}
                          onChange={(e) => setDueDateFilter(e.target.value)}
                        />
                      </div>

                      <div>
                        <Label htmlFor="sortField">Sort By</Label>
                        <Select value={sortField} onValueChange={setSortField}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="orderId">Order Number</SelectItem>
                            <SelectItem value="companyName">Company Name</SelectItem>
                            <SelectItem value="status">Status</SelectItem>
                            <SelectItem value="issuedAt">Issued Date</SelectItem>
                            <SelectItem value="dueDate">Due Date</SelectItem>
                            <SelectItem value="orderDate">Order Date</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div>
                        <Label htmlFor="sortDirection">Direction</Label>
                        <Select value={sortDirection} onValueChange={(value: 'asc' | 'desc') => setSortDirection(value)}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="asc">Ascending</SelectItem>
                            <SelectItem value="desc">Descending</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="mt-4 flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setStatusFilter('all');
                          setOrderStatusFilter('all');
                          setIssuedDateFilter('');
                          setDueDateFilter('');
                          setSortField('orderId');
                          setSortDirection('asc');
                        }}
                      >
                        Clear Filters
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Results */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <span>Order Status Results</span>
                      <div className="flex items-center gap-2">
                        {itemsData && Array.isArray(itemsData) && (
                          <Badge variant="outline">
                            {getFilteredAndSortedItems(itemsData as OrderStatusItem[]).length} of {itemsData.length} orders
                          </Badge>
                        )}
                        {itemsData && Array.isArray(itemsData) && itemsData.length > 0 && (
                          <Button onClick={exportToCSV} size="sm" variant="outline">
                            <Download className="h-4 w-4 mr-2" />
                            Export CSV
                          </Button>
                        )}
                      </div>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {itemsLoading ? (
                      <div className="flex items-center justify-center p-8">
                        <Loader2 className="h-6 w-6 animate-spin mr-2" />
                        Loading order data...
                      </div>
                    ) : itemsData && Array.isArray(itemsData) && itemsData.length > 0 ? (
                      <Accordion type="multiple" className="w-full space-y-2">
                        {getFilteredAndSortedItems(itemsData as OrderStatusItem[]).map((item: OrderStatusItem) => (
                          <AccordionItem key={item.id} value={item.id.toString()} className="border rounded-lg">
                            <AccordionTrigger className="p-4 hover:no-underline hover:bg-gray-50">
                              <div className="flex items-center justify-between w-full mr-4">
                                <div className="grid grid-cols-2 md:grid-cols-6 gap-4 text-left w-full">
                                  <div>
                                    <div className="text-sm text-gray-500">Order Number</div>
                                    <div className="font-medium flex items-center">
                                      <a
                                        href={getBigCommerceOrderUrl(item.orderId)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-blue-600 hover:text-blue-800 flex items-center"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        {item.orderId}
                                        <ExternalLink className="h-3 w-3 ml-1" />
                                      </a>
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-sm text-gray-500">Order Status</div>
                                    <div className="font-medium">
                                      {item.orderData?.orderStatus || 'Unknown'}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-sm text-gray-500">Company Name</div>
                                    <div className="font-medium">{item.companyName || 'N/A'}</div>
                                  </div>
                                  <div>
                                    <div className="text-sm text-gray-500">Price</div>
                                    <div className="font-medium">{formatCurrency(item.invoiceTotal, item.currency)}</div>
                                  </div>
                                  <div>
                                    <div className="text-sm text-gray-500">Issued At</div>
                                    <div className="font-medium">{item.issuedAt || 'N/A'}</div>
                                  </div>
                                  <div>
                                    <div className="text-sm text-gray-500">Due Date</div>
                                    <div className="font-medium">{item.dueDate || 'N/A'}</div>
                                  </div>
                                </div>
                                <div className="flex items-center space-x-2">
                                  {item.orderFound ? (
                                    <Badge variant="default">
                                      <CheckCircle className="h-3 w-3 mr-1" />
                                      Found
                                    </Badge>
                                  ) : (
                                    <Badge variant="destructive">
                                      <XCircle className="h-3 w-3 mr-1" />
                                      Not Found
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </AccordionTrigger>
                            <AccordionContent className="p-4 pt-0">
                              <div className="bg-gray-50 rounded-lg p-4 space-y-4">
                                {/* CSV Data */}
                                <div>
                                  <h4 className="font-medium text-gray-900 mb-2">Invoice Details</h4>
                                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                                    <div>
                                      <span className="text-gray-500">Invoice ID:</span>
                                      <div className="font-medium">{item.invoiceId}</div>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">Status:</span>
                                      <div className="font-medium">{item.status || 'N/A'}</div>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">Invoice Total:</span>
                                      <div className="font-medium">{formatCurrency(item.invoiceTotal, item.currency)}</div>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">Amount Due:</span>
                                      <div className="font-medium">{formatCurrency(item.amountDue, item.currency)}</div>
                                    </div>
                                  </div>
                                </div>

                                {/* Order Items */}
                                {item.orderFound && item.orderData?.items && (
                                  <div>
                                    <h4 className="font-medium text-gray-900 mb-2">Order Items</h4>
                                    <div className="bg-white rounded-lg border divide-y">
                                      {item.orderData.items.map((orderItem: any, idx: number) => (
                                        <div key={idx} className="p-3">
                                          <div className="flex items-center justify-between">
                                            <div>
                                              <div className="font-medium">{orderItem.name}</div>
                                              <div className="text-sm text-gray-500">SKU: {orderItem.sku}</div>
                                            </div>
                                            <div className="text-right">
                                              <div className="font-medium">Qty: {orderItem.quantity}</div>
                                              {orderItem.price_inc_tax && (
                                                <div className="text-sm text-gray-500">
                                                  ${(typeof orderItem.price_inc_tax === 'string' ? parseFloat(orderItem.price_inc_tax) : orderItem.price_inc_tax).toFixed(2)}
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Customer Information */}
                                {item.orderFound && item.orderData && (
                                  <div>
                                    <h4 className="font-medium text-gray-900 mb-2">Customer Information</h4>
                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                                      <div>
                                        <span className="text-gray-500">Customer:</span>
                                        <div className="font-medium">{item.orderData.customerName}</div>
                                      </div>
                                      <div>
                                        <span className="text-gray-500">Email:</span>
                                        <div className="font-medium">{item.orderData.customerEmail}</div>
                                      </div>
                                      <div>
                                        <span className="text-gray-500">Total:</span>
                                        <div className="font-medium">
                                          {item.orderData.orderTotal ? `$${(typeof item.orderData.orderTotal === 'string' ? parseFloat(item.orderData.orderTotal) : item.orderData.orderTotal).toFixed(2)}` : 'N/A'}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </AccordionContent>
                          </AccordionItem>
                        ))}
                      </Accordion>
                    ) : (
                      <div className="text-center py-8 text-gray-500">
                        No order data found for this batch.
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}