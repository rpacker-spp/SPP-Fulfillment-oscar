import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Loader2, FileText, Send, CheckCircle2 } from "lucide-react";

export default function TestInvoicePage() {
  const [orderId, setOrderId] = useState("460495");
  const [loading, setLoading] = useState(false);
  const [invoice, setInvoice] = useState<any>(null);
  const { toast } = useToast();

  const createInvoice = async (sendEmail: boolean) => {
    setLoading(true);
    try {
      // First, try to get the order from BigCommerce
      const orderResponse = await fetch(`/api/bigcommerce/order/${orderId}`);
      if (!orderResponse.ok) {
        throw new Error("Failed to fetch order from BigCommerce");
      }
      const orderData = await orderResponse.json();
      
      // Create the invoice
      const response = await fetch("/api/invoices", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          orderId: parseInt(orderId),
          sendEmail,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(error);
      }

      const newInvoice = await response.json();
      setInvoice(newInvoice);
      
      toast({
        title: sendEmail ? "Invoice Created & Sent!" : "Invoice Created!",
        description: `Invoice #${newInvoice.invoice_number} has been ${sendEmail ? 'created and emailed' : 'created'}`,
      });
      
      return newInvoice;
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to create invoice",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container mx-auto py-8">
      <Card className="max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Test Invoice Creation</CardTitle>
          <CardDescription>
            Create an invoice for a BigCommerce order
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="orderId">Order ID</Label>
            <Input
              id="orderId"
              type="text"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              placeholder="Enter BigCommerce Order ID"
            />
          </div>

          <div className="flex gap-2">
            <Button
              onClick={() => createInvoice(false)}
              disabled={loading || !orderId}
            >
              {loading ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <FileText className="h-4 w-4 mr-2" />
              )}
              Create Invoice Only
            </Button>
            
            <Button
              onClick={() => createInvoice(true)}
              disabled={loading || !orderId}
              variant="default"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Send className="h-4 w-4 mr-2" />
              )}
              Create & Email Invoice
            </Button>
          </div>

          {invoice && (
            <Card className="mt-6 bg-green-50 border-green-200">
              <CardHeader>
                <CardTitle className="text-green-800 flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5" />
                  Invoice Created Successfully!
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p><strong>Invoice Number:</strong> {invoice.invoice_number}</p>
                <p><strong>Order ID:</strong> {invoice.order_id}</p>
                <p><strong>Customer:</strong> {invoice.customer_name}</p>
                <p><strong>Total:</strong> ${invoice.total_amount}</p>
                <p><strong>Status:</strong> {invoice.status}</p>
                {invoice.pdf_url && (
                  <p>
                    <strong>PDF URL:</strong>{" "}
                    <a
                      href={invoice.pdf_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline"
                    >
                      View Invoice PDF
                    </a>
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </CardContent>
      </Card>
    </div>
  );
}