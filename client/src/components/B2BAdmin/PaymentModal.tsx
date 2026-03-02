import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Loader2, Search, RotateCcw } from "lucide-react";
import { format } from "date-fns";

interface Invoice {
  invoice_id: number;
  invoiceNumber: string;
  orderNumber: string;
  dueDate: string | null;
  invoiceDate: string | null;
  originalBalance: { value: number; code: string };
  openBalance: { value: number; code: string };
  currency: string;
  customerId: string;
  customerName: string;
  status: number;
}

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  preloadedInvoices: Invoice[];
  allOutstandingInvoices: Invoice[];
}

export default function PaymentModal({
  isOpen,
  onClose,
  preloadedInvoices,
  allOutstandingInvoices,
}: PaymentModalProps) {
  const { toast } = useToast();

  // Safely parse balance values — B2B API may return strings instead of numbers
  const num = (v: any): number => {
    const n = typeof v === "number" ? v : parseFloat(String(v ?? 0));
    return isNaN(n) ? 0 : n;
  };

  const [searchTerm, setSearchTerm] = useState("");
  const [searchMode, setSearchMode] = useState<"company" | "order" | "text">("text");
  const [selectedInvoices, setSelectedInvoices] = useState<Set<number>>(new Set());
  const [paymentAmounts, setPaymentAmounts] = useState<Record<number, string>>({});
  
  // Payment fields
  const [paymentMethod, setPaymentMethod] = useState("Bank Transfer");
  const [reference, setReference] = useState("");
  const [paymentDate, setPaymentDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Initialize from preloaded invoices
  useEffect(() => {
    if (isOpen) {
      const ids = new Set(preloadedInvoices.map((inv) => inv.invoice_id));
      setSelectedInvoices(ids);
      
      const amounts: Record<number, string> = {};
      preloadedInvoices.forEach((inv) => {
        amounts[inv.invoice_id] = num(inv.openBalance.value).toString();
      });
      setPaymentAmounts(amounts);
    }
  }, [isOpen, preloadedInvoices]);

  const filteredInvoices = allOutstandingInvoices.filter((inv) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    if (searchMode === "company") return inv.customerName.toLowerCase().includes(term);
    if (searchMode === "order") return inv.orderNumber.toLowerCase().includes(term);
    return (
      inv.invoiceNumber.toLowerCase().includes(term) ||
      inv.orderNumber.toLowerCase().includes(term) ||
      inv.customerName.toLowerCase().includes(term)
    );
  });

  const toggleInvoice = (inv: Invoice) => {
    const newSet = new Set(selectedInvoices);
    if (newSet.has(inv.invoice_id)) {
      newSet.delete(inv.invoice_id);
    } else {
      newSet.add(inv.invoice_id);
      if (!paymentAmounts[inv.invoice_id]) {
        setPaymentAmounts((prev) => ({
          ...prev,
          [inv.invoice_id]: num(inv.openBalance.value).toString(),
        }));
      }
    }
    setSelectedInvoices(newSet);
  };

  const handleAmountChange = (id: number, val: string) => {
    setPaymentAmounts((prev) => ({ ...prev, [id]: val }));
  };

  const resetAmounts = () => {
    const amounts: Record<number, string> = {};
    allOutstandingInvoices.forEach((inv) => {
      if (selectedInvoices.has(inv.invoice_id)) {
        amounts[inv.invoice_id] = num(inv.openBalance.value).toString();
      }
    });
    setPaymentAmounts(amounts);
  };

  const selectedList = allOutstandingInvoices.filter((inv) =>
    selectedInvoices.has(inv.invoice_id)
  );

  const totalAmount = selectedList.reduce((sum, inv) => {
    const val = parseFloat(paymentAmounts[inv.invoice_id] || "0");
    return sum + (isNaN(val) ? 0 : val);
  }, 0);

  const handleSubmit = async () => {
    if (!reference) {
      toast({ title: "Error", description: "Reference/Memo is required", variant: "destructive" });
      return;
    }

    if (selectedInvoices.size === 0) {
      toast({ title: "Error", description: "No invoices selected", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    try {
      const items = selectedList.map((inv) => ({
        invoiceId: inv.invoice_id,
        amount: paymentAmounts[inv.invoice_id],
        customerId: inv.customerId,
        orderNumber: inv.orderNumber,
        currency: inv.originalBalance.code,
      }));

      const res = await apiRequest("POST", "/api/b2b-admin/payments", {
        items,
        payment_method: paymentMethod,
        reference,
        payment_date: paymentDate,
      });

      const data = await res.json();
      const failed = data.results.filter((r: any) => !r.success);
      
      if (failed.length === 0) {
        toast({
          title: "Payment Recorded",
          description: `Successfully recorded payment for ${selectedInvoices.size} invoice(s) totalling $${totalAmount.toFixed(2)}`,
        });
        queryClient.invalidateQueries({ queryKey: ["/api/b2b-admin/invoices/outstanding"] });
        onClose();
      } else {
        toast({
          title: "Partial Success",
          description: `${data.results.length - failed.length} succeeded, ${failed.length} failed.`,
          variant: "destructive",
        });
      }
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Record B2B Payment</DialogTitle>
          <DialogDescription>
            Record offline payments for one or more B2B invoices.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Invoice Selection */}
          <div className="space-y-2">
            <Label className="text-base font-semibold">1. Select Invoices</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search invoices..."
                  className="pl-8"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <Select value={searchMode} onValueChange={(v: any) => setSearchMode(v)}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">All Fields</SelectItem>
                  <SelectItem value="company">Company</SelectItem>
                  <SelectItem value="order">Order #</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="border rounded-md max-h-[200px] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[40px]"></TableHead>
                    <TableHead>Invoice / Company</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredInvoices.map((inv) => (
                    <TableRow key={inv.invoice_id}>
                      <TableCell>
                        <Checkbox
                          checked={selectedInvoices.has(inv.invoice_id)}
                          onCheckedChange={() => toggleInvoice(inv)}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{inv.invoiceNumber}</div>
                        <div className="text-xs text-muted-foreground">{inv.customerName}</div>
                      </TableCell>
                      <TableCell className="text-sm">
                        {inv.dueDate ? format(new Date(inv.dueDate), "dd/MM/yyyy") : "—"}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        ${num(inv.openBalance.value).toFixed(2)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Payment Details */}
          <div className="space-y-4">
            <Label className="text-base font-semibold">2. Payment Information</Label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Method</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                    <SelectItem value="Cash">Cash</SelectItem>
                    <SelectItem value="Cheque">Cheque</SelectItem>
                    <SelectItem value="Direct Debit">Direct Debit</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Reference / Memo</Label>
                <Input
                  placeholder="e.g. EFT-12345"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Date</Label>
                <Input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Allocation Table */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <Label className="text-base font-semibold">3. Allocation</Label>
              <Button variant="ghost" size="sm" onClick={resetAmounts}>
                <RotateCcw className="h-4 w-4 mr-2" />
                Reset All
              </Button>
            </div>
            <div className="border rounded-md">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice / Order</TableHead>
                    <TableHead className="text-right">Outstanding</TableHead>
                    <TableHead className="text-right w-[150px]">Amount to Pay</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedList.map((inv) => (
                    <TableRow key={inv.invoice_id}>
                      <TableCell>
                        <div className="font-medium">{inv.invoiceNumber}</div>
                        <div className="text-xs text-muted-foreground">Order: {inv.orderNumber}</div>
                      </TableCell>
                      <TableCell className="text-right">
                        ${num(inv.openBalance.value).toFixed(2)}
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          className="text-right"
                          value={paymentAmounts[inv.invoice_id] || ""}
                          onChange={(e) => handleAmountChange(inv.invoice_id, e.target.value)}
                          max={num(inv.openBalance.value)}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                  {selectedList.length > 0 && (
                    <TableRow className="bg-muted/50 font-bold">
                      <TableCell>Total Allocation</TableCell>
                      <TableCell className="text-right">
                        ${selectedList.reduce((s, i) => s + num(i.openBalance.value), 0).toFixed(2)}
                      </TableCell>
                      <TableCell className="text-right text-primary text-lg">
                        ${totalAmount.toFixed(2)}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting || selectedInvoices.size === 0}>
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Confirm Payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
