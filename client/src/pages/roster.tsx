import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import MobileHeader from "@/components/mobile-header";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { format, parseISO, startOfWeek, addWeeks, subWeeks } from "date-fns";
import { zonedTimeToUtc, utcToZonedTime, formatInTimeZone } from "date-fns-tz";
import { ChevronLeft, ChevronRight, Calendar, Users, Filter } from "lucide-react";
import type { RosterData, TandaEmployee, TandaDepartment, TandaShift, EmployeeWeeklyRoster } from "@shared/schema";

export default function Roster() {
  const isMobile = useIsMobile();
  const BRISBANE_TZ = 'Australia/Brisbane';
  
  // Initialize with current date (Brisbane timezone handled server-side)
  const [currentWeek, setCurrentWeek] = useState(new Date());
  const [selectedDepartment, setSelectedDepartment] = useState<string>("all");
  const [selectedEmployee, setSelectedEmployee] = useState<string>("all");

  // Get the start of the current week (Monday) in Brisbane timezone
  const weekStart = startOfWeek(currentWeek, { weekStartsOn: 1 });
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

  // Calculate hours for a shift in Brisbane timezone
  const calculateShiftHours = (shift: TandaShift): number => {
    // Handle Unix timestamps from Tanda API
    const start = new Date(typeof shift.start === 'number' ? shift.start * 1000 : shift.start);
    const finish = new Date(typeof shift.finish === 'number' ? shift.finish * 1000 : shift.finish);
    const hours = (finish.getTime() - start.getTime()) / (1000 * 60 * 60);
    
    // Subtract break time if present
    if (shift.break_start && shift.break_finish) {
      const breakStart = new Date(typeof shift.break_start === 'number' ? shift.break_start * 1000 : shift.break_start);
      const breakEnd = new Date(typeof shift.break_finish === 'number' ? shift.break_finish * 1000 : shift.break_finish);
      const breakHours = (breakEnd.getTime() - breakStart.getTime()) / (1000 * 60 * 60);
      return Math.max(0, hours - breakHours);
    }
    
    return hours;
  };

  // Organize data by department and calendar days
  const organizeByDepartment = () => {
    if (!rosterData) return [];

    const weekStart = new Date(rosterData.week_start);
    
    // Filter departments based on selected department
    const departmentsToShow = selectedDepartment === "all" 
      ? rosterData.departments 
      : rosterData.departments.filter(dept => dept.id.toString() === selectedDepartment);
    
    return departmentsToShow.map(department => {
      const calendarDays = [];
      
      // Create 7 days (Monday to Sunday) for this department
      for (let i = 0; i < 7; i++) {
        const date = new Date(weekStart);
        date.setDate(date.getDate() + i);
        const dateStr = format(date, 'yyyy-MM-dd');
        const dayName = format(date, 'EEEE');
        
        // Get shifts for this day and department (using Brisbane timezone)
        const dayShifts = rosterData.shifts.filter(shift => {
          // Convert Unix timestamp to Brisbane time and extract date
          const shiftStartDate = formatInTimeZone(
            new Date(typeof shift.start === 'number' ? shift.start * 1000 : shift.start),
            BRISBANE_TZ,
            'yyyy-MM-dd'
          );
          
          return shiftStartDate === dateStr && shift.department_id === department.id;
        });
        
        // Get employees working this day in this department
        const workingEmployees = dayShifts.map(shift => {
          const employee = rosterData.employees.find(emp => emp.id === shift.user_id);
          if (!employee) return null;
          
          return {
            employee,
            shift,
            hours: calculateShiftHours(shift),
            startTime: shift.start ? formatInTimeZone(
              new Date(typeof shift.start === 'number' ? shift.start * 1000 : shift.start), 
              BRISBANE_TZ,
              'h:mm a'
            ) : 'N/A',
            endTime: shift.finish ? formatInTimeZone(
              new Date(typeof shift.finish === 'number' ? shift.finish * 1000 : shift.finish), 
              BRISBANE_TZ,
              'h:mm a'
            ) : 'N/A'
          };
        }).filter(Boolean); // Remove null entries
        
        // Apply employee filter if selected
        const finalEmployees = selectedEmployee === "all"
          ? workingEmployees
          : workingEmployees.filter(item => item.employee.id.toString() === selectedEmployee);
        
        calendarDays.push({
          date: dateStr,
          day_name: dayName,
          display_date: format(date, 'MMM d'),
          working_employees: finalEmployees,
          total_staff: finalEmployees.length,
          is_weekend: i === 5 || i === 6 // Saturday = 5, Sunday = 6
        });
      }
      
      // Calculate department totals
      const totalStaffThisWeek = new Set(
        calendarDays.flatMap(day => day.working_employees.map(emp => emp.employee.id))
      ).size;
      
      const totalShifts = calendarDays.reduce((sum, day) => sum + day.working_employees.length, 0);
      
      return {
        department,
        calendar_days: calendarDays,
        total_staff_this_week: totalStaffThisWeek,
        total_shifts: totalShifts
      };
    });
  };

  const departmentRosters = organizeByDepartment();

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

          {/* Mobile Department Accordion Display */}
          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4, 5, 6].map(i => (
                <Card key={i}>
                  <CardContent className="p-4">
                    <Skeleton className="h-16 w-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Accordion type="multiple" className="space-y-4">
              {departmentRosters.map(deptRoster => (
                <AccordionItem key={deptRoster.department.id} value={`dept-${deptRoster.department.id}`}>
                  <Card>
                    <AccordionTrigger className="px-4 py-3 hover:no-underline">
                      <div className="flex items-center justify-between w-full mr-4">
                        <div className="flex items-center space-x-3">
                          <div 
                            className="w-4 h-4 rounded-full"
                            style={{ backgroundColor: deptRoster.department.colour }}
                          />
                          <CardTitle className="text-lg">{deptRoster.department.name}</CardTitle>
                        </div>
                        <div className="text-right">
                          <Badge 
                            className="text-xs text-white border-0" 
                            style={{ backgroundColor: deptRoster.department.colour }}
                          >
                            {deptRoster.total_staff_this_week} staff • {deptRoster.total_shifts} shifts
                          </Badge>
                        </div>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="px-4 pb-4 space-y-3">
                        {deptRoster.calendar_days.map(day => (
                          <Card key={day.date} className={`${day.is_weekend ? 'bg-blue-50' : 'bg-gray-50'}`}>
                            <CardHeader className="pb-2">
                              <div className="flex items-center justify-between">
                                <div className="text-sm font-medium">{day.day_name}</div>
                                <div className="text-xs text-gray-600">{day.display_date}</div>
                              </div>
                            </CardHeader>
                            <CardContent className="p-3 pt-0">
                              {day.working_employees.length === 0 ? (
                                <div className="text-center text-gray-400 py-2 text-sm">No staff scheduled</div>
                              ) : (
                                <div className="space-y-2">
                                  {day.working_employees.map((employee, idx) => (
                                    <div 
                                      key={`${employee.employee.id}-${idx}`}
                                      className="p-2 rounded bg-white border-l-4"
                                      style={{ borderLeftColor: deptRoster.department.colour }}
                                    >
                                      <div className="flex items-center justify-between mb-1">
                                        <div className="font-medium text-sm">{employee.employee.name}</div>
                                        <Badge variant="outline" className="text-xs">
                                          {employee.hours.toFixed(1)}h
                                        </Badge>
                                      </div>
                                      <div className="text-xs text-gray-600">
                                        {employee.startTime} - {employee.endTime}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    </AccordionContent>
                  </Card>
                </AccordionItem>
              ))}
            </Accordion>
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
          <div className="space-y-6">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <Card key={i}>
                <CardContent className="p-6">
                  <Skeleton className="h-64 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Accordion type="multiple" className="space-y-6">
            {departmentRosters.map(deptRoster => (
              <AccordionItem key={deptRoster.department.id} value={`desktop-dept-${deptRoster.department.id}`}>
                <Card>
                  <AccordionTrigger className="px-6 py-4 hover:no-underline">
                    <div className="flex items-center justify-between w-full mr-4">
                      <div className="flex items-center space-x-4">
                        <div 
                          className="w-6 h-6 rounded-full"
                          style={{ backgroundColor: deptRoster.department.colour }}
                        />
                        <CardTitle className="text-xl">{deptRoster.department.name}</CardTitle>
                      </div>
                      <div className="text-right">
                        <Badge 
                          className="text-sm text-white border-0" 
                          style={{ backgroundColor: deptRoster.department.colour }}
                        >
                          {deptRoster.total_staff_this_week} staff • {deptRoster.total_shifts} shifts this week
                        </Badge>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="px-6 pb-6">
                      <div className="grid grid-cols-1 md:grid-cols-7 gap-4">
                        {deptRoster.calendar_days.map(day => (
                          <Card key={day.date} className={`${day.is_weekend ? 'bg-blue-50 border-blue-200' : 'bg-white'}`}>
                            <CardHeader className="pb-3">
                              <div className="text-center">
                                <CardTitle className="text-lg font-semibold">
                                  {day.day_name}
                                </CardTitle>
                                <div className="text-sm text-gray-600 mt-1">{day.display_date}</div>
                                <Badge variant={day.total_staff > 0 ? "default" : "secondary"} className="text-xs mt-2">
                                  {day.total_staff} staff
                                </Badge>
                              </div>
                            </CardHeader>
                            <CardContent className="p-4 pt-0">
                              {day.working_employees.length === 0 ? (
                                <div className="text-center text-gray-400 py-8 text-sm">No staff scheduled</div>
                              ) : (
                                <div className="space-y-3">
                                  {day.working_employees.map((employee, idx) => (
                                    <div 
                                      key={`${employee.employee.id}-${idx}`}
                                      className="p-3 rounded-lg border-l-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                                      style={{ borderLeftColor: deptRoster.department.colour }}
                                    >
                                      <div className="font-medium text-sm mb-1">{employee.employee.name}</div>
                                      <div className="text-xs text-gray-600 mb-1">
                                        {employee.startTime} - {employee.endTime}
                                      </div>
                                      <div className="flex items-center justify-between">
                                        <Badge variant="outline" className="text-xs">
                                          {employee.hours.toFixed(1)}h
                                        </Badge>
                                      </div>
                                      {employee.shift.notes && (
                                        <div className="text-xs text-gray-500 mt-2 italic">{employee.shift.notes}</div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    </div>
                  </AccordionContent>
                </Card>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </div>
    </div>
  );
}