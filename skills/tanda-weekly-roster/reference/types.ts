/**
 * Tanda Weekly Roster - TypeScript Type Definitions
 * Add these to your shared/schema.ts file
 */

export interface TandaEmployee {
  id: number;
  name: string;
  email: string;
  employee_id?: string;
  department?: string;
  photo_url?: string;
  status: string;
}

export interface TandaShift {
  id: number;
  user_id: number;
  roster_id: number;
  start: number;        // Unix timestamp (seconds) - multiply by 1000 for JS Date
  finish: number;       // Unix timestamp (seconds)
  break_start?: number;
  break_finish?: number;
  status: string;
  notes?: string;
  department_id: number;
  department_name?: string; // Included when using include_names=true
  cost?: number;
}

export interface TandaDepartment {
  id: number;
  name: string;
  colour: string;
}

export interface TandaRoster {
  id: number;
  name: string;
  shifts: TandaShift[];
}

export interface RosterData {
  week_start: string;   // ISO date string "2024-01-15"
  week_end: string;     // ISO date string "2024-01-21"
  employees: TandaEmployee[];
  departments: TandaDepartment[];
  shifts: TandaShift[];
}

export interface RosterDay {
  date: string;
  day_name: string;
  shifts: TandaShift[];
}

export interface EmployeeWeeklyRoster {
  employee: TandaEmployee;
  days: RosterDay[];
  total_hours: number;
}

// Frontend component state types
export interface WorkingEmployee {
  employee: TandaEmployee;
  shift: TandaShift;
  hours: number;
  startTime: string;
  endTime: string;
}

export interface CalendarDay {
  date: string;
  day_name: string;
  display_date: string;
  working_employees: WorkingEmployee[];
  total_staff: number;
  is_weekend: boolean;
}

export interface DepartmentRoster {
  department: TandaDepartment;
  calendar_days: CalendarDay[];
  total_staff_this_week: number;
  total_shifts: number;
}

export interface ShiftLayout {
  top: string;
  height: string;
  startTime: string;
  endTime: string;
  duration: number;
  startDecimal: number;
  endDecimal: number;
}

export interface HorizontalPosition {
  left: string;
  width: string;
  columnIndex: number;
  maxColumns: number;
}

export interface PositionedShift extends TandaShift {
  employee?: TandaEmployee;
  department?: TandaDepartment;
  layout: ShiftLayout;
  horizontalPosition?: HorizontalPosition;
}
