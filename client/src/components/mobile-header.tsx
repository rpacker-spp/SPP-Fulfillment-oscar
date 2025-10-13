import { useState } from 'react';
import { Link } from 'wouter';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Menu, Home, Search, Package, History, LogOut, ClipboardList, BarChart3, User, Shield, Calendar, Clock, TrendingUp, FileText, Bug } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@tanstack/react-query';

interface MobileHeaderProps {
  title: string;
  showBackButton?: boolean;
}

export default function MobileHeader({ title, showBackButton = false }: MobileHeaderProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { user } = useAuth();

  // Check if user is admin by trying to fetch authorized users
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
    enabled: !!user,
    retry: false,
  });

  const menuItems = [
    { href: '/', icon: Home, label: 'Home' },
    { href: '/search', icon: Search, label: 'Search Orders' },
    { href: '/lookup', icon: Package, label: 'Product Lookup' },
    { href: '/history', icon: History, label: 'Order History' },
    { href: '/partial-orders', icon: Clock, label: 'Partial Orders' },
    { href: '/pick-lists', icon: ClipboardList, label: 'Pick Lists' },
    { href: '/roster', icon: Calendar, label: 'Weekly Roster' },
    { href: '/dashboard', icon: BarChart3, label: 'Performance Dashboard' },
    { href: '/bigcommerce-performance', icon: TrendingUp, label: 'BigCommerce Performance' },
    { href: '/b2b-quotes', icon: FileText, label: 'B2B Quotes' },
    { href: '/error-demo', icon: Bug, label: 'Error Demo' },
    { href: '/profile', icon: User, label: 'Profile Settings' },
  ];

  const adminItems = [
    { href: '/admin/users', icon: Shield, label: 'User Management' },
    { href: '/admin/roles', icon: Shield, label: 'Role Management' },
  ];

  return (
    <div className="flex items-center justify-between p-3 bg-white border-b border-gray-200">
      <div className="flex items-center gap-3">
        <Sheet open={isOpen} onOpenChange={setIsOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="sm" className="p-2">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-64 p-0">
            <div className="flex flex-col h-full">
              {/* Header */}
              <div className="p-4 border-b bg-blue-50">
                <h2 className="font-semibold text-blue-900">Menu</h2>
                <p className="text-sm text-blue-600">
                  {user?.firstName || user?.email || 'User'}
                </p>
              </div>

              {/* Navigation */}
              <div className="flex-1 py-4">
                {menuItems.map((item) => (
                  <Link key={item.href} href={item.href}>
                    <Button
                      variant="ghost"
                      className="w-full justify-start px-4 py-3 h-auto"
                      onClick={() => setIsOpen(false)}
                    >
                      <item.icon className="h-5 w-5 mr-3" />
                      {item.label}
                    </Button>
                  </Link>
                ))}
                
                {/* Admin Section */}
                {isAdmin && (
                  <>
                    <div className="px-4 py-2 border-t mt-2 pt-4">
                      <h3 className="text-sm font-medium text-gray-500 mb-2">Administration</h3>
                    </div>
                    {adminItems.map((item) => (
                      <Link key={item.href} href={item.href}>
                        <Button
                          variant="ghost"
                          className="w-full justify-start px-4 py-3 h-auto"
                          onClick={() => setIsOpen(false)}
                        >
                          <item.icon className="h-5 w-5 mr-3" />
                          {item.label}
                        </Button>
                      </Link>
                    ))}
                  </>
                )}
              </div>

              {/* Logout */}
              <div className="p-4 border-t">
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => window.location.href = "/api/logout"}
                >
                  <LogOut className="h-4 w-4 mr-2" />
                  Sign Out
                </Button>
              </div>
            </div>
          </SheetContent>
        </Sheet>

        <h1 className="text-lg font-semibold text-gray-900">{title}</h1>
      </div>

      {showBackButton && (
        <Link href="/">
          <Button variant="ghost" size="sm">
            <Home className="h-4 w-4" />
          </Button>
        </Link>
      )}
    </div>
  );
}