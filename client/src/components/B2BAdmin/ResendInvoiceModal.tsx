import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface InvoiceDetail {
  orderNumber: string;
  invoiceDate?: string | null;
  dueDate?: string | null;
  amount: number | string;
}

interface ResendInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoiceIds: number[];
  orderNumbers: string[];
  invoiceDetails?: InvoiceDetail[];
  defaultEmail?: string;
  customerName?: string;
}

export default function ResendInvoiceModal({
  isOpen,
  onClose,
  invoiceIds,
  orderNumbers,
  invoiceDetails = [],
  defaultEmail = "",
  customerName,
}: ResendInvoiceModalProps) {
  const { toast } = useToast();
  const [toEmail, setToEmail] = useState(defaultEmail);
  const [customBody, setCustomBody] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [combineIntoOneEmail, setCombineIntoOneEmail] = useState(true);

  const { data: emailTemplateSetting } = useQuery<{ value: string }>({
    queryKey: ['/api/invoices/settings/email_template'],
    enabled: isOpen,
  });

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setToEmail(defaultEmail);
      setCombineIntoOneEmail(true);
      const template = (emailTemplateSetting as any)?.value;
      setCustomBody(template || defaultEmailTemplate);
    }
  }, [isOpen, defaultEmail]);

  // Update body if template loads after open
  useEffect(() => {
    if (isOpen && emailTemplateSetting) {
      const template = (emailTemplateSetting as any)?.value;
      if (template) setCustomBody(template);
    }
  }, [emailTemplateSetting, isOpen]);

  const defaultEmailTemplate = `Dear {{customerName}},

Please find attached your invoice(s) for recent orders.

Payment is due by the date shown on each invoice. If you have any questions, please reply to this email.

Thank you for your business.

Kind regards,
Super Pharmacy Plus`;

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      const isBulk = invoiceIds.length > 1;
      const payload: any = {
        invoiceIds,
        toEmail: toEmail || undefined,
        customBody: customBody || undefined,
        customerName,
        invoiceDetails,
      };

      if (isBulk) {
        payload.combineIntoOneEmail = combineIntoOneEmail;
      }

      const res = await apiRequest("POST", "/api/b2b-admin/invoices/resend", payload);
      const data = await res.json();
      
      toast({
        title: "Invoices Sent",
        description: `Successfully sent ${data.successCount} invoice(s).${data.failCount > 0 ? ` ${data.failCount} failed.` : ""}`,
      });
      onClose();
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isBulk = invoiceIds.length > 1;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Resend Invoice{isBulk ? "s" : ""}</DialogTitle>
          <DialogDescription>
            Send the selected invoice{isBulk ? "s" : ""} to the customer via email.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>Selected Order{isBulk ? "s" : ""}</Label>
            <div className="flex flex-wrap gap-2">
              {orderNumbers.map((num) => (
                <Badge key={num} variant="secondary">
                  #{num}
                </Badge>
              ))}
            </div>
          </div>

          {isBulk && (
            <div className="flex items-center justify-between rounded-md border px-3 py-2.5 bg-muted/30">
              <div className="space-y-0.5">
                <Label className="text-sm font-medium">Send as one combined email</Label>
                <p className="text-xs text-muted-foreground">
                  One email with a summary table of all selected orders
                </p>
              </div>
              <Switch
                checked={combineIntoOneEmail}
                onCheckedChange={setCombineIntoOneEmail}
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="email">To Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="customer@example.com"
              value={toEmail}
              onChange={(e) => setToEmail(e.target.value)}
            />
            <p className="text-[10px] text-muted-foreground">
              {isBulk && combineIntoOneEmail
                ? "Required for combined email send."
                : "Leave blank to use the default billing email on file."}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="message">Email Message</Label>
            <Textarea
              id="message"
              placeholder="Add a personalized note..."
              value={customBody}
              onChange={(e) => setCustomBody(e.target.value)}
              rows={6}
              className="text-sm font-mono"
            />
            <p className="text-[10px] text-muted-foreground">
              Use {"{{customerName}}"} to insert the customer's name.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting || (isBulk && combineIntoOneEmail && !toEmail)}>
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Send Email{isBulk ? "s" : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
