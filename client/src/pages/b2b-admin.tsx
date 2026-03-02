import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  LineChart,
  Line
} from "recharts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { 
  Building2, 
  FileText, 
  AlertCircle, 
  Clock, 
  DollarSign, 
  Send, 
  Plus,
  ArrowRight,
  TrendingUp,
  Package,
  ChevronRight,
  RefreshCw
} from "lucide-react";
import MobileHeader from "@/components/mobile-header";
import { useTitle } from "@/hooks/useTitle";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { format } from "date-fns";
import PaymentModal from "@/components/B2BAdmin/PaymentModal";
import ResendInvoiceModal from "@/components/B2BAdmin/ResendInvoiceModal";

interface Invoice {
  invoice_id: number;
  invoiceNumber: string;
  orderNumber: string;
  dueDate: string;
  invoiceDate: string;
  originalBalance: { value: number; code: string };
  openBalance: { value: number; code: string };
  currency: string;
  customerId: string;
  customerName: string;
  status: number;
}

interface CompanyGroup {
  company_name: string;
  company_id: string;
  invoices: Invoice[];
}

export default function B2BAdmin() {
  useTitle("B2B Admin Dashboard");
  const { toast } = useToast();
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [selectedInvoices, setSelectedInvoices] = useState<Set<number>>(new Set());
  
  // Modal states
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [resendModalOpen, setResendModalOpen] = useState(false);
  const [preloadedInvoices, setPreloadedInvoices] = useState<Invoice[]>([]);

  // Fetch outstanding invoices
  const { data: companyGroups = [], isLoading, isError, refetch } = useQuery<CompanyGroup[]>({
    queryKey: ["/api/b2b-admin/invoices/outstanding"],
  });

  // Safely parse balance values — the B2B API may return strings instead of numbers
  const num = (v: any): number => {
    const n = typeof v === "number" ? v : parseFloat(String(v ?? 0));
    return isNaN(n) ? 0 : n;
  };

  const allInvoices = useMemo(() => {
    return companyGroups.flatMap(group => group.invoices);
  }, [companyGroups]);

  const stats = useMemo(() => {
    const now = new Date();
    const openValue = allInvoices.reduce((sum, inv) => sum + num(inv.openBalance.value), 0);
    const overdueInvoices = allInvoices.filter(inv => inv.dueDate && new Date(inv.dueDate) < now);
    const overdueValue = overdueInvoices.reduce((sum, inv) => sum + num(inv.openBalance.value), 0);
    
    return {
      openValue,
      overdueValue,
      overdueCount: overdueInvoices.length,
      totalCount: allInvoices.length
    };
  }, [allInvoices]);

  const selectedCompany = useMemo(() => {
    return companyGroups.find(g => g.company_id === selectedCompanyId) || null;
  }, [companyGroups, selectedCompanyId]);

  const chartData = useMemo(() => {
    const last30Days = Array.from({ length: 30 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (29 - i));
      return format(d, "MMM dd");
    });

    const dataMap = allInvoices.reduce((acc: any, inv) => {
      if (!inv.invoiceDate) return acc;
      const date = format(new Date(inv.invoiceDate), "MMM dd");
      acc[date] = (acc[date] || 0) + num(inv.originalBalance.value);
      return acc;
    }, {});

    return last30Days.map(date => ({
      date,
      value: dataMap[date] || 0
    }));
  }, [allInvoices]);

  const topCompanies = useMemo(() => {
    return companyGroups
      .map(group => ({
        name: group.company_name,
        count: group.invoices.length,
        total: group.invoices.reduce((sum, inv) => sum + num(inv.originalBalance.value), 0)
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [companyGroups]);

  const toggleInvoice = (id: number) => {
    const newSet = new Set(selectedInvoices);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedInvoices(newSet);
  };

  const isOverdue = (dateStr: string) => new Date(dateStr) < new Date();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <MobileHeader title="B2B Admin" showBackButton />
        <div className="container mx-auto p-4 space-y-6">
          <div className="flex items-center gap-3 py-4">
            <RefreshCw className="h-5 w-5 animate-spin text-primary" />
            <span className="text-secondary/70">Loading B2B invoices...</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map(i => <Skeleton key={i} className="h-32 w-full" />)}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            <Skeleton className="lg:col-span-1 h-[600px]" />
            <Skeleton className="lg:col-span-3 h-[600px]" />
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-background">
        <MobileHeader title="B2B Admin" showBackButton />
        <div className="container mx-auto p-4 pt-8 max-w-2xl">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Could not load B2B invoices</AlertTitle>
            <AlertDescription className="mt-2 space-y-3">
              <p>There was a problem connecting to the B2B Edition API. This is usually caused by an invalid or missing API token.</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                className="mt-2 border-red-300 text-red-700 hover:bg-red-50"
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-20">
      <MobileHeader title="B2B Admin" showBackButton />
      
      <div className="container mx-auto p-4 space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">B2B Admin Dashboard</h1>
            <p className="text-muted-foreground">Manage B2B invoices and company accounts</p>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Open Orders Value</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">${stats.openValue.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground">{stats.totalCount} outstanding invoices</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Overdue Orders Value</CardTitle>
              <AlertCircle className="h-4 w-4 text-destructive" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">${stats.overdueValue.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground">{stats.overdueCount} overdue invoices</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Total B2B Volume (30d)</CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                ${allInvoices
                  .filter(inv => new Date(inv.invoiceDate) > new Date(Date.now() - 30 * 24 * 60 * 60 * 1000))
                  .reduce((sum, inv) => sum + num(inv.originalBalance.value), 0)
                  .toLocaleString()}
              </div>
              <p className="text-xs text-muted-foreground">Sales volume from B2B invoices</p>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Area */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Company List Sidebar */}
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle className="text-lg">Companies</CardTitle>
              <CardDescription>Filter by outstanding value</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y max-h-[600px] overflow-y-auto">
                {companyGroups.map(group => (
                  <div
                    key={group.company_id}
                    className={`p-4 cursor-pointer hover:bg-accent transition-colors ${
                      selectedCompanyId === group.company_id ? "bg-accent border-r-4 border-primary" : ""
                    }`}
                    onClick={() => {
                      setSelectedCompanyId(group.company_id);
                      setSelectedInvoices(new Set());
                    }}
                  >
                    <div className="font-medium truncate">{group.company_name}</div>
                    <div className="flex justify-between text-sm text-muted-foreground mt-1">
                      <span>{group.invoices.length} invoices</span>
                      <span className="font-semibold text-foreground">
                        ${group.invoices.reduce((sum, inv) => sum + num(inv.openBalance.value), 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Invoice Table */}
          <Card className="lg:col-span-3">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>{selectedCompany?.company_name || "Select a Company"}</CardTitle>
                <CardDescription>
                  {selectedCompany ? `Outstanding invoices for ${selectedCompany.company_name}` : "Choose a company from the list to view invoices"}
                </CardDescription>
              </div>
              {selectedCompany && (
                <Button variant="outline" size="sm">
                  View Company Profile
                </Button>
              )}
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[50px]"></TableHead>
                    <TableHead>Invoice #</TableHead>
                    <TableHead>Order #</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Outstanding</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedCompany?.invoices.map(inv => (
                    <TableRow key={inv.invoice_id} className={isOverdue(inv.dueDate) ? "bg-destructive/5" : ""}>
                      <TableCell>
                        <Checkbox 
                          checked={selectedInvoices.has(inv.invoice_id)}
                          onCheckedChange={() => toggleInvoice(inv.invoice_id)}
                        />
                      </TableCell>
                      <TableCell className="font-medium">{inv.invoiceNumber}</TableCell>
                      <TableCell>{inv.orderNumber}</TableCell>
                      <TableCell>{inv.invoiceDate ? format(new Date(inv.invoiceDate), "dd/MM/yyyy") : "—"}</TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span>{inv.dueDate ? format(new Date(inv.dueDate), "dd/MM/yyyy") : "—"}</span>
                          {isOverdue(inv.dueDate) && (
                            <Badge variant="destructive" className="w-fit mt-1 text-[10px] h-4">OVERDUE</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">${num(inv.originalBalance.value).toFixed(2)}</TableCell>
                      <TableCell className="text-right font-semibold">
                        ${num(inv.openBalance.value).toFixed(2)}
                      </TableCell>
                      <TableCell>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0"
                          onClick={() => {
                            setPreloadedInvoices([inv]);
                            setPaymentModalOpen(true);
                          }}
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {(!selectedCompany || selectedCompany.invoices.length === 0) && (
                    <TableRow>
                      <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                        No outstanding invoices found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        {/* Bottom Section: Charts & Top Spenders */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>B2B Sales Volume (30 Days)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1}/>
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Area type="monotone" dataKey="value" stroke="#3b82f6" fillOpacity={1} fill="url(#colorValue)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Top B2B Companies (By Total Volume)</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Company Name</TableHead>
                    <TableHead className="text-center">Invoices</TableHead>
                    <TableHead className="text-right">Total Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {topCompanies.map((company, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-medium">{company.name}</TableCell>
                      <TableCell className="text-center">{company.count}</TableCell>
                      <TableCell className="text-right font-semibold">${company.total.toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Sticky Bulk Action Bar */}
      {selectedInvoices.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[90%] max-w-2xl bg-primary text-primary-foreground shadow-2xl rounded-full px-6 py-3 flex items-center justify-between animate-in slide-in-from-bottom-4">
          <div className="flex items-center gap-4">
            <Badge variant="secondary" className="rounded-full">
              {selectedInvoices.size} Selected
            </Badge>
            <div className="text-sm font-medium">
              Total: $
              {allInvoices
                .filter(inv => selectedInvoices.has(inv.invoice_id))
                .reduce((sum, inv) => sum + num(inv.openBalance.value), 0)
                .toFixed(2)}
            </div>
          </div>
          <div className="flex gap-2">
            <Button 
              variant="secondary" 
              size="sm" 
              className="rounded-full"
              onClick={() => {
                const selected = allInvoices.filter(inv => selectedInvoices.has(inv.invoice_id));
                setPreloadedInvoices(selected);
                setResendModalOpen(true);
              }}
            >
              <Send className="w-4 h-4 mr-2" />
              Resend
            </Button>
            <Button 
              variant="default" 
              size="sm" 
              className="rounded-full bg-white text-primary hover:bg-gray-100"
              onClick={() => {
                const selected = allInvoices.filter(inv => selectedInvoices.has(inv.invoice_id));
                setPreloadedInvoices(selected);
                setPaymentModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4 mr-2" />
              Record Payment
            </Button>
          </div>
        </div>
      )}

      {/* Modals */}
      <PaymentModal
        isOpen={paymentModalOpen}
        onClose={() => {
          setPaymentModalOpen(false);
          setSelectedInvoices(new Set());
        }}
        preloadedInvoices={preloadedInvoices}
        allOutstandingInvoices={allInvoices}
      />
      
      <ResendInvoiceModal
        isOpen={resendModalOpen}
        onClose={() => {
          setResendModalOpen(false);
          setSelectedInvoices(new Set());
        }}
        invoiceIds={preloadedInvoices.map(inv => inv.invoice_id)}
        invoiceNumbers={preloadedInvoices.map(inv => inv.invoiceNumber)}
      />
    </div>
  );
}

// Re-using recharts Area because I used it in code but forgot to import
import { AreaChart, Area } from "recharts";
