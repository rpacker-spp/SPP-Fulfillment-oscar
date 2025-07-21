import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Loader2, Upload, FileSpreadsheet, AlertCircle, Package, CheckCircle } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";

interface ConsignmentData {
  consignmentId: string;
  declaredWeight: number;
  actualWeight: number;
  difference: number;
  orderId?: string;
  orderName?: string;
  shipmentData?: any;
  products?: any[];
  isChecked?: boolean;
}

export default function APManifestCorrection() {
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [uploadedData, setUploadedData] = useState<ConsignmentData[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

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
          
          const response = await fetch('/api/admin/ap-manifest-process', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ csvContent })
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

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">AP Manifest Correction Fee</h1>
          <p className="text-gray-600 mt-2">Upload Australia Post weight discrepancy reports and reconcile with orders</p>
        </div>

        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Upload CSV File</CardTitle>
            <CardDescription>
              Upload a CSV file containing consignments with under-declared weights from Australia Post
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="csv-upload">Select CSV File</Label>
              <Input
                id="csv-upload"
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                disabled={isProcessing}
              />
            </div>

            {file && (
              <div className="flex items-center justify-between p-4 bg-blue-50 rounded-lg">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5 text-blue-600" />
                  <span className="font-medium">{file.name}</span>
                </div>
                <Button 
                  onClick={processCSV} 
                  disabled={isProcessing}
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <Upload className="mr-2 h-4 w-4" />
                      Process CSV
                    </>
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {uploadedData.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Weight Discrepancy Report</CardTitle>
              <CardDescription>
                Orders with weight differences between declared and actual measurements
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Accordion type="single" collapsible className="w-full">
                {uploadedData.map((consignment, index) => {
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
                                Order #{consignment.orderId} - {consignment.orderName || 'Unknown Customer'}
                              </div>
                              <div className="text-sm text-gray-600">
                                Consignment: {consignment.consignmentId}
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
                                  <p>Carrier: {consignment.shipmentData.tracking_carrier}</p>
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