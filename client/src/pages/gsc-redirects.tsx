import { useState, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Upload, Download, FileSpreadsheet, Loader2, AlertCircle, CheckCircle, Trash2, Search, Clock, Zap } from "lucide-react";
import { format } from "date-fns";
import type { GscRedirect } from "@shared/schema";

export default function GscRedirects() {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedBatch, setSelectedBatch] = useState<string>("");
  const [isUploading, setIsUploading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressData, setProgressData] = useState<{
    processed: number;
    total: number;
    percentage: number;
    message: string;
    estimatedTimeRemaining?: number;
    batchIndex?: number;
    totalBatches?: number;
  } | null>(null);

  // Query for batches
  const { data: batches = [] } = useQuery<{ batchId: string; count: number; createdAt: Date }[]>({
    queryKey: ["/api/admin/gsc-redirect-batches"],
    staleTime: 30000,
  });

  // Query for redirects
  const { data: redirects = [], isLoading: redirectsLoading } = useQuery({
    queryKey: ["/api/admin/gsc-redirects", selectedBatch],
    queryFn: async () => {
      const params = selectedBatch && selectedBatch !== "all-batches" ? `?batchId=${selectedBatch}` : "";
      const response = await fetch(`/api/admin/gsc-redirects${params}`);
      if (!response.ok) throw new Error("Failed to fetch redirects");
      return response.json();
    },
    enabled: true,
  });

  // Upload mutation
  const uploadMutation = useMutation({
    mutationFn: async (csvData: any[]) => {
      const response = await fetch("/api/admin/gsc-redirects/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvData }),
        credentials: "include",
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to upload");
      }
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Upload successful",
        description: data.message,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/gsc-redirect-batches"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/gsc-redirects"] });
      setSelectedBatch(data.batchId);
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    onError: (error: any) => {
      toast({
        title: "Upload failed",
        description: error.message || "Failed to upload CSV",
        variant: "destructive",
      });
    },
  });

  // Process with polling-based progress tracking
  const handleProcessWithProgress = async (batchId: string) => {
    setIsProcessing(true);
    setProgressData({ processed: 0, total: 0, percentage: 0, message: "Starting AI processing..." });

    try {
      // Record start time for rate calculations
      (window as any).processingStartTime = Date.now();

      // Start the background processing
      const startResponse = await fetch("/api/admin/gsc-redirects/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId }),
        credentials: "include",
      });

      if (!startResponse.ok) {
        const error = await startResponse.json();
        throw new Error(error.message || "Failed to start processing");
      }

      const startData = await startResponse.json();
      setProgressData({
        processed: 0,
        total: startData.total,
        percentage: 0,
        message: startData.message
      });

      toast({
        title: "AI Processing Started",
        description: `Processing ${startData.total} URLs in the background`,
      });

      // Poll for progress updates every 2 seconds
      const pollInterval = setInterval(async () => {
        try {
          const progressResponse = await fetch(`/api/admin/gsc-redirects/progress/${batchId}`, {
            credentials: "include",
          });

          if (progressResponse.ok) {
            const progressData = await progressResponse.json();
            
            setProgressData({
              processed: progressData.processed,
              total: progressData.total,
              percentage: progressData.percentage,
              message: progressData.message
            });

            // Stop polling when complete
            if (progressData.isComplete) {
              clearInterval(pollInterval);
              setIsProcessing(false);
              queryClient.invalidateQueries({ queryKey: ["/api/admin/gsc-redirects"] });
              
              toast({
                title: "AI Processing Complete!",
                description: `Successfully processed ${progressData.processed} URLs with AI`,
              });
            }
          }
        } catch (pollError) {
          console.error("Error polling progress:", pollError);
        }
      }, 2000);

      // Clean up interval when processing stops
      setTimeout(() => {
        if (pollInterval) {
          clearInterval(pollInterval);
        }
      }, 300000); // Stop polling after 5 minutes max

    } catch (error: any) {
      setIsProcessing(false);
      setProgressData(null);
      toast({
        title: "Processing failed",
        description: error.message || "Failed to process redirects",
        variant: "destructive",
      });
    }
  };

  // Process mutation for async operation
  const processMutation = useMutation({
    mutationFn: async (batchId: string) => {
      return handleProcessWithProgress(batchId);
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/admin/gsc-redirects/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to delete");
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Redirect deleted",
        description: "The redirect has been removed",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/gsc-redirects"] });
    },
    onError: (error: any) => {
      toast({
        title: "Delete failed",
        description: error.message || "Failed to delete redirect",
        variant: "destructive",
      });
    },
  });

  // Migration mutation
  const migrateMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/admin/gsc-redirects/migrate-urls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to migrate");
      }
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Migration complete",
        description: data.message,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/gsc-redirects"] });
    },
    onError: (error: any) => {
      toast({
        title: "Migration failed",
        description: error.message || "Failed to migrate URLs",
        variant: "destructive",
      });
    },
  });

  // Reprocess mutation
  const reprocessMutation = useMutation({
    mutationFn: async (batchId: string) => {
      const response = await fetch("/api/admin/gsc-redirects/reprocess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId }),
        credentials: "include",
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to reprocess");
      }
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Reprocessing complete",
        description: data.message,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/gsc-redirects"] });
    },
    onError: (error: any) => {
      toast({
        title: "Reprocessing failed",
        description: error.message || "Failed to reprocess redirects",
        variant: "destructive",
      });
    },
  });

  // Export mutation
  const exportMutation = useMutation({
    mutationFn: async (batchId: string) => {
      const response = await fetch("/api/admin/gsc-redirects/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId }),
        credentials: "include",
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to export");
      }
      return response.json();
    },
    onSuccess: (data: any[]) => {
      // Convert JSON to CSV
      if (data.length === 0) {
        toast({
          title: "No data to export",
          description: "No processed redirects found for this batch",
          variant: "destructive",
        });
        return;
      }

      const headers = Object.keys(data[0]);
      const csvContent = [
        headers.join(","),
        ...data.map((row: any) => headers.map(h => `"${row[h] || ""}"`).join(","))
      ].join("\n");

      // Download CSV
      const blob = new Blob([csvContent], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `searchspring-redirects-${selectedBatch}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast({
        title: "Export successful",
        description: `Exported ${data.length} redirects`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Export failed",
        description: error.message || "Failed to export redirects",
        variant: "destructive",
      });
    },
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const text = await file.text();
      const lines = text.trim().split("\n").map(line => line.trim()).filter(line => line);
      
      if (lines.length < 2) {
        throw new Error("CSV file must have a header row and at least one data row");
      }

      // Parse CSV properly handling URLs with commas
      const parseCSVLine = (line: string): string[] => {
        const result: string[] = [];
        let current = '';
        let inQuotes = false;
        
        for (let i = 0; i < line.length; i++) {
          const char = line[i];
          
          if (char === '"') {
            inQuotes = !inQuotes;
          } else if (char === ',' && !inQuotes) {
            result.push(current.trim());
            current = '';
          } else {
            current += char;
          }
        }
        
        if (current) {
          result.push(current.trim());
        }
        
        return result;
      };
      
      const headers = parseCSVLine(lines[0]);
      
      // Find the URL column (case-insensitive)
      const urlColumnIndex = headers.findIndex(h => 
        h.toLowerCase() === 'url' || 
        h.toLowerCase() === 'page' || 
        h.toLowerCase() === 'address'
      );
      
      if (urlColumnIndex === -1) {
        throw new Error("CSV must contain a 'URL' column");
      }
      
      const data = lines.slice(1).map((line, lineIndex) => {
        const values = parseCSVLine(line);
        
        // For GSC 404 data, we primarily need the URL
        const url = values[urlColumnIndex];
        if (!url || !url.startsWith('http')) {
          console.warn(`Skipping invalid URL on line ${lineIndex + 2}: ${url}`);
          return null;
        }
        
        return {
          URL: url,
          // Include other columns if they exist
          ...headers.reduce((acc, header, index) => {
            if (index !== urlColumnIndex && values[index]) {
              acc[header] = values[index];
            }
            return acc;
          }, {} as Record<string, string>)
        };
      }).filter(Boolean);

      if (data.length === 0) {
        throw new Error("No valid URLs found in CSV");
      }

      console.log(`Found ${data.length} valid URLs to upload`);
      
      // Show preview of what will be uploaded
      toast({
        title: "Uploading URLs",
        description: `Found ${data.length} valid 404 URLs to process`,
      });

      await uploadMutation.mutateAsync(data);
    } catch (error) {
      toast({
        title: "Error reading file",
        description: error instanceof Error ? error.message : "Failed to parse CSV file",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleProcess = async () => {
    if (!selectedBatch) {
      toast({
        title: "No batch selected",
        description: "Please select a batch to process",
        variant: "destructive",
      });
      return;
    }

    setIsProcessing(true);
    try {
      await processMutation.mutateAsync(selectedBatch);
    } finally {
      setIsProcessing(false);
    }
  };

  const pendingCount = redirects.filter((r: GscRedirect) => r.status === "pending").length;
  const processedCount = redirects.filter((r: GscRedirect) => r.status === "processed").length;

  return (
    <div className="container mx-auto p-6 max-w-7xl">
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-2xl">Google Search Console 404 Redirect Manager</CardTitle>
          <CardDescription>
            Upload 404 URLs from GSC, use AI to infer products, and generate Searchspring redirects
          </CardDescription>
        </CardHeader>
      </Card>

      <Tabs defaultValue="upload" className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="upload">Upload & Process</TabsTrigger>
          <TabsTrigger value="manage">Manage Redirects</TabsTrigger>
          <TabsTrigger value="export">Export</TabsTrigger>
        </TabsList>

        <TabsContent value="upload">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Upload CSV</CardTitle>
                <CardDescription>
                  Upload a CSV file containing 404 URLs from Google Search Console
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="csv-upload">CSV File</Label>
                  <Input
                    id="csv-upload"
                    type="file"
                    accept=".csv"
                    ref={fileInputRef}
                    onChange={handleFileUpload}
                    disabled={isUploading}
                    className="mt-2"
                  />
                  <p className="text-sm text-muted-foreground mt-2">
                    Expected columns: URL, Page URL, or url
                  </p>
                </div>

                {isUploading && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Uploading...
                  </div>
                )}

                <div className="pt-2">
                  <Button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    className="w-full"
                  >
                    <Upload className="mr-2 h-4 w-4" />
                    {isUploading ? "Uploading..." : "Upload CSV"}
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Process with AI</CardTitle>
                <CardDescription>
                  Use OpenAI to analyze URLs and generate redirect suggestions
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="batch-select">Select Batch</Label>
                  <Select value={selectedBatch} onValueChange={setSelectedBatch}>
                    <SelectTrigger id="batch-select" className="mt-2">
                      <SelectValue placeholder="Choose a batch to process" />
                    </SelectTrigger>
                    <SelectContent>
                      {batches.length === 0 ? (
                        <SelectItem value="no-batches-available" disabled>
                          No batches available
                        </SelectItem>
                      ) : (
                        batches
                          .filter((batch: any) => batch.batchId && batch.batchId.trim() !== "")
                          .map((batch: any) => (
                            <SelectItem key={batch.batchId} value={batch.batchId}>
                              {format(new Date(batch.createdAt), "MMM d, yyyy h:mm a")} ({batch.count} URLs)
                            </SelectItem>
                          ))
                      )}
                    </SelectContent>
                  </Select>
                </div>

                {selectedBatch && (
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>Pending:</span>
                      <Badge variant="secondary">{pendingCount}</Badge>
                    </div>
                    <div className="flex justify-between">
                      <span>Processed:</span>
                      <Badge variant="default">{processedCount}</Badge>
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <Button
                    onClick={handleProcess}
                    disabled={!selectedBatch || isProcessing || pendingCount === 0}
                    className="w-full"
                  >
                    {isProcessing ? (
                      <>
                        <Zap className="mr-2 h-4 w-4 animate-pulse" />
                        Processing with AI...
                      </>
                    ) : (
                      <>
                        <Zap className="mr-2 h-4 w-4" />
                        Process {pendingCount} URLs (2-3 Words Max)
                      </>
                    )}
                  </Button>

                  {selectedBatch && (
                    <div className="text-xs text-green-700 bg-green-50 p-2 rounded border border-green-200">
                      <div className="flex items-center">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Fresh start: All previous redirects cleared. AI now creates ultra-short 2-3 word search terms only.
                      </div>
                    </div>
                  )}

                  {/* Real-time Progress Tracking */}
                  {isProcessing && progressData && (
                    <Card className="border-blue-200 bg-blue-50/50">
                      <CardContent className="p-4 space-y-3">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium text-blue-900">AI Processing Progress</span>
                          <span className="text-blue-700">{progressData.percentage}%</span>
                        </div>
                        
                        <Progress 
                          value={progressData.percentage} 
                          className="h-2"
                        />
                        
                        <div className="space-y-1 text-xs text-blue-800">
                          <div className="flex justify-between">
                            <span>Processed:</span>
                            <span className="font-mono">{progressData.processed} / {progressData.total}</span>
                          </div>
                          
                          {progressData.processed > 0 && (
                            <div className="flex justify-between">
                              <span>Rate:</span>
                              <span className="font-mono text-green-700">
                                ~{Math.round(progressData.processed / ((Date.now() - (window as any).processingStartTime || Date.now()) / 60000))} URLs/min
                              </span>
                            </div>
                          )}
                          
                          {progressData.percentage < 100 && progressData.processed > 0 && (
                            <div className="flex justify-between">
                              <span>Estimated completion:</span>
                              <span className="font-mono flex items-center text-blue-700">
                                <Clock className="h-3 w-3 mr-1" />
                                {(() => {
                                  const startTime = (window as any).processingStartTime || Date.now();
                                  const elapsed = Date.now() - startTime;
                                  const avgTimePerUrl = elapsed / progressData.processed;
                                  const remaining = progressData.total - progressData.processed;
                                  const remainingTime = Math.round((remaining * avgTimePerUrl) / 1000);
                                  return remainingTime > 60 ? 
                                    `${Math.floor(remainingTime / 60)}m ${remainingTime % 60}s` : 
                                    `${remainingTime}s`;
                                })()}
                              </span>
                            </div>
                          )}
                        </div>
                        
                        <div className="text-xs text-blue-700 bg-white/60 rounded p-2 border border-blue-200">
                          <div className="flex items-center justify-between">
                            <span>{progressData.message}</span>
                            {progressData.percentage < 100 && (
                              <div className="flex items-center">
                                <Zap className="h-3 w-3 mr-1 animate-pulse" />
                                <span className="text-[10px] text-blue-600">AI Working...</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                  
                  <Button
                    onClick={() => migrateMutation.mutate()}
                    disabled={migrateMutation.isPending}
                    variant="outline"
                    className="w-full"
                  >
                    {migrateMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Migrating...
                      </>
                    ) : (
                      <>
                        <CheckCircle className="mr-2 h-4 w-4" />
                        Fix Old URLs (Migrate to /shop/)
                      </>
                    )}
                  </Button>
                  
                  <Button
                    onClick={() => selectedBatch && reprocessMutation.mutate(selectedBatch)}
                    disabled={!selectedBatch || reprocessMutation.isPending || processedCount === 0}
                    variant="outline"
                    className="w-full"
                  >
                    {reprocessMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Reprocessing...
                      </>
                    ) : (
                      <>
                        <Search className="mr-2 h-4 w-4" />
                        Make Search Terms Shorter ({processedCount} URLs)
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="manage">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Redirect Management</CardTitle>
              <CardDescription>
                View and manage processed redirects
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mb-4">
                <Select value={selectedBatch} onValueChange={setSelectedBatch}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a batch to view" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all-batches">All Batches</SelectItem>
                    {batches
                      .filter((batch: any) => batch.batchId && batch.batchId.trim() !== "")
                      .map((batch: any) => (
                        <SelectItem key={batch.batchId} value={batch.batchId}>
                          {format(new Date(batch.createdAt), "MMM d, yyyy h:mm a")} ({batch.count} URLs)
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              {redirectsLoading ? (
                <div className="flex items-center justify-center p-8">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Source URL</TableHead>
                        <TableHead>AI Suggestion</TableHead>
                        <TableHead>Target URL</TableHead>
                        <TableHead>Confidence</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="w-[100px]">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {redirects.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center text-muted-foreground">
                            No redirects found
                          </TableCell>
                        </TableRow>
                      ) : (
                        redirects.map((redirect: GscRedirect) => (
                          <TableRow key={redirect.id}>
                            <TableCell className="max-w-xs truncate" title={redirect.sourceUrl}>
                              {redirect.sourceUrl}
                            </TableCell>
                            <TableCell>{redirect.aiSuggestion || "-"}</TableCell>
                            <TableCell className="max-w-xs truncate" title={redirect.targetUrl || "-"}>
                              {redirect.targetUrl || "-"}
                            </TableCell>
                            <TableCell>
                              {redirect.confidence ? (
                                <Badge variant={redirect.confidence > 0.7 ? "default" : "secondary"}>
                                  {(redirect.confidence * 100).toFixed(0)}%
                                </Badge>
                              ) : (
                                "-"
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge variant={redirect.status === "processed" ? "default" : "secondary"}>
                                {redirect.status}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => deleteMutation.mutate(redirect.id)}
                                disabled={deleteMutation.isPending}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="export">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Export Redirects</CardTitle>
              <CardDescription>
                Export processed redirects in Searchspring bulk import format
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="export-batch">Select Batch to Export</Label>
                <Select value={selectedBatch} onValueChange={setSelectedBatch}>
                  <SelectTrigger id="export-batch" className="mt-2">
                    <SelectValue placeholder="Choose a batch to export" />
                  </SelectTrigger>
                  <SelectContent>
                    {batches.map((batch: any) => (
                      <SelectItem key={batch.batchId} value={batch.batchId}>
                        {format(new Date(batch.createdAt), "MMM d, yyyy h:mm a")} ({batch.count} URLs)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedBatch && (
                <div className="p-4 bg-muted rounded-lg">
                  <h4 className="font-medium mb-2">Export Format</h4>
                  <p className="text-sm text-muted-foreground">
                    The export will include the following columns for Searchspring:
                  </p>
                  <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                    <li>• Domain</li>
                    <li>• Old Path</li>
                    <li>• Manual URL/Path</li>
                    <li>• Dynamic Target Type</li>
                    <li>• Dynamic Target ID</li>
                  </ul>
                </div>
              )}

              <Button
                onClick={() => selectedBatch && exportMutation.mutate(selectedBatch)}
                disabled={!selectedBatch || exportMutation.isPending || processedCount === 0}
                className="w-full"
              >
                {exportMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Exporting...
                  </>
                ) : (
                  <>
                    <Download className="mr-2 h-4 w-4" />
                    Export {processedCount} Redirects
                  </>
                )}
              </Button>

              {processedCount === 0 && selectedBatch && (
                <p className="text-sm text-muted-foreground text-center">
                  No processed redirects available for export
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}