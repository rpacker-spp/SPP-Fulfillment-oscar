import { useState } from "react";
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
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface ResendInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoiceIds: number[];
  invoiceNumbers: string[];
  defaultEmail?: string;
}

export default function ResendInvoiceModal({
  isOpen,
  onClose,
  invoiceIds,
  invoiceNumbers,
  defaultEmail = "",
}: ResendInvoiceModalProps) {
  const { toast } = useToast();
  const [toEmail, setToEmail] = useState(defaultEmail);
  const [customBody, setCustomBody] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      const res = await apiRequest("POST", "/api/b2b-admin/invoices/resend", {
        invoiceIds,
        toEmail: toEmail || undefined,
        customBody: customBody || undefined,
      });
      const data = await res.json();
      
      toast({
        title: "Invoices Resent",
        description: `Successfully resent ${data.successCount} invoice(s). ${data.failCount > 0 ? `${data.failCount} failed.` : ""}`,
      });
      onClose();
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Resend Invoices</DialogTitle>
          <DialogDescription>
            Send the selected invoices to the customer via email.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>Selected Invoices</Label>
            <div className="flex flex-wrap gap-2">
              {invoiceNumbers.map((num) => (
                <Badge key={num} variant="secondary">
                  {num}
                </Badge>
              ))}
            </div>
          </div>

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
              Leave blank to use the default billing email on file.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="message">Custom Message (Optional)</Label>
            <Textarea
              id="message"
              placeholder="Add a personalized note..."
              value={customBody}
              onChange={(e) => setCustomBody(e.target.value)}
              rows={4}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Send Email
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
