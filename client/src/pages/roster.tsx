import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import MobileHeader from "@/components/mobile-header";
import { format, parseISO, startOfWeek, addWeeks, subWeeks } from "date-fns";
import { ChevronLeft, ChevronRight, Calendar, Users, Filter } from "lucide-react";
import type { RosterData, TandaEmployee, TandaDepartment, TandaShift, EmployeeWeeklyRoster } from "@shared/schema";

export default function Roster() {
  const isMobile = useIsMobile();
  const [currentWeek, setCurrentWeek] = useState(new Date());
  const [selectedDepartment, setSelectedDepartment] = useState<string>("all");
  const [selectedEmployee, setSelectedEmployee] = useState<string>("all");

  // Get the start of the current week (Sunday)
  const weekStart = startOfWeek(currentWeek, { weekStartsOn: 0 });
  const weekStartDate = format(weekStart, 'yyyy-MM-dd');

  // Fetch roster data
  const { data: rosterData, isLoading } = useQuery<RosterData>({
    queryKey: ['/api/roster/week', weekStartDate, selectedDepartment, selectedEmployee],
    queryFn: async () => {
      const params = new URLSearchParams({
        date: weekStartDate,
      });
      
      if (selectedDepartment !== "all") {
        params.append('department_id', selectedDepartment);
      }
      
      if (selectedEmployee !== "all") {
        params.append('user_id', selectedEmployee);
      }

      const response = await fetch(`/api/roster/week?${params}`);
      if (!response.ok) {
        throw new Error('Failed to fetch roster data');
      }
      return response.json();
    },
  });

  // Calculate hours for a shift
  const calculateShiftHours = (shift: TandaShift): number => {
    const start = new Date(shift.start);
    const finish = new Date(shift.finish);
    const hours = (finish.getTime() - start.getTime()) / (1000 * 60 * 60);
    
    // Subtract break time if present
    if (shift.break_start && shift.break_finish) {
      const breakStart = new Date(shift.break_start);
      const breakEnd = new Date(shift.break_finish);
      const breakHours = (breakEnd.getTime() - breakStart.getTime()) / (1000 * 60 * 60);
      return Math.max(0, hours - breakHours);
    }
    
    return hours;
  };

  // Organize data by employee
  const organizeRosterData = (): EmployeeWeeklyRoster[] => {
    if (!rosterData) return [];

    const employeeMap = new Map<number, EmployeeWeeklyRoster>();
    
    // Initialize all employees
    rosterData.employees.forEach(employee => {
      employeeMap.set(employee.id, {
        employee,
        days: [],
        total_hours: 0
      });
    });

    // Group shifts by date and employee
    const dayMap = new Map<string, Map<number, TandaShift[]>>();
    
    rosterData.shifts.forEach(shift => {
      // Handle different date formats from Tanda API
      const shiftStartDate = typeof shift.start === 'string' 
        ? shift.start.split('T')[0] 
        : new Date(shift.start).toISOString().split('T')[0];
      
      if (!dayMap.has(shiftStartDate)) {
        dayMap.set(shiftStartDate, new Map());
      }
      
      const dayShifts = dayMap.get(shiftStartDate)!;
      if (!dayShifts.has(shift.user_id)) {
        dayShifts.set(shift.user_id, []);
      }
      
      dayShifts.get(shift.user_id)!.push(shift);
    });

    // Create day structure for each employee
    for (let i = 0; i < 7; i++) {
      const date = new Date(weekStart);
      date.setDate(date.getDate() + i);
      const dateStr = format(date, 'yyyy-MM-dd');
      const dayName = format(date, 'EEEE');
      
      rosterData.employees.forEach(employee => {
        const employeeRoster = employeeMap.get(employee.id)!;
        const dayShifts = dayMap.get(dateStr)?.get(employee.id) || [];
        
        employeeRoster.days.push({
          date: dateStr,
          day_name: dayName,
          shifts: dayShifts
        });
        
        // Calculate total hours
        dayShifts.forEach(shift => {
          employeeRoster.total_hours += calculateShiftHours(shift);
        });
      });
    }

    return Array.from(employeeMap.values())
      .filter(emp => selectedEmployee === "all" || emp.employee.id.toString() === selectedEmployee);
  };

  const employeeRosters = organizeRosterData();

  // Get department color
  const getDepartmentColor = (departmentId?: number): string => {
    if (!departmentId || !rosterData?.departments) return '#6b7280';
    const dept = rosterData.departments.find(d => d.id === departmentId);
    return dept?.colour || '#6b7280';
  };

  // Format time
  const formatTime = (dateTimeString: string): string => {
    return format(parseISO(dateTimeString), 'h:mm a');
  };

  const navigateWeek = (direction: 'prev' | 'next') => {
    setCurrentWeek(prev => 
      direction === 'prev' ? subWeeks(prev, 1) : addWeeks(prev, 1)
    );
  };

  if (isMobile) {
    return (
      <div className="min-h-screen bg-gray-50">
        <MobileHeader title="Roster" showBackButton />
        
        <div className="p-4 space-y-4">
          {/* Week Navigation */}
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-4">
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => navigateWeek('prev')}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                
                <div className="text-center">
                  <div className="font-semibold">Week of</div>
                  <div className="text-sm text-gray-600">
                    {format(weekStart, 'MMM d')} - {format(addWeeks(weekStart, 1), 'MMM d, yyyy')}
                  </div>
                </div>
                
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => navigateWeek('next')}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>

              {/* Filters */}
              <div className="space-y-3">
                <div>
                  <label className="text-sm font-medium text-gray-700 mb-1 block">
                    <Filter className="w-4 h-4 inline mr-1" />
                    Department
                  </label>
                  <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                    <SelectTrigger>
                      <SelectValue placeholder="All Departments" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Departments</SelectItem>
                      {rosterData?.departments.map(dept => (
                        <SelectItem key={dept.id} value={dept.id.toString()}>
                          {dept.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="text-sm font-medium text-gray-700 mb-1 block">
                    <Users className="w-4 h-4 inline mr-1" />
                    Employee
                  </label>
                  <Select value={selectedEmployee} onValueChange={setSelectedEmployee}>
                    <SelectTrigger>
                      <SelectValue placeholder="All Staff" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Staff</SelectItem>
                      {rosterData?.employees.map(emp => (
                        <SelectItem key={emp.id} value={emp.id.toString()}>
                          {emp.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Mobile Roster Display */}
          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map(i => (
                <Card key={i}>
                  <CardContent className="p-4">
                    <Skeleton className="h-20 w-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {employeeRosters.map(empRoster => (
                <Card key={empRoster.employee.id}>
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">{empRoster.employee.name}</CardTitle>
                      <Badge variant="secondary">
                        {empRoster.total_hours.toFixed(1)}h
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    <div className="space-y-3">
                      {empRoster.days.map(day => (
                        <div key={day.date} className="border-l-4 border-gray-200 pl-3">
                          <div className="font-medium text-sm text-gray-700">
                            {day.day_name} - {format(parseISO(day.date), 'MMM d')}
                          </div>
                          {day.shifts.length === 0 ? (
                            <div className="text-xs text-gray-400">No shifts</div>
                          ) : (
                            <div className="space-y-1">
                              {day.shifts.map(shift => (
                                <div 
                                  key={shift.id}
                                  className="text-xs p-2 rounded border-l-4"
                                  style={{ borderLeftColor: getDepartmentColor(shift.department_id) }}
                                >
                                  <div className="font-medium">
                                    {formatTime(shift.start)} - {formatTime(shift.finish)}
                                  </div>
                                  <div className="text-gray-600">
                                    {calculateShiftHours(shift).toFixed(1)} hours
                                  </div>
                                  {shift.notes && (
                                    <div className="text-gray-500 mt-1">{shift.notes}</div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Desktop Layout
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-4">
              <Calendar className="w-6 h-6 text-blue-600" />
              <h1 className="text-xl font-semibold text-gray-900">Weekly Roster</h1>
            </div>
            
            <div className="flex items-center space-x-4">
              {/* Week Navigation */}
              <div className="flex items-center space-x-2">
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => navigateWeek('prev')}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                
                <div className="text-center min-w-[180px]">
                  <div className="font-semibold">
                    {format(weekStart, 'MMM d')} - {format(addWeeks(weekStart, 1), 'MMM d, yyyy')}
                  </div>
                </div>
                
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => navigateWeek('next')}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>

              {/* Filters */}
              <div className="flex items-center space-x-3">
                <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                  <SelectTrigger className="w-48">
                    <SelectValue placeholder="All Departments" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Departments</SelectItem>
                    {rosterData?.departments.map(dept => (
                      <SelectItem key={dept.id} value={dept.id.toString()}>
                        {dept.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={selectedEmployee} onValueChange={setSelectedEmployee}>
                  <SelectTrigger className="w-48">
                    <SelectValue placeholder="All Staff" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Staff</SelectItem>
                    {rosterData?.employees.map(emp => (
                      <SelectItem key={emp.id} value={emp.id.toString()}>
                        {emp.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-6">
        {isLoading ? (
          <Card>
            <CardContent className="p-6">
              <Skeleton className="h-96 w-full" />
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider sticky left-0 bg-gray-50 z-10">
                        Employee
                      </th>
                      {employeeRosters[0]?.days.map(day => (
                        <th key={day.date} className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider min-w-[140px]">
                          <div>{day.day_name}</div>
                          <div className="font-normal text-gray-400">
                            {format(parseISO(day.date), 'MMM d')}
                          </div>
                        </th>
                      ))}
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Total Hours
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {employeeRosters.map(empRoster => (
                      <tr key={empRoster.employee.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap sticky left-0 bg-white z-10">
                          <div className="text-sm font-medium text-gray-900">
                            {empRoster.employee.name}
                          </div>
                          <div className="text-sm text-gray-500">
                            {empRoster.employee.email}
                          </div>
                        </td>
                        {empRoster.days.map(day => (
                          <td key={day.date} className="px-4 py-4 text-center align-top">
                            {day.shifts.length === 0 ? (
                              <div className="text-gray-400 text-xs">-</div>
                            ) : (
                              <div className="space-y-1">
                                {day.shifts.map(shift => (
                                  <div 
                                    key={shift.id}
                                    className="text-xs p-2 rounded border-l-4 bg-gray-50"
                                    style={{ borderLeftColor: getDepartmentColor(shift.department_id) }}
                                  >
                                    <div className="font-medium">
                                      {formatTime(shift.start)} - {formatTime(shift.finish)}
                                    </div>
                                    <div className="text-gray-600">
                                      {calculateShiftHours(shift).toFixed(1)}h
                                    </div>
                                    {shift.notes && (
                                      <div className="text-gray-500 mt-1 truncate" title={shift.notes}>
                                        {shift.notes}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        ))}
                        <td className="px-4 py-4 text-center">
                          <Badge variant="secondary">
                            {empRoster.total_hours.toFixed(1)}h
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}