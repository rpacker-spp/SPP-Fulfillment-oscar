import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Trash2, Plus, Edit, Shield, Key, Mail, Eye, EyeOff, Users, UserCog } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import MobileHeader from "@/components/mobile-header";
import { isUnauthorizedError } from "@/lib/authUtils";
import { Link, useLocation } from "wouter";

interface AuthorizedUser {
  id: number;
  email: string;
  name: string | null;
  role: string;
  roleId: number | null;
  addedBy: string;
  createdAt: string;
  isActive: string;
}

interface Role {
  id: number;
  name: string;
  description: string | null;
}

export default function AdminUsers() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AuthorizedUser | null>(null);
  const [passwordDialogUser, setPasswordDialogUser] = useState<AuthorizedUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newUser, setNewUser] = useState({
    email: "",
    name: "",
    role: "user",
    roleId: null as number | null,
    password: "",
    sendWelcomeEmail: true
  });

  // Fetch authorized users data
  const { data: authorizedUsers, isLoading, error } = useQuery<AuthorizedUser[]>({
    queryKey: ["/api/authorized-users", "list"],
    queryFn: async () => {
      const response = await fetch("/api/authorized-users");
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      const data = await response.json();
      return Array.isArray(data) ? data : [];
    },
    retry: false,
  });

  // Fetch roles data
  const { data: roles = [] } = useQuery<Role[]>({
    queryKey: ["/api/roles"],
    queryFn: async () => {
      const response = await fetch("/api/roles");
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    retry: false,
  });

  // Add user mutation
  const addUserMutation = useMutation({
    mutationFn: async (userData: typeof newUser) => {
      const response = await fetch("/api/authorized-users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(userData),
      });
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/authorized-users"] });
      setIsAddDialogOpen(false);
      setNewUser({ email: "", name: "", role: "user", roleId: null, password: "", sendWelcomeEmail: true });
      toast({
        title: "Success",
        description: "User added successfully",
      });
    },
    onError: (error) => {
      if (isUnauthorizedError(error as Error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to add user",
        variant: "destructive",
      });
    },
  });

  // Update user mutation
  const updateUserMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: number; updates: Partial<AuthorizedUser> }) => {
      const response = await fetch(`/api/authorized-users/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updates),
      });
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/authorized-users"] });
      setEditingUser(null);
      toast({
        title: "Success",
        description: "User updated successfully",
      });
    },
    onError: (error) => {
      if (isUnauthorizedError(error as Error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to update user",
        variant: "destructive",
      });
    },
  });

  // Delete user mutation
  const deleteUserMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/authorized-users/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/authorized-users"] });
      toast({
        title: "Success",
        description: "User deleted successfully",
      });
    },
    onError: (error) => {
      if (isUnauthorizedError(error as Error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to delete user",
        variant: "destructive",
      });
    },
  });

  // Set password mutation
  const setPasswordMutation = useMutation({
    mutationFn: async ({ userId, password }: { userId: number; password: string }) => {
      const response = await fetch(`/api/authorized-users/${userId}/set-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to set password');
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Password Set",
        description: "Password has been successfully set for the user.",
      });
      setPasswordDialogUser(null);
      setNewPassword("");
      setShowNewPassword(false);
    },
    onError: (error) => {
      if (isUnauthorizedError(error as Error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: error.message || "Failed to set password",
        variant: "destructive",
      });
    },
  });

  // Handle add user
  const handleAddUser = () => {
    if (!newUser.email) {
      toast({
        title: "Error",
        description: "Email is required",
        variant: "destructive",
      });
      return;
    }

    addUserMutation.mutate(newUser);
  };

  // Handle update user
  const handleUpdateUser = (updates: Partial<AuthorizedUser>) => {
    if (!editingUser) return;
    updateUserMutation.mutate({ id: editingUser.id, updates });
  };

  // Handle delete user
  const handleDeleteUser = (id: number) => {
    if (confirm("Are you sure you want to delete this user?")) {
      deleteUserMutation.mutate(id);
    }
  };

  // Handle send password reset
  const handleSendPasswordReset = async (email: string) => {
    try {
      const response = await fetch("/api/auth/request-password-reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
      });

      if (response.ok) {
        toast({
          title: "Password Reset Sent",
          description: "If the email is valid and active, a reset link has been sent",
        });
      } else {
        throw new Error("Failed to send reset email");
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to send password reset email",
        variant: "destructive",
      });
    }
  };

  // Handle set password
  const handleSetPassword = (user: AuthorizedUser) => {
    setPasswordDialogUser(user);
    setNewPassword("");
    setShowNewPassword(false);
  };

  // Handle set password submission
  const handleSetPasswordSubmit = () => {
    if (!passwordDialogUser || !newPassword) {
      toast({
        title: "Error",
        description: "Please enter a password",
        variant: "destructive",
      });
      return;
    }

    if (newPassword.length < 8) {
      toast({
        title: "Error",
        description: "Password must be at least 8 characters long",
        variant: "destructive",
      });
      return;
    }

    setPasswordMutation.mutate({
      userId: passwordDialogUser.id,
      password: newPassword,
    });
  };

  // Check for authorization error
  useEffect(() => {
    if (error && isUnauthorizedError(error as Error)) {
      toast({
        title: "Unauthorized",
        description: "You are logged out. Logging in again...",
        variant: "destructive",
      });
      setTimeout(() => {
        window.location.href = "/api/login";
      }, 500);
      return;
    }
  }, [error, toast]);



  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <MobileHeader title="User Management" showBackButton />
        <div className="container mx-auto px-4 py-8">
          <div className="text-center">Loading...</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <MobileHeader title="User Management" showBackButton />
        <div className="container mx-auto px-4 py-8">
          <div className="text-center text-red-600">
            {error.message.includes("403") ? "Admin access required" : "Error loading users"}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <MobileHeader title="User Management" showBackButton />
      
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Navigation Tabs */}
          <div className="flex gap-2 border-b border-gray-200 dark:border-gray-700">
            <Link href="/admin/users">
              <button className="flex items-center gap-2 px-4 py-2 border-b-2 border-blue-600 text-blue-600 font-medium">
                <Users className="h-4 w-4" />
                User Management
              </button>
            </Link>
            <Link href="/admin/roles">
              <button className="flex items-center gap-2 px-4 py-2 border-b-2 border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100">
                <UserCog className="h-4 w-4" />
                Role Management
              </button>
            </Link>
          </div>

          {/* Header */}
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <Shield className="h-6 w-6 text-blue-600" />
              <h1 className="text-2xl font-bold">Authorized Users</h1>
            </div>
            
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogTrigger asChild>
                <Button className="flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  Add User
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add Authorized User</DialogTitle>
                  <DialogDescription>
                    Add a new user who can access the warehouse system
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="email">Email *</Label>
                    <Input
                      id="email"
                      type="email"
                      value={newUser.email}
                      onChange={(e) => setNewUser(prev => ({ ...prev, email: e.target.value }))}
                      placeholder="user@example.com"
                    />
                  </div>
                  <div>
                    <Label htmlFor="name">Name</Label>
                    <Input
                      id="name"
                      value={newUser.name}
                      onChange={(e) => setNewUser(prev => ({ ...prev, name: e.target.value }))}
                      placeholder="Full Name"
                    />
                  </div>
                  <div>
                    <Label htmlFor="legacy-role">Legacy Role (admin/user)</Label>
                    <Select value={newUser.role} onValueChange={(value) => setNewUser(prev => ({ ...prev, role: value }))}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="user">User</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-sm text-gray-500 mt-1">Legacy field for backward compatibility</p>
                  </div>
                  <div>
                    <Label htmlFor="custom-role">Custom Role (Optional)</Label>
                    <Select 
                      value={newUser.roleId?.toString() || "none"} 
                      onValueChange={(value) => setNewUser(prev => ({ 
                        ...prev, 
                        roleId: value === "none" ? null : parseInt(value) 
                      }))}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a custom role" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No Custom Role</SelectItem>
                        {roles.map((role) => (
                          <SelectItem key={role.id} value={role.id.toString()}>
                            {role.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-sm text-gray-500 mt-1">Assign granular permissions via custom roles</p>
                  </div>
                  <div>
                    <Label htmlFor="password">Password (Optional)</Label>
                    <Input
                      id="password"
                      type="password"
                      value={newUser.password}
                      onChange={(e) => setNewUser(prev => ({ ...prev, password: e.target.value }))}
                      placeholder="Leave blank to generate temporary password"
                    />
                    <p className="text-sm text-gray-500 mt-1">
                      If no password is provided, a temporary password will be generated and emailed to the user.
                    </p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="sendWelcome"
                      checked={newUser.sendWelcomeEmail}
                      onCheckedChange={(checked) => setNewUser(prev => ({ ...prev, sendWelcomeEmail: !!checked }))}
                    />
                    <Label htmlFor="sendWelcome" className="text-sm">
                      Send welcome email with login credentials
                    </Label>
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={handleAddUser} disabled={addUserMutation.isPending}>
                      {addUserMutation.isPending ? "Adding..." : "Add User"}
                    </Button>
                    <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          {/* Users List */}
          <div className="grid gap-4">
            {authorizedUsers && Array.isArray(authorizedUsers) && authorizedUsers.map((user: AuthorizedUser) => (
              <Card key={user.id}>
                <CardContent className="p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold">{user.name || user.email}</h3>
                        <Badge variant={user.role === 'admin' ? 'default' : undefined} className={user.role === 'admin' ? undefined : 'bg-[#58a60f] text-white hover:bg-[#4a8f0d]'}>
                          {user.role}
                        </Badge>
                        <Badge variant={user.isActive === 'true' ? 'active' : 'destructive'}>
                          {user.isActive === 'true' ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>
                      <p className="text-sm text-gray-600 dark:text-gray-400">{user.email}</p>
                      <p className="text-xs text-gray-500">
                        Added {new Date(user.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    
                    <div className="flex gap-2">
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => handleSetPassword(user)}
                        title="Set Password"
                      >
                        <Key className="h-4 w-4" />
                      </Button>
                      
                      <Dialog>
                        <DialogTrigger asChild>
                          <Button variant="outline" size="sm" onClick={() => setEditingUser(user)}>
                            <Edit className="h-4 w-4" />
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Edit User</DialogTitle>
                            <DialogDescription>
                              Update user information and permissions
                            </DialogDescription>
                          </DialogHeader>
                          {editingUser && (
                            <div className="space-y-4">
                              <div>
                                <Label htmlFor="edit-name">Name</Label>
                                <Input
                                  id="edit-name"
                                  value={editingUser.name || ""}
                                  onChange={(e) => setEditingUser(prev => prev ? { ...prev, name: e.target.value } : null)}
                                />
                              </div>
                              <div>
                                <Label htmlFor="edit-role">Legacy Role</Label>
                                <Select 
                                  value={editingUser.role} 
                                  onValueChange={(value) => setEditingUser(prev => prev ? { ...prev, role: value } : null)}
                                >
                                  <SelectTrigger>
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="user">User</SelectItem>
                                    <SelectItem value="admin">Admin</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                              <div>
                                <Label htmlFor="edit-custom-role">Custom Role</Label>
                                <Select 
                                  value={editingUser.roleId?.toString() || "none"} 
                                  onValueChange={(value) => setEditingUser(prev => prev ? { 
                                    ...prev, 
                                    roleId: value === "none" ? null : parseInt(value) 
                                  } : null)}
                                >
                                  <SelectTrigger>
                                    <SelectValue placeholder="Select a custom role" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="none">No Custom Role</SelectItem>
                                    {roles.map((role) => (
                                      <SelectItem key={role.id} value={role.id.toString()}>
                                        {role.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div>
                                <Label htmlFor="edit-status">Status</Label>
                                <Select 
                                  value={editingUser.isActive} 
                                  onValueChange={(value) => setEditingUser(prev => prev ? { ...prev, isActive: value } : null)}
                                >
                                  <SelectTrigger>
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="true">Active</SelectItem>
                                    <SelectItem value="false">Inactive</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="flex gap-2">
                                <Button 
                                  onClick={() => handleUpdateUser({
                                    name: editingUser.name,
                                    role: editingUser.role,
                                    roleId: editingUser.roleId,
                                    isActive: editingUser.isActive
                                  })}
                                  disabled={updateUserMutation.isPending}
                                >
                                  {updateUserMutation.isPending ? "Updating..." : "Update"}
                                </Button>
                                <Button variant="outline" onClick={() => setEditingUser(null)}>
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          )}
                        </DialogContent>
                      </Dialog>
                      
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => handleDeleteUser(user.id)}
                        disabled={deleteUserMutation.isPending}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {(!authorizedUsers || !Array.isArray(authorizedUsers) || authorizedUsers.length === 0) && (
            <Card>
              <CardContent className="p-8 text-center">
                <Shield className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                <h3 className="text-lg font-semibold mb-2">No Authorized Users</h3>
                <p className="text-gray-600 dark:text-gray-400 mb-4">
                  Add users who should have access to the warehouse system
                </p>
                <Button onClick={() => setIsAddDialogOpen(true)}>
                  Add First User
                </Button>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Set Password Dialog */}
        <Dialog open={passwordDialogUser !== null} onOpenChange={(open) => !open && setPasswordDialogUser(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Set Password</DialogTitle>
              <DialogDescription>
                Set a new password for {passwordDialogUser?.name || passwordDialogUser?.email}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new-password">New Password</Label>
                <div className="relative">
                  <Input
                    id="new-password"
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                  >
                    {showNewPassword ? (
                      <EyeOff className="h-4 w-4 text-gray-400" />
                    ) : (
                      <Eye className="h-4 w-4 text-gray-400" />
                    )}
                  </button>
                </div>
                <p className="text-sm text-gray-500">
                  Password must be at least 8 characters long
                </p>
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <p className="text-sm text-amber-700">
                  This will set a new password for the user. They will be able to sign in with this password immediately.
                </p>
              </div>

              <div className="flex gap-2">
                <Button 
                  onClick={handleSetPasswordSubmit}
                  disabled={setPasswordMutation.isPending || !newPassword}
                  className="flex-1"
                >
                  <Key className="h-4 w-4 mr-2" />
                  {setPasswordMutation.isPending ? "Setting Password..." : "Set Password"}
                </Button>
                <Button 
                  variant="outline" 
                  onClick={() => setPasswordDialogUser(null)}
                  disabled={setPasswordMutation.isPending}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}