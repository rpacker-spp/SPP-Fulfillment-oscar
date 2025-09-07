import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Download, Shield, Database, CheckCircle, AlertTriangle, Loader2, History, User, Calendar, Monitor } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface BackupReport {
  timestamp: string;
  environment: string;
  recordCounts: Record<string, number>;
  totalRecords: number;
}

interface BackupLog {
  id: number;
  userId: string;
  userEmail: string;
  userName: string;
  ipAddress: string;
  userAgent: string | null;
  backupSize: string | null;
  recordCount: number | null;
  downloadedAt: string;
}

export function BackupAdminPage() {
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  // Restrict access to rpacker@gmail.com only
  if (user?.email !== 'rpacker@gmail.com') {
    return (
      <div className="container mx-auto p-6 max-w-2xl">
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            <strong>Access Denied:</strong> Database backup functionality is restricted to authorized personnel only.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  // Fetch backup report (preview of data to be backed up)
  const { data: backupReport, isLoading: reportLoading } = useQuery<BackupReport>({
    queryKey: ['/api/backup/report'],
    queryFn: async () => {
      const response = await fetch('/api/backup/report');
      if (!response.ok) {
        throw new Error('Failed to fetch backup report');
      }
      return response.json();
    }
  });

  // Fetch backup logs (download history)
  const { data: backupLogs, isLoading: logsLoading } = useQuery<BackupLog[]>({
    queryKey: ['/api/backup/logs'],
    queryFn: async () => {
      const response = await fetch('/api/backup/logs?limit=20');
      if (!response.ok) {
        throw new Error('Failed to fetch backup logs');
      }
      return response.json();
    }
  });

  // Create and download backup
  const createBackup = async () => {
    setIsCreatingBackup(true);
    try {
      const response = await fetch('/api/backup/create', { 
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Backup creation failed');
      }

      // Get the backup data and trigger download
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      
      // Get filename from response headers
      const contentDisposition = response.headers.get('Content-Disposition');
      const filename = contentDisposition?.split('filename=')[1]?.replace(/"/g, '') || 
        `oscar-backup-${new Date().toISOString().split('T')[0]}.json`;
      
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      toast({
        title: "Backup Created Successfully",
        description: `Warehouse data backup downloaded: ${filename}`,
      });

      // Refresh the report and logs
      queryClient.invalidateQueries({ queryKey: ['/api/backup/report'] });
      queryClient.invalidateQueries({ queryKey: ['/api/backup/logs'] });

    } catch (error: any) {
      console.error('Backup creation failed:', error);
      toast({
        title: "Backup Failed",
        description: error.message || "Failed to create backup",
        variant: "destructive",
      });
    } finally {
      setIsCreatingBackup(false);
    }
  };

  if (reportLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="h-8 w-8 animate-spin" />
        <span className="ml-2">Loading backup information...</span>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Database Backup</h1>
          <p className="text-muted-foreground">
            Secure backup and export of your OSCAR warehouse management data
          </p>
        </div>

        {/* Security Notice */}
        <Alert>
          <Shield className="h-4 w-4" />
          <AlertDescription>
            <strong>Security Notice:</strong> Backups contain sensitive warehouse data including customer information, 
            orders, and financial records. Store backups securely and ensure compliance with data protection regulations.
          </AlertDescription>
        </Alert>

        {/* Backup Summary */}
        {backupReport && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5" />
                Current Data Summary
              </CardTitle>
              <CardDescription>
                Overview of data ready for backup as of {new Date(backupReport.timestamp).toLocaleString()}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {Object.entries(backupReport.recordCounts).map(([type, count]) => (
                  <div key={type} className="text-center p-3 bg-muted rounded-lg">
                    <div className="text-2xl font-bold text-primary">{count.toLocaleString()}</div>
                    <div className="text-sm text-muted-foreground capitalize">
                      {type.replace(/([A-Z])/g, ' $1').trim()}
                    </div>
                  </div>
                ))}
              </div>

              <Separator />

              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="text-sm font-medium">Total Records</div>
                  <div className="text-2xl font-bold">{backupReport.totalRecords.toLocaleString()}</div>
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-medium">Environment</div>
                  <Badge variant={backupReport.environment === 'production' ? 'destructive' : 'secondary'}>
                    {backupReport.environment.toUpperCase()}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Backup Actions */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Download className="h-5 w-5" />
              Create Backup
            </CardTitle>
            <CardDescription>
              Generate a complete backup of all warehouse management data
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-muted p-4 rounded-lg space-y-2">
              <h4 className="font-medium flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-600" />
                Backup Includes:
              </h4>
              <ul className="text-sm text-muted-foreground space-y-1 ml-6">
                <li>• All orders and fulfillment logs</li>
                <li>• Invoice data and settings</li>
                <li>• B2B quotes and customer data</li>
                <li>• Product catalog with bin numbers</li>
                <li>• Pick lists and warehouse operations</li>
                <li>• User accounts (passwords encrypted)</li>
                <li>• System configuration and sync status</li>
              </ul>
            </div>

            <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-lg">
              <h4 className="font-medium flex items-center gap-2 text-yellow-800">
                <AlertTriangle className="h-4 w-4" />
                Important Notes:
              </h4>
              <ul className="text-sm text-yellow-700 space-y-1 ml-6 mt-2">
                <li>• Backup is READ-ONLY - no data will be modified</li>
                <li>• Sensitive data is sanitized for security</li>
                <li>• Includes integrity checksum for validation</li>
                <li>• Store backups securely for compliance</li>
              </ul>
            </div>

            <Button 
              onClick={createBackup} 
              disabled={isCreatingBackup || !backupReport}
              className="w-full"
              size="lg"
            >
              {isCreatingBackup ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Creating Backup...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  Create & Download Backup
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Data Compliance */}
        <Card>
          <CardHeader>
            <CardTitle>Data Compliance & Security</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid md:grid-cols-2 gap-4 text-sm">
              <div>
                <h4 className="font-medium mb-2">Data Protection:</h4>
                <ul className="space-y-1 text-muted-foreground">
                  <li>• Passwords are sanitized/redacted</li>
                  <li>• SHA-256 integrity checksums</li>
                  <li>• Structured JSON format</li>
                  <li>• No modification of source data</li>
                </ul>
              </div>
              <div>
                <h4 className="font-medium mb-2">Compliance Notes:</h4>
                <ul className="space-y-1 text-muted-foreground">
                  <li>• Contains customer PII - handle securely</li>
                  <li>• Australian data may require local storage</li>
                  <li>• Backup retention policies apply</li>
                  <li>• Access logging enabled</li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Backup Download History */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="h-5 w-5" />
              Download History
            </CardTitle>
            <CardDescription>
              Recent backup downloads with user details and access information
            </CardDescription>
          </CardHeader>
          <CardContent>
            {logsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin mr-2" />
                Loading download history...
              </div>
            ) : !backupLogs || backupLogs.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <History className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p>No backup downloads recorded yet</p>
              </div>
            ) : (
              <div className="space-y-4">
                {backupLogs.map((log) => (
                  <div
                    key={log.id}
                    className="border rounded-lg p-4 bg-muted/30"
                  >
                    <div className="flex items-start justify-between">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-blue-600" />
                          <span className="font-medium">{log.userName}</span>
                          <Badge variant="secondary" className="text-xs">
                            {log.userEmail}
                          </Badge>
                        </div>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <Calendar className="h-3 w-3" />
                            <span>{new Date(log.downloadedAt).toLocaleString()}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Monitor className="h-3 w-3" />
                            <span className="font-mono">{log.ipAddress}</span>
                          </div>
                        </div>

                        {log.backupSize && (
                          <div className="text-sm text-muted-foreground">
                            <strong>Size:</strong> {log.backupSize}
                            {log.recordCount && (
                              <span> • <strong>Records:</strong> {log.recordCount.toLocaleString()}</span>
                            )}
                          </div>
                        )}

                        {log.userAgent && (
                          <details className="text-xs text-muted-foreground">
                            <summary className="cursor-pointer hover:text-foreground">
                              User Agent
                            </summary>
                            <p className="mt-1 font-mono bg-muted p-2 rounded text-xs break-all">
                              {log.userAgent}
                            </p>
                          </details>
                        )}
                      </div>
                      
                      <div className="text-right">
                        <Badge variant="outline" className="text-green-600 border-green-600">
                          ✓ Downloaded
                        </Badge>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}