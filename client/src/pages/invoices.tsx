import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  Mail,
  FileText,
  History,
  Settings,
  Send,
  Eye,
  Edit,
  Download,
  CheckCircle,
  XCircle,
  AlertCircle,
  Loader2,
  ExternalLink,
  Save,
  Key,
  AlertTriangle,
  Trash2,
  MoreHorizontal,
  Check,
  Archive,
  Zap,
  Search,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  X,
  RotateCcw,
  RefreshCw,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { ApiKeyDialog } from "./invoices-api-key-dialog";

export default function InvoicesPage() {
  const { toast } = useToast();
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  
  // Bulk action states
  const [selectedInvoices, setSelectedInvoices] = useState<number[]>([]);
  const [bulkEmailDialogOpen, setBulkEmailDialogOpen] = useState(false);
  const [bulkGenerateDialogOpen, setBulkGenerateDialogOpen] = useState(false);
  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  const [bulkOrderIds, setBulkOrderIds] = useState("");
  const [apiKeyDialogOpen, setApiKeyDialogOpen] = useState(false);
  
  // Form states
  const [orderId, setOrderId] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [toEmail, setToEmail] = useState("");
  const [ccEmail, setCcEmail] = useState("");
  const [editData, setEditData] = useState<any>({});
  const [emailTemplate, setEmailTemplate] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  
  // SendGrid API key management
  const [newApiKey, setNewApiKey] = useState("");
  const [validatingApiKey, setValidatingApiKey] = useState(false);
  
  // Search and pagination states
  const [searchInput, setSearchInput] = useState(""); // What user types
  const [searchTerm, setSearchTerm] = useState(""); // What actually gets searched
  const [sortBy, setSortBy] = useState<'createdAt' | 'orderId' | 'totalAmount' | 'paymentStatus' | 'lastSentAt'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'unpaid' | 'manual'>('all');

  // Function to perform search
  const performSearch = () => {
    setSearchTerm(searchInput);
    setCurrentPage(1);
  };

  // Handle Enter key press
  const handleSearchKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      performSearch();
    }
  };

  // Fetch invoices with search/sort/pagination/statusFilter
  const { data: invoiceData, isLoading: invoicesLoading } = useQuery({
    queryKey: ['/api/invoices', searchTerm, sortBy, sortOrder, currentPage, pageSize, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        search: searchTerm,
        sortBy,
        sortOrder,
        page: currentPage.toString(),
        limit: pageSize.toString(),
        statusFilter
      });

      const response = await fetch(`/api/invoices?${params}`);
      if (!response.ok) throw new Error('Failed to fetch invoices');
      return response.json();
    },
    refetchInterval: 30000,
  });

  const invoices = invoiceData?.invoices || [];
  const totalInvoices = invoiceData?.total || 0;
  const totalPages = invoiceData?.totalPages || 1;
  
  // Fetch auto mode setting
  const { data: autoModeSetting } = useQuery({
    queryKey: ['/api/invoices/settings/auto_mode'],
  });

  // Fetch email template setting
  const { data: emailTemplateSetting } = useQuery({
    queryKey: ['/api/invoices/settings/email_template'],
  });
  
  const { data: webhookSecretSetting } = useQuery({
    queryKey: ['/api/invoices/settings/webhook_secret'],
  });

  // Validate SendGrid API key
  const validateSendGrid = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/invoices/validate-sendgrid');
      if (!response.ok) throw new Error('Failed to validate SendGrid');
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: data.valid ? "✅ SendGrid Valid" : "❌ SendGrid Invalid",
        description: data.valid ? 
          `Connected to ${data.account?.type || 'Unknown'} account` :
          `Error: ${data.error?.message || 'Unknown error'}`,
        variant: data.valid ? "default" : "destructive",
      });
    },
    onError: (error: any) => {
      toast({
        title: "SendGrid Check Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Update SendGrid API key mutation
  const updateApiKey = useMutation({
    mutationFn: async (apiKey: string) => {
      const response = await fetch('/api/invoices/update-sendgrid-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey }),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update API key');
      }
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "✅ API Key Updated",
        description: `Connected to ${data.account?.type || 'Unknown'} account`,
      });
      setApiKeyDialogOpen(false);
    },
    onError: (error: any) => {
      toast({
        title: "API Key Update Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Default email template
  const defaultEmailTemplate = `Dear {{customerName}},

Thank you for your order #{{orderId}}. Please find your tax invoice attached for the amount of {{orderTotal}}.

Order Date: {{orderDate}}
Payment Method: {{paymentMethod}}

Shipping to: {{shippingFirstName}} {{shippingLastName}}
{{shippingCompany}}

To view the progress of your order, or to track shipping please login to your account at SuperPharmacyPlus.

If you have any questions about this invoice, please contact us at {{supportEmail}}.

Best regards,
SuperPharmacyPlus Team`;
  
  // Initialize email template from settings
  useEffect(() => {
    if (emailTemplateSetting) {
      setEmailTemplate((emailTemplateSetting as any)?.value || defaultEmailTemplate);
    } else {
      setEmailTemplate(defaultEmailTemplate);
    }
  }, [emailTemplateSetting, defaultEmailTemplate]);

  // Initialize webhook secret from settings
  useEffect(() => {
    if (webhookSecretSetting) {
      setWebhookSecret((webhookSecretSetting as any)?.value || "");
    }
  }, [webhookSecretSetting]);
  
  // Fetch invoice history
  const { data: invoiceHistory = [] } = useQuery({
    queryKey: [`/api/invoices/${selectedInvoice?.id}/history`],
    enabled: showHistory && !!selectedInvoice,
    staleTime: 0, // Force fresh data every time
    gcTime: 0, // Don't cache the results
    queryFn: async () => {
      const response = await fetch(`/api/invoices/${selectedInvoice?.id}/history`);
      if (!response.ok) throw new Error('Failed to fetch history');
      return response.json();
    }
  });

  
  // Create invoice mutation
  const createInvoice = useMutation({
    mutationFn: async (data: any) => {
      console.log('🎯 FRONTEND: Starting invoice creation for order:', data.orderId);
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 120000); // 2 minute timeout for production
      
      try {
        const response = await fetch('/api/invoices/create', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          body: JSON.stringify(data),
          signal: controller.signal,
          credentials: 'include', // 🔧 CRITICAL: Include auth cookies for production
        });
        
        clearTimeout(timeoutId);
        console.log('🎯 FRONTEND: Response status:', response.status);
        
        // Handle specific error cases
        if (response.status === 401) {
          console.error('🚨 FRONTEND: Authentication failed - redirecting to login');
          window.location.href = '/login';
          throw new Error('Authentication required. Please log in again.');
        }
        
        if (response.status === 403) {
          console.error('🚨 FRONTEND: Access forbidden');
          throw new Error('Access denied. You may not have permission to create invoices.');
        }
        
        if (!response.ok) {
          const errorText = await response.text();
          console.error('🚨 FRONTEND: Invoice creation failed:', response.status, errorText);
          
          if (response.status >= 500) {
            throw new Error('Server error occurred. Please try again in a few moments.');
          }
          
          throw new Error(`Request failed (${response.status}). Please check the order ID and try again.`);
        }
        
        const result = await response.json();
        console.log('✅ FRONTEND: Invoice creation successful');
        return result;
      } catch (error: any) {
        clearTimeout(timeoutId);
        if (error.name === 'AbortError') {
          console.error('🚨 FRONTEND: Invoice creation timed out after 2 minutes');
          throw new Error('Invoice creation is taking longer than expected. The process may still complete in the background.');
        }
        console.error('🚨 FRONTEND: Invoice creation error:', error);
        throw error;
      }
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices'] });
      toast({
        title: data.success ? "Success" : "Error",
        description: data.message,
        variant: data.success ? "default" : "destructive",
      });
      setCreateDialogOpen(false);
      setOrderId("");
      setToEmail("");
      setCcEmail("");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create invoice",
        variant: "destructive",
      });
    },
  });
  
  // Update invoice mutation
  const updateInvoice = useMutation({
    mutationFn: async (data: any) => {
      const response = await fetch(`/api/invoices/${data.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data.updates),
      });
      if (!response.ok) throw new Error('Failed to update invoice');
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices'] });
      
      // Update the selectedInvoice with the saved changes
      if (selectedInvoice && data) {
        setSelectedInvoice({ ...selectedInvoice, ...data });
      }
      
      // Clear the edit data since changes are saved
      setEditData({});
      
      toast({
        title: "Success",
        description: "Invoice changes saved successfully. You can now regenerate the PDF to apply changes.",
      });
      // ✅ FIXED: Don't close modal after save - let user regenerate or close manually
      // setEditDialogOpen(false); // REMOVED
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update invoice",
        variant: "destructive",
      });
    },
  });
  
  // Resend invoice mutation
  const resendInvoice = useMutation({
    mutationFn: async (data: any) => {
      const response = await fetch(`/api/invoices/${data.orderId}/resend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toEmail: data.toEmail, ccEmail: data.ccEmail }),
      });
      if (!response.ok) throw new Error('Failed to resend invoice');
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices'] });
      toast({
        title: data.success ? "Success" : "Error",
        description: data.message,
        variant: data.success ? "default" : "destructive",
      });
      setSendDialogOpen(false);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to resend invoice",
        variant: "destructive",
      });
    },
  });
  
  // Edit invoice (duplicate of updateInvoice - keeping for compatibility)
  const editInvoice = useMutation({
    mutationFn: async (data: { id: number; updates: any }) => {
      const response = await fetch(`/api/invoices/${data.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data.updates),
      });
      if (!response.ok) throw new Error('Failed to update invoice');
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices'] });
      
      // Update the selectedInvoice with the saved changes
      if (selectedInvoice && data) {
        setSelectedInvoice({ ...selectedInvoice, ...data });
      }
      
      // Clear the edit data since changes are saved
      setEditData({});
      
      toast({
        title: "Success",
        description: "Invoice changes saved successfully. You can now regenerate the PDF to apply changes.",
      });
      // ✅ FIXED: Don't close modal after save - let user regenerate or close manually
      // setEditDialogOpen(false); // REMOVED
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update invoice",
        variant: "destructive",
      });
    },
  });

  // Regenerate PDF mutation - fetches fresh BC data, generates new PDF, preserves history
  const regeneratePdf = useMutation({
    mutationFn: async (invoiceId: number) => {
      const response = await fetch(`/api/invoices/${invoiceId}/regenerate-pdf`, {
        method: 'POST',
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to regenerate PDF');
      }
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices'] });
      toast({
        title: "PDF Regenerated",
        description: `PDF updated with fresh data for order ${data.invoice?.orderId || 'unknown'}`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to regenerate PDF",
        variant: "destructive",
      });
    },
  });
  
  // Delete invoice mutation
  const deleteInvoice = useMutation({
    mutationFn: async (invoiceId: number) => {
      const response = await fetch(`/api/invoices/${invoiceId}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error('Failed to delete invoice');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices'] });
      toast({
        title: "Success",
        description: "Invoice deleted successfully",
      });
      setDeleteDialogOpen(false);
      setSelectedInvoice(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete invoice",
        variant: "destructive",
      });
    },
  });

  // Bulk email invoices
  const bulkSendEmails = useMutation({
    mutationFn: async ({ invoiceIds, ccEmail }: { invoiceIds: number[], ccEmail?: string }) => {
      const response = await fetch('/api/invoices/bulk/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoiceIds, ccEmail }),
      });
      if (!response.ok) throw new Error('Failed to send emails');
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices'] });
      setBulkEmailDialogOpen(false);
      setSelectedInvoices([]);
      toast({
        title: "Bulk Email Complete",
        description: `${data.summary.successful} emails sent successfully, ${data.summary.failed} failed`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to send emails",
        variant: "destructive",
      });
    },
  });

  // Bulk generate invoices
  const bulkGenerateInvoices = useMutation({
    mutationFn: async ({ orderIds, sendEmail }: { orderIds: string[], sendEmail?: boolean }) => {
      const response = await fetch('/api/invoices/bulk/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderIds, sendEmail }),
      });
      if (!response.ok) throw new Error('Failed to generate invoices');
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices'] });
      setBulkGenerateDialogOpen(false);
      setBulkOrderIds("");
      toast({
        title: "Bulk Generation Complete",
        description: `${data.summary.successful} invoices created, ${data.summary.skipped} already existed, ${data.summary.failed} failed`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to generate invoices",
        variant: "destructive",
      });
    },
  });

  // Bulk delete invoices
  const bulkDeleteInvoices = useMutation({
    mutationFn: async (invoiceIds: number[]) => {
      const response = await fetch('/api/invoices/bulk', {
        method: 'DELETE',
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ invoiceIds }),
        credentials: 'include'
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to delete invoices: ${response.status} ${errorText}`);
      }
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices'] });
      setBulkDeleteDialogOpen(false);
      setSelectedInvoices([]);
      toast({
        title: "Bulk Delete Complete",
        description: `${data.summary.successful} invoices deleted successfully, ${data.summary.failed} failed`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete invoices",
        variant: "destructive",
      });
    },
  });

  // Bulk regenerate and resend all invoices
  const bulkRegenerateInvoices = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/invoices/bulk/regenerate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      if (!response.ok) throw new Error('Failed to regenerate invoices');
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices'] });
      toast({
        title: "Bulk Regenerate Complete",
        description: `${data.summary.successful} invoices regenerated and sent, ${data.summary.failed} failed`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to regenerate invoices",
        variant: "destructive",
      });
    },
  });

  // Update auto mode
  const updateAutoMode = useMutation({
    mutationFn: async (enabled: boolean) => {
      const response = await fetch('/api/invoices/settings/auto_mode', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: enabled }),
      });
      if (!response.ok) throw new Error('Failed to update auto mode');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices/settings/auto_mode'] });
      toast({
        title: "Success",
        description: "Auto mode setting updated",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update setting",
        variant: "destructive",
      });
    },
  });

  // Update email template mutation
  const updateEmailTemplate = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/invoices/settings/email_template', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: emailTemplate }),
      });
      if (!response.ok) throw new Error('Failed to update email template');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices/settings/email_template'] });
      toast({
        title: "Success",
        description: "Email template updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update email template",
        variant: "destructive",
      });
    },
  });

  // Update webhook secret mutation
  const updateWebhookSecret = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/invoices/settings/webhook_secret', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: webhookSecret }),
      });
      if (!response.ok) throw new Error('Failed to update webhook secret');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices/settings/webhook_secret'] });
      toast({
        title: "Success",
        description: "Webhook security configured successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update webhook secret",
        variant: "destructive",
      });
    },
  });

  // Get sweep service status
  const { data: sweepStatus, isLoading: sweepStatusLoading } = useQuery<{
    enabled: boolean;
    isRunning: boolean;
    lastSweepTime?: string;
    configuration?: {
      intervalMinutes: number;
      maxOrdersPerSweep: number;
      lookbackDays: number;
      rateLimitMs: number;
    };
  }>({
    queryKey: ['/api/invoices/sweep/status'],
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Toggle sweep service (enable/disable)
  const toggleSweepService = useMutation({
    mutationFn: async (enabled: boolean) => {
      const response = await fetch('/api/invoices/sweep/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled,
          intervalMinutes: 5,
          maxOrdersPerSweep: 100,
          lookbackDays: 30,
          rateLimitMs: 250
        }),
      });
      if (!response.ok) throw new Error(`Failed to ${enabled ? 'enable' : 'disable'} sweep service`);
      return response.json();
    },
    onSuccess: (_, enabled) => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices/sweep/status'] });
      toast({
        title: enabled ? "✅ Automatic Invoice Generation Enabled" : "🛑 Automatic Invoice Generation Disabled",
        description: enabled 
          ? "The system will now check for missing invoices every 5 minutes and send them automatically"
          : "Automatic invoice generation has been stopped",
      });
    },
    onError: (error: any, enabled) => {
      toast({
        title: `Failed to ${enabled ? 'Enable' : 'Disable'} Service`,
        description: error.message || `Could not ${enabled ? 'enable' : 'disable'} automatic invoice generation`,
        variant: "destructive",
      });
    },
  });

  // Regenerate individual invoice with updated details (saves first, then regenerates)
  const regenerateInvoice = useMutation({
    mutationFn: async (invoiceId: number) => {
      // First save any pending edits
      if (Object.keys(editData).length > 0) {
        const saveResponse = await fetch(`/api/invoices/${invoiceId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(editData)
        });
        if (!saveResponse.ok) throw new Error('Failed to save changes before regenerating');
      }
      
      // Then regenerate with updated data
      const response = await fetch(`/api/invoices/${invoiceId}/regenerate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      if (!response.ok) throw new Error('Failed to regenerate invoice');
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/invoices'] });
      // Update selectedInvoice with the new regenerated invoice data
      if (data.invoice) {
        console.log('🔄 Updating selectedInvoice with new invoice data:', {
          oldId: selectedInvoice?.id,
          newId: data.invoice.id,
          oldPdfUrl: selectedInvoice?.pdfUrl,
          newPdfUrl: data.invoice.pdfUrl
        });
        setSelectedInvoice(data.invoice);
      }
      // Clear edit data since changes are now saved and regenerated
      setEditData({});
      toast({
        title: data.success ? "Success" : "Error",
        description: data.message || "Invoice saved and regenerated successfully",
        variant: data.success ? "default" : "destructive",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to regenerate invoice",
        variant: "destructive",
      });
    },
  });

  // Create BigCommerce webhook automatically
  const createWebhook = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/webhooks/bigcommerce/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl: `${window.location.origin}/api/webhooks/order-created`,
          webhookSecret: webhookSecret || undefined
        }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to create webhook');
      }
      return response.json();
    },
    onSuccess: (data) => {
      if (data.webhooks && data.webhooks.length > 0) {
        const webhookDetails = data.webhooks.map((w: any) => `${w.description} (ID: ${w.webhookId})`).join(' and ');
        toast({
          title: "Webhooks Created Successfully! 🎉",
          description: `${webhookDetails} are now active for B2B order processing`,
        });
      } else {
        toast({
          title: "Webhook Created Successfully! 🎉",
          description: `BigCommerce webhook (ID: ${data.webhookId}) is now active for order events`,
        });
      }
    },
    onError: (error: any) => {
      toast({
        title: "Webhook Creation Failed",
        description: error.message || "Failed to create BigCommerce webhook",
        variant: "destructive",
      });
    },
  });
  
  const formatCurrency = (amount: string | number) => {
    const num = typeof amount === 'string' ? parseFloat(amount) : amount;
    return new Intl.NumberFormat('en-AU', {
      style: 'currency',
      currency: 'AUD',
    }).format(num);
  };
  
  const getStatusBadge = (invoice: any) => {
    if (invoice.paymentStatus === 'paid') {
      return <Badge className="bg-green-500">Paid</Badge>;
    }
    if (invoice.paymentStatus === 'unpaid') {
      return <Badge className="bg-orange-500">Unpaid</Badge>;
    }
    if (invoice.sendCount > 0) {
      return <Badge className="bg-blue-500">Sent ({invoice.sendCount})</Badge>;
    }
    return <Badge variant="secondary">Draft</Badge>;
  };

  // Bulk selection handlers
  const toggleInvoiceSelection = (invoiceId: number) => {
    setSelectedInvoices(prev => 
      prev.includes(invoiceId) 
        ? prev.filter(id => id !== invoiceId)
        : [...prev, invoiceId]
    );
  };

  const toggleSelectAll = () => {
    const allIds = (invoices as any[]).map(inv => inv.id);
    setSelectedInvoices(prev => 
      prev.length === allIds.length ? [] : allIds
    );
  };

  // Mobile-responsive actions component
  const InvoiceActions = ({ invoice }: { invoice: any }) => {
    const actions = [
      {
        label: "View PDF",
        icon: Eye,
        onClick: () => window.open(invoice.pdfUrl, '_blank'),
        className: ""
      },
      {
        label: "Send Email",
        icon: Send,
        onClick: () => {
          setSelectedInvoice(invoice);
          setToEmail(invoice.billingEmail || '');
          setCcEmail('onlineinvoices@superpharmacyplus.com.au');
          setSendDialogOpen(true);
        },
        className: ""
      },
      {
        label: "Edit Invoice",
        icon: Edit,
        onClick: () => {
          setSelectedInvoice(invoice);
          setEditData({
            customerName: invoice.customerName || '',
            customerEmail: invoice.customerEmail || '',
            billingDetails: invoice.billingDetails || {},
            shippingDetails: invoice.shippingDetails || {}
          });
          setEditDialogOpen(true);
        },
        className: ""
      },
      {
        label: "View History",
        icon: History,
        onClick: () => {
          setSelectedInvoice(invoice);
          setShowHistory(true);
        },
        className: ""
      },
      {
        label: "Regenerate PDF",
        icon: RefreshCw,
        onClick: () => {
          regeneratePdf.mutate(invoice.id);
        },
        className: "text-blue-600 hover:text-blue-700"
      },
      {
        label: "Delete",
        icon: Trash2,
        onClick: () => {
          setSelectedInvoice(invoice);
          setDeleteDialogOpen(true);
        },
        className: "text-red-600 hover:text-red-700"
      }
    ];

    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="h-6 w-6 p-0 data-[state=open]:bg-muted"
          >
            <MoreHorizontal className="h-3 w-3" />
            <span className="sr-only">Open menu</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-36">
          {actions.map((action, index) => (
            <DropdownMenuItem
              key={index}
              onClick={action.onClick}
              className={`cursor-pointer text-xs ${action.className}`}
            >
              <action.icon className="mr-2 h-3 w-3" />
              <span>{action.label}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };
  
  return (
    <div className="container mx-auto py-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Invoice Management</h1>
          <p className="text-gray-600 mt-1">Create, manage, and send tax invoices</p>
        </div>
        <div className="flex gap-4 items-center">
          <div className="flex items-center space-x-2">
            <Label htmlFor="auto-mode">Auto Mode</Label>
            <Switch
              id="auto-mode"
              checked={(autoModeSetting as any)?.value === true}
              onCheckedChange={(checked) => updateAutoMode.mutate(checked)}
              disabled={updateAutoMode.isPending}
            />
          </div>
          <Button onClick={() => setCreateDialogOpen(true)}>
            <FileText className="mr-2 h-4 w-4" />
            Create Invoice
          </Button>
        </div>
      </div>
      
      <Tabs defaultValue="invoices" className="w-full">
        <TabsList>
          <TabsTrigger value="invoices">Invoices</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>
        
        <TabsContent value="invoices">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle>Tax Invoices</CardTitle>
                  <CardDescription>
                    All generated invoices with their status and history
                  </CardDescription>
                </div>
                {selectedInvoices.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        const selectedInvoiceData = (invoices as any[]).filter(inv => selectedInvoices.includes(inv.id));
                        
                        if (selectedInvoiceData.length === 1) {
                          // Single PDF - open immediately
                          window.open(selectedInvoiceData[0].pdfUrl, '_blank');
                        } else {
                          // Multiple PDFs - open with delays to avoid popup blocker
                          toast({
                            title: "Opening PDFs",
                            description: `Opening ${selectedInvoiceData.length} PDF files. Please allow popups if prompted.`,
                          });
                          
                          for (let i = 0; i < selectedInvoiceData.length; i++) {
                            const invoice = selectedInvoiceData[i];
                            // Add delay between opens to avoid popup blocker
                            setTimeout(() => {
                              window.open(invoice.pdfUrl, '_blank');
                            }, i * 500); // 500ms delay between each PDF
                          }
                        }
                      }}
                      disabled={selectedInvoices.length === 0}
                    >
                      <Eye className="h-4 w-4 mr-2" />
                      View PDFs ({selectedInvoices.length})
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setBulkEmailDialogOpen(true)}
                      disabled={selectedInvoices.length === 0}
                    >
                      <Send className="h-4 w-4 mr-2" />
                      Send Emails ({selectedInvoices.length})
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        try {
                          const response = await fetch('/api/invoices/bulk/export', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ invoiceIds: selectedInvoices }),
                          });
                          
                          if (!response.ok) throw new Error('Failed to export PDFs');
                          
                          const blob = await response.blob();
                          const url = window.URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `invoices-${new Date().toISOString().split('T')[0]}.zip`;
                          document.body.appendChild(a);
                          a.click();
                          window.URL.revokeObjectURL(url);
                          document.body.removeChild(a);
                          
                          toast({
                            title: "Export Complete",
                            description: `${selectedInvoices.length} PDF files downloaded as ZIP`,
                          });
                        } catch (error: any) {
                          toast({
                            title: "Export Failed",
                            description: error.message || "Failed to export PDFs",
                            variant: "destructive",
                          });
                        }
                      }}
                      disabled={selectedInvoices.length === 0}
                    >
                      <Archive className="h-4 w-4 mr-2" />
                      Export ZIP ({selectedInvoices.length})
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setBulkDeleteDialogOpen(true)}
                      className="text-red-600 hover:text-red-700"
                      disabled={selectedInvoices.length === 0}
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete ({selectedInvoices.length})
                    </Button>
                  </div>
                )}
              </div>
              {selectedInvoices.length > 0 && (
                <div className="flex justify-between items-center mt-4 p-3 bg-blue-50 rounded-lg">
                  <span className="text-sm text-blue-700">
                    {selectedInvoices.length} invoice{selectedInvoices.length !== 1 ? 's' : ''} selected
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedInvoices([])}
                    className="text-blue-600 hover:text-blue-700"
                  >
                    Clear Selection
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent>
              {invoicesLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin" />
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Search and Filters Section - Always Visible */}
                  <div className="p-4 bg-gray-50 border rounded-lg space-y-4">
                    {/* Bulk Actions Toolbar */}
                    <div className="flex justify-between items-center">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setBulkGenerateDialogOpen(true)}
                        >
                          <FileText className="h-4 w-4 mr-2" />
                          Generate Multiple
                        </Button>
                        {selectedInvoices.length > 0 && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                const selectedInvoiceData = (invoices as any[]).filter(inv => selectedInvoices.includes(inv.id));
                                
                                if (selectedInvoiceData.length === 1) {
                                  // Single PDF - open immediately
                                  window.open(selectedInvoiceData[0].pdfUrl, '_blank');
                                } else {
                                  // Multiple PDFs - open with delays to avoid popup blocker
                                  toast({
                                    title: "Opening PDFs",
                                    description: `Opening ${selectedInvoiceData.length} PDF files. Please allow popups if prompted.`,
                                  });
                                  
                                  for (let i = 0; i < selectedInvoiceData.length; i++) {
                                    const invoice = selectedInvoiceData[i];
                                    // Add delay between opens to avoid popup blocker
                                    setTimeout(() => {
                                      window.open(invoice.pdfUrl, '_blank');
                                    }, i * 500); // 500ms delay between each PDF
                                  }
                                }
                              }}
                              className="hidden md:flex"
                            >
                              <Eye className="h-4 w-4 mr-2" />
                              View All PDFs
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                try {
                                  const response = await fetch('/api/invoices/bulk/export', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ invoiceIds: selectedInvoices }),
                                  });
                                  
                                  if (!response.ok) throw new Error('Failed to export PDFs');
                                  
                                  const blob = await response.blob();
                                  const url = window.URL.createObjectURL(blob);
                                  const a = document.createElement('a');
                                  a.href = url;
                                  a.download = `invoices-${new Date().toISOString().split('T')[0]}.zip`;
                                  document.body.appendChild(a);
                                  a.click();
                                  window.URL.revokeObjectURL(url);
                                  document.body.removeChild(a);
                                  
                                  toast({
                                    title: "Export Complete",
                                    description: `${selectedInvoices.length} PDF files downloaded as ZIP`,
                                  });
                                } catch (error: any) {
                                  toast({
                                    title: "Export Failed",
                                    description: error.message || "Failed to export PDFs",
                                    variant: "destructive",
                                  });
                                }
                              }}
                              className="hidden md:flex"
                            >
                              <Archive className="h-4 w-4 mr-2" />
                              Export ZIP
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Search and Sort Controls */}
                    <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
                      <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
                        {/* Search Input */}
                        <div className="relative flex gap-2">
                          <div className="relative flex-1">
                            <Search className="h-4 w-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                            <Input
                              placeholder="Search by order ID, email, name, or company..."
                              value={searchInput}
                              onChange={(e) => setSearchInput(e.target.value)}
                              onKeyPress={handleSearchKeyPress}
                              className="pl-10 w-full sm:w-80 bg-white"
                            />
                            {searchInput && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setSearchInput("");
                                  setSearchTerm("");
                                  setCurrentPage(1);
                                }}
                                className="absolute right-2 top-1/2 transform -translate-y-1/2 h-6 w-6 p-0"
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                          <Button 
                            onClick={performSearch}
                            size="sm"
                            className="px-3"
                          >
                            <Search className="h-4 w-4" />
                          </Button>
                        </div>

                        {/* Status Filter */}
                        <Select value={statusFilter} onValueChange={(value) => {
                          setStatusFilter(value as any);
                          setCurrentPage(1);
                        }}>
                          <SelectTrigger className="w-32 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Status</SelectItem>
                            <SelectItem value="unpaid">Unpaid</SelectItem>
                            <SelectItem value="paid">Paid</SelectItem>
                            <SelectItem value="manual">Manual</SelectItem>
                          </SelectContent>
                        </Select>

                        {/* Sort Controls */}
                        <div className="flex gap-2">
                          <Select value={sortBy} onValueChange={(value) => setSortBy(value as any)}>
                            <SelectTrigger className="w-40 bg-white">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="createdAt">Date Created</SelectItem>
                              <SelectItem value="orderId">Order ID</SelectItem>
                              <SelectItem value="totalAmount">Amount</SelectItem>
                              <SelectItem value="paymentStatus">Status</SelectItem>
                              <SelectItem value="lastSentAt">Last Sent</SelectItem>
                            </SelectContent>
                          </Select>

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
                            className="px-3 bg-white"
                          >
                            <ArrowUpDown className="h-4 w-4" />
                            {sortOrder === 'desc' ? 'Desc' : 'Asc'}
                          </Button>
                        </div>
                      </div>

                      {/* Results Info and Page Size */}
                      {totalInvoices > 0 && (
                        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center text-sm text-gray-600">
                          <span>
                            Showing {Math.min((currentPage - 1) * pageSize + 1, totalInvoices)} to {Math.min(currentPage * pageSize, totalInvoices)} of {totalInvoices} invoices
                          </span>
                          <div className="flex items-center gap-2">
                            <span>Show:</span>
                            <Select value={pageSize.toString()} onValueChange={(value) => {
                              setPageSize(parseInt(value));
                              setCurrentPage(1);
                            }}>
                              <SelectTrigger className="w-20 bg-white">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="10">10</SelectItem>
                                <SelectItem value="20">20</SelectItem>
                                <SelectItem value="50">50</SelectItem>
                                <SelectItem value="100">100</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Results Section */}
                  {(invoices as any[]).length === 0 ? (
                    <div className="text-center py-8 text-gray-500 border rounded-lg bg-white">
                      No invoices found{searchTerm ? ' matching your search' : ''}. {!searchTerm && 'Create your first invoice to get started.'}
                    </div>
                  ) : (
                    <>
                      <div className="w-full">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-8 p-2">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={toggleSelectAll}
                                  className="p-0 h-auto"
                                >
                                  {selectedInvoices.length === (invoices as any[]).length && (invoices as any[]).length > 0 ? (
                                    <Check className="h-3 w-3" />
                                  ) : (
                                    <div className="h-3 w-3 border rounded-sm" />
                                  )}
                                </Button>
                              </TableHead>
                              <TableHead className="w-16 p-2">Order</TableHead>
                              <TableHead className="p-2">Customer</TableHead>
                              <TableHead className="hidden lg:table-cell w-20 p-2">Total</TableHead>
                              <TableHead className="w-14 p-2">Status</TableHead>
                              <TableHead className="hidden xl:table-cell w-20 p-2">Created</TableHead>
                              <TableHead className="w-20 p-2">Sent</TableHead>
                              <TableHead className="w-12 p-2">Actions</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {(invoices as any[]).map((invoice: any) => (
                              <TableRow key={invoice.id}>
                                <TableCell className="p-2">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => toggleInvoiceSelection(invoice.id)}
                                    className="p-0 h-auto"
                                  >
                                    {selectedInvoices.includes(invoice.id) ? (
                                      <Check className="h-3 w-3" />
                                    ) : (
                                      <div className="h-3 w-3 border rounded-sm" />
                                    )}
                                  </Button>
                                </TableCell>
                                <TableCell className="font-medium p-2">
                                  <div className="text-xs">#{invoice.orderId}</div>
                                </TableCell>
                                <TableCell className="p-2">
                                  <div className="min-w-0 max-w-[80px] sm:max-w-[120px] md:max-w-[180px]">
                                    <div className="truncate text-xs sm:text-sm" title={`${invoice.billingDetails?.firstName || ''} ${invoice.billingDetails?.lastName || ''}`.trim()}>
                                      {invoice.billingDetails?.firstName 
                                        ? `${invoice.billingDetails.firstName.charAt(0)}. ${invoice.billingDetails?.lastName || ''}`
                                        : invoice.billingDetails?.lastName || '-'}
                                    </div>
                                    <div className="text-xs text-gray-500 truncate hidden sm:block">{invoice.billingEmail}</div>
                                  </div>
                                </TableCell>
                                <TableCell className="hidden lg:table-cell p-2">
                                  <div className="text-sm font-medium">{formatCurrency(invoice.totals?.grandTotal || 0)}</div>
                                </TableCell>
                                <TableCell className="p-2">{getStatusBadge(invoice)}</TableCell>
                                <TableCell className="hidden xl:table-cell p-2">
                                  <div className="text-xs">{format(new Date(invoice.createdAt), 'dd/MM')}</div>
                                </TableCell>
                                <TableCell className="p-2">
                                  <div className="text-xs whitespace-nowrap">
                                    {invoice.lastSentAt
                                      ? format(new Date(invoice.lastSentAt), 'dd/MM HH:mm')
                                      : <span className="text-gray-400">-</span>}
                                  </div>
                                </TableCell>
                                <TableCell className="p-2">
                                  <InvoiceActions invoice={invoice} />
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>

                      {/* Pagination Controls */}
                      {totalPages > 1 && (
                        <div className="flex flex-col sm:flex-row gap-4 items-center justify-between mt-6 pt-4 border-t">
                          <div className="text-sm text-gray-600">
                            Page {currentPage} of {totalPages}
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCurrentPage(1)}
                              disabled={currentPage === 1}
                              className="hidden sm:flex"
                            >
                              First
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                              disabled={currentPage === 1}
                            >
                              <ChevronLeft className="h-4 w-4" />
                              Previous
                            </Button>
                            
                            {/* Page numbers */}
                            <div className="flex gap-1">
                              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                const pageNum = Math.max(1, Math.min(totalPages - 4, currentPage - 2)) + i;
                                if (pageNum > totalPages) return null;
                                
                                return (
                                  <Button
                                    key={pageNum}
                                    variant={pageNum === currentPage ? "default" : "outline"}
                                    size="sm"
                                    onClick={() => setCurrentPage(pageNum)}
                                    className="w-10"
                                  >
                                    {pageNum}
                                  </Button>
                                );
                              })}
                            </div>

                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                              disabled={currentPage === totalPages}
                            >
                              Next
                              <ChevronRight className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCurrentPage(totalPages)}
                              disabled={currentPage === totalPages}
                              className="hidden sm:flex"
                            >
                              Last
                            </Button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="settings" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>SendGrid Configuration</CardTitle>
              <CardDescription>Manage email delivery settings</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between p-4 border rounded-lg">
                <div>
                  <h3 className="font-medium">API Key Status</h3>
                  <p className="text-sm text-muted-foreground">Validate and update SendGrid API key</p>
                </div>
                <div className="flex gap-2">
                  <Button 
                    variant="outline" 
                    onClick={() => validateSendGrid.mutate()}
                    disabled={validateSendGrid.isPending}
                  >
                    {validateSendGrid.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 mr-2" />
                    )}
                    Check Status
                  </Button>
                  <Button 
                    variant="secondary"
                    onClick={() => setApiKeyDialogOpen(true)}
                  >
                    <Key className="h-4 w-4 mr-2" />
                    Update API Key
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader>
              <CardTitle>Invoice Settings</CardTitle>
              <CardDescription>
                Configure invoice generation and email settings
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Auto Mode</Label>
                <div className="flex items-center space-x-2">
                  <Switch
                    checked={(autoModeSetting as any)?.value === true}
                    onCheckedChange={(checked) => updateAutoMode.mutate(checked)}
                    disabled={updateAutoMode.isPending}
                  />
                  <Label className="font-normal">
                    {(autoModeSetting as any)?.value === true
                      ? "Automatically generate and send invoices for new orders"
                      : "Manual invoice generation only"}
                  </Label>
                </div>
              </div>
              
              <div className="space-y-2">
                <Label>Default CC Email</Label>
                <Input
                  value="onlineinvoices@superpharmacyplus.com.au"
                  disabled
                  className="bg-gray-50"
                />
                <p className="text-sm text-gray-500">
                  All invoices are automatically CC'd to this address
                </p>
              </div>
              
              <div className="space-y-2">
                <Label>Error Notifications</Label>
                <Input
                  value="onlineinvoices@superpharmacyplus.com.au"
                  disabled
                  className="bg-gray-50"
                />
                <p className="text-sm text-gray-500">
                  Send errors are automatically reported to this address
                </p>
              </div>
              
              <div className="space-y-4 p-4 border rounded-lg bg-blue-50">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                  <Label className="text-base font-medium">BigCommerce Webhook Configuration</Label>
                </div>
                
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Webhook URL</Label>
                    <div className="flex gap-2">
                      <Input
                        value={`${window.location.origin}/api/webhooks/order-created`}
                        disabled
                        className="bg-white border-blue-200 flex-1 text-sm"
                      />
                      <Button
                        variant="outline"
                        className="border-blue-300 hover:bg-blue-100"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            `${window.location.origin}/api/webhooks/order-created`
                          );
                          toast({
                            title: "Copied",
                            description: "Webhook URL copied to clipboard",
                          });
                        }}
                      >
                        Copy
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Supported Events</Label>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm">
                      <div className="bg-white p-2 rounded border border-blue-200">
                        <code className="text-blue-700">store/order/created</code>
                      </div>
                      <div className="bg-white p-2 rounded border border-blue-200">
                        <code className="text-blue-700">store/order/updated</code>
                      </div>
                      <div className="bg-white p-2 rounded border border-blue-200">
                        <code className="text-blue-700">store/order/statusUpdated</code>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Webhook Secret (Optional)</Label>
                      <div className="flex gap-2">
                        <Input
                          type="password"
                          placeholder="Enter webhook secret for security verification"
                          value={webhookSecret}
                          onChange={(e) => setWebhookSecret(e.target.value)}
                          className="flex-1 text-sm"
                        />
                        <Button
                          onClick={() => updateWebhookSecret.mutate()}
                          disabled={updateWebhookSecret.isPending}
                          size="sm"
                        >
                          {updateWebhookSecret.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            "Save"
                          )}
                        </Button>
                      </div>
                      <p className="text-xs text-gray-500">
                        Configure the same secret in BigCommerce webhook headers for enhanced security
                      </p>
                    </div>
                  </div>

                  <div className="bg-green-50 border border-green-200 p-3 rounded">
                    <Label className="text-sm font-medium mb-3 block">Automatic Setup (Recommended)</Label>
                    <div className="space-y-3">
                      <p className="text-xs text-green-700">
                        Create the BigCommerce webhook automatically using your store API credentials.
                      </p>
                      <Button
                        onClick={() => createWebhook.mutate()}
                        disabled={createWebhook.isPending}
                        className="bg-green-600 hover:bg-green-700 text-white"
                        size="sm"
                      >
                        {createWebhook.isPending ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                            Creating Webhook...
                          </>
                        ) : (
                          <>
                            <Zap className="h-4 w-4 mr-2" />
                            Auto-Create BigCommerce Webhook
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  <div className="bg-white p-3 rounded border border-blue-200">
                    <Label className="text-sm font-medium mb-2 block">Manual Setup Instructions</Label>
                    <ol className="text-xs text-gray-600 space-y-1 list-decimal list-inside">
                      <li>Go to BigCommerce Admin → Settings → API → Webhooks</li>
                      <li>Click "Create Webhook"</li>
                      <li>Set Scope to: <code>store/order/created</code> (recommended)</li>
                      <li>Set Destination to the webhook URL above</li>
                      <li>Optional: Add custom header <code>Authorization: Bearer [webhook-secret]</code></li>
                      <li>Set Active to "Yes"</li>
                      <li>Click "Save" to enable automatic invoice generation</li>
                    </ol>
                    <p className="text-xs text-gray-500 mt-2">
                      Note: BigCommerce doesn't provide webhook creation in the admin panel. Use the API method above or contact support.
                    </p>
                  </div>

                  <div className="bg-amber-50 border border-amber-200 p-3 rounded">
                    <div className="flex items-start gap-2">
                      <div className="w-4 h-4 bg-amber-400 rounded-full flex-shrink-0 mt-0.5"></div>
                      <div className="text-xs text-amber-800">
                        <p className="font-medium mb-1">Smart Order Filtering</p>
                        <p>The system automatically excludes incomplete, declined, cancelled, and disputed orders from invoice generation. Only valid orders will trigger invoices when auto mode is enabled.</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-4 p-4 border rounded-lg bg-green-50">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  <Label className="text-base font-medium">Email Tracking Configuration</Label>
                </div>
                
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">SendGrid Event Webhook URL</Label>
                    <div className="flex gap-2">
                      <Input
                        value={`${window.location.origin}/api/webhooks/sendgrid-events`}
                        disabled
                        className="bg-white border-green-200 flex-1 text-sm"
                      />
                      <Button
                        variant="outline"
                        className="border-green-300 hover:bg-green-100"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            `${window.location.origin}/api/webhooks/sendgrid-events`
                          );
                          toast({
                            title: "Copied",
                            description: "SendGrid webhook URL copied to clipboard",
                          });
                        }}
                      >
                        Copy
                      </Button>
                    </div>
                  </div>

                  <div className="bg-white p-3 rounded border border-green-200">
                    <Label className="text-sm font-medium mb-2 block">SendGrid Setup Instructions</Label>
                    <ol className="text-xs text-gray-600 space-y-1 list-decimal list-inside">
                      <li>Go to SendGrid Dashboard → Settings → Mail Settings → Event Webhooks</li>
                      <li>Click "Create new webhook"</li>
                      <li>Set HTTP Post URL to the webhook URL above</li>
                      <li>Select events: Delivered, Open, Click, Bounce, Drop</li>
                      <li>Set Status to "Enabled"</li>
                      <li>Click "Save" to enable read confirmation tracking</li>
                    </ol>
                  </div>

                  <div className="bg-blue-50 border border-blue-200 p-3 rounded">
                    <div className="flex items-start gap-2">
                      <div className="w-4 h-4 bg-blue-400 rounded-full flex-shrink-0 mt-0.5"></div>
                      <div className="text-xs text-blue-800">
                        <p className="font-medium mb-1">Enhanced Invoice History</p>
                        <p>Invoice history now shows detailed actions, read confirmations, email opens, link clicks, and engagement tracking. Each action includes timestamps, user information, and comprehensive event details.</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t">
                <div className="space-y-2">
                  <Label>Email Template</Label>
                  <p className="text-sm text-gray-500">
                    Customize the email body content sent with invoice PDFs
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="email-template">Email Body Content</Label>
                    <Textarea
                      id="email-template"
                      placeholder="Enter your email template content..."
                      value={emailTemplate}
                      onChange={(e) => setEmailTemplate(e.target.value)}
                      className="min-h-32 font-mono text-sm"
                    />
                    <div className="flex gap-2">
                      <Button
                        onClick={() => updateEmailTemplate.mutate()}
                        disabled={updateEmailTemplate.isPending}
                        size="sm"
                      >
                        {updateEmailTemplate.isPending ? (
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4 mr-2" />
                        )}
                        Save Template
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setEmailTemplate(defaultEmailTemplate)}
                        size="sm"
                      >
                        Reset to Default
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Available Variables</Label>
                    <div className="bg-gray-50 p-3 rounded-md text-sm space-y-2">
                      <p className="font-medium text-gray-700">Core Order Variables:</p>
                      <div className="grid grid-cols-1 gap-1 text-xs font-mono">
                        <div><code>{"{{orderId}}"}</code> - Order number</div>
                        <div><code>{"{{customerName}}"}</code> - Customer full name</div>
                        <div><code>{"{{customerEmail}}"}</code> - Customer email</div>
                        <div><code>{"{{companyName}}"}</code> - Billing company</div>
                        <div><code>{"{{invoiceNumber}}"}</code> - Invoice number</div>
                        <div><code>{"{{orderDate}}"}</code> - Order date</div>
                        <div><code>{"{{orderStatus}}"}</code> - Order status</div>
                      </div>
                      
                      <p className="font-medium text-gray-700 pt-2">Financial Variables:</p>
                      <div className="grid grid-cols-1 gap-1 text-xs font-mono">
                        <div><code>{"{{orderTotal}}"}</code> - Total amount (inc. tax)</div>
                        <div><code>{"{{totalExTax}}"}</code> - Total excluding tax</div>
                        <div><code>{"{{totalIncTax}}"}</code> - Total including tax</div>
                        <div><code>{"{{subtotalExTax}}"}</code> - Subtotal excluding tax</div>
                        <div><code>{"{{subtotalIncTax}}"}</code> - Subtotal including tax</div>
                        <div><code>{"{{taxTotal}}"}</code> - Total tax amount</div>
                        <div><code>{"{{shippingCostExTax}}"}</code> - Shipping cost ex-tax</div>
                        <div><code>{"{{shippingCostIncTax}}"}</code> - Shipping cost inc-tax</div>
                      </div>
                      
                      <p className="font-medium text-gray-700 pt-2">Payment & Shipping Variables:</p>
                      <div className="grid grid-cols-1 gap-1 text-xs font-mono">
                        <div><code>{"{{paymentMethod}}"}</code> - Payment method</div>
                        <div><code>{"{{shippingMethod}}"}</code> - Shipping method</div>
                        <div><code>{"{{trackingNumber}}"}</code> - Package tracking number</div>
                        <div><code>{"{{carrier}}"}</code> - Shipping carrier</div>
                        <div><code>{"{{dateShipped}}"}</code> - Date shipped</div>
                      </div>
                      
                      <p className="font-medium text-gray-700 pt-2">Shipping Address Variables:</p>
                      <div className="grid grid-cols-1 gap-1 text-xs font-mono">
                        <div><code>{"{{shippingFirstName}}"}</code> - Shipping first name</div>
                        <div><code>{"{{shippingLastName}}"}</code> - Shipping last name</div>
                        <div><code>{"{{shippingCompany}}"}</code> - Shipping company name</div>
                      </div>
                      
                      <p className="font-medium text-gray-700 pt-2">System Variables:</p>
                      <div className="grid grid-cols-1 gap-1 text-xs font-mono">
                        <div><code>{"{{supportEmail}}"}</code> - Support email address</div>
                        <div><code>{"{{companyEmail}}"}</code> - Company email</div>
                        <div><code>{"{{currentDate}}"}</code> - Current date</div>
                      </div>

                      <div className="pt-2 border-t border-gray-200">
                        <p className="text-xs text-gray-600">
                          Use these variables in your email template and they will be automatically replaced with the actual values for each order.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          
          {/* Admin Operations Card */}
          <Card className="border-orange-200 bg-orange-50">
            <CardHeader>
              <CardTitle className="text-orange-800">🔧 Admin Operations</CardTitle>
              <CardDescription className="text-orange-700">
                Administrative tools for invoice system maintenance and recovery
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Sweep Service Toggle */}
              <div className="space-y-4 p-4 border border-blue-200 rounded-lg bg-blue-50">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div className={`w-2 h-2 rounded-full ${sweepStatus?.enabled ? 'bg-green-500' : 'bg-gray-400'}`}></div>
                      <h3 className="font-medium text-blue-800">Automatic Invoice Generation</h3>
                      {sweepStatusLoading && <Loader2 className="h-4 w-4 animate-spin text-blue-600" />}
                    </div>
                    <p className="text-sm text-blue-700">
                      {sweepStatus?.enabled 
                        ? "System is actively checking for missing invoices every 5 minutes"
                        : "Automatic invoice generation is currently disabled"
                      }
                    </p>
                  </div>
                  <Switch
                    checked={sweepStatus?.enabled || false}
                    onCheckedChange={(checked) => toggleSweepService.mutate(checked)}
                    disabled={toggleSweepService.isPending || sweepStatusLoading}
                    data-testid="toggle-sweep-service"
                  />
                </div>
                
                {sweepStatus?.enabled && (
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-blue-800">Current Configuration:</p>
                    <ul className="text-xs text-blue-600 space-y-1">
                      <li>• Checks every 5 minutes for orders without invoices</li>
                      <li>• Looks back 7 days to catch any missed orders (orders older than 7 days are blocked)</li>
                      <li>• Processes up to 100 orders per sweep</li>
                      <li>• 250ms delay between invoices to respect rate limits</li>
                    </ul>
                    {sweepStatus?.lastSweepTime && (
                      <p className="text-xs text-blue-600">
                        Last sweep: {new Date(sweepStatus.lastSweepTime).toLocaleString()}
                      </p>
                    )}
                  </div>
                )}
              </div>
              
              <div className="bg-yellow-50 border border-yellow-200 p-3 rounded">
                <p className="text-xs text-yellow-800">
                  <strong>⚠️ Safety Protection:</strong> The system now includes 7-day protection to prevent sending 
                  invoices for orders older than 7 days. This prevents customer confusion from receiving outdated invoices.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      
      {/* Create Invoice Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Invoice</DialogTitle>
            <DialogDescription>
              Generate a new tax invoice for a BigCommerce order
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="order-id">Order ID *</Label>
              <Input
                id="order-id"
                value={orderId}
                onChange={(e) => setOrderId(e.target.value.trim())}
                placeholder="Enter BigCommerce order ID"
              />
            </div>
            
            <div className="flex items-center space-x-2">
              <Switch
                id="send-email"
                checked={sendEmail}
                onCheckedChange={setSendEmail}
              />
              <Label htmlFor="send-email">Send email immediately</Label>
            </div>
            
            {sendEmail && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="to-email">Send To (optional)</Label>
                  <Input
                    id="to-email"
                    type="email"
                    value={toEmail}
                    onChange={(e) => setToEmail(e.target.value)}
                    placeholder="Leave blank to use billing email"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="cc-email">CC (optional)</Label>
                  <Input
                    id="cc-email"
                    type="email"
                    value={ccEmail}
                    onChange={(e) => setCcEmail(e.target.value)}
                    placeholder="Additional CC recipient"
                  />
                  <p className="text-sm text-gray-500">
                    Always CC'd: onlineinvoices@superpharmacyplus.com.au
                  </p>
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() =>
                createInvoice.mutate({
                  orderId,
                  sendEmail,
                  toEmail: toEmail || undefined,
                  ccEmail: ccEmail || undefined,
                })
              }
              disabled={!orderId || createInvoice.isPending}
            >
              {createInvoice.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <FileText className="h-4 w-4 mr-2" />
              )}
              Create Invoice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Send Invoice Dialog */}
      <Dialog open={sendDialogOpen} onOpenChange={setSendDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send Invoice</DialogTitle>
            <DialogDescription>
              Send invoice #{selectedInvoice?.orderId} via email
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="send-to">Send To</Label>
              <Input
                id="send-to"
                type="email"
                value={toEmail}
                onChange={(e) => setToEmail(e.target.value)}
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="send-cc">CC (optional)</Label>
              <Input
                id="send-cc"
                type="email"
                value={ccEmail}
                onChange={(e) => setCcEmail(e.target.value)}
                placeholder="Additional CC recipient"
              />
              <p className="text-sm text-gray-500">
                Always CC'd: onlineinvoices@superpharmacyplus.com.au
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSendDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() =>
                resendInvoice.mutate({
                  orderId: selectedInvoice?.orderId,
                  toEmail: toEmail || selectedInvoice?.billingEmail,
                  ccEmail: ccEmail || undefined,
                })
              }
              disabled={resendInvoice.isPending}
            >
              {resendInvoice.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Send className="h-4 w-4 mr-2" />
              )}
              Send Invoice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Edit Invoice Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>View & Edit Invoice</DialogTitle>
            <DialogDescription>
              Edit invoice details for Order #{selectedInvoice?.orderId}
            </DialogDescription>
          </DialogHeader>
          {selectedInvoice && (
            <div className="space-y-6">
              {/* Order Information */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm font-semibold">Order ID</Label>
                  <p className="text-sm bg-gray-50 p-2 rounded">{selectedInvoice.orderId}</p>
                </div>
                <div>
                  <Label className="text-sm font-semibold">Invoice Number</Label>
                  <p className="text-sm bg-gray-50 p-2 rounded">{selectedInvoice.invoiceNumber}</p>
                </div>
              </div>

              {/* Customer Details */}
              <div className="space-y-4">
                <h3 className="font-semibold text-lg">Customer Details</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="customer-name">Customer Name</Label>
                    <Input
                      id="customer-name"
                      value={editData.customerName || `${selectedInvoice.billingFirstName || ''} ${selectedInvoice.billingLastName || ''}`.trim() || ''}
                      onChange={(e) => setEditData({...editData, customerName: e.target.value})}
                    />
                  </div>
                  <div>
                    <Label htmlFor="customer-email">Email</Label>
                    <Input
                      id="customer-email"
                      value={editData.customerEmail || selectedInvoice.customerEmail || ''}
                      onChange={(e) => setEditData({...editData, customerEmail: e.target.value})}
                    />
                  </div>
                </div>
                
                {/* Billing Address */}
                <div className="space-y-3">
                  <h4 className="font-medium">Billing Address</h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="first-name">First Name</Label>
                      <Input
                        id="first-name"
                        value={editData.billingDetails?.firstName || selectedInvoice.billingDetails?.firstName || ''}
                        onChange={(e) => setEditData({
                          ...editData,
                          billingDetails: {
                            ...(editData.billingDetails || selectedInvoice.billingDetails || {}),
                            firstName: e.target.value
                          }
                        })}
                      />
                    </div>
                    <div>
                      <Label htmlFor="last-name">Last Name</Label>
                      <Input
                        id="last-name"
                        value={editData.billingDetails?.lastName || selectedInvoice.billingDetails?.lastName || ''}
                        onChange={(e) => setEditData({
                          ...editData,
                          billingDetails: {
                            ...(editData.billingDetails || selectedInvoice.billingDetails || {}),
                            lastName: e.target.value
                          }
                        })}
                      />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="company">Company</Label>
                    <Input
                      id="company"
                      value={editData.billingDetails?.company || selectedInvoice.billingDetails?.company || ''}
                      onChange={(e) => setEditData({
                        ...editData,
                        billingDetails: {
                          ...(editData.billingDetails || selectedInvoice.billingDetails || {}),
                          company: e.target.value
                        }
                      })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="street">Street Address</Label>
                    <Input
                      id="street"
                      value={editData.billingDetails?.street1 || selectedInvoice.billingDetails?.street1 || ''}
                      onChange={(e) => setEditData({
                        ...editData,
                        billingDetails: {
                          ...(editData.billingDetails || selectedInvoice.billingDetails || {}),
                          street1: e.target.value
                        }
                      })}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <Label htmlFor="city">City</Label>
                      <Input
                        id="city"
                        value={editData.billingDetails?.city || selectedInvoice.billingDetails?.city || ''}
                        onChange={(e) => setEditData({
                          ...editData,
                          billingDetails: {
                            ...(editData.billingDetails || selectedInvoice.billingDetails || {}),
                            city: e.target.value
                          }
                        })}
                      />
                    </div>
                    <div>
                      <Label htmlFor="state">State</Label>
                      <Input
                        id="state"
                        value={editData.billingDetails?.state || selectedInvoice.billingDetails?.state || ''}
                        onChange={(e) => setEditData({
                          ...editData,
                          billingDetails: {
                            ...(editData.billingDetails || selectedInvoice.billingDetails || {}),
                            state: e.target.value
                          }
                        })}
                      />
                    </div>
                    <div>
                      <Label htmlFor="zipcode">Postcode</Label>
                      <Input
                        id="zipcode"
                        value={editData.billingDetails?.zipCode || selectedInvoice.billingDetails?.zipCode || ''}
                        onChange={(e) => setEditData({
                          ...editData,
                          billingDetails: {
                            ...(editData.billingDetails || selectedInvoice.billingDetails || {}),
                            zipCode: e.target.value
                          }
                        })}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Invoice Totals (Read-only) */}
              <div className="space-y-3">
                <h3 className="font-semibold text-lg">Invoice Totals</h3>
                <div className="bg-gray-50 p-4 rounded space-y-2">
                  <div className="flex justify-between">
                    <span>Subtotal (ex GST):</span>
                    <span>{formatCurrency(selectedInvoice.subtotalExTax || 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>GST (10%):</span>
                    <span>{formatCurrency(selectedInvoice.taxTotal || 0)}</span>
                  </div>
                  <div className="flex justify-between font-semibold border-t pt-2">
                    <span>Total Amount:</span>
                    <span>{formatCurrency(selectedInvoice.totalAmount || 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Payment Status:</span>
                    <Badge className={selectedInvoice.paymentStatus === 'paid' ? 'bg-green-500' : 'bg-blue-500'}>
                      {selectedInvoice.paymentStatus === 'paid' ? 'PAID' : 'Pending'}
                    </Badge>
                  </div>
                </div>
              </div>

              {/* PDF Actions */}
              <div className="space-y-3">
                <h3 className="font-semibold text-lg">Invoice PDF</h3>
                <div className="flex gap-2">
                  {selectedInvoice.pdfUrl && (
                    <Button 
                      variant="outline" 
                      onClick={() => {
                        console.log('🔍 Opening PDF:', selectedInvoice.pdfUrl);
                        // Add cache-busting parameter to ensure fresh PDF
                        const pdfUrlWithCacheBust = `${selectedInvoice.pdfUrl}?t=${Date.now()}`;
                        window.open(pdfUrlWithCacheBust, '_blank');
                      }}
                    >
                      <ExternalLink className="h-4 w-4 mr-2" />
                      View PDF
                    </Button>
                  )}
                  <Button 
                    variant="outline"
                    onClick={() => regenerateInvoice.mutate(selectedInvoice.id)}
                    disabled={regenerateInvoice.isPending}
                    className="text-orange-600 hover:text-orange-700"
                  >
                    {regenerateInvoice.isPending ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <RotateCcw className="h-4 w-4 mr-2" />
                    )}
                    Regenerate Invoice
                  </Button>
                  <Button 
                    variant="outline"
                    onClick={() => {
                      setToEmail(selectedInvoice.billingEmail || '');
                      setCcEmail('onlineinvoices@superpharmacyplus.com.au');
                      setSendDialogOpen(true);
                    }}
                  >
                    <Send className="h-4 w-4 mr-2" />
                    Resend Email
                  </Button>
                </div>
              </div>

              {/* Dialog Actions */}
              <div className="flex justify-end gap-2 pt-4 border-t">
                <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
                  Cancel
                </Button>
                <Button 
                  onClick={() => {
                    editInvoice.mutate({
                      id: selectedInvoice.id,
                      updates: editData
                    });
                  }}
                  disabled={editInvoice.isPending}
                >
                  {editInvoice.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4 mr-2" />
                  )}
                  Save Changes
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* History Dialog */}
      <Dialog open={showHistory} onOpenChange={setShowHistory}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Invoice History</DialogTitle>
            <DialogDescription>
              Order #{selectedInvoice?.orderId}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-96 overflow-y-auto">
            {(invoiceHistory as any[]).length === 0 ? (
              <p className="text-center py-4 text-gray-500">No history available</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead>Performed By</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(invoiceHistory as any[]).map((entry: any) => {
                    const getActionDisplay = (action: string, entry: any) => {
                      const actionMap: Record<string, { label: string; color: string; description?: string }> = {
                        'generated': { label: '📄 Generated', color: 'bg-blue-100 text-blue-800', description: 'PDF invoice created' },
                        'auto_generated': { label: '🤖 Auto Generated', color: 'bg-purple-100 text-purple-800', description: 'Automatically generated via webhook' },
                        'sent': { label: '📧 Sent', color: 'bg-green-100 text-green-800', description: 'Email successfully sent' },
                        'delivered': { label: '✅ Delivered', color: 'bg-green-100 text-green-800', description: 'Email delivered to recipient' },
                        'opened': { label: '👁️ Opened', color: 'bg-blue-100 text-blue-800', description: 'Email opened by recipient' },
                        'clicked': { label: '🖱️ Clicked', color: 'bg-indigo-100 text-indigo-800', description: 'Links clicked in email' },
                        'resent': { label: '🔄 Resent', color: 'bg-orange-100 text-orange-800', description: 'Email sent again' },
                        'regenerated': { label: '🔧 Regenerated', color: 'bg-purple-100 text-purple-800', description: 'Invoice regenerated with updated details' },
                        'edited': { label: '✏️ Edited', color: 'bg-yellow-100 text-yellow-800', description: 'Invoice details modified' },
                        'failed': { label: '❌ Failed', color: 'bg-red-100 text-red-800', description: 'Email sending failed' },
                        'b2b_synced': { label: '🔗 B2B Synced', color: 'bg-cyan-100 text-cyan-800', description: 'Synchronized with B2B Edition' }
                      };
                      
                      return actionMap[action] || { label: action, color: 'bg-gray-100 text-gray-800' };
                    };
                    
                    const actionDisplay = getActionDisplay(entry.action, entry);
                    
                    return (
                      <TableRow key={entry.id}>
                        <TableCell>
                          <div className="text-sm">
                            {format(new Date(entry.createdAt), 'dd/MM/yyyy')}
                          </div>
                          <div className="text-xs text-gray-500">
                            {format(new Date(entry.createdAt), 'HH:mm:ss')}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${actionDisplay.color}`}>
                            {actionDisplay.label}
                          </div>
                          {actionDisplay.description && (
                            <div className="text-xs text-gray-500 mt-1">
                              {actionDisplay.description}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            {entry.sentTo && (
                              <div className="text-sm">
                                <span className="font-medium">To:</span> {entry.sentTo}
                              </div>
                            )}
                            {entry.sentCc && (
                              <div className="text-sm text-gray-600">
                                <span className="font-medium">CC:</span> {entry.sentCc}
                              </div>
                            )}
                            {entry.readConfirmed && entry.readAt && (
                              <div className="flex items-center text-xs text-green-600">
                                <div className="w-2 h-2 bg-green-500 rounded-full mr-2"></div>
                                Read {format(new Date(entry.readAt), 'dd/MM HH:mm')}
                                {entry.readCount > 1 && <span className="ml-2">({entry.readCount}x)</span>}
                              </div>
                            )}
                            {entry.linksClicked > 0 && (
                              <div className="text-xs text-blue-600">
                                🖱️ {entry.linksClicked} link{entry.linksClicked > 1 ? 's' : ''} clicked
                              </div>
                            )}
                            {entry.emailError && (
                              <div className="text-xs text-red-600 font-medium">
                                Error: {entry.emailError}
                              </div>
                            )}
                            {entry.actionDetails && (
                              <div className="text-xs text-gray-500">
                                {JSON.stringify(entry.actionDetails)}
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-sm">
                            {entry.performedBy || 'System'}
                          </div>
                          {entry.ipAddress && (
                            <div className="text-xs text-gray-500">
                              IP: {entry.ipAddress}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Invoice</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete the invoice for Order #{selectedInvoice?.orderId}?
              <br />
              <span className="text-red-600 font-medium">This action cannot be undone.</span>
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center space-x-2 mt-4 p-3 bg-red-50 rounded-lg border border-red-200">
            <AlertCircle className="h-5 w-5 text-red-600" />
            <p className="text-sm text-red-700">
              The PDF file and all invoice history will be permanently deleted.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteInvoice.mutate(selectedInvoice?.id)}
              disabled={deleteInvoice.isPending}
            >
              {deleteInvoice.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Delete Invoice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Email Dialog */}
      <Dialog open={bulkEmailDialogOpen} onOpenChange={setBulkEmailDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Send Bulk Emails</DialogTitle>
            <DialogDescription>
              Send emails for {selectedInvoices.length} selected invoice{selectedInvoices.length !== 1 ? 's' : ''}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="bulk-cc-email">CC Email (Optional)</Label>
              <Input
                id="bulk-cc-email"
                type="email"
                value={ccEmail}
                onChange={(e) => setCcEmail(e.target.value)}
                placeholder="admin@example.com"
              />
              <p className="text-sm text-gray-500 mt-1">
                All invoices will be sent to the customer's email address
              </p>
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkEmailDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => bulkSendEmails.mutate({ invoiceIds: selectedInvoices, ccEmail })}
              disabled={bulkSendEmails.isPending}
            >
              {bulkSendEmails.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Send className="h-4 w-4 mr-2" />
              )}
              Send {selectedInvoices.length} Email{selectedInvoices.length !== 1 ? 's' : ''}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Generate Dialog */}
      <Dialog open={bulkGenerateDialogOpen} onOpenChange={setBulkGenerateDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Generate Multiple Invoices</DialogTitle>
            <DialogDescription>
              Enter Order IDs to generate invoices in bulk
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="bulk-order-ids">Order IDs</Label>
              <Textarea
                id="bulk-order-ids"
                value={bulkOrderIds}
                onChange={(e) => setBulkOrderIds(e.target.value)}
                placeholder="Enter Order IDs separated by commas or new lines:&#10;478613, 478614, 478615&#10;&#10;or&#10;&#10;478613&#10;478614&#10;478615"
                rows={6}
                className="font-mono"
              />
              <p className="text-sm text-gray-500 mt-1">
                Separate Order IDs with commas or new lines
              </p>
            </div>
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="bulk-send-email"
                checked={sendEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
                className="rounded"
              />
              <Label htmlFor="bulk-send-email" className="font-normal">
                Send emails automatically after generation
              </Label>
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkGenerateDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                const orderIds = bulkOrderIds
                  .split(/[,\n]/)
                  .map(id => id.trim())
                  .filter(id => id.length > 0);
                
                if (orderIds.length === 0) {
                  toast({
                    title: "Error",
                    description: "Please enter at least one Order ID",
                    variant: "destructive",
                  });
                  return;
                }
                
                bulkGenerateInvoices.mutate({ orderIds, sendEmail });
              }}
              disabled={bulkGenerateInvoices.isPending || !bulkOrderIds.trim()}
            >
              {bulkGenerateInvoices.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <FileText className="h-4 w-4 mr-2" />
              )}
              Generate Invoices
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Delete Dialog */}
      <Dialog open={bulkDeleteDialogOpen} onOpenChange={setBulkDeleteDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Multiple Invoices</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete {selectedInvoices.length} selected invoice{selectedInvoices.length !== 1 ? 's' : ''}?
            </DialogDescription>
          </DialogHeader>
          
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <div className="flex">
              <AlertCircle className="h-5 w-5 text-yellow-600 mt-0.5 mr-3" />
              <div>
                <h4 className="text-sm font-medium text-yellow-800">
                  This action cannot be undone
                </h4>
                <p className="text-sm text-yellow-700 mt-1">
                  All selected invoices and their PDF files will be permanently deleted from the system.
                </p>
              </div>
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => bulkDeleteInvoices.mutate(selectedInvoices)}
              disabled={bulkDeleteInvoices.isPending}
            >
              {bulkDeleteInvoices.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Delete {selectedInvoices.length} Invoice{selectedInvoices.length !== 1 ? 's' : ''}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* SendGrid API Key Dialog */}
      <ApiKeyDialog
        open={apiKeyDialogOpen}
        onOpenChange={setApiKeyDialogOpen}
        onUpdateApiKey={(apiKey) => updateApiKey.mutateAsync(apiKey)}
        isUpdating={updateApiKey.isPending}
      />
    </div>
  );
}