import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Package, FileSpreadsheet, ArrowRight, Search } from "lucide-react";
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
      title: "AP Manifest Correction Fee",
      description: "Upload Australia Post weight discrepancy reports and reconcile with BigCommerce orders",
      icon: Package,
      href: "/admin/ap-manifest-correction",
      color: "text-blue-600"
    },
    {
      title: "Geat2Go Reconciliation",
      description: "Upload Geat2Go statements to reconcile payment status with BigCommerce orders",
      icon: FileSpreadsheet,
      href: "/admin/geat2go-reconciliation",
      color: "text-green-600"
    },
    {
      title: "Google Search Console 404 Redirects",
      description: "Upload 404 URLs from GSC, use AI to infer products, and generate Searchspring redirects",
      icon: Search,
      href: "/admin/gsc-redirects",
      color: "text-purple-600"
    }
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Admin Tools</h1>
          <p className="text-gray-600 mt-2">Advanced administrative features for managing orders and reconciliation</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {adminTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <Card key={tool.href} className="hover:shadow-lg transition-shadow">
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <Icon className={`h-8 w-8 ${tool.color}`} />
                    <CardTitle>{tool.title}</CardTitle>
                  </div>
                  <CardDescription className="mt-2">
                    {tool.description}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Link href={tool.href}>
                    <Button className="w-full" variant="outline">
                      Access Tool
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </Link>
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