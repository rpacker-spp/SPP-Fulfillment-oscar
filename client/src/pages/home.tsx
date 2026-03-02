import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useIsMobile } from "@/hooks/use-mobile";
import { useQuery } from "@tanstack/react-query";
import { Search, Package, History, LogOut, Smartphone, ClipboardList, BarChart3, User, Shield, Calendar, Clock, FileText, TrendingUp, Plus, FileSpreadsheet, Receipt, Store, ScanLine } from "lucide-react";
import MobileHeader from "@/components/mobile-header";
import { HoverLift, SlideIn, AnimatedCounter, FloatingActionButton } from "@/components/micro-interactions";
import { useTitle } from "@/hooks/useTitle";

export default function Home() {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  
  useTitle("Dashboard");

  // Check if user is admin
  const { data: userProfile } = useQuery({
    queryKey: ["/api/auth/user", "profile"],
    queryFn: async () => {
      const response = await fetch("/api/auth/user");
      if (!response.ok) throw new Error('Failed to fetch user profile');
      return response.json();
    },
    enabled: !!user,
    retry: false,
  });
  
  const isAdmin = userProfile?.role === 'admin';
  
  // Check specific permissions
  const hasAdminToolsAccess = userProfile?.role === 'admin' || 
    userProfile?.permissions?.includes('admin.tools.access');
  const hasTeamManagement = userProfile?.role === 'admin' || 
    userProfile?.permissions?.includes('admin.users.manage');
  const isKioskOnly = userProfile?.permissions?.includes('click_collect.kiosk_only') && 
    !userProfile?.permissions?.includes('orders.view');
  const canAccessB2BAdmin = userProfile?.role === 'admin' || 
    userProfile?.permissions?.includes('b2b.admin.view');
  
  // Fetch Click & Collect stats
  const { data: clickCollectStats } = useQuery<{
    total: number;
    readyForCollection: number;
    collected: number;
    overdue: number;
  }>({
    queryKey: ["/api/click-collect/stats"],
    enabled: !!user,
    retry: false,
  });
  

  if (isMobile) {
    return (
      <div className="min-h-screen bg-background">
        <MobileHeader title="Dashboard" />
        
        <div className="p-4">
          {/* Welcome Message */}
          <div className="text-center mb-6">
            <p className="text-secondary/70 text-sm">
              Welcome back, {user?.firstName || user?.email || 'User'}
            </p>
          </div>

          {/* Main Actions */}
          <div className="grid gap-6 mb-8 grid-cols-1">
            {/* Kiosk-only mode: Show only Click & Collect */}
            {isKioskOnly ? (
              <SlideIn direction="up" delay={100}>
                <Link href="/click-collect">
                  <HoverLift intensity="medium">
                    <Card className="cursor-pointer hover:shadow-lg transition-all duration-300 touch-target hover:border-green-500/50">
                      <CardContent className="p-8 text-center">
                        <div className="transition-transform duration-300 hover:scale-110">
                          <Store className="h-12 w-12 text-green-600 mb-4 mx-auto" />
                        </div>
                        <h3 className="font-semibold text-secondary mb-2 text-2xl">
                          Click & Collect
                        </h3>
                        <p className="text-secondary/70 text-base mb-3">
                          Manage in-store pickup orders with signature collection
                        </p>
                        {clickCollectStats && (
                          <div className="flex justify-center gap-4 text-sm">
                            <div className="flex items-center gap-1">
                              <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                              <span className="text-green-700 font-medium">{clickCollectStats.readyForCollection || 0} Ready</span>
                            </div>
                            {clickCollectStats.overdue > 0 && (
                              <div className="flex items-center gap-1">
                                <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                                <span className="text-red-700 font-medium">{clickCollectStats.overdue} Overdue</span>
                              </div>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </HoverLift>
                </Link>
              </SlideIn>
            ) : (
              <>
            <SlideIn direction="up" delay={100}>
              <Link href="/search">
                <HoverLift intensity="medium">
                  <Card className="cursor-pointer hover:shadow-lg transition-all duration-300 touch-target hover:border-primary/50">
                    <CardContent className="p-8 text-center">
                      <div className="transition-transform duration-300 hover:scale-110">
                        <Search className="h-12 w-12 text-primary mb-4 mx-auto" />
                      </div>
                      <h3 className="font-semibold text-secondary mb-2 text-2xl">
                        Search Orders
                      </h3>
                      <p className="text-secondary/70 text-base">
                        Find and start fulfilling orders by scanning or entering order numbers
                      </p>
                    </CardContent>
                  </Card>
                </HoverLift>
              </Link>
            </SlideIn>

            <SlideIn direction="up" delay={150}>
              <Link href="/quick-order-status">
                <HoverLift intensity="medium">
                  <Card className="cursor-pointer hover:shadow-lg transition-all duration-300 touch-target hover:border-violet-500/50">
                    <CardContent className="p-8 text-center">
                      <div className="transition-transform duration-300 hover:scale-110">
                        <ScanLine className="h-12 w-12 text-violet-600 mb-4 mx-auto" />
                      </div>
                      <h3 className="font-semibold text-secondary mb-2 text-2xl">
                        Quick Order Status
                      </h3>
                      <p className="text-secondary/70 text-base">
                        Scan orders to instantly check their fulfilment status
                      </p>
                    </CardContent>
                  </Card>
                </HoverLift>
              </Link>
            </SlideIn>

            <SlideIn direction="up" delay={200}>
              <Link href="/lookup">
                <HoverLift intensity="medium">
                  <Card className="cursor-pointer hover:shadow-lg transition-all duration-300 touch-target hover:border-primary/50">
                    <CardContent className="p-8 text-center">
                      <div className="transition-transform duration-300 hover:scale-110">
                        <Package className="h-12 w-12 text-primary mb-4 mx-auto" />
                      </div>
                      <h3 className="font-semibold text-secondary mb-2 text-2xl">
                        Product Lookup
                      </h3>
                      <p className="text-secondary/70 text-base">
                        Scan products to view details, prices, and bin locations
                      </p>
                    </CardContent>
                  </Card>
                </HoverLift>
              </Link>
            </SlideIn>

            <SlideIn direction="up" delay={300}>
              <Link href="/history">
                <HoverLift intensity="medium">
                  <Card className="cursor-pointer hover:shadow-lg transition-all duration-300 touch-target hover:border-primary/50">
                    <CardContent className="p-8 text-center">
                      <div className="transition-transform duration-300 hover:scale-110">
                        <History className="h-12 w-12 text-primary mb-4 mx-auto" />
                      </div>
                      <h3 className="font-semibold text-secondary mb-2 text-2xl">
                        Order History
                      </h3>
                      <p className="text-secondary/70 text-base">
                        View completed orders and fulfillment history
                      </p>
                    </CardContent>
                  </Card>
                </HoverLift>
              </Link>
            </SlideIn>

            <SlideIn direction="up" delay={400}>
              <Link href="/partial-orders">
                <HoverLift intensity="medium">
                  <Card className="cursor-pointer hover:shadow-lg transition-all duration-300 touch-target hover:border-yellow-500/50">
                    <CardContent className="p-8 text-center">
                      <div className="transition-transform duration-300 hover:scale-110">
                        <Clock className="h-12 w-12 text-yellow-600 mb-4 mx-auto" />
                      </div>
                      <h3 className="font-semibold text-secondary mb-2 text-2xl">
                        Partial Orders
                      </h3>
                      <p className="text-secondary/70 text-base">
                        View and continue incomplete order fulfillments
                      </p>
                    </CardContent>
                  </Card>
                </HoverLift>
              </Link>
            </SlideIn>

            <SlideIn direction="up" delay={500}>
              <Link href="/pick-lists">
                <HoverLift intensity="medium">
                  <Card className="cursor-pointer hover:shadow-lg transition-all duration-300 touch-target hover:border-primary/50">
                    <CardContent className="p-8 text-center">
                      <div className="transition-transform duration-300 hover:scale-110">
                        <ClipboardList className="h-12 w-12 text-primary mb-4 mx-auto" />
                      </div>
                      <h3 className="font-semibold text-secondary mb-2 text-2xl">
                        Pick Lists
                      </h3>
                      <p className="text-secondary/70 text-base">
                        Create and manage warehouse pick lists for organized fulfillment
                      </p>
                    </CardContent>
                  </Card>
                </HoverLift>
              </Link>
            </SlideIn>

            <Link href="/roster">
              <Card className="cursor-pointer hover:shadow-lg transition-shadow touch-target">
                <CardContent className="p-8 text-center">
                  <Calendar className="h-12 w-12 text-primary mb-4 mx-auto" />
                  <h3 className="font-semibold text-secondary mb-2 text-2xl">
                    Weekly Roster
                  </h3>
                  <p className="text-secondary/70 text-base">
                    View team schedule, shifts, and departmental coverage for the week
                  </p>
                </CardContent>
              </Card>
            </Link>

            <Link href="/dashboard">
              <Card className="cursor-pointer hover:shadow-lg transition-shadow touch-target">
                <CardContent className="p-8 text-center">
                  <BarChart3 className="h-12 w-12 text-primary mb-4 mx-auto" />
                  <h3 className="font-semibold text-secondary mb-2 text-2xl">
                    Team Performance
                  </h3>
                  <p className="text-secondary/70 text-base">
                    View team performance metrics, streaks, and warehouse collaboration analytics
                  </p>
                </CardContent>
              </Card>
            </Link>

            <Link href="/b2b-quotes">
              <Card className="cursor-pointer hover:shadow-lg transition-shadow touch-target">
                <CardContent className="p-8 text-center">
                  <FileText className="h-12 w-12 text-primary mb-4 mx-auto" />
                  <h3 className="font-semibold text-secondary mb-2 text-2xl">
                    B2B Quotes
                  </h3>
                  <p className="text-secondary/70 text-base">
                    Extract and process quote requests from emails with AI assistance
                  </p>
                </CardContent>
              </Card>
            </Link>

            <Link href="/invoices">
              <Card className="cursor-pointer hover:shadow-lg transition-shadow touch-target">
                <CardContent className="p-8 text-center">
                  <Receipt className="h-12 w-12 text-primary mb-4 mx-auto" />
                  <h3 className="font-semibold text-secondary mb-2 text-2xl">
                    Invoices
                  </h3>
                  <p className="text-secondary/70 text-base">
                    Generate and manage PDF invoices for BigCommerce orders
                  </p>
                </CardContent>
              </Card>
            </Link>

            {canAccessB2BAdmin && (
              <Link href="/b2b-admin">
                <Card className="cursor-pointer hover:shadow-lg transition-shadow touch-target">
                  <CardContent className="p-8 text-center">
                    <Shield className="h-12 w-12 text-indigo-600 mb-4 mx-auto" />
                    <h3 className="font-semibold text-secondary mb-2 text-2xl">
                      B2B Admin
                    </h3>
                    <p className="text-secondary/70 text-base">
                      Manage B2B invoices, record offline payments, and track outstanding balances
                    </p>
                  </CardContent>
                </Card>
              </Link>
            )}

            <SlideIn direction="up" delay={600}>
              <Link href="/click-collect">
                <HoverLift intensity="medium">
                  <Card className="cursor-pointer hover:shadow-lg transition-all duration-300 touch-target hover:border-green-500/50">
                    <CardContent className="p-8 text-center">
                      <div className="transition-transform duration-300 hover:scale-110">
                        <Store className="h-12 w-12 text-green-600 mb-4 mx-auto" />
                      </div>
                      <h3 className="font-semibold text-secondary mb-2 text-2xl">
                        Click & Collect
                      </h3>
                      <p className="text-secondary/70 text-base mb-3">
                        Manage in-store pickup orders with signature collection
                      </p>
                      {clickCollectStats && (
                        <div className="flex justify-center gap-4 text-sm">
                          <div className="flex items-center gap-1">
                            <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                            <span className="text-green-700 font-medium">{clickCollectStats.readyForCollection || 0} Ready</span>
                          </div>
                          {clickCollectStats.overdue > 0 && (
                            <div className="flex items-center gap-1">
                              <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                              <span className="text-red-700 font-medium">{clickCollectStats.overdue} Overdue</span>
                            </div>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </HoverLift>
              </Link>
            </SlideIn>

            {/* Team Management - for users with admin.users.manage permission */}
            {hasTeamManagement && (
              <Link href="/admin/users">
                <Card className="cursor-pointer hover:shadow-lg transition-shadow touch-target border-orange-200 bg-orange-50">
                  <CardContent className="p-8 text-center">
                    <Shield className="h-12 w-12 text-orange-600 mb-4 mx-auto" />
                    <h3 className="font-semibold text-orange-900 mb-2 text-2xl">
                      Team Management
                    </h3>
                    <p className="text-orange-700 text-base">
                      Manage authorized users and access permissions for the warehouse system
                    </p>
                  </CardContent>
                </Card>
              </Link>
            )}

            {/* Admin Tools - for users with admin.tools.access permission */}
            {hasAdminToolsAccess && (
              <Link href="/admin-tools">
                <Card className="cursor-pointer hover:shadow-lg transition-shadow touch-target border-purple-200 bg-purple-50">
                  <CardContent className="p-8 text-center">
                    <FileSpreadsheet className="h-12 w-12 text-purple-600 mb-4 mx-auto" />
                    <h3 className="font-semibold text-purple-900 mb-2 text-2xl">
                      Admin Tools
                    </h3>
                    <p className="text-purple-700 text-base">
                      AP Manifest processing and Geat2Go reconciliation tools
                    </p>
                  </CardContent>
                </Card>
              </Link>
            )}
              </>
            )}
          </div>

          {/* Mobile PWA Badge */}
          <Card className="bg-blue-50 border-blue-200 mb-8">
            <CardContent className="p-6 text-center">
              <Smartphone className="h-8 w-8 text-blue-600 mb-3 mx-auto" />
              <h3 className="text-lg font-semibold text-blue-900 mb-2">
                Mobile App Features
              </h3>
              <p className="text-blue-700 text-sm mb-4">
                Camera scanning, offline support, and optimized touch interface
              </p>
              <div className="flex items-center justify-center gap-2 text-xs text-blue-600">
                <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                PWA Enabled
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-secondary mb-2">
              <i className="fas fa-warehouse text-primary mr-3"></i>
              Fulfillment Dashboard
            </h1>
            <p className="text-secondary/70">
              Welcome back, {user?.firstName || user?.email || 'User'}
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/profile">
              <Button
                variant="outline"
                className="text-secondary border-secondary/20 hover:bg-secondary/5"
              >
                <User className="h-4 w-4 mr-2" />
                Profile
              </Button>
            </Link>
            <Button
              onClick={() => window.location.href = "/api/logout"}
              variant="outline"
              className="text-secondary border-secondary/20 hover:bg-secondary/5"
            >
              <LogOut className="h-4 w-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>

        {/* Main Actions */}
        <div className="grid gap-6 mb-8 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          <Link href="/search">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full">
              <CardContent className="p-6 text-center flex flex-col h-full">
                <Search className="h-12 w-12 text-primary mb-4 mx-auto" />
                <h3 className="text-xl font-semibold text-secondary mb-2">
                  Search Orders
                </h3>
                <p className="text-secondary/70 text-sm flex-1">
                  Find and start fulfilling orders by scanning or entering order numbers
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/quick-order-status">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full border-violet-100">
              <CardContent className="p-6 text-center flex flex-col h-full">
                <ScanLine className="h-12 w-12 text-violet-600 mb-4 mx-auto" />
                <h3 className="text-xl font-semibold text-secondary mb-2">
                  Quick Order Status
                </h3>
                <p className="text-secondary/70 text-sm flex-1">
                  Scan orders to instantly check their fulfilment status
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/lookup">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full">
              <CardContent className="p-6 text-center flex flex-col h-full">
                <Package className="h-12 w-12 text-primary mb-4 mx-auto" />
                <h3 className="text-xl font-semibold text-secondary mb-2">
                  Product Lookup
                </h3>
                <p className="text-secondary/70 text-sm flex-1">
                  Scan products to view details, prices, and bin locations
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/history">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full">
              <CardContent className="p-6 text-center flex flex-col h-full">
                <History className="h-12 w-12 text-primary mb-4 mx-auto" />
                <h3 className="text-xl font-semibold text-secondary mb-2">
                  Order History
                </h3>
                <p className="text-secondary/70 text-sm flex-1">
                  View completed orders and fulfillment history
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/partial-orders">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full">
              <CardContent className="p-6 text-center flex flex-col h-full">
                <Clock className="h-12 w-12 text-yellow-600 mb-4 mx-auto" />
                <h3 className="text-xl font-semibold text-secondary mb-2">
                  Partial Orders
                </h3>
                <p className="text-secondary/70 text-sm flex-1">
                  View and continue incomplete order fulfillments
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/pick-lists">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full">
              <CardContent className="p-6 text-center flex flex-col h-full">
                <ClipboardList className="h-12 w-12 text-primary mb-4 mx-auto" />
                <h3 className="text-xl font-semibold text-secondary mb-2">
                  Pick Lists
                </h3>
                <p className="text-secondary/70 text-sm flex-1">
                  Create and manage warehouse pick lists for organized fulfillment
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/roster">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full">
              <CardContent className="p-6 text-center flex flex-col h-full">
                <Calendar className="h-12 w-12 text-primary mb-4 mx-auto" />
                <h3 className="text-xl font-semibold text-secondary mb-2">
                  Weekly Roster
                </h3>
                <p className="text-secondary/70 text-sm flex-1">
                  View team schedule, shifts, and departmental coverage for the week
                </p>
              </CardContent>
            </Card>
          </Link>

          {canAccessB2BAdmin && (
            <Link href="/b2b-admin">
              <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full border-indigo-100">
                <CardContent className="p-6 text-center flex flex-col h-full">
                  <Shield className="h-12 w-12 text-indigo-600 mb-4 mx-auto" />
                  <h3 className="text-xl font-semibold text-secondary mb-2">
                    B2B Admin
                  </h3>
                  <p className="text-secondary/70 text-sm flex-1">
                    Manage B2B invoices, record offline payments, and track outstanding balances
                  </p>
                </CardContent>
              </Card>
            </Link>
          )}

          <Link href="/b2b-quotes">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full">
              <CardContent className="p-6 text-center flex flex-col h-full">
                <FileText className="h-12 w-12 text-primary mb-4 mx-auto" />
                <h3 className="text-xl font-semibold text-secondary mb-2">
                  B2B Quotes
                </h3>
                <p className="text-secondary/70 text-sm flex-1">
                  Extract and process quote requests from emails with AI assistance
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/invoices">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full">
              <CardContent className="p-6 text-center flex flex-col h-full">
                <Receipt className="h-12 w-12 text-primary mb-4 mx-auto" />
                <h3 className="text-xl font-semibold text-secondary mb-2">
                  Invoices
                </h3>
                <p className="text-secondary/70 text-sm flex-1">
                  Generate and manage PDF invoices for BigCommerce orders
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/dashboard">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full">
              <CardContent className="p-6 text-center flex flex-col h-full">
                <BarChart3 className="h-12 w-12 text-primary mb-4 mx-auto" />
                <h3 className="text-xl font-semibold text-secondary mb-2">
                  Team Performance
                </h3>
                <p className="text-secondary/70 text-sm flex-1">
                  View team performance metrics, streaks, and warehouse collaboration analytics
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/click-collect">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full border-green-200 bg-green-50">
              <CardContent className="p-6 text-center flex flex-col h-full">
                <Store className="h-12 w-12 text-green-600 mb-4 mx-auto" />
                <h3 className="text-xl font-semibold text-green-900 mb-2">
                  Click & Collect
                </h3>
                <p className="text-green-700 text-sm flex-1 mb-3">
                  Manage in-store pickup orders with signature collection
                </p>
                {clickCollectStats && (
                  <div className="flex justify-center gap-4 text-xs mt-auto">
                    <div className="flex items-center gap-1">
                      <div className="w-2 h-2 bg-green-600 rounded-full"></div>
                      <span className="text-green-800 font-medium">{clickCollectStats.readyForCollection || 0} Ready</span>
                    </div>
                    {clickCollectStats.overdue > 0 && (
                      <div className="flex items-center gap-1">
                        <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                        <span className="text-red-700 font-medium">{clickCollectStats.overdue} Overdue</span>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </Link>

          {/* Team Management - for users with admin.users.manage permission */}
          {hasTeamManagement && (
            <Link href="/admin/users">
              <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full border-orange-200 bg-orange-50">
                <CardContent className="p-6 text-center flex flex-col h-full">
                  <Shield className="h-12 w-12 text-orange-600 mb-4 mx-auto" />
                  <h3 className="text-xl font-semibold text-orange-900 mb-2">
                    Team Management
                  </h3>
                  <p className="text-orange-700 text-sm flex-1">
                    Manage authorized users and access permissions for the warehouse system
                  </p>
                </CardContent>
              </Card>
            </Link>
          )}

          {/* Admin Tools - for users with admin.tools.access permission */}
          {hasAdminToolsAccess && (
            <Link href="/admin-tools">
              <Card className="cursor-pointer hover:shadow-lg transition-shadow h-full border-purple-200 bg-purple-50">
                <CardContent className="p-6 text-center flex flex-col h-full">
                  <FileSpreadsheet className="h-12 w-12 text-purple-600 mb-4 mx-auto" />
                  <h3 className="text-xl font-semibold text-purple-900 mb-2">
                    Admin Tools
                  </h3>
                  <p className="text-purple-700 text-sm flex-1">
                    AP Manifest processing and Geat2Go reconciliation tools
                  </p>
                </CardContent>
              </Card>
            </Link>
          )}
        </div>
        
        {/* BigCommerce Performance Card */}
        <Link href="/bigcommerce-performance">
          <Card className="hover:shadow-lg transition-shadow cursor-pointer">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-base font-medium">BigCommerce Performance</CardTitle>
              <div className="w-10 h-10 rounded-lg bg-purple-100 flex items-center justify-center">
                <TrendingUp className="h-5 w-5 text-purple-600" />
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Revenue analytics and marketing insights
              </p>
            </CardContent>
          </Card>
        </Link>
        
        {/* Floating Action Button for Quick Order Search */}
        <FloatingActionButton
          icon={<Search className="h-6 w-6" />}
          onClick={() => window.location.href = '/search'}
          tooltip="Quick Search"
          className="bg-blue-600 hover:bg-blue-700"
        />
      </div>
    </div>
  );
}