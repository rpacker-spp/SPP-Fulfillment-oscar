import React, { useState, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Upload, FileSpreadsheet, Package, CheckCircle, XCircle, AlertTriangle, Home, Database, History } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { Link } from 'wouter';

interface ApManifestItem {
  id: number;
  consignmentId: string;
  trackingId?: string;
  declaredWeight?: number;
  actualWeight?: number;
  weightDifference?: number;
  correctionFee?: number;
  orderId?: string;
  orderFound: boolean;
  carrier?: string;
  orderProducts?: any[];
  isCompleted: boolean;
  completedBy?: number;
  completedAt?: string;
  notes?: string;
  uploadedAt: string;
}

interface ApManifestBatch {
  id: number;
  batchId: string;
  fileName: string;
  totalItems: number;
  completedItems: number;
  foundOrders: number;
  processingMode?: string;
  uploadedBy?: number;
  createdAt: string;
}

export default function ApManifestCorrection() {
  const [step, setStep] = useState(1);
  const [bigcommerceShipmentsFile, setBigcommerceShipmentsFile] = useState<File | null>(null);
  const [manifestFile, setManifestFile] = useState<File | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');

  
  const fileInputRef1 = useRef<HTMLInputElement>(null);
  const fileInputRef2 = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch batches
  const { data: batchesData, isLoading: batchesLoading } = useQuery({
    queryKey: ['/api/admin/ap-manifest-batches'],
    enabled: step >= 3
  });

  // Fetch items for selected batch
  const { data: itemsData, isLoading: itemsLoading } = useQuery({
    queryKey: [`/api/admin/ap-manifest-items/${selectedBatchId}`],
    enabled: !!selectedBatchId
  });

  // Upload BigCommerce shipments
  const uploadShipmentsMutation = useMutation({
    mutationFn: async (csvContent: string) => {
      const response = await fetch('/api/admin/bigcommerce-shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvContent })
      });
      if (!response.ok) throw new Error('Failed to upload shipments');
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Success",
        description: `Uploaded ${data.count} BigCommerce shipments to database`
      });
      setStep(2);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to upload shipments",
        variant: "destructive"
      });
    }
  });

  // Upload AP manifest
  const uploadManifestMutation = useMutation({
    mutationFn: async ({ csvContent, fileName }: { csvContent: string; fileName: string }) => {
      const response = await fetch('/api/admin/ap-manifest-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvContent, fileName })
      });
      if (!response.ok) throw new Error('Failed to process manifest');
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Success", 
        description: `Processed ${data.count} manifest items into batch ${data.batchId}`
      });
      setSelectedBatchId(data.batchId);
      setStep(3);
      queryClient.invalidateQueries({ queryKey: ['/api/admin/ap-manifest-batches'] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to process manifest",
        variant: "destructive"
      });
    }
  });

  // Update item completion
  const updateItemMutation = useMutation({
    mutationFn: async ({ id, isCompleted, notes }: { id: number; isCompleted: boolean; notes?: string }) => {
      const response = await fetch(`/api/admin/ap-manifest-item/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isCompleted, notes })
      });
      if (!response.ok) throw new Error('Failed to update item');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/admin/ap-manifest-items/${selectedBatchId}`] });
      queryClient.invalidateQueries({ queryKey: ['/api/admin/ap-manifest-batches'] });
    }
  });

  const handleFileUpload = async (file: File, isShipments: boolean) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      const csvContent = e.target?.result as string;
      
      if (isShipments) {
        uploadShipmentsMutation.mutate(csvContent);
      } else {
        uploadManifestMutation.mutate({ csvContent, fileName: file.name });
      }
    };
    reader.readAsText(file);
  };

  const handleItemToggle = (item: ApManifestItem) => {
    updateItemMutation.mutate({
      id: item.id,
      isCompleted: !item.isCompleted,
      notes: item.notes
    });
  };

  const renderStepIndicator = () => (
    <div className="flex items-center justify-center mb-8">
      <div className="flex items-center space-x-4">
        {[1, 2, 3].map((stepNum) => (
          <div key={stepNum} className="flex items-center">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium
              ${step >= stepNum ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-600'}`}>
              {stepNum}
            </div>
            {stepNum < 3 && (
              <div className={`w-12 h-1 ml-4 ${step > stepNum ? 'bg-blue-600' : 'bg-gray-200'}`} />
            )}
          </div>
        ))}
      </div>
    </div>
  );

  const batches = (batchesData as any)?.batches || [];
  const items = (itemsData as any)?.items || [];

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-3">
            <Package className="h-8 w-8 text-blue-600" />
            <div>
              <h1 className="text-3xl font-bold text-gray-900">AP Manifest Correction</h1>
              <p className="text-gray-600">Cross-reference Australia Post manifest fees with BigCommerce orders</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setStep(3)}
              className="bg-green-50 border-green-200 text-green-700 hover:bg-green-100"
            >
              <History className="h-4 w-4 mr-2" />
              Review Previous Batches
            </Button>
            <Link href="/">
              <Button variant="outline" size="sm">
                <Home className="h-4 w-4 mr-2" />
                Home
              </Button>
            </Link>
          </div>
        </div>

        {renderStepIndicator()}

        {/* Step 1: Upload BigCommerce Shipments */}
        {step === 1 && (
          <Card className="mb-6">
            <CardHeader className="bg-blue-50">
              <CardTitle className="flex items-center">
                <Database className="h-5 w-5 mr-2 text-blue-600" />
                Step 1: Upload BigCommerce Shipments Export
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <Alert className="mb-4">
                <FileSpreadsheet className="h-4 w-4" />
                <AlertDescription>
                  First, upload your BigCommerce shipments export CSV file. This creates a database of all shipped orders with tracking numbers. 
                  Export this from BigCommerce → Orders → Shipments with columns like Order ID, Date, Tracking Number, etc.
                </AlertDescription>
              </Alert>
              
              <div className="space-y-4">
                <div>
                  <Label htmlFor="shipments-file">BigCommerce Shipments Export CSV</Label>
                  <div className="mt-2">
                    <Input
                      ref={fileInputRef1}
                      id="shipments-file"
                      type="file"
                      accept=".csv"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setBigcommerceShipmentsFile(file);
                        }
                      }}
                      className="file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                    />
                  </div>
                </div>

                <Button
                  onClick={() => bigcommerceShipmentsFile && handleFileUpload(bigcommerceShipmentsFile, true)}
                  disabled={!bigcommerceShipmentsFile || uploadShipmentsMutation.isPending}
                  className="w-full"
                >
                  {uploadShipmentsMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Uploading Shipments...
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4 mr-2" />
                      Upload BigCommerce Shipments
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step 2: Upload AP Manifest */}
        {step === 2 && (
          <Card className="mb-6">
            <CardHeader className="bg-orange-50">
              <CardTitle className="flex items-center">
                <Package className="h-5 w-5 mr-2 text-orange-600" />
                Step 2: Upload AP Manifest Correction Report
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <Alert className="mb-4">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  Now upload the Australia Post manifest correction fee report CSV. This will be cross-referenced with your BigCommerce shipments.
                </AlertDescription>
              </Alert>
              
              <div className="space-y-4">
                <div>
                  <Label htmlFor="manifest-file">AP Manifest Correction CSV</Label>
                  <div className="mt-2">
                    <Input
                      ref={fileInputRef2}
                      id="manifest-file"
                      type="file"
                      accept=".csv"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setManifestFile(file);
                        }
                      }}
                      className="file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-orange-50 file:text-orange-700 hover:file:bg-orange-100"
                    />
                  </div>
                </div>

                <Button
                  onClick={() => manifestFile && handleFileUpload(manifestFile, false)}
                  disabled={!manifestFile || uploadManifestMutation.isPending}
                  className="w-full"
                  variant="secondary"
                >
                  {uploadManifestMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Processing Manifest...
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4 mr-2" />
                      Process AP Manifest
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step 3: Review and Track Progress */}
        {step >= 3 && (
          <>
            {/* Batch Selector */}
            <Card className="mb-6">
              <CardHeader className="bg-green-50">
                <CardTitle className="flex items-center">
                  <History className="h-5 w-5 mr-2 text-green-600" />
                  Step 3: Review Manifest Batches
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6">
                {batchesLoading ? (
                  <div className="text-center py-4">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                    <p className="mt-2 text-gray-600">Loading batches...</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <Accordion type="single" collapsible className="w-full">
                      {batches.map((batch: ApManifestBatch) => (
                        <AccordionItem key={batch.batchId} value={batch.batchId}>
                          <AccordionTrigger 
                            className="hover:no-underline"
                            onClick={() => setSelectedBatchId(batch.batchId)}
                          >
                            <div className="flex items-center justify-between w-full pr-4">
                              <div className="flex items-center space-x-3">
                                <FileSpreadsheet className="h-4 w-4" />
                                <span className="font-medium">{batch.fileName}</span>
                              </div>
                              <div className="flex items-center space-x-2 text-sm text-gray-600">
                                <Badge variant="outline">
                                  {batch.totalItems} items
                                </Badge>
                                <Badge variant={batch.completedItems === batch.totalItems ? "default" : "secondary"}>
                                  {batch.completedItems}/{batch.totalItems} complete
                                </Badge>
                                <Badge variant="outline">
                                  {batch.foundOrders} matched
                                </Badge>
                              </div>
                            </div>
                          </AccordionTrigger>
                          <AccordionContent>
                            <div className="pt-4">
                              <div className="text-sm text-gray-600 mb-4">
                                Uploaded: {new Date(batch.createdAt).toLocaleString()}
                              </div>
                              {selectedBatchId === batch.batchId && (
                                <ManifestItemsList
                                  items={items}
                                  isLoading={itemsLoading}
                                  onItemToggle={handleItemToggle}
                                  isUpdating={updateItemMutation.isPending}
                                />
                              )}
                            </div>
                          </AccordionContent>
                        </AccordionItem>
                      ))}
                    </Accordion>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}

interface ManifestItemsListProps {
  items: ApManifestItem[];
  isLoading: boolean;
  onItemToggle: (item: ApManifestItem) => void;
  isUpdating: boolean;
}

function ManifestItemsList({ items, isLoading, onItemToggle, isUpdating }: ManifestItemsListProps) {
  if (isLoading) {
    return (
      <div className="text-center py-8">
        <Loader2 className="h-6 w-6 animate-spin mx-auto" />
        <p className="mt-2 text-gray-600">Loading manifest items...</p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500">
        No manifest items found for this batch.
      </div>
    );
  }

  const completedCount = items.filter(item => item.isCompleted).length;
  const foundCount = items.filter(item => item.orderFound).length;

  return (
    <div className="space-y-4">
      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-4 p-4 bg-gray-50 rounded-lg">
        <div className="text-center">
          <div className="text-2xl font-bold text-gray-900">{items.length}</div>
          <div className="text-sm text-gray-600">Total Items</div>
        </div>
        <div className="text-center">
          <div className="text-2xl font-bold text-green-600">{foundCount}</div>
          <div className="text-sm text-gray-600">Orders Found</div>
        </div>
        <div className="text-center">
          <div className="text-2xl font-bold text-blue-600">{completedCount}</div>
          <div className="text-sm text-gray-600">Completed</div>
        </div>
      </div>

      {/* Items List */}
      <div className="space-y-3">
        {items.map((item) => (
          <Card key={item.id} className={`transition-colors ${item.isCompleted ? 'bg-green-50 border-green-200' : 'bg-white'}`}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div className="flex-1 space-y-2">
                  {/* Header Row */}
                  <div className="flex items-center space-x-3">
                    <Checkbox
                      checked={item.isCompleted}
                      onCheckedChange={() => onItemToggle(item)}
                      disabled={isUpdating}
                    />
                    <Badge variant={item.orderFound ? "default" : "destructive"}>
                      {item.orderFound ? "Order Found" : "No Match"}
                    </Badge>
                    <span className="font-mono text-sm font-medium">
                      {item.consignmentId}
                    </span>
                    {item.orderId && (
                      <Badge variant="outline">Order #{item.orderId}</Badge>
                    )}
                  </div>

                  {/* Details Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    {item.trackingId && (
                      <div>
                        <span className="text-gray-600">Tracking:</span>
                        <div className="font-mono">{item.trackingId}</div>
                      </div>
                    )}
                    {item.declaredWeight && (
                      <div>
                        <span className="text-gray-600">Declared:</span>
                        <div>{item.declaredWeight}kg</div>
                      </div>
                    )}
                    {item.actualWeight && (
                      <div>
                        <span className="text-gray-600">Actual:</span>
                        <div>{item.actualWeight}kg</div>
                      </div>
                    )}
                    {item.correctionFee && (
                      <div>
                        <span className="text-gray-600">Fee:</span>
                        <div className="font-medium text-red-600">${item.correctionFee.toFixed(2)}</div>
                      </div>
                    )}
                  </div>

                  {/* Order Products */}
                  {item.orderProducts && item.orderProducts.length > 0 && (
                    <div className="mt-3 p-3 bg-blue-50 rounded-md">
                      <div className="text-sm font-medium text-blue-800 mb-2">Order Products:</div>
                      <div className="space-y-1">
                        {item.orderProducts.map((product: any, idx: number) => (
                          <div key={idx} className="text-sm text-blue-700">
                            {product.quantity}x {product.name} ({product.sku})
                            {product.weight && <span className="text-blue-600"> - {product.weight}kg</span>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Notes */}
                  {item.notes && (
                    <div className="mt-2 p-2 bg-yellow-50 rounded border-l-4 border-yellow-400">
                      <div className="text-sm text-yellow-800">{item.notes}</div>
                    </div>
                  )}

                  {/* Completion Status */}
                  {item.isCompleted && item.completedAt && (
                    <div className="text-xs text-green-600">
                      Completed {new Date(item.completedAt).toLocaleString()}
                    </div>
                  )}
                </div>

                {/* Status Icon */}
                <div className="ml-4">
                  {item.isCompleted ? (
                    <CheckCircle className="h-6 w-6 text-green-600" />
                  ) : item.orderFound ? (
                    <AlertTriangle className="h-6 w-6 text-yellow-600" />
                  ) : (
                    <XCircle className="h-6 w-6 text-red-600" />
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}