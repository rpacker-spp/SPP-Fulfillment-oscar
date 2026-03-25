import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Package, FileSpreadsheet, ArrowRight, Search, Bot, RefreshCw, FileText, Settings, TrendingUp, ShoppingCart, Phone, Calculator, Clock } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Link } from "wouter";

export default function AdminTools() {
  const { user, isAuthenticated } = useAuth();

  // The admin role check is done server-side
  // Non-admin users will get 403 errors when trying to access admin endpoints
  if (!isAuthenticated) {
    window.location.href = '/';
    return null;
  }

  const adminTools = [
    {
      title: "AP Manifest Correction",
      description: "Process Australia Post weight discrepancy manifest files and match with BigCommerce orders",
      icon: Package,
      href: "/admin/ap-manifest-correction",
      color: "text-green-600"
    },
    {
      title: "Geat2Go Reconciliation",
      description: "Reconcile Geat2Go orders with BigCommerce tracking information and delivery data",
      icon: FileSpreadsheet,
      href: "/admin/geat2go-reconciliation",
      color: "text-blue-600"
    },
    {
      title: "GSC Redirect Manager",
      description: "Manage Google Search Console 404 redirects with AI-powered product inference and automated URL generation",
      icon: Search,
      href: "/admin/gsc-redirects",
      color: "text-purple-600"
    },
    {
      title: "BigCommerce AI Query",
      description: "Ask AI-powered questions about BigCommerce orders, customers, and fulfillment status",
      icon: Bot,
      href: "/bigcommerce-ai",
      color: "text-blue-500"
    },
    {
      title: "Sync Monitor",
      description: "Monitor and control BigCommerce data synchronization for products and orders",
      icon: RefreshCw,
      href: "/admin/sync-monitor",
      color: "text-indigo-600"
    },
    {
      title: "Order Status",
      description: "Upload CSV files to check order status, dates, and company information with filtering and sorting",
      icon: FileText,
      href: "/admin/order-status",
      color: "text-orange-600"
    },
    {
      title: "B2B Auto Settings",
      description: "Configure automated B2B quote processing for storefront-created quotes with smart shipping selection",
      icon: Settings,
      href: "/admin/b2b-auto-settings",
      color: "text-cyan-600"
    },
    {
      title: "Fast Movers",
      description: "Track top-selling products by sales volume to optimize ordering and picking decisions",
      icon: TrendingUp,
      href: "/admin/fast-movers",
      color: "text-emerald-600"
    },
    {
      title: "Fred POS Integration",
      description: "Manage bi-directional sync between BigCommerce and Fred POS for orders, products, stock, and suppliers",
      icon: ShoppingCart,
      href: "/admin/fred-integration",
      color: "text-red-600"
    },
    {
      title: "FRED POS Reconciliation",
      description: "Reconcile BigCommerce orders (Shipped/Complete) with FRED POS transactions from CSV exports to identify discrepancies",
      icon: Calculator,
      href: "/admin/fred-reconciliation",
      color: "text-amber-600"
    },
    {
      title: "CloudTalk Dialpad",
      description: "Make calls, send SMS, and view communication history with CloudTalk telephony integration",
      icon: Phone,
      href: "/admin/cloudtalk-dialpad",
      color: "text-teal-600"
    },
    {
      title: "CloudTalk Integration Settings",
      description: "Configure CloudTalk API credentials, webhook settings, and VoiceAgent order-status tool configuration",
      icon: Settings,
      href: "/admin/cloudtalk-settings",
      color: "text-sky-600"
    },
    {
      title: "Status Update Rules",
      description: "Automated order status management with configurable rules for dispatch timing, express post handling, and purchase order confirmation",
      icon: Clock,
      href: "/admin/status-update-rules",
      color: "text-violet-600"
    }
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Admin Tools</h1>
          <p className="text-gray-600">Advanced tools for warehouse management and system administration</p>
        </div>

        {/* Admin Tools Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          {adminTools.map((tool, index) => {
            const IconComponent = tool.icon;
            return (
              <Card key={index} className="hover:shadow-lg transition-shadow duration-200 border-l-4 border-l-blue-500">
                <CardHeader>
                  <div className="flex items-center space-x-3">
                    <div className="p-2 bg-gray-100 rounded-lg">
                      <IconComponent className={`h-6 w-6 ${tool.color}`} />
                    </div>
                    <div>
                      <CardTitle className="text-lg">{tool.title}</CardTitle>
                    </div>
                  </div>
                  <CardDescription className="mt-2">
                    {tool.description}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {tool.href.startsWith('#') ? (
                    <Button 
                      className="w-full" 
                      variant="outline"
                      onClick={() => {
                        document.getElementById('bigcommerce-ai')?.scrollIntoView({ 
                          behavior: 'smooth' 
                        });
                      }}
                    >
                      Access Tool
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  ) : (
                    <Link href={tool.href}>
                      <Button className="w-full" variant="outline">
                        Access Tool
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    </Link>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="mt-8">
          <Link href="/dashboard">
            <Button variant="ghost">← Back to Dashboard</Button>
          </Link>
        </div>

      </div>
    </div>
  );
}