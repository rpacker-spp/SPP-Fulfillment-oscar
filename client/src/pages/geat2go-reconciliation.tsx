import { useState } from "react";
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
import { Upload, FileSpreadsheet, RefreshCw, CheckCircle, XCircle, AlertCircle, Loader2 } from "lucide-react";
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

export default function Geat2GoReconciliation() {
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedStatementId, setSelectedStatementId] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  if (!isAuthenticated || user?.role !== 'admin') {
    window.location.href = '/';
    return null;
  }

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

      return apiRequest("/api/admin/geat2go/upload", {
        method: "POST",
        body: JSON.stringify({ 
          csvContent,
          fileName: file.name
        }),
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
      return apiRequest("/api/admin/geat2go/match-orders", {
        method: "POST",
        body: JSON.stringify({ statementId }),
      });
    },
    onSuccess: (data) => {
      toast({
        title: "Matching Complete",
        description: `Matched ${data.matchedCount} out of ${data.totalTransactions} transactions`,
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

  // Update transaction mutation
  const updateTransactionMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: number; updates: any }) => {
      return apiRequest(`/api/admin/geat2go/transaction/${id}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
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
    matchOrdersMutation.mutate(statementId);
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
          Upload payment statements to reconcile Geat2Go orders for geat2go2@superpharmacyplus.com.au
        </p>
      </div>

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
        <CardHeader>
          <CardTitle>Payment Statements</CardTitle>
          <CardDescription>View and process uploaded payment statements</CardDescription>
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
                  <AccordionTrigger
                    onClick={() => setSelectedStatementId(statement.id)}
                    className="hover:no-underline"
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

                      {/* Action Buttons */}
                      <div className="mb-4 flex gap-2">
                        <Button
                          onClick={() => handleMatchOrders(statement.id)}
                          disabled={statement.status === "processed" || matchOrdersMutation.isPending}
                          variant="outline"
                          size="sm"
                          className="flex items-center gap-2"
                        >
                          <RefreshCw className={`h-4 w-4 ${matchOrdersMutation.isPending ? "animate-spin" : ""}`} />
                          Match Orders
                        </Button>
                      </div>

                      {/* Transactions Table */}
                      {transactionsLoading ? (
                        <div className="text-center py-4">Loading transactions...</div>
                      ) : transactions.length === 0 ? (
                        <div className="text-center py-4 text-gray-500">No transactions found</div>
                      ) : (
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Reference/Order</TableHead>
                                <TableHead>Customer</TableHead>
                                <TableHead>Amount</TableHead>
                                <TableHead>BigCommerce Order</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {transactions.map((transaction) => (
                                <TableRow key={transaction.id}>
                                  <TableCell>
                                    {format(new Date(transaction.transactionDate), "dd/MM/yyyy")}
                                  </TableCell>
                                  <TableCell>{transaction.orderId || transaction.reference || "-"}</TableCell>
                                  <TableCell>{transaction.customerName || "-"}</TableCell>
                                  <TableCell className="font-medium">
                                    ${parseFloat(transaction.amount).toFixed(2)}
                                  </TableCell>
                                  <TableCell>
                                    {transaction.bigcommerceOrderId ? (
                                      <a
                                        href={`/order/${transaction.bigcommerceOrderId}`}
                                        className="text-blue-600 hover:underline"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                      >
                                        #{transaction.bigcommerceOrderId}
                                      </a>
                                    ) : (
                                      "-"
                                    )}
                                  </TableCell>
                                  <TableCell>
                                    {transaction.matched ? (
                                      <CheckCircle className="h-4 w-4 text-green-500" />
                                    ) : (
                                      <XCircle className="h-4 w-4 text-red-500" />
                                    )}
                                  </TableCell>
                                  <TableCell>
                                    {!transaction.matched && (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => {
                                          const orderId = prompt("Enter BigCommerce Order ID:");
                                          if (orderId) {
                                            updateTransactionMutation.mutate({
                                              id: transaction.id,
                                              updates: {
                                                bigcommerceOrderId: orderId,
                                                matched: true,
                                                matchedAt: new Date(),
                                              },
                                            });
                                          }
                                        }}
                                      >
                                        Link Order
                                      </Button>
                                    )}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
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
    </div>
  );
}