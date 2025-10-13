import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Trash2, Plus, Edit, Shield, Users, UserCog } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import MobileHeader from "@/components/mobile-header";
import { isUnauthorizedError } from "@/lib/authUtils";
import { Textarea } from "@/components/ui/textarea";
import { Link, useLocation } from "wouter";

interface Role {
  id: number;
  name: string;
  description: string | null;
}

interface RolePermission {
  roleId: number;
  permission: string;
}

export default function AdminRoles() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [newRole, setNewRole] = useState({
    name: "",
    description: "",
    permissions: [] as string[]
  });

  // Fetch roles
  const { data: roles, isLoading: rolesLoading } = useQuery<Role[]>({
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

  // Fetch all available permissions
  const { data: allPermissions = [] } = useQuery<string[]>({
    queryKey: ["/api/permissions"],
    queryFn: async () => {
      const response = await fetch("/api/permissions");
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    retry: false,
  });

  // Fetch role permissions for editing
  const { data: editingRolePermissions = [] } = useQuery<RolePermission[]>({
    queryKey: ["/api/roles", editingRole?.id, "permissions"],
    queryFn: async () => {
      if (!editingRole) return [];
      const response = await fetch(`/api/roles/${editingRole.id}/permissions`);
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    enabled: !!editingRole,
    retry: false,
  });

  // Create role mutation
  const createRoleMutation = useMutation({
    mutationFn: async (roleData: typeof newRole) => {
      const response = await fetch("/api/roles", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(roleData),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/roles"] });
      setIsAddDialogOpen(false);
      setNewRole({ name: "", description: "", permissions: [] });
      toast({
        title: "Success",
        description: "Role created successfully",
      });
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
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
        description: error.message || "Failed to create role",
        variant: "destructive",
      });
    },
  });

  // Update role mutation
  const updateRoleMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: number; updates: any }) => {
      const response = await fetch(`/api/roles/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updates),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/roles"] });
      setEditingRole(null);
      toast({
        title: "Success",
        description: "Role updated successfully",
      });
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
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
        description: error.message || "Failed to update role",
        variant: "destructive",
      });
    },
  });

  // Delete role mutation
  const deleteRoleMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/roles/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/roles"] });
      toast({
        title: "Success",
        description: "Role deleted successfully",
      });
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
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
        description: "Failed to delete role",
        variant: "destructive",
      });
    },
  });

  const handleAddRole = () => {
    if (!newRole.name.trim()) {
      toast({
        title: "Error",
        description: "Role name is required",
        variant: "destructive",
      });
      return;
    }
    createRoleMutation.mutate(newRole);
  };

  const handleUpdateRole = () => {
    if (!editingRole) return;
    
    const selectedPermissions = editingRolePermissions.map(p => p.permission);
    
    updateRoleMutation.mutate({
      id: editingRole.id,
      updates: {
        name: editingRole.name,
        description: editingRole.description,
        permissions: selectedPermissions
      }
    });
  };

  const handlePermissionToggle = (permission: string, isChecked: boolean, isNewRole: boolean = false) => {
    if (isNewRole) {
      setNewRole(prev => ({
        ...prev,
        permissions: isChecked 
          ? [...prev.permissions, permission]
          : prev.permissions.filter(p => p !== permission)
      }));
    }
  };

  const groupPermissions = (permissions: string[]) => {
    const groups: Record<string, string[]> = {};
    permissions.forEach(perm => {
      const [category] = perm.split(':');
      if (!groups[category]) {
        groups[category] = [];
      }
      groups[category].push(perm);
    });
    return groups;
  };

  const permissionGroups = groupPermissions(allPermissions);

  if (rolesLoading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <MobileHeader title="Role Management" />
        <div className="max-w-7xl mx-auto p-4">
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <MobileHeader title="Role Management" />
      <div className="max-w-7xl mx-auto p-4">
        {/* Navigation Tabs */}
        <div className="flex gap-2 border-b border-gray-200 dark:border-gray-700 mb-6">
          <Link href="/admin/users">
            <button className="flex items-center gap-2 px-4 py-2 border-b-2 border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100">
              <Users className="h-4 w-4" />
              User Management
            </button>
          </Link>
          <Link href="/admin/roles">
            <button className="flex items-center gap-2 px-4 py-2 border-b-2 border-blue-600 text-blue-600 font-medium">
              <UserCog className="h-4 w-4" />
              Role Management
            </button>
          </Link>
        </div>

        <div className="mb-6 flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
              <Shield className="h-8 w-8 text-blue-600" />
              Role Management
            </h1>
            <p className="text-slate-600 mt-1">Create and manage user roles with granular permissions</p>
          </div>
          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-add-role">
                <Plus className="h-4 w-4 mr-2" />
                Add Role
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Create New Role</DialogTitle>
                <DialogDescription>
                  Define a new role with specific permissions
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="role-name">Role Name</Label>
                  <Input
                    id="role-name"
                    data-testid="input-role-name"
                    value={newRole.name}
                    onChange={(e) => setNewRole({ ...newRole, name: e.target.value })}
                    placeholder="e.g., Warehouse Staff"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role-description">Description</Label>
                  <Textarea
                    id="role-description"
                    data-testid="input-role-description"
                    value={newRole.description}
                    onChange={(e) => setNewRole({ ...newRole, description: e.target.value })}
                    placeholder="Describe what this role can do..."
                    rows={3}
                  />
                </div>
                <div className="space-y-3">
                  <Label>Permissions</Label>
                  <div className="border rounded-lg p-4 space-y-4">
                    {Object.entries(permissionGroups).map(([category, perms]) => (
                      <div key={category} className="space-y-2">
                        <h4 className="font-semibold text-sm text-slate-700 capitalize">{category.replace('_', ' ')}</h4>
                        <div className="space-y-2 pl-4">
                          {perms.map(perm => (
                            <div key={perm} className="flex items-center space-x-2">
                              <Checkbox
                                id={`new-${perm}`}
                                data-testid={`checkbox-permission-${perm}`}
                                checked={newRole.permissions.includes(perm)}
                                onCheckedChange={(checked) => handlePermissionToggle(perm, checked as boolean, true)}
                              />
                              <label
                                htmlFor={`new-${perm}`}
                                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                              >
                                {perm.split(':')[1]?.replace(/_/g, ' ')}
                              </label>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    setIsAddDialogOpen(false);
                    setNewRole({ name: "", description: "", permissions: [] });
                  }}
                  data-testid="button-cancel-add"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleAddRole}
                  disabled={createRoleMutation.isPending}
                  data-testid="button-save-role"
                >
                  {createRoleMutation.isPending ? "Creating..." : "Create Role"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {roles?.map((role) => (
            <Card key={role.id} data-testid={`card-role-${role.id}`}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Shield className="h-5 w-5 text-blue-600" />
                      {role.name}
                    </CardTitle>
                    {role.description && (
                      <CardDescription className="mt-2">{role.description}</CardDescription>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingRole(role)}
                      data-testid={`button-edit-role-${role.id}`}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        if (confirm(`Are you sure you want to delete the role "${role.name}"?`)) {
                          deleteRoleMutation.mutate(role.id);
                        }
                      }}
                      data-testid={`button-delete-role-${role.id}`}
                    >
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>

        {editingRole && (
          <Dialog open={!!editingRole} onOpenChange={(open) => !open && setEditingRole(null)}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Edit Role: {editingRole.name}</DialogTitle>
                <DialogDescription>
                  Update role details and permissions
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-role-name">Role Name</Label>
                  <Input
                    id="edit-role-name"
                    data-testid="input-edit-role-name"
                    value={editingRole.name}
                    onChange={(e) => setEditingRole({ ...editingRole, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-role-description">Description</Label>
                  <Textarea
                    id="edit-role-description"
                    data-testid="input-edit-role-description"
                    value={editingRole.description || ""}
                    onChange={(e) => setEditingRole({ ...editingRole, description: e.target.value })}
                    rows={3}
                  />
                </div>
                <div className="space-y-3">
                  <Label>Permissions</Label>
                  <div className="border rounded-lg p-4 space-y-4">
                    {Object.entries(permissionGroups).map(([category, perms]) => (
                      <div key={category} className="space-y-2">
                        <h4 className="font-semibold text-sm text-slate-700 capitalize">{category.replace('_', ' ')}</h4>
                        <div className="space-y-2 pl-4">
                          {perms.map(perm => {
                            const isChecked = editingRolePermissions.some(p => p.permission === perm);
                            return (
                              <div key={perm} className="flex items-center space-x-2">
                                <Checkbox
                                  id={`edit-${perm}`}
                                  data-testid={`checkbox-edit-permission-${perm}`}
                                  checked={isChecked}
                                  onCheckedChange={(checked) => {
                                    queryClient.setQueryData(
                                      ["/api/roles", editingRole.id, "permissions"],
                                      (old: RolePermission[] = []) => {
                                        if (checked) {
                                          return [...old, { roleId: editingRole.id, permission: perm }];
                                        } else {
                                          return old.filter(p => p.permission !== perm);
                                        }
                                      }
                                    );
                                  }}
                                />
                                <label
                                  htmlFor={`edit-${perm}`}
                                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                >
                                  {perm.split(':')[1]?.replace(/_/g, ' ')}
                                </label>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setEditingRole(null)}
                  data-testid="button-cancel-edit"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleUpdateRole}
                  disabled={updateRoleMutation.isPending}
                  data-testid="button-update-role"
                >
                  {updateRoleMutation.isPending ? "Updating..." : "Update Role"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </div>
  );
}
