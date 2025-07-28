import { useState, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Loader2, Upload, FileSpreadsheet, AlertCircle, Package, CheckCircle, ArrowUpDown, Filter, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface ConsignmentData {
  consignmentId: string;
  trackingId: string;
  declaredWeight: number;
  actualWeight: number;
  difference: number;
  orderId?: string;
  orderNumber?: string;
  customerName?: string;
  customerEmail?: string;
  carrier?: string;
  trackingNumber?: string;
  shipmentData?: any;
  orderData?: any;
  products?: any[];
  isChecked?: boolean;
  notFound?: boolean;
  error?: boolean;
}

export default function APManifestCorrection() {
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [shipmentsFile, setShipmentsFile] = useState<File | null>(null);
  const [uploadedData, setUploadedData] = useState<ConsignmentData[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [useFastProcessing, setUseFastProcessing] = useState(false);
  const [sortField, setSortField] = useState<string>('difference');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [filterValue, setFilterValue] = useState('');
  const [filterField, setFilterField] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'table' | 'accordion'>('table');

  if (!isAuthenticated || user?.role !== 'admin') {
    window.location.href = '/';
    return null;
  }

  // Query to get checked status for orders
  const { data: checkedOrders = {} } = useQuery({
    queryKey: ['/api/admin/ap-manifest-checked'],
    enabled: uploadedData.length > 0
  });

  // Mutation to update checked status
  const updateCheckedMutation = useMutation({
    mutationFn: async ({ orderId, isChecked }: { orderId: string; isChecked: boolean }) => {
      const response = await fetch('/api/admin/ap-manifest-checked', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, isChecked })
      });
      if (!response.ok) throw new Error('Failed to update checked status');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/ap-manifest-checked'] });
    }
  });

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = event.target.files?.[0];
    if (uploadedFile && uploadedFile.type === 'text/csv') {
      setFile(uploadedFile);
    } else {
      toast({
        title: "Invalid File",
        description: "Please upload a CSV file",
        variant: "destructive"
      });
    }
  };

  const processCSV = async () => {
    if (!file) return;

    setIsProcessing(true);

    try {
      // Read file content
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const csvContent = e.target?.result as string;
          
          // Prepare request based on processing mode
          let shipmentsContent = null;
          if (useFastProcessing && shipmentsFile) {
            const shipmentsReader = new FileReader();
            shipmentsContent = await new Promise((resolve) => {
              shipmentsReader.onload = (e) => resolve(e.target?.result as string);
              shipmentsReader.readAsText(shipmentsFile);
            });
          }
          
          const endpoint = useFastProcessing && shipmentsContent 
            ? '/api/admin/ap-manifest-fast' 
            : '/api/admin/ap-manifest-process';
          
          const body = useFastProcessing && shipmentsContent 
            ? { csvContent, shipmentsCsvContent: shipmentsContent }
            : { csvContent };
          
          const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(body)
          });

          if (!response.ok) {
            throw new Error('Failed to process CSV');
          }

          const data = await response.json();
          setUploadedData(data.consignments || []);
          
          toast({
            title: "Processing Complete",
            description: `Found ${data.consignments?.length || 0} consignments with weight discrepancies`
          });
        } catch (error) {
          console.error('Error processing CSV:', error);
          toast({
            title: "Processing Failed",
            description: error instanceof Error ? error.message : "Failed to process CSV file",
            variant: "destructive"
          });
        } finally {
          setIsProcessing(false);
        }
      };
      
      reader.onerror = () => {
        toast({
          title: "File Read Error",
          description: "Failed to read the CSV file",
          variant: "destructive"
        });
        setIsProcessing(false);
      };
      
      reader.readAsText(file);
    } catch (error) {
      console.error('Error reading file:', error);
      toast({
        title: "File Error",
        description: "Failed to read the file",
        variant: "destructive"
      });
      setIsProcessing(false);
    }
  };

  const handleCheckboxChange = (orderId: string, isChecked: boolean) => {
    updateCheckedMutation.mutate({ orderId, isChecked });
  };

  const formatWeight = (weight: number) => {
    return weight ? `${weight.toFixed(2)} kg` : 'N/A';
  };

  // Filter and sort the data
  const filteredAndSortedData = useMemo(() => {
    let filtered = uploadedData;

    // Apply filter
    if (filterValue) {
      const searchValue = filterValue.toLowerCase();
      filtered = uploadedData.filter(item => {
        if (filterField === 'all') {
          return (
            item.consignmentId?.toLowerCase().includes(searchValue) ||
            item.orderId?.toLowerCase().includes(searchValue) ||
            item.orderName?.toLowerCase().includes(searchValue) ||
            item.trackingNumber?.toLowerCase().includes(searchValue) ||
            item.trackingId?.toLowerCase().includes(searchValue)
          );
        } else if (filterField === 'consignment') {
          return item.consignmentId?.toLowerCase().includes(searchValue);
        } else if (filterField === 'order') {
          return item.orderId?.toLowerCase().includes(searchValue);
        } else if (filterField === 'customer') {
          return item.orderName?.toLowerCase().includes(searchValue);
        } else if (filterField === 'tracking') {
          return item.trackingNumber?.toLowerCase().includes(searchValue) || 
                 item.trackingId?.toLowerCase().includes(searchValue);
        } else if (filterField === 'weight') {
          const weight = parseFloat(searchValue);
          if (!isNaN(weight)) {
            return item.declaredWeight === weight || item.actualWeight === weight;
          }
        } else if (filterField === 'difference') {
          const diff = parseFloat(searchValue);
          if (!isNaN(diff)) {
            return Math.abs(item.difference - diff) < 0.01;
          }
        }
        return true;
      });
    }

    // Apply sort
    return filtered.sort((a, b) => {
      let aValue: any;
      let bValue: any;

      switch (sortField) {
        case 'consignment':
          aValue = a.consignmentId || '';
          bValue = b.consignmentId || '';
          break;
        case 'order':
          aValue = a.orderId || '';
          bValue = b.orderId || '';
          break;
        case 'customer':
          aValue = a.orderName || '';
          bValue = b.orderName || '';
          break;
        case 'declared':
          aValue = a.declaredWeight;
          bValue = b.declaredWeight;
          break;
        case 'actual':
          aValue = a.actualWeight;
          bValue = b.actualWeight;
          break;
        case 'difference':
          aValue = Math.abs(a.difference);
          bValue = Math.abs(b.difference);
          break;
        default:
          return 0;
      }

      if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }, [uploadedData, filterValue, filterField, sortField, sortDirection]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">AP Manifest Correction Fee</h1>
          <p className="text-gray-600 mt-2">Upload Australia Post weight discrepancy reports and reconcile with orders</p>
        </div>

        {/* Step 1: AP Manifest Upload */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">1</span>
              Upload AP Manifest Fee Correction Detail CSV
            </CardTitle>
            <CardDescription>
              Upload the manifest_fee_correction_detail.csv file from Australia Post containing consignments with weight discrepancies
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="manifest-upload">Select manifest_fee_correction_detail.csv</Label>
              <Input
                id="manifest-upload"
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                disabled={isProcessing}
                placeholder="Choose manifest_fee_correction_detail.csv"
              />
              <p className="text-sm text-gray-600">
                This file contains consignment IDs, tracking numbers, declared weights, and actual weights from Australia Post
              </p>
            </div>

            {file && (
              <div className="p-4 bg-red-50 rounded-lg border border-red-200">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5 text-red-600" />
                  <span className="font-medium text-red-900">{file.name}</span>
                  <CheckCircle className="h-4 w-4 text-green-600 ml-auto" />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Step 2: BigCommerce Shipments Upload */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="bg-blue-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">2</span>
              Upload BigCommerce Shipments Export CSV (Optional - For Fast Processing)
            </CardTitle>
            <CardDescription>
              Upload the current orders shipments export from BigCommerce for instant order matching without API calls
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center space-x-2 mb-3">
              <Checkbox 
                id="fast-processing" 
                checked={useFastProcessing}
                onCheckedChange={(checked) => setUseFastProcessing(checked as boolean)}
              />
              <Label htmlFor="fast-processing" className="text-sm font-medium">
                Enable Fast Processing (Recommended)
              </Label>
            </div>
            
            {useFastProcessing ? (
              <div className="space-y-2">
                <Label htmlFor="shipments-upload">Select BigCommerce Shipments Export CSV</Label>
                <Input
                  id="shipments-upload"
                  type="file"
                  accept=".csv"
                  onChange={(e) => setShipmentsFile(e.target.files?.[0] || null)}
                />
                <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
                  <p className="text-sm text-blue-700 font-medium mb-2">How to export from BigCommerce:</p>
                  <ol className="text-xs text-blue-600 space-y-1 ml-4 list-decimal">
                    <li>Go to Orders → Export</li>
                    <li>Select "Shipments" as export type</li>
                    <li>Choose date range covering your manifest period</li>
                    <li>Download and upload the CSV file here</li>
                  </ol>
                </div>
                
                {shipmentsFile && (
                  <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="h-5 w-5 text-blue-600" />
                      <span className="font-medium text-blue-900">{shipmentsFile.name}</span>
                      <CheckCircle className="h-4 w-4 text-green-600 ml-auto" />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-amber-50 p-3 rounded-lg border border-amber-200">
                <p className="text-sm text-amber-700">
                  Without fast processing, the system will search BigCommerce API for each consignment. This may take several minutes and could hang on large files.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Step 3: Process */}
        {file && (
          <Card className="mb-8">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="bg-green-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">3</span>
                Process Manifest
              </CardTitle>
              <CardDescription>
                Cross-reference AP manifest with BigCommerce orders to identify weight discrepancies
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button 
                onClick={processCSV} 
                disabled={isProcessing || (useFastProcessing && !shipmentsFile)}
                className="w-full"
                size="lg"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {useFastProcessing ? 'Fast Processing with Shipments...' : 'Processing with API Search...'}
                  </>
                ) : (
                  <>
                    <Upload className="mr-2 h-4 w-4" />
                    {useFastProcessing ? 'Fast Process with Shipments' : 'Process Manifest (Slow API Search)'}
                  </>
                )}
              </Button>
              
              {useFastProcessing && !shipmentsFile && (
                <p className="text-sm text-red-600 mt-2 text-center">
                  Please upload BigCommerce shipments CSV to enable fast processing
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {uploadedData.length > 0 && (
          <Card>
            <CardHeader>
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                  <CardTitle>Weight Discrepancy Report</CardTitle>
                  <CardDescription>
                    {filteredAndSortedData.length} consignments with weight differences
                    {uploadedData.filter(c => c.notFound).length > 0 && (
                      <span className="text-amber-600 ml-2">
                        ({uploadedData.filter(c => c.notFound).length} without matching orders)
                      </span>
                    )}
                  </CardDescription>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant={viewMode === 'table' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setViewMode('table')}
                  >
                    Table View
                  </Button>
                  <Button
                    variant={viewMode === 'accordion' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setViewMode('accordion')}
                  >
                    Accordion View
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {/* Filter Controls */}
              <div className="mb-6 flex flex-col md:flex-row gap-4">
                <div className="flex-1">
                  <div className="relative">
                    <Input
                      placeholder="Filter results..."
                      value={filterValue}
                      onChange={(e) => setFilterValue(e.target.value)}
                      className="pr-8"
                    />
                    {filterValue && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="absolute right-2 top-1/2 transform -translate-y-1/2 h-6 w-6 p-0"
                        onClick={() => setFilterValue('')}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
                <Select value={filterField} onValueChange={setFilterField}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Filter by..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Fields</SelectItem>
                    <SelectItem value="consignment">Consignment ID</SelectItem>
                    <SelectItem value="order">Order Number</SelectItem>
                    <SelectItem value="customer">Customer Name</SelectItem>
                    <SelectItem value="tracking">Tracking Number</SelectItem>
                    <SelectItem value="weight">Weight</SelectItem>
                    <SelectItem value="difference">Difference</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {viewMode === 'table' ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[50px]">
                          <Checkbox
                            checked={filteredAndSortedData.every(item => 
                              checkedOrders[item.orderId || ''] || false
                            )}
                            onCheckedChange={(checked) => {
                              filteredAndSortedData.forEach(item => {
                                if (item.orderId) {
                                  handleCheckboxChange(item.orderId, checked as boolean);
                                }
                              });
                            }}
                          />
                        </TableHead>
                        <TableHead 
                          className="cursor-pointer hover:bg-gray-50"
                          onClick={() => handleSort('consignment')}
                        >
                          <div className="flex items-center gap-1">
                            Consignment ID
                            <ArrowUpDown className="h-4 w-4" />
                          </div>
                        </TableHead>
                        <TableHead 
                          className="cursor-pointer hover:bg-gray-50"
                          onClick={() => handleSort('order')}
                        >
                          <div className="flex items-center gap-1">
                            Order #
                            <ArrowUpDown className="h-4 w-4" />
                          </div>
                        </TableHead>
                        <TableHead 
                          className="cursor-pointer hover:bg-gray-50"
                          onClick={() => handleSort('customer')}
                        >
                          <div className="flex items-center gap-1">
                            Customer
                            <ArrowUpDown className="h-4 w-4" />
                          </div>
                        </TableHead>
                        <TableHead 
                          className="cursor-pointer hover:bg-gray-50"
                          onClick={() => handleSort('declared')}
                        >
                          <div className="flex items-center gap-1">
                            Declared
                            <ArrowUpDown className="h-4 w-4" />
                          </div>
                        </TableHead>
                        <TableHead 
                          className="cursor-pointer hover:bg-gray-50"
                          onClick={() => handleSort('actual')}
                        >
                          <div className="flex items-center gap-1">
                            Actual
                            <ArrowUpDown className="h-4 w-4" />
                          </div>
                        </TableHead>
                        <TableHead 
                          className="cursor-pointer hover:bg-gray-50"
                          onClick={() => handleSort('difference')}
                        >
                          <div className="flex items-center gap-1">
                            Difference
                            <ArrowUpDown className="h-4 w-4" />
                          </div>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredAndSortedData.map((consignment, index) => {
                        const isChecked = checkedOrders[consignment.orderId || ''] || false;
                        
                        return (
                          <TableRow key={consignment.consignmentId || index}>
                            <TableCell>
                              <Checkbox
                                checked={isChecked}
                                onCheckedChange={(checked) => 
                                  handleCheckboxChange(consignment.orderId || '', checked as boolean)
                                }
                                disabled={!consignment.orderId}
                              />
                            </TableCell>
                            <TableCell className="font-medium">
                              {consignment.consignmentId}
                              {consignment.trackingNumber && consignment.trackingNumber !== consignment.consignmentId && (
                                <div className="text-xs text-gray-500">
                                  Tracking: {consignment.trackingNumber}
                                </div>
                              )}
                            </TableCell>
                            <TableCell>
                              {consignment.orderNumber || consignment.orderId ? (
                                <span className="text-blue-600">#{consignment.orderNumber || consignment.orderId}</span>
                              ) : (
                                <Badge variant="outline" className="bg-amber-50 text-amber-700">
                                  No Order Found
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              {consignment.customerName || (
                                <span className="text-gray-400">-</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="bg-red-50">
                                {formatWeight(consignment.declaredWeight)}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="bg-green-50">
                                {formatWeight(consignment.actualWeight)}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge variant="destructive">
                                {formatWeight(Math.abs(consignment.difference))}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <Accordion type="single" collapsible className="w-full">
                  {filteredAndSortedData.map((consignment, index) => {
                    const isChecked = checkedOrders[consignment.orderId || ''] || false;
                  
                  return (
                    <AccordionItem key={consignment.consignmentId || index} value={`item-${index}`}>
                      <AccordionTrigger className="hover:no-underline">
                        <div className="flex items-center justify-between w-full pr-4">
                          <div className="flex items-center gap-4">
                            <Checkbox
                              checked={isChecked}
                              onCheckedChange={(checked) => 
                                handleCheckboxChange(consignment.orderId || '', checked as boolean)
                              }
                              onClick={(e) => e.stopPropagation()}
                            />
                            <div className="text-left">
                              <div className="font-medium">
                                {consignment.orderId ? (
                                  <>Order #{consignment.orderNumber || consignment.orderId} - {consignment.customerName || 'Unknown Customer'}</>
                                ) : (
                                  <span className="text-amber-700">No matching order found</span>
                                )}
                              </div>
                              <div className="text-sm text-gray-600">
                                Consignment: {consignment.consignmentId}
                                {consignment.trackingNumber && consignment.trackingNumber !== consignment.consignmentId && (
                                  <> | Tracking: {consignment.trackingNumber}</>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <Badge variant="outline" className="bg-red-50">
                              Declared: {formatWeight(consignment.declaredWeight)}
                            </Badge>
                            <Badge variant="outline" className="bg-green-50">
                              Actual: {formatWeight(consignment.actualWeight)}
                            </Badge>
                            <Badge variant="destructive">
                              Diff: {formatWeight(consignment.difference)}
                            </Badge>
                          </div>
                        </div>
                      </AccordionTrigger>
                      <AccordionContent>
                        <div className="space-y-4 pt-4">
                          {consignment.shipmentData && (
                            <Alert>
                              <Package className="h-4 w-4" />
                              <AlertTitle>Shipment Details</AlertTitle>
                              <AlertDescription>
                                <div className="mt-2 space-y-1">
                                  <p>Tracking: {consignment.shipmentData.tracking_number}</p>
                                  <p>Carrier: {consignment.carrier || consignment.shipmentData.tracking_carrier || 'Unknown'}</p>
                                  <p>Shipped: {new Date(consignment.shipmentData.date_created).toLocaleDateString()}</p>
                                </div>
                              </AlertDescription>
                            </Alert>
                          )}

                          {consignment.products && consignment.products.length > 0 && (
                            <div>
                              <h4 className="font-medium mb-2">Order Products</h4>
                              <div className="space-y-2">
                                {consignment.products.map((product, prodIndex) => (
                                  <div key={prodIndex} className="p-3 bg-gray-50 rounded-lg">
                                    <div className="flex justify-between items-start">
                                      <div>
                                        <p className="font-medium">{product.name}</p>
                                        <p className="text-sm text-gray-600">SKU: {product.sku}</p>
                                        <p className="text-sm text-gray-600">Quantity: {product.quantity}</p>
                                      </div>
                                      <div className="text-right">
                                        <Badge variant="secondary">
                                          Weight: {product.weight ? `${product.weight} kg` : 'Not specified'}
                                        </Badge>
                                        {product.quantity > 1 && product.weight && (
                                          <p className="text-xs text-gray-600 mt-1">
                                            Total: {(product.weight * product.quantity).toFixed(2)} kg
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                              <div className="mt-3 p-3 bg-blue-50 rounded-lg">
                                <p className="font-medium text-blue-900">
                                  Total Product Weight: {
                                    consignment.products.reduce((sum, p) => 
                                      sum + ((p.weight || 0) * (p.quantity || 1)), 0
                                    ).toFixed(2)
                                  } kg
                                </p>
                              </div>
                            </div>
                          )}

                          {isChecked && (
                            <Alert className="bg-green-50 border-green-200">
                              <CheckCircle className="h-4 w-4 text-green-600" />
                              <AlertDescription className="text-green-800">
                                This order has been checked and modified
                              </AlertDescription>
                            </Alert>
                          )}
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  );
                })}
              </Accordion>
              )}
            </CardContent>
          </Card>
        )}

        <div className="mt-8">
          <Link href="/admin-tools">
            <Button variant="ghost">← Back to Admin Tools</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}