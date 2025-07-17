import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import MobileHeader from "@/components/mobile-header";
import { queryClient } from "@/lib/queryClient";
import {
  Mail,
  FileText,
  Package,
  Truck,
  Send,
  CheckCircle,
  AlertCircle,
  Plus,
  Trash2,
  Edit,
  Copy,
  Download,
  RefreshCw,
  Settings,
  Brain,
  ArrowRight,
  Save,
  Loader2
} from "lucide-react";

interface ExtractedData {
  buyerName?: string;
  buyerEmail?: string;
  companyName?: string;
  poNumber?: string;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
  };
  products?: Array<{
    sku?: string;
    name?: string;
    quantity?: number;
    price?: number;
  }>;
}

interface ProcessingRule {
  id: string;
  name: string;
  condition: string;
  action: string;
  priority: number;
  enabled: boolean;
}

interface ShippingMethod {
  id: string;
  name: string;
  cost: number;
  estimatedDays?: number;
}

interface Quote {
  id: string;
  buyerName: string;
  buyerEmail: string;
  companyName?: string;
  poNumber?: string;
  status: 'draft' | 'sent' | 'viewed' | 'accepted' | 'declined' | 'expired';
  total: number;
  createdAt: string;
  expiresAt?: string;
  products: Array<{
    sku: string;
    name: string;
    quantity: number;
    price: number;
  }>;
  shipping?: {
    method: string;
    cost: number;
  };
}

export default function B2BQuotes() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  
  const [emailText, setEmailText] = useState("");
  const [extractedData, setExtractedData] = useState<ExtractedData>({});
  const [selectedShipping, setSelectedShipping] = useState<string>("");
  const [activeTab, setActiveTab] = useState("extract");
  const [rules, setRules] = useState<ProcessingRule[]>([
    {
      id: "1",
      name: "Acme Domain Rule",
      condition: "email contains 'acme.com'",
      action: "set company = 'Acme Ltd.'",
      priority: 1,
      enabled: true
    },
    {
      id: "2",
      name: "PO Number Extraction",
      condition: "text contains 'PO:' followed by alphanumeric",
      action: "extract and set PO number",
      priority: 2,
      enabled: true
    }
  ]);

  // Extract data from email using OpenAI
  const extractMutation = useMutation({
    mutationFn: async (emailText: string) => {
      const response = await fetch("/api/b2b/extract-quote-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailText }),
      });
      if (!response.ok) throw new Error("Failed to extract data");
      return response.json();
    },
    onSuccess: (data) => {
      setExtractedData(data);
      toast({
        title: "Data Extracted",
        description: "Successfully extracted quote information from email",
      });
      setActiveTab("review");
    },
    onError: (error) => {
      toast({
        title: "Extraction Failed",
        description: error instanceof Error ? error.message : "Failed to extract data",
        variant: "destructive",
      });
    },
  });

  // Fetch shipping quotes
  const { data: shippingMethods, isLoading: shippingLoading } = useQuery<ShippingMethod[]>({
    queryKey: ["/api/b2b/shipping-quotes", extractedData],
    queryOptions: {
      enabled: !!extractedData.address && !!extractedData.products?.length,
    },
  });

  // Create quote in BigCommerce
  const createQuoteMutation = useMutation({
    mutationFn: async (quoteData: ExtractedData & { shipping?: ShippingMethod }) => {
      const response = await fetch("/api/b2b/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(quoteData),
      });
      if (!response.ok) throw new Error("Failed to create quote");
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Quote Created",
        description: `Quote #${data.id} has been saved to BigCommerce`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/b2b/quotes"] });
    },
    onError: (error) => {
      toast({
        title: "Quote Creation Failed",
        description: error instanceof Error ? error.message : "Failed to create quote",
        variant: "destructive",
      });
    },
  });

  // Send quote email
  const sendEmailMutation = useMutation({
    mutationFn: async (quoteId: string) => {
      const response = await fetch(`/api/b2b/quotes/${quoteId}/send`, {
        method: "POST",
      });
      if (!response.ok) throw new Error("Failed to send email");
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Quote Sent",
        description: "Quote email has been sent to the customer",
      });
    },
    onError: (error) => {
      toast({
        title: "Email Failed",
        description: error instanceof Error ? error.message : "Failed to send email",
        variant: "destructive",
      });
    },
  });

  // Fetch existing quotes
  const { data: quotes, isLoading: quotesLoading } = useQuery<Quote[]>({
    queryKey: ["/api/b2b/quotes"],
    queryOptions: {
      enabled: isAuthenticated,
    },
  });

  const handleExtractData = () => {
    if (!emailText.trim()) {
      toast({
        title: "No Email Text",
        description: "Please paste an email to extract data from",
        variant: "destructive",
      });
      return;
    }
    extractMutation.mutate(emailText);
  };

  const handleCreateQuote = () => {
    const selectedShippingMethod = shippingMethods?.find(m => m.id === selectedShipping);
    createQuoteMutation.mutate({
      ...extractedData,
      shipping: selectedShippingMethod,
    });
  };

  const handleUpdateField = (field: string, value: any) => {
    setExtractedData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleUpdateProduct = (index: number, field: string, value: any) => {
    setExtractedData(prev => ({
      ...prev,
      products: prev.products?.map((p, i) => 
        i === index ? { ...p, [field]: value } : p
      )
    }));
  };

  const handleAddProduct = () => {
    setExtractedData(prev => ({
      ...prev,
      products: [...(prev.products || []), { sku: "", name: "", quantity: 1, price: 0 }]
    }));
  };

  const handleRemoveProduct = (index: number) => {
    setExtractedData(prev => ({
      ...prev,
      products: prev.products?.filter((_, i) => i !== index)
    }));
  };

  return (
    <div className="min-h-screen bg-background">
      <MobileHeader title="B2B Quote Management" showBackButton />
      
      <div className="container mx-auto p-4 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex-1">
            <h1 className="text-2xl font-bold hidden md:block">B2B Quote Management</h1>
            <p className="text-muted-foreground">
              Extract quote requests from emails and create BigCommerce B2B quotes
            </p>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="extract">Extract</TabsTrigger>
            <TabsTrigger value="rules">Rules</TabsTrigger>
            <TabsTrigger value="review">Review</TabsTrigger>
            <TabsTrigger value="quotes">Quotes</TabsTrigger>
          </TabsList>

          <TabsContent value="extract" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Email Quote Extraction</CardTitle>
                <CardDescription>
                  Paste an email containing a quote request to extract structured data
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email-text">Email Content</Label>
                  <Textarea
                    id="email-text"
                    placeholder="Paste the email text here..."
                    value={emailText}
                    onChange={(e) => setEmailText(e.target.value)}
                    className="min-h-[300px] font-mono text-sm"
                  />
                </div>
                
                <Button 
                  onClick={handleExtractData}
                  disabled={extractMutation.isPending || !emailText.trim()}
                  className="w-full md:w-auto"
                >
                  {extractMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Extracting...
                    </>
                  ) : (
                    <>
                      <Brain className="mr-2 h-4 w-4" />
                      Extract & Map Data
                    </>
                  )}
                </Button>

                {extractedData.buyerEmail && (
                  <Alert>
                    <CheckCircle className="h-4 w-4" />
                    <AlertTitle>Data Extracted</AlertTitle>
                    <AlertDescription>
                      Successfully extracted data from email. Review in the "Review" tab.
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="rules" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Processing Rules</CardTitle>
                <CardDescription>
                  Define custom rules for extracting and mapping data
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  {rules.map((rule) => (
                    <div key={rule.id} className="flex items-center gap-2 p-3 border rounded-lg">
                      <div className="flex-1">
                        <div className="font-medium">{rule.name}</div>
                        <div className="text-sm text-muted-foreground">
                          If {rule.condition} → {rule.action}
                        </div>
                      </div>
                      <Badge variant={rule.enabled ? "default" : "secondary"}>
                        {rule.enabled ? "Active" : "Disabled"}
                      </Badge>
                      <Button size="icon" variant="ghost">
                        <Edit className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
                
                <Button variant="outline" className="w-full">
                  <Plus className="mr-2 h-4 w-4" />
                  Add Rule
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="review" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Review Quote Details</CardTitle>
                <CardDescription>
                  Review and edit extracted information before creating the quote
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Customer Information */}
                <div className="space-y-4">
                  <h3 className="text-lg font-medium">Customer Information</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="buyer-name">Name</Label>
                      <Input
                        id="buyer-name"
                        value={extractedData.buyerName || ""}
                        onChange={(e) => handleUpdateField("buyerName", e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="buyer-email">Email</Label>
                      <Input
                        id="buyer-email"
                        type="email"
                        value={extractedData.buyerEmail || ""}
                        onChange={(e) => handleUpdateField("buyerEmail", e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="company-name">Company</Label>
                      <Input
                        id="company-name"
                        value={extractedData.companyName || ""}
                        onChange={(e) => handleUpdateField("companyName", e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="po-number">PO Number</Label>
                      <Input
                        id="po-number"
                        value={extractedData.poNumber || ""}
                        onChange={(e) => handleUpdateField("poNumber", e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Products */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-medium">Products</h3>
                    <Button size="sm" variant="outline" onClick={handleAddProduct}>
                      <Plus className="mr-2 h-4 w-4" />
                      Add Product
                    </Button>
                  </div>
                  
                  <div className="space-y-2">
                    {extractedData.products?.map((product, index) => (
                      <div key={index} className="flex items-center gap-2 p-3 border rounded-lg">
                        <div className="flex-1 grid grid-cols-1 md:grid-cols-4 gap-2">
                          <Input
                            placeholder="SKU"
                            value={product.sku || ""}
                            onChange={(e) => handleUpdateProduct(index, "sku", e.target.value)}
                          />
                          <Input
                            placeholder="Product Name"
                            value={product.name || ""}
                            onChange={(e) => handleUpdateProduct(index, "name", e.target.value)}
                            className="md:col-span-2"
                          />
                          <div className="flex gap-2">
                            <Input
                              type="number"
                              placeholder="Qty"
                              value={product.quantity || 1}
                              onChange={(e) => handleUpdateProduct(index, "quantity", parseInt(e.target.value))}
                              className="w-20"
                            />
                            <Input
                              type="number"
                              placeholder="Price"
                              value={product.price || 0}
                              onChange={(e) => handleUpdateProduct(index, "price", parseFloat(e.target.value))}
                              className="w-24"
                            />
                            <Button 
                              size="icon" 
                              variant="ghost"
                              onClick={() => handleRemoveProduct(index)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <Separator />

                {/* Shipping */}
                <div className="space-y-4">
                  <h3 className="text-lg font-medium">Shipping</h3>
                  {shippingLoading ? (
                    <div className="flex items-center justify-center p-8">
                      <Loader2 className="h-6 w-6 animate-spin" />
                    </div>
                  ) : shippingMethods && shippingMethods.length > 0 ? (
                    <Select value={selectedShipping} onValueChange={setSelectedShipping}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select shipping method" />
                      </SelectTrigger>
                      <SelectContent>
                        {shippingMethods.map((method) => (
                          <SelectItem key={method.id} value={method.id}>
                            {method.name} - ${method.cost.toFixed(2)}
                            {method.estimatedDays && ` (${method.estimatedDays} days)`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Alert>
                      <AlertCircle className="h-4 w-4" />
                      <AlertTitle>No Shipping Methods</AlertTitle>
                      <AlertDescription>
                        Add address details to fetch shipping quotes
                      </AlertDescription>
                    </Alert>
                  )}
                </div>

                <div className="flex gap-2">
                  <Button 
                    onClick={handleCreateQuote}
                    disabled={createQuoteMutation.isPending || !extractedData.buyerEmail}
                  >
                    {createQuoteMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        <Save className="mr-2 h-4 w-4" />
                        Save Quote to BigCommerce
                      </>
                    )}
                  </Button>
                  
                  {createQuoteMutation.data?.id && (
                    <Button 
                      variant="outline"
                      onClick={() => sendEmailMutation.mutate(createQuoteMutation.data.id)}
                      disabled={sendEmailMutation.isPending}
                    >
                      {sendEmailMutation.isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Sending...
                        </>
                      ) : (
                        <>
                          <Send className="mr-2 h-4 w-4" />
                          Email Quote to Customer
                        </>
                      )}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="quotes" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Quote History</CardTitle>
                <CardDescription>
                  View and manage existing quotes
                </CardDescription>
              </CardHeader>
              <CardContent>
                {quotesLoading ? (
                  <div className="flex items-center justify-center p-8">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : quotes && quotes.length > 0 ? (
                  <div className="space-y-2">
                    {quotes.map((quote) => (
                      <div key={quote.id} className="flex items-center justify-between p-4 border rounded-lg">
                        <div>
                          <div className="font-medium">
                            {quote.buyerName} - {quote.companyName || "No Company"}
                          </div>
                          <div className="text-sm text-muted-foreground">
                            {quote.buyerEmail} • ${quote.total.toFixed(2)}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Created: {new Date(quote.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={
                            quote.status === 'accepted' ? 'default' :
                            quote.status === 'sent' ? 'secondary' :
                            quote.status === 'declined' ? 'destructive' :
                            'outline'
                          }>
                            {quote.status}
                          </Badge>
                          <Button size="icon" variant="ghost">
                            <Copy className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost">
                            <Send className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center p-8 text-muted-foreground">
                    No quotes found
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}