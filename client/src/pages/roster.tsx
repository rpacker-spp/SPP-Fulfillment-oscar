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
import { formatInTimeZone } from "date-fns-tz";
import { ChevronLeft, ChevronRight, Calendar, Users, Filter, ChevronDown } from "lucide-react";
import type { RosterData, TandaEmployee, TandaDepartment, TandaShift, EmployeeWeeklyRoster } from "@shared/schema";
import { useAuth } from "@/hooks/useAuth";

export default function Roster() {
  const isMobile = useIsMobile();
  const { isAuthenticated } = useAuth();
  const BRISBANE_TZ = 'Australia/Brisbane';
  
  // Initialize with current date (Brisbane timezone handled server-side)
  const [currentWeek, setCurrentWeek] = useState(new Date());
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>([]);
  const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'weekly' | 'daily'>('weekly');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showDepartmentDropdown, setShowDepartmentDropdown] = useState(false);
  const [showEmployeeDropdown, setShowEmployeeDropdown] = useState(false);
  const [shiftStartFilter, setShiftStartFilter] = useState<string>('00:00');

  // Get the start of the current week (Monday) in Brisbane timezone
  const weekStart = startOfWeek(currentWeek, { weekStartsOn: 1 });
  const weekStartDate = format(weekStart, 'yyyy-MM-dd');

  // Fetch roster data
  const { data: rosterData, isLoading } = useQuery<RosterData>({
    queryKey: ['/api/roster/week', weekStartDate, selectedDepartments, selectedEmployees, shiftStartFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        date: weekStartDate,
      });
      


      const response = await fetch(`/api/roster/week?${params}`);
      if (!response.ok) {
        throw new Error('Failed to fetch roster data');
      }
      return response.json();
    },
    enabled: !!isAuthenticated
  });

  // Set default departments when data loads
  useEffect(() => {
    if (rosterData?.departments && selectedDepartments.length === 0) {
      const defaultDepartmentNames = [
        'online team', 
        'mobility admin', 
        'pharmacists', 
        'mobility customer service', 
        'pharmacy fos'
      ];
      
      const defaultDeptIds = rosterData.departments
        .filter(dept => defaultDepartmentNames.some(name => 
          dept.name.toLowerCase().includes(name.toLowerCase())
        ))
        .map(dept => dept.id.toString());
      
      console.log('Setting default departments:', defaultDeptIds);
      if (defaultDeptIds.length > 0) {
        setSelectedDepartments(defaultDeptIds);
      }
    }
  }, [rosterData, selectedDepartments.length]);

  // Calculate hours for a shift in Brisbane timezone
  const calculateShiftHours = (shift: TandaShift): number => {
    // Handle Unix timestamps from Tanda API and convert to Brisbane time
    const start = new Date(typeof shift.start === 'number' ? shift.start * 1000 : shift.start);
    const finish = new Date(typeof shift.finish === 'number' ? shift.finish * 1000 : shift.finish);
    
    // Get Brisbane timezone times
    const brisbaneStart = formatInTimeZone(start, BRISBANE_TZ, 'yyyy-MM-dd HH:mm:ss');
    const brisbaneFinish = formatInTimeZone(finish, BRISBANE_TZ, 'yyyy-MM-dd HH:mm:ss');
    
    const brisbaneStartDate = new Date(brisbaneStart);
    const brisbaneFinishDate = new Date(brisbaneFinish);
    
    const hours = (brisbaneFinishDate.getTime() - brisbaneStartDate.getTime()) / (1000 * 60 * 60);
    
    // Subtract break time if present
    if (shift.break_start && shift.break_finish) {
      const breakStart = new Date(typeof shift.break_start === 'number' ? shift.break_start * 1000 : shift.break_start);
      const breakEnd = new Date(typeof shift.break_finish === 'number' ? shift.break_finish * 1000 : shift.break_finish);
      const breakHours = (breakEnd.getTime() - breakStart.getTime()) / (1000 * 60 * 60);
      return Math.max(0, hours - breakHours);
    }
    
    return Math.max(0, hours);
  };

  // Organize data by department and calendar days
  const organizeByDepartment = () => {
    if (!rosterData) return [];

    const weekStart = new Date(rosterData.week_start);
    
    // Filter departments based on selected departments
    const departmentsToShow = selectedDepartments.length === 0
      ? rosterData.departments 
      : rosterData.departments.filter(dept => selectedDepartments.includes(dept.id.toString()));
    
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
        const employeeFilteredEmployees = selectedEmployees.length === 0
          ? workingEmployees
          : workingEmployees.filter(item => selectedEmployees.includes(item.employee.id.toString()));
        
        // Apply time filter - show shifts that start at or after the selected time
        const finalEmployees = shiftStartFilter === '00:00' ? employeeFilteredEmployees : employeeFilteredEmployees.filter(item => {
          const shiftStartTime = formatInTimeZone(item.shift.start * 1000, BRISBANE_TZ, 'HH:mm');
          return shiftStartTime >= shiftStartFilter;
        });
        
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

  const navigateDay = (direction: 'prev' | 'next') => {
    setSelectedDate(prev => {
      const newDate = new Date(prev);
      newDate.setDate(prev.getDate() + (direction === 'prev' ? -1 : 1));
      return newDate;
    });
  };

  // Generate hourly time slots from 5am to 8pm
  const generateTimeSlots = () => {
    const slots = [];
    for (let hour = 5; hour <= 20; hour++) {
      slots.push({
        hour,
        time: format(new Date().setHours(hour, 0, 0, 0), 'h:mm a'),
        position: Math.max(0, ((hour - 5) / 15) * 100) // Match calculateShiftLayout exactly
      });
    }
    return slots;
  };

  // Calculate shift position and height for daily view
  const calculateShiftLayout = (shift: TandaShift) => {
    // Convert Unix timestamp to UTC Date, then properly convert to Brisbane timezone
    const utcStartTime = new Date(typeof shift.start === 'number' ? shift.start * 1000 : shift.start);
    const utcEndTime = new Date(typeof shift.finish === 'number' ? shift.finish * 1000 : shift.finish);
    
    // Use date-fns-tz to get Brisbane time components consistently
    const brisbaneStartStr = formatInTimeZone(utcStartTime, BRISBANE_TZ, 'HH:mm');
    const brisbaneEndStr = formatInTimeZone(utcEndTime, BRISBANE_TZ, 'HH:mm');
    
    const [startHour, startMin] = brisbaneStartStr.split(':').map(Number);
    const [endHour, endMin] = brisbaneEndStr.split(':').map(Number);
    
    const startDecimal = startHour + startMin / 60;
    const endDecimal = endHour + endMin / 60;
    
    // Calculate position (5am = 0%, 8pm = 100%)
    const topPercent = Math.max(0, ((startDecimal - 5) / 15) * 100);
    const bottomPercent = Math.min(100, ((endDecimal - 5) / 15) * 100);
    const heightPercent = Math.max(0, bottomPercent - topPercent);
    
    // Debug alignment for specific users and compare with time slots
    if (shift.user_id === 1079 || shift.user_id === 1080) {
      const timeSlotFor2pm = generateTimeSlots().find(slot => slot.hour === 14);
      console.log(`DEBUG ${shift.user_id}:`, {
        time: brisbaneStartStr,
        decimal: startDecimal.toFixed(2),
        shiftPosition: `${topPercent.toFixed(1)}%`,
        timeSlot2pm: timeSlotFor2pm ? `${timeSlotFor2pm.position.toFixed(1)}%` : 'N/A',
        shouldMatch: startDecimal === 14 ? 'YES' : 'NO'
      });
    }
    
    return {
      top: `${topPercent}%`,
      height: `${heightPercent}%`,
      startTime: formatInTimeZone(utcStartTime, BRISBANE_TZ, 'h:mm a'),
      endTime: formatInTimeZone(utcEndTime, BRISBANE_TZ, 'h:mm a'),
      duration: calculateShiftHours(shift),
      startDecimal,
      endDecimal
    };
  };

  // Get shifts for selected date in daily view
  const getDailyShifts = () => {
    if (!rosterData) return [];
    
    const selectedDateStr = format(selectedDate, 'yyyy-MM-dd');
    
    return rosterData.shifts.filter(shift => {
      // Convert to Brisbane timezone before comparing dates
      const shiftStartDate = formatInTimeZone(
        new Date(typeof shift.start === 'number' ? shift.start * 1000 : shift.start),
        BRISBANE_TZ,
        'yyyy-MM-dd'
      );
      
      // Apply filters
      const departmentMatch = selectedDepartments.length === 0 || selectedDepartments.includes(shift.department_id.toString());
      const employeeMatch = selectedEmployees.length === 0 || selectedEmployees.includes(shift.user_id.toString());
      
      // Apply time filter - check if shift starts at or after the selected time
      const shiftStartTime = formatInTimeZone(shift.start * 1000, BRISBANE_TZ, 'HH:mm');
      const timeMatch = shiftStartFilter === '00:00' || shiftStartTime >= shiftStartFilter;
      
      return shiftStartDate === selectedDateStr && departmentMatch && employeeMatch && timeMatch;
    }).map(shift => {
      const employee = rosterData.employees.find(emp => emp.id === shift.user_id);
      const department = rosterData.departments.find(dept => dept.id === shift.department_id);
      
      return {
        ...shift,
        employee,
        department,
        layout: calculateShiftLayout(shift)
      };
    });
  };

  // Detect overlapping shifts and calculate horizontal positions (Google Calendar style)
  const calculateHorizontalPositions = (shifts: any[]) => {
    if (shifts.length === 0) return [];

    // Sort shifts by start time, then by duration (longer shifts first)
    const sortedShifts = [...shifts].sort((a, b) => {
      if (a.layout.startDecimal !== b.layout.startDecimal) {
        return a.layout.startDecimal - b.layout.startDecimal;
      }
      return (b.layout.endDecimal - b.layout.startDecimal) - (a.layout.endDecimal - a.layout.startDecimal);
    });
    
    // Track columns for overlapping shifts
    const columns: any[][] = [];
    const result = [];

    for (const shift of sortedShifts) {
      // Find the first column where this shift can fit
      let columnIndex = 0;
      let placed = false;

      for (let i = 0; i < columns.length; i++) {
        const column = columns[i];
        // Check if this shift overlaps with any shift in this column
        const hasOverlap = column.some(existingShift => 
          !(shift.layout.endDecimal <= existingShift.layout.startDecimal || 
            shift.layout.startDecimal >= existingShift.layout.endDecimal)
        );
        
        if (!hasOverlap) {
          column.push(shift);
          columnIndex = i;
          placed = true;
          break;
        }
      }

      // If no suitable column found, create a new one
      if (!placed) {
        columns.push([shift]);
        columnIndex = columns.length - 1;
      }

      // Calculate how many columns this shift spans (find max columns needed for overlapping time)
      const overlappingShifts = sortedShifts.filter(otherShift => 
        !(shift.layout.endDecimal <= otherShift.layout.startDecimal || 
          shift.layout.startDecimal >= otherShift.layout.endDecimal)
      );
      const maxColumns = Math.max(columns.length, overlappingShifts.length);

      result.push({
        ...shift,
        horizontalPosition: {
          left: `${(columnIndex / maxColumns) * 100}%`,
          width: `${(1 / maxColumns) * 96}%`, // 96% to leave gaps between shifts
          columnIndex,
          maxColumns
        }
      });
    }

    // Update all shifts with final column count
    return result.map(shift => ({
      ...shift,
      horizontalPosition: {
        ...shift.horizontalPosition,
        left: `${(shift.horizontalPosition.columnIndex / columns.length) * 100}%`,
        width: `${(1 / columns.length) * 96}%`
      }
    }));
  };

  // Get daily shifts organized by department with horizontal positioning
  const getDailyShiftsByDepartment = () => {
    if (!rosterData) return [];
    
    const dailyShifts = getDailyShifts();
    
    // Filter departments based on selected departments or show only those with shifts
    const relevantDepartments = selectedDepartments.length > 0 
      ? rosterData.departments.filter(dept => selectedDepartments.includes(dept.id.toString()))
      : rosterData.departments;
    
    return relevantDepartments.map(department => {
      const deptShifts = dailyShifts.filter(shift => shift.department_id === department.id);
      const positionedShifts = calculateHorizontalPositions(deptShifts);
      
      return {
        department,
        shifts: positionedShifts,
        totalShifts: deptShifts.length
      };
    });
  };

  if (isMobile) {
    return (
      <div className="min-h-screen bg-gray-50">
        <MobileHeader title="Roster" showBackButton />
        
        <div className="p-4 space-y-4">
          {/* View Mode Toggle */}
          <Card>
            <CardContent className="p-4">
              <div className="flex gap-2 mb-4">
                <Button
                  variant={viewMode === 'weekly' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setViewMode('weekly')}
                  className="flex-1"
                >
                  Weekly
                </Button>
                <Button
                  variant={viewMode === 'daily' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setViewMode('daily')}
                  className="flex-1"
                >
                  Daily
                </Button>
              </div>

              {/* Navigation */}
              {viewMode === 'weekly' ? (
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
              ) : (
                <div className="flex items-center justify-between mb-4">
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => navigateDay('prev')}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  
                  <div className="text-center">
                    <div className="font-semibold">{format(selectedDate, 'EEEE')}</div>
                    <div className="text-sm text-gray-600">
                      {format(selectedDate, 'MMM d, yyyy')}
                    </div>
                  </div>
                  
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => navigateDay('next')}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              )}

              {/* Filters */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium text-gray-700 mb-1 block">
                    <Filter className="w-4 h-4 inline mr-1" />
                    Departments
                  </label>
                  <div className="relative">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-between"
                      onClick={() => setShowDepartmentDropdown(!showDepartmentDropdown)}
                    >
                      <span className="text-sm">
                        {selectedDepartments.length === 0 
                          ? 'Select Departments' 
                          : `${selectedDepartments.length} selected`}
                      </span>
                      <ChevronRight className={`w-4 h-4 transition-transform ${showDepartmentDropdown ? 'rotate-90' : ''}`} />
                    </Button>
                    
                    {showDepartmentDropdown && (
                      <div className="absolute top-full left-0 w-full mt-1 bg-white border rounded-lg shadow-lg z-50 max-h-48 overflow-y-auto">
                        <div className="p-2 space-y-1">
                          {rosterData?.departments.map(dept => (
                            <label key={dept.id} className="flex items-center space-x-2 cursor-pointer p-2 rounded hover:bg-gray-50">
                              <input
                                type="checkbox"
                                checked={selectedDepartments.includes(dept.id.toString())}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedDepartments(prev => [...prev, dept.id.toString()]);
                                  } else {
                                    setSelectedDepartments(prev => prev.filter(id => id !== dept.id.toString()));
                                  }
                                }}
                                className="rounded"
                              />
                              <span className="text-sm">{dept.name}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium text-gray-700 mb-1 block">
                    <Users className="w-4 h-4 inline mr-1" />
                    Staff
                  </label>
                  <div className="relative">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-between"
                      onClick={() => setShowEmployeeDropdown(!showEmployeeDropdown)}
                    >
                      <span className="text-sm">
                        {selectedEmployees.length === 0 
                          ? 'All Staff' 
                          : `${selectedEmployees.length} selected`}
                      </span>
                      <ChevronRight className={`w-4 h-4 transition-transform ${showEmployeeDropdown ? 'rotate-90' : ''}`} />
                    </Button>
                    
                    {showEmployeeDropdown && (
                      <div className="absolute top-full left-0 w-full mt-1 bg-white border rounded-lg shadow-lg z-50 max-h-48 overflow-y-auto">
                        <div className="p-2 space-y-1">
                          {rosterData?.employees.map(emp => (
                            <label key={emp.id} className="flex items-center space-x-2 cursor-pointer p-2 rounded hover:bg-gray-50">
                              <input
                                type="checkbox"
                                checked={selectedEmployees.includes(emp.id.toString())}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedEmployees(prev => [...prev, emp.id.toString()]);
                                  } else {
                                    setSelectedEmployees(prev => prev.filter(id => id !== emp.id.toString()));
                                  }
                                }}
                                className="rounded"
                              />
                              <span className="text-sm" title={emp.name}>{emp.name}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              
              {/* Time Filter */}
              <div className="mt-3">
                <label className="text-sm font-medium text-gray-700 mb-1 block">
                  <Calendar className="w-4 h-4 inline mr-1" />
                  Shift Starts at
                </label>
                <Select value={shiftStartFilter} onValueChange={setShiftStartFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Any time" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="00:00">Any time</SelectItem>
                    <SelectItem value="06:00">6:00 AM</SelectItem>
                    <SelectItem value="07:00">7:00 AM</SelectItem>
                    <SelectItem value="08:00">8:00 AM</SelectItem>
                    <SelectItem value="09:00">9:00 AM</SelectItem>
                    <SelectItem value="10:00">10:00 AM</SelectItem>
                    <SelectItem value="11:00">11:00 AM</SelectItem>
                    <SelectItem value="12:00">12:00 PM</SelectItem>
                    <SelectItem value="13:00">1:00 PM</SelectItem>
                    <SelectItem value="14:00">2:00 PM</SelectItem>
                    <SelectItem value="15:00">3:00 PM</SelectItem>
                    <SelectItem value="16:00">4:00 PM</SelectItem>
                    <SelectItem value="17:00">5:00 PM</SelectItem>
                    <SelectItem value="18:00">6:00 PM</SelectItem>
                    <SelectItem value="19:00">7:00 PM</SelectItem>
                    <SelectItem value="20:00">8:00 PM</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Mobile Display */}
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
          ) : viewMode === 'weekly' ? (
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
                                        <div className="font-medium text-sm" title={employee.employee.name}>{employee.employee.name}</div>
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
          ) : (
            // Mobile Daily View
            <div className="space-y-4">
              <Card>
                <CardContent className="p-4">
                  <div className="grid grid-cols-12 gap-2 h-[400px]">
                    {/* Time Column - Mobile */}
                    <div className="col-span-2">
                      <div className="relative h-full">
                        {generateTimeSlots().map((slot) => (
                          <div 
                            key={slot.hour}
                            className="absolute text-[10px] text-gray-500 font-medium -translate-y-1 bg-white px-1 rounded border"
                            style={{ top: `${slot.position}%` }}
                          >
                            {slot.hour}:00
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Shifts Grid - Mobile */}
                    <div className="col-span-10">
                      <div className="relative h-full bg-gray-50 rounded border">
                        {/* Hour Grid Lines */}
                        {generateTimeSlots().map((slot) => (
                          <div 
                            key={`line-${slot.hour}`}
                            className="absolute w-full border-t border-gray-200"
                            style={{ top: `${slot.position}%` }}
                          />
                        ))}

                        {/* Mobile Daily View - Department Sections */}
                        <div className="relative h-full">
                          {/* Department headers and shifts */}
                          {getDailyShiftsByDepartment().map((deptData, deptIndex) => (
                            <div key={deptData.department.id} className="relative h-full">
                              {/* Department separator line */}
                              {deptIndex > 0 && (
                                <div 
                                  className="absolute w-0.5 h-full bg-gray-400"
                                  style={{ left: `${(deptIndex / getDailyShiftsByDepartment().length) * 100}%` }}
                                />
                              )}
                              
                              {/* Department name badge */}
                              <div 
                                className="absolute top-2 text-xs px-2 py-1 rounded text-white font-medium z-20"
                                style={{ 
                                  left: `${(deptIndex / getDailyShiftsByDepartment().length) * 100 + 2}%`,
                                  backgroundColor: deptData.department.colour 
                                }}
                              >
                                {deptData.department.name}
                              </div>

                              {/* Shifts for this department */}
                              {deptData.shifts.map((shift, shiftIndex) => {
                                const deptWidth = 100 / getDailyShiftsByDepartment().length;
                                const deptLeft = (deptIndex / getDailyShiftsByDepartment().length) * 100;
                                
                                return (
                                  <div
                                    key={`${shift.user_id}-${shiftIndex}`}
                                    className="absolute rounded text-xs border-2 shadow-md p-1 overflow-hidden"
                                    style={{ 
                                      left: `${deptLeft + (parseFloat(shift.horizontalPosition?.left || '0%') / 100) * deptWidth + 1}%`,
                                      width: `${(parseFloat(shift.horizontalPosition?.width || '96%') / 100) * deptWidth - 1}%`,
                                      top: shift.layout.top,
                                      height: shift.layout.height,
                                      borderColor: deptData.department.colour,
                                      backgroundColor: `${deptData.department.colour}15`,
                                      minHeight: '18px'
                                    }}
                                  >
                                    <div className="font-medium truncate" title={shift.employee?.name}>{shift.employee?.name}</div>
                                    <div className="text-xs text-gray-600 truncate">
                                      {shift.layout.startTime}
                                    </div>
                                    <div className="text-xs text-gray-500">
                                      {shift.layout.duration.toFixed(1)}h
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ))}
                        </div>

                          {/* No Shifts Message */}
                          {getDailyShifts().length === 0 && (
                            <div className="absolute inset-0 flex items-center justify-center">
                              <div className="text-center text-gray-400">
                                <Calendar className="w-8 h-8 mx-auto mb-1 opacity-50" />
                                <div className="text-sm font-medium">No shifts</div>
                                <div className="text-xs">scheduled today</div>
                              </div>
                            </div>
                          )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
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
              <h1 className="text-xl font-semibold text-gray-900">
                {viewMode === 'weekly' ? 'Weekly Roster' : 'Daily Roster'}
              </h1>
            </div>
            
            <div className="flex items-center space-x-4">
              {/* View Mode Toggle */}
              <div className="flex gap-2">
                <Button
                  variant={viewMode === 'weekly' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setViewMode('weekly')}
                >
                  Weekly
                </Button>
                <Button
                  variant={viewMode === 'daily' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setViewMode('daily')}
                >
                  Daily
                </Button>
              </div>

              {/* Navigation */}
              {viewMode === 'weekly' ? (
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
              ) : (
                <div className="flex items-center space-x-2">
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => navigateDay('prev')}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  
                  <div className="text-center min-w-[180px]">
                    <div className="font-semibold">
                      {format(selectedDate, 'EEEE, MMM d, yyyy')}
                    </div>
                  </div>
                  
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => navigateDay('next')}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              )}

              {/* Filters */}
              <div className="flex items-center space-x-2">
                <div className="relative">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-52 justify-between"
                    onClick={() => setShowDepartmentDropdown(!showDepartmentDropdown)}
                  >
                    <span className="text-sm">
                      {selectedDepartments.length === 0 
                        ? 'Select Departments' 
                        : `${selectedDepartments.length} departments selected`}
                    </span>
                    <ChevronRight className={`w-4 h-4 transition-transform ${showDepartmentDropdown ? 'rotate-90' : ''}`} />
                  </Button>
                  
                  {showDepartmentDropdown && (
                    <div className="absolute top-full left-0 w-52 mt-1 bg-white border rounded-lg shadow-lg z-50 max-h-48 overflow-y-auto">
                      <div className="p-2 space-y-1">
                        {rosterData?.departments.map(dept => (
                          <label key={dept.id} className="flex items-center space-x-2 cursor-pointer p-2 rounded hover:bg-gray-50">
                            <input
                              type="checkbox"
                              checked={selectedDepartments.includes(dept.id.toString())}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedDepartments(prev => [...prev, dept.id.toString()]);
                                } else {
                                  setSelectedDepartments(prev => prev.filter(id => id !== dept.id.toString()));
                                }
                              }}
                              className="rounded"
                            />
                            <span className="text-sm">{dept.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="relative">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-44 justify-between"
                    onClick={() => setShowEmployeeDropdown(!showEmployeeDropdown)}
                  >
                    <span className="text-sm">
                      {selectedEmployees.length === 0 
                        ? 'All Staff' 
                        : `${selectedEmployees.length} staff selected`}
                    </span>
                    <ChevronRight className={`w-4 h-4 transition-transform ${showEmployeeDropdown ? 'rotate-90' : ''}`} />
                  </Button>
                  
                  {showEmployeeDropdown && (
                    <div className="absolute top-full left-0 w-44 mt-1 bg-white border rounded-lg shadow-lg z-50 max-h-48 overflow-y-auto">
                      <div className="p-2 space-y-1">
                        {rosterData?.employees.map(emp => (
                          <label key={emp.id} className="flex items-center space-x-2 cursor-pointer p-2 rounded hover:bg-gray-50">
                            <input
                              type="checkbox"
                              checked={selectedEmployees.includes(emp.id.toString())}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedEmployees(prev => [...prev, emp.id.toString()]);
                                } else {
                                  setSelectedEmployees(prev => prev.filter(id => id !== emp.id.toString()));
                                }
                              }}
                              className="rounded"
                            />
                            <span className="text-sm" title={emp.name}>{emp.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              
              {/* Time Filter */}
              <div className="mt-2">
                <Select value={shiftStartFilter} onValueChange={setShiftStartFilter}>
                  <SelectTrigger className="w-36">
                    <SelectValue placeholder="Shift Starts at" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="00:00">Any time</SelectItem>
                    <SelectItem value="06:00">6:00 AM</SelectItem>
                    <SelectItem value="07:00">7:00 AM</SelectItem>
                    <SelectItem value="08:00">8:00 AM</SelectItem>
                    <SelectItem value="09:00">9:00 AM</SelectItem>
                    <SelectItem value="10:00">10:00 AM</SelectItem>
                    <SelectItem value="11:00">11:00 AM</SelectItem>
                    <SelectItem value="12:00">12:00 PM</SelectItem>
                    <SelectItem value="13:00">1:00 PM</SelectItem>
                    <SelectItem value="14:00">2:00 PM</SelectItem>
                    <SelectItem value="15:00">3:00 PM</SelectItem>
                    <SelectItem value="16:00">4:00 PM</SelectItem>
                    <SelectItem value="17:00">5:00 PM</SelectItem>
                    <SelectItem value="18:00">6:00 PM</SelectItem>
                    <SelectItem value="19:00">7:00 PM</SelectItem>
                    <SelectItem value="20:00">8:00 PM</SelectItem>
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
        ) : viewMode === 'weekly' ? (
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
                                      <div className="font-medium text-sm mb-1" title={employee.employee.name}>{employee.employee.name}</div>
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
        ) : (
          // Daily View Layout
          <div className="grid grid-cols-12 gap-6 h-[800px]">
            {/* Time Column */}
            <div className="col-span-1">
              <div className="relative h-[700px]" style={{ paddingTop: '2rem' }}> {/* Explicit 2rem to match shifts */}
                {generateTimeSlots().map((slot) => (
                  <div 
                    key={slot.hour}
                    className="absolute text-xs text-gray-500 font-medium -translate-y-2 bg-white px-1 rounded border z-20"
                    style={{ top: `${slot.position}%` }}
                  >
                    {slot.time}
                  </div>
                ))}
              </div>
            </div>

            {/* Shifts Grid */}
            <div className="col-span-11">
              <div className="relative h-[700px] bg-gray-50 rounded-lg border overflow-hidden">
                {/* Hour Grid Lines - remove offset since both containers now have pt-8 */}
                {generateTimeSlots().map((slot) => (
                  <div 
                    key={`line-${slot.hour}`}
                    className="absolute w-full border-t border-gray-200"
                    style={{ top: `${slot.position}%` }}
                  />
                ))}

                {/* Department Columns - Flexible layout based on selection */}
                <div className="flex h-full">
                  {console.log('DEBUG: Departments being shown:', getDailyShiftsByDepartment().length, getDailyShiftsByDepartment().map(d => d.department.name))}
                  {getDailyShiftsByDepartment().map((deptData) => (
                    <div key={deptData.department.id} className="relative border-r border-gray-300 last:border-r-0 flex-1">
                      {/* Department Header - Fixed height to ensure consistent spacing */}
                      <div 
                        className="absolute top-0 left-0 right-0 text-white text-xs font-medium text-center z-10 rounded-t"
                        style={{ 
                          backgroundColor: deptData.department.colour,
                          height: '2rem', // Match paddingTop of shifts container
                          padding: '0.25rem'
                        }}
                      >
                        <div className="text-xs leading-tight">{deptData.department.name}</div>
                        <div className="text-[10px] opacity-90 leading-tight">({deptData.totalShifts})</div>
                      </div>

                      {/* Shifts Container - match time column padding exactly */}
                      <div className="relative h-full px-1" style={{ paddingTop: '2rem' }}>
                        {deptData.shifts.map((shift, shiftIndex) => (
                          <div
                            key={`${shift.user_id}-${shiftIndex}`}
                            className="absolute rounded-md shadow-md border-2 bg-white hover:shadow-lg transition-shadow cursor-pointer p-1 overflow-hidden"
                            style={{ 
                              top: shift.layout.top,
                              height: shift.layout.height,
                              left: shift.horizontalPosition?.left || '1px',
                              width: shift.horizontalPosition?.width || 'calc(100% - 2px)',
                              borderColor: deptData.department.colour,
                              backgroundColor: `${deptData.department.colour}15`, // Light tint
                              minHeight: '24px'
                            }}
                          >
                            <div className="text-xs font-medium truncate" title={shift.employee?.name}>
                              {shift.employee?.name}
                            </div>
                            <div className="text-[10px] text-gray-600 truncate">
                              {shift.layout.startTime}
                            </div>
                            <div className="text-[10px] text-gray-600 truncate">
                              {shift.layout.endTime}
                            </div>
                            <div className="text-[10px] text-gray-500">
                              {shift.layout.duration.toFixed(1)}h
                            </div>
                            {shift.notes && (
                              <div className="text-[9px] text-gray-400 italic truncate mt-1">
                                {shift.notes}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {/* No Shifts Message */}
                {getDailyShiftsByDepartment().length === 0 && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="text-center text-gray-400">
                      <Calendar className="w-12 h-12 mx-auto mb-2 opacity-50" />
                      <div className="text-lg font-medium">No shifts scheduled</div>
                      <div className="text-sm">for {format(selectedDate, 'EEEE, MMM d, yyyy')}</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}