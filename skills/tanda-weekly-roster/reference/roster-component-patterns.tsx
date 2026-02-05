/**
 * Tanda Weekly Roster - React Component Patterns
 * Key code patterns extracted from the full roster component
 * 
 * Dependencies required:
 * - @tanstack/react-query
 * - date-fns, date-fns-tz
 * - lucide-react
 * - shadcn/ui components: Card, Button, Badge, Skeleton, Select, Accordion
 */

import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, startOfWeek, addWeeks, subWeeks } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";

// Types (import from shared/schema.ts)
import type { RosterData, TandaEmployee, TandaDepartment, TandaShift } from "@shared/schema";

// ============================================
// CORE STATE MANAGEMENT
// ============================================

export function useRosterState() {
  const BRISBANE_TZ = 'Australia/Brisbane';
  
  const [currentWeek, setCurrentWeek] = useState(new Date());
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>([]);
  const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'weekly' | 'daily'>('weekly');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [shiftStartFilter, setShiftStartFilter] = useState<string>('00:00');

  // Get the start of the current week (Monday)
  const weekStart = startOfWeek(currentWeek, { weekStartsOn: 1 });
  const weekStartDate = format(weekStart, 'yyyy-MM-dd');

  return {
    BRISBANE_TZ,
    currentWeek, setCurrentWeek,
    selectedDepartments, setSelectedDepartments,
    selectedEmployees, setSelectedEmployees,
    viewMode, setViewMode,
    selectedDate, setSelectedDate,
    shiftStartFilter, setShiftStartFilter,
    weekStart, weekStartDate
  };
}

// ============================================
// DATA FETCHING
// ============================================

export function useRosterData(weekStartDate: string, isAuthenticated: boolean) {
  return useQuery<RosterData>({
    queryKey: ['/api/roster/week', weekStartDate],
    queryFn: async () => {
      const params = new URLSearchParams({ date: weekStartDate });
      const response = await fetch(`/api/roster/week?${params}`);
      if (!response.ok) {
        throw new Error('Failed to fetch roster data');
      }
      return response.json();
    },
    enabled: !!isAuthenticated,
    refetchInterval: 60000 // Refresh every minute
  });
}

// ============================================
// SHIFT HOURS CALCULATION
// ============================================

export function calculateShiftHours(shift: TandaShift, BRISBANE_TZ: string): number {
  // Handle Unix timestamps from Tanda API
  const start = new Date(typeof shift.start === 'number' ? shift.start * 1000 : shift.start);
  const finish = new Date(typeof shift.finish === 'number' ? shift.finish * 1000 : shift.finish);
  
  // Get Brisbane timezone times
  const brisbaneStart = formatInTimeZone(start, BRISBANE_TZ, 'yyyy-MM-dd HH:mm:ss');
  const brisbaneFinish = formatInTimeZone(finish, BRISBANE_TZ, 'yyyy-MM-dd HH:mm:ss');
  
  const brisbaneStartDate = new Date(brisbaneStart);
  const brisbaneFinishDate = new Date(brisbaneFinish);
  
  let hours = (brisbaneFinishDate.getTime() - brisbaneStartDate.getTime()) / (1000 * 60 * 60);
  
  // Subtract break time if present
  if (shift.break_start && shift.break_finish) {
    const breakStart = new Date(typeof shift.break_start === 'number' ? shift.break_start * 1000 : shift.break_start);
    const breakEnd = new Date(typeof shift.break_finish === 'number' ? shift.break_finish * 1000 : shift.break_finish);
    const breakHours = (breakEnd.getTime() - breakStart.getTime()) / (1000 * 60 * 60);
    hours -= breakHours;
  }
  
  return Math.max(0, hours);
}

// ============================================
// WEEKLY VIEW DATA ORGANIZATION
// ============================================

export function organizeByDepartment(
  rosterData: RosterData | undefined,
  selectedDepartments: string[],
  selectedEmployees: string[],
  shiftStartFilter: string,
  BRISBANE_TZ: string
) {
  if (!rosterData) return [];

  const weekStart = new Date(rosterData.week_start);
  
  // Filter departments based on selection
  const departmentsToShow = selectedDepartments.length === 0
    ? rosterData.departments 
    : rosterData.departments.filter(dept => selectedDepartments.includes(dept.id.toString()));
  
  return departmentsToShow.map(department => {
    const calendarDays = [];
    
    // Create 7 days (Monday to Sunday)
    for (let i = 0; i < 7; i++) {
      const date = new Date(weekStart);
      date.setDate(date.getDate() + i);
      const dateStr = format(date, 'yyyy-MM-dd');
      const dayName = format(date, 'EEEE');
      
      // Get shifts for this day and department
      const dayShifts = rosterData.shifts.filter(shift => {
        const shiftStartDate = formatInTimeZone(
          new Date(typeof shift.start === 'number' ? shift.start * 1000 : shift.start),
          BRISBANE_TZ,
          'yyyy-MM-dd'
        );
        return shiftStartDate === dateStr && shift.department_id === department.id;
      });
      
      // Get employees working this day
      const workingEmployees = dayShifts.map(shift => {
        const employee = rosterData.employees.find(emp => emp.id === shift.user_id);
        if (!employee) return null;
        
        return {
          employee,
          shift,
          hours: calculateShiftHours(shift, BRISBANE_TZ),
          startTime: formatInTimeZone(
            new Date(typeof shift.start === 'number' ? shift.start * 1000 : shift.start), 
            BRISBANE_TZ, 'h:mm a'
          ),
          endTime: formatInTimeZone(
            new Date(typeof shift.finish === 'number' ? shift.finish * 1000 : shift.finish), 
            BRISBANE_TZ, 'h:mm a'
          )
        };
      }).filter(Boolean);
      
      // Apply employee filter
      const employeeFilteredEmployees = selectedEmployees.length === 0
        ? workingEmployees
        : workingEmployees.filter(item => selectedEmployees.includes(item.employee.id.toString()));
      
      // Apply time filter
      const finalEmployees = shiftStartFilter === '00:00' 
        ? employeeFilteredEmployees 
        : employeeFilteredEmployees.filter(item => {
            const shiftStartTime = formatInTimeZone(item.shift.start * 1000, BRISBANE_TZ, 'HH:mm');
            return shiftStartTime >= shiftStartFilter;
          });
      
      calendarDays.push({
        date: dateStr,
        day_name: dayName,
        display_date: format(date, 'MMM d'),
        working_employees: finalEmployees,
        total_staff: finalEmployees.length,
        is_weekend: i === 5 || i === 6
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
}

// ============================================
// DAILY VIEW LAYOUT CALCULATIONS
// ============================================

export function generateTimeSlots() {
  const slots = [];
  for (let hour = 5; hour <= 20; hour++) {
    slots.push({
      hour,
      time: format(new Date().setHours(hour, 0, 0, 0), 'h:mm a'),
      position: Math.max(0, ((hour - 5) / 15) * 100) // 5am=0%, 8pm=100%
    });
  }
  return slots;
}

export function calculateShiftLayout(shift: TandaShift, BRISBANE_TZ: string) {
  const utcStartTime = new Date(typeof shift.start === 'number' ? shift.start * 1000 : shift.start);
  const utcEndTime = new Date(typeof shift.finish === 'number' ? shift.finish * 1000 : shift.finish);
  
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
  
  return {
    top: `${topPercent}%`,
    height: `${heightPercent}%`,
    startTime: formatInTimeZone(utcStartTime, BRISBANE_TZ, 'h:mm a'),
    endTime: formatInTimeZone(utcEndTime, BRISBANE_TZ, 'h:mm a'),
    duration: calculateShiftHours(shift, BRISBANE_TZ),
    startDecimal,
    endDecimal
  };
}

// ============================================
// OVERLAPPING SHIFTS (Google Calendar Style)
// ============================================

export function calculateHorizontalPositions(shifts: any[]) {
  if (shifts.length === 0) return [];

  // Sort shifts by start time, then by duration (longer first)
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

    result.push({
      ...shift,
      horizontalPosition: {
        left: `${(columnIndex / columns.length) * 100}%`,
        width: `${(1 / columns.length) * 96}%`, // 96% to leave gaps
        columnIndex,
        maxColumns: columns.length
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
}

// ============================================
// NAVIGATION HELPERS
// ============================================

export function navigateWeek(
  setCurrentWeek: React.Dispatch<React.SetStateAction<Date>>,
  direction: 'prev' | 'next'
) {
  setCurrentWeek(prev => 
    direction === 'prev' ? subWeeks(prev, 1) : addWeeks(prev, 1)
  );
}

export function navigateDay(
  setSelectedDate: React.Dispatch<React.SetStateAction<Date>>,
  direction: 'prev' | 'next'
) {
  setSelectedDate(prev => {
    const newDate = new Date(prev);
    newDate.setDate(prev.getDate() + (direction === 'prev' ? -1 : 1));
    return newDate;
  });
}

// ============================================
// DEFAULT DEPARTMENT SELECTION
// ============================================

export function useDefaultDepartments(
  rosterData: RosterData | undefined,
  selectedDepartments: string[],
  setSelectedDepartments: React.Dispatch<React.SetStateAction<string[]>>,
  defaultDepartmentNames: string[]
) {
  useEffect(() => {
    if (rosterData?.departments && selectedDepartments.length === 0) {
      const defaultDeptIds = rosterData.departments
        .filter(dept => defaultDepartmentNames.some(name => 
          dept.name.toLowerCase().includes(name.toLowerCase())
        ))
        .map(dept => dept.id.toString());
      
      if (defaultDeptIds.length > 0) {
        setSelectedDepartments(defaultDeptIds);
      }
    }
  }, [rosterData, selectedDepartments.length, setSelectedDepartments, defaultDepartmentNames]);
}
