import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Mail, Send } from "lucide-react";

interface EmailConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSend: (config: EmailConfig) => void;
  isLoading?: boolean;
  quoteInfo?: {
    quoteNumber?: string;
    buyerEmail?: string;
    buyerName?: string;
  };
}

export interface EmailConfig {
  toAddress: string;
  ccAddress?: string;
  template: string;
  attachPdf: boolean;
  language: string;
}

const EMAIL_TEMPLATES = [
  { value: "Database with checkout button", label: "Database (with checkout button)" },
  { value: "Simple", label: "Simple" },
  { value: "Simple with Pictures", label: "Simple with Pictures" },
  { value: "Waves with Pictures", label: "Waves with Pictures" },
  { value: "Modern with checkout link", label: "Modern with checkout link" },
  { value: "Modern without checkout link", label: "Modern without checkout link" },
  { value: "Sky", label: "Sky" },
  { value: "Dots", label: "Dots" }
];

const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" }
];

export function EmailConfirmationModal({ 
  isOpen, 
  onClose, 
  onSend, 
  isLoading = false, 
  quoteInfo 
}: EmailConfirmationModalProps) {
  const [toAddress, setToAddress] = useState(quoteInfo?.buyerEmail || "");
  const [ccAddress, setCcAddress] = useState("");
  const [template, setTemplate] = useState("Database with checkout button");
  const [attachPdf, setAttachPdf] = useState(true);
  const [language, setLanguage] = useState("en");

  // Reset form fields when modal closes
  useEffect(() => {
    if (!isOpen) {
      setCcAddress("");
      setTemplate("Database with checkout button");
      setAttachPdf(true);
      setLanguage("en");
    }
  }, [isOpen]);

  // Debug: Log the quoteInfo when modal opens
  useEffect(() => {
    if (isOpen) {
      console.log("Email modal opened with quoteInfo:", quoteInfo);
    }
  }, [isOpen, quoteInfo]);

  // Update email when quoteInfo changes
  useEffect(() => {
    if (quoteInfo?.buyerEmail) {
      console.log("Setting toAddress to:", quoteInfo.buyerEmail);
      setToAddress(quoteInfo.buyerEmail);
    }
  }, [quoteInfo?.buyerEmail]);

  const handleSend = () => {
    const config: EmailConfig = {
      toAddress: toAddress.trim(),
      ccAddress: ccAddress.trim() || undefined,
      template,
      attachPdf,
      language
    };
    onSend(config);
  };

  const isValidEmail = (email: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  const isFormValid = () => {
    // toAddress is set by BigCommerce and always valid
    if (!toAddress.trim()) return false;
    if (ccAddress.trim() && !isValidEmail(ccAddress)) return false;
    return true;
  };

  const handleClose = () => {
    if (!isLoading) {
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-blue-600" />
            Send Quote Email
          </DialogTitle>
          <DialogDescription>
            {quoteInfo?.quoteNumber && (
              <>Configure email settings for quote {quoteInfo.quoteNumber}</>
            )}
            {quoteInfo?.buyerName && (
              <> to {quoteInfo.buyerName}</>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* To Address */}
          <div className="space-y-2">
            <Label htmlFor="to-address">To Address * (Set by BigCommerce)</Label>
            <Input
              id="to-address"
              type="email"
              value={toAddress}
              disabled
              className="bg-gray-50 text-gray-800 cursor-not-allowed font-medium"
              placeholder={toAddress ? toAddress : "No email address found"}
            />
            <p className="text-xs text-muted-foreground">
              The recipient email is automatically set by BigCommerce B2B based on the quote buyer
            </p>
            {!toAddress && (
              <p className="text-xs text-orange-600">
                ⚠️ No buyer email found in quote data
              </p>
            )}
          </div>

          {/* CC Address */}
          <div className="space-y-2">
            <Label htmlFor="cc-address">CC Address (Optional)</Label>
            <Input
              id="cc-address"
              type="email"
              value={ccAddress}
              onChange={(e) => setCcAddress(e.target.value)}
              placeholder="manager@company.com"
              disabled={isLoading}
            />
            {ccAddress && !isValidEmail(ccAddress) && (
              <p className="text-sm text-red-600">Please enter a valid email address</p>
            )}
          </div>

          {/* Template */}
          <div className="space-y-2">
            <Label htmlFor="template">Email Template</Label>
            <Select value={template} onValueChange={setTemplate} disabled={isLoading}>
              <SelectTrigger id="template">
                <SelectValue placeholder="Select email template" />
              </SelectTrigger>
              <SelectContent>
                {EMAIL_TEMPLATES.map((tmpl) => (
                  <SelectItem key={tmpl.value} value={tmpl.value}>
                    {tmpl.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Language */}
          <div className="space-y-2">
            <Label htmlFor="language">Language</Label>
            <Select value={language} onValueChange={setLanguage} disabled={isLoading}>
              <SelectTrigger id="language">
                <SelectValue placeholder="Select language" />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((lang) => (
                  <SelectItem key={lang.value} value={lang.value}>
                    {lang.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Attach PDF */}
          <div className="flex items-center space-x-2">
            <Checkbox
              id="attach-pdf"
              checked={attachPdf}
              onCheckedChange={(checked) => setAttachPdf(checked === true)}
              disabled={isLoading}
            />
            <Label 
              htmlFor="attach-pdf" 
              className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
            >
              Attach PDF quote
            </Label>
          </div>

          {/* Email Preview */}
          <div className="p-3 bg-gray-50 rounded-lg text-sm">
            <p className="font-medium text-gray-700 mb-1">Email Preview:</p>
            <p><strong>To:</strong> {toAddress || "buyer@company.com"}</p>
            {ccAddress && <p><strong>CC:</strong> {ccAddress}</p>}
            <p><strong>Template:</strong> {EMAIL_TEMPLATES.find(t => t.value === template)?.label}</p>
            <p><strong>Language:</strong> {LANGUAGES.find(l => l.value === language)?.label}</p>
            <p><strong>PDF Attachment:</strong> {attachPdf ? "Yes" : "No"}</p>
          </div>
        </div>

        <div className="flex gap-2 mt-6">
          <Button
            variant="outline"
            onClick={handleClose}
            disabled={isLoading}
            className="flex-1"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSend}
            disabled={!isFormValid() || isLoading}
            className="flex-1"
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Sending...
              </>
            ) : (
              <>
                <Send className="mr-2 h-4 w-4" />
                Send Email
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}