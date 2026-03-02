import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useAuth } from "@/hooks/useAuth";
import { useQuery } from "@tanstack/react-query";
import SupermanLogo from "@/components/superman-logo";
import { Home as HomeIcon, Search, ClipboardList, Clock, FileText, Menu, Package, History, ShoppingCart, TrendingUp, Bug, BarChart3, Calendar, User, Shield, LogOut, Bot, Database, Phone, Settings, Store } from "lucide-react";

export function HeaderNavigation() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { user, isKioskOnly, hasPermission } = useAuth();

  // Check if user is admin
  const { data: isAdmin } = useQuery({
    queryKey: ["/api/authorized-users", "check-admin"],
    queryFn: async () => {
      try {
        const response = await fetch("/api/authorized-users");
        return response.ok;
      } catch {
        return false;
      }
    },
    enabled: !!user && !isKioskOnly,
    retry: false,
  });

  // Check if user has backup access (admin users)
  const hasBackupAccess = user?.email === 'rpacker@gmail.com' || user?.email === 'superpharmacyplus@gmail.com';
  
  // For kiosk-only users, show minimal header with just logo and logout
  if (isKioskOnly) {
    return (
      <header className="bg-primary text-white shadow-lg">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <SupermanLogo className="animate-bounce" />
              <h1 className="text-xl font-bold">OSCAR - Click & Collect Kiosk</h1>
            </div>
            <div className="flex items-center space-x-2">
              <span className="text-sm text-white/80 mr-2">{user?.email}</span>
              <a href="/api/logout">
                <Button variant="ghost" size="sm" className="text-white hover:bg-primary-dark">
                  <LogOut className="h-4 w-4 mr-1" />
                  Logout
                </Button>
              </a>
            </div>
          </div>
        </div>
      </header>
    );
  }

  const canAccessB2BAdmin = hasPermission('b2b.admin.view');

  const mainNavItems = [
    { href: '/search', icon: Search, label: 'Orders' },
    { href: '/pick-lists', icon: ClipboardList, label: 'Pick List' },
    { href: '/partial-orders', icon: Clock, label: 'Partials' },
    { href: '/b2b-quotes', icon: FileText, label: 'B2B Quotes' },
    ...(canAccessB2BAdmin ? [{ href: '/b2b-admin', icon: Shield, label: 'B2B Admin' }] : []),
    { href: '/click-collect', icon: Store, label: 'Click & Collect' },
  ];

  const menuItems = [
    { href: '/lookup', icon: Package, label: 'Product Lookup' },
    { href: '/history', icon: History, label: 'Order History' },
    { href: '/bigcommerce-orders', icon: ShoppingCart, label: 'All Orders' },
    { href: '/invoices', icon: FileText, label: 'Invoices' },
    { href: '/roster', icon: Calendar, label: 'Weekly Roster' },
    { href: '/dashboard', icon: BarChart3, label: 'Performance Dashboard' },
    { href: '/bigcommerce-performance', icon: TrendingUp, label: 'BigCommerce Performance' },
    { href: '/error-demo', icon: Bug, label: 'Error Demo' },
    { href: '/profile', icon: User, label: 'Profile Settings' },
  ];

  const adminItems = [
    { href: '/admin/users', icon: Shield, label: 'User Management' },
    { href: '/admin/roles', icon: Shield, label: 'Role Management' },
    { href: '/admin/cloudtalk-dialpad', icon: Phone, label: 'CloudTalk Dialpad' },
    { href: '/admin/cloudtalk-settings', icon: Settings, label: 'CloudTalk Settings' },
    ...(hasBackupAccess ? [{ href: '/admin/backup', icon: Database, label: 'Database Backup' }] : []),
  ];

  return (
    <header className="bg-primary text-white shadow-lg">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <SupermanLogo className="animate-bounce" />
            <h1 className="text-xl font-bold">OSCAR</h1>
          </div>

          <div className="flex items-center space-x-2">
            {/* Main navigation links */}
            <nav className="hidden md:flex items-center space-x-2">
              <a href="/" className="px-3 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200" title="Home">
                <HomeIcon size={18} className="text-white" />
              </a>
              <div className="h-6 w-px bg-white/30 mx-2"></div>
              {mainNavItems.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200"
                >
                  <item.icon className="h-4 w-4 mr-2 inline" />
                  {item.label}
                </a>
              ))}
            </nav>

            {/* Mobile navigation - show main items */}
            <nav className="flex md:hidden items-center space-x-1">
              <a href="/" className="px-2 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200" title="Home">
                <HomeIcon size={16} className="text-white" />
              </a>
              {mainNavItems.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="px-2 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200 text-xs"
                >
                  <item.icon className="h-4 w-4" />
                </a>
              ))}
            </nav>

            {/* Hamburger menu for additional pages */}
            <Sheet open={isMenuOpen} onOpenChange={setIsMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="sm" className="p-2 text-white hover:bg-primary-dark">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-64 p-0">
                <div className="flex flex-col h-full">
                  {/* Header */}
                  <div className="p-4 border-b bg-blue-50">
                    <h2 className="font-semibold text-blue-900">More Pages</h2>
                    <p className="text-sm text-blue-600">
                      {user?.firstName || user?.email || 'User'}
                    </p>
                  </div>

                  {/* Navigation */}
                  <div className="flex-1 py-4">
                    {menuItems.map((item) => (
                      <a key={item.href} href={item.href} onClick={() => setIsMenuOpen(false)}>
                        <Button
                          variant="ghost"
                          className="w-full justify-start px-4 py-3 h-auto text-left"
                        >
                          <item.icon className="h-4 w-4 mr-3" />
                          {item.label}
                        </Button>
                      </a>
                    ))}

                    {/* Admin section */}
                    {isAdmin && (
                      <>
                        <div className="px-4 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                          Admin
                        </div>
                        {adminItems.map((item) => (
                          <a key={item.href} href={item.href} onClick={() => setIsMenuOpen(false)}>
                            <Button
                              variant="ghost"
                              className="w-full justify-start px-4 py-3 h-auto text-left text-orange-600"
                            >
                              <item.icon className="h-4 w-4 mr-3" />
                              {item.label}
                            </Button>
                          </a>
                        ))}
                      </>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="p-4 border-t">
                    <Button
                      variant="ghost"
                      className="w-full justify-start text-red-600 hover:text-red-700 hover:bg-red-50"
                      onClick={() => {
                        window.location.href = '/api/logout';
                      }}
                    >
                      <LogOut className="h-4 w-4 mr-3" />
                      Sign Out
                    </Button>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </header>
  );
}