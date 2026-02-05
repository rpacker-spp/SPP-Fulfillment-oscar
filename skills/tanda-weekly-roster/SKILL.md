---
name: tanda-weekly-roster
description: Build a standalone Weekly Roster application with Tanda API integration. Use when creating a new Tanda roster app, staff scheduling viewer, or weekly shift management system. Includes complete TypeScript types, Express API routes, and React frontend with weekly/daily views.
---

# Tanda Weekly Roster - Standalone Application

Build a comprehensive weekly roster viewing application integrated with the Tanda workforce management API. This skill provides everything needed to create a standalone roster app from scratch.

## Quick Start Prompt

Use this comprehensive prompt to create a new Tanda roster application:

```
Create a standalone Weekly Roster application that integrates with the Tanda API for staff scheduling. The app should include:

**Core Features:**
1. Weekly view showing all staff shifts organized by department (Mon-Sun calendar)
2. Daily view with Google Calendar-style timeline (5am-8pm with overlapping shift support)
3. Department and employee filtering with multi-select dropdowns
4. Week navigation (previous/next week buttons)
5. Shift time filtering (show shifts starting after X time)
6. Mobile-responsive design with separate mobile and desktop layouts

**Technical Requirements:**
1. Express.js backend with Tanda API integration
2. React frontend with TypeScript
3. Use TanStack Query for data fetching
4. Brisbane timezone support (Australia/Brisbane, +10:00)
5. Authentication middleware protection on all routes
6. Fallback demo data when API is unavailable

**Tanda API Integration:**
- Base URL: https://my.tanda.co/api/v2
- Authentication: Bearer token via TANDA_API_TOKEN secret
- Endpoints needed:
  - GET /users - Fetch all employees
  - GET /users/me - Test connection/get current user
  - GET /schedules?from=YYYY-MM-DD&to=YYYY-MM-DD&include_names=true - Get shifts for date range

**UI Components Needed:**
- Card-based department sections with color coding
- Accordion for expanding/collapsing departments
- Badge components for staff counts and shift hours
- Skeleton loading states
- Mobile-friendly navigation header

**Data Types to Implement:**
- TandaEmployee: id, name, email, employee_id, department, photo_url, status
- TandaShift: id, user_id, roster_id, start (Unix timestamp), finish, break_start, break_finish, status, notes, department_id
- TandaDepartment: id, name, colour
- RosterData: week_start, week_end, employees[], departments[], shifts[]

See reference files in ~/.agents/skills/tanda-weekly-roster/reference/ for complete implementation patterns.
```

## Architecture Overview

### Stack
- **Frontend**: React 18 + TypeScript + TanStack Query + Tailwind CSS + shadcn/ui
- **Backend**: Express.js + TypeScript
- **External API**: Tanda Workforce Management API v2

### File Structure
```
project/
├── client/
│   └── src/
│       └── pages/
│           └── roster.tsx          # Main roster page component
├── server/
│   └── routes.ts                   # API routes including /api/roster/*
└── shared/
    └── schema.ts                   # TypeScript types and interfaces
```

## Required Environment Variables

```bash
TANDA_API_TOKEN=your_tanda_bearer_token_here
```

Store this in Replit Secrets for security.

## API Endpoints

### GET /api/roster/test
Test Tanda API connection.

### GET /api/roster/employees  
Fetch all employees from Tanda.

### GET /api/roster/departments
Fetch departments (extracted from schedule data).

### GET /api/roster/week
Main endpoint - fetches weekly roster data.

Query Parameters:
- `date` (optional): ISO date string for week start (defaults to current week)
- `user_id` (optional): Filter by specific user

Note: Department filtering is handled client-side in the React component, not in the API.

Response:
```typescript
{
  week_start: string;     // "2024-01-15"
  week_end: string;       // "2024-01-21"
  employees: TandaEmployee[];
  departments: TandaDepartment[];
  shifts: TandaShift[];
}
```

## Key Implementation Patterns

### 1. Timezone Handling (Brisbane)
```typescript
const BRISBANE_TZ = 'Australia/Brisbane';
const BRISBANE_OFFSET = 10 * 60; // 10 hours in minutes

// Convert to Brisbane time
const now = new Date();
const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
const brisbaneTime = new Date(utc + (BRISBANE_OFFSET * 60000));
```

### 2. Week Start Calculation (Monday)
```typescript
const dayOfWeek = brisbaneStartDate.getDay();
const daysToSubtract = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
weekStart.setDate(brisbaneStartDate.getDate() - daysToSubtract);
```

### 3. Tanda Unix Timestamp Conversion
Tanda returns Unix timestamps (seconds). Convert to milliseconds:
```typescript
const shiftStart = new Date(shift.start * 1000);
```

### 4. Overlapping Shift Detection (Daily View)
```typescript
// Google Calendar style - detect overlaps and assign columns
const hasOverlap = column.some(existingShift => 
  !(shift.layout.endDecimal <= existingShift.layout.startDecimal || 
    shift.layout.startDecimal >= existingShift.layout.endDecimal)
);
```

### 5. Shift Position Calculation (Daily View)
```typescript
// 5am = 0%, 8pm (20:00) = 100%
const topPercent = Math.max(0, ((startDecimal - 5) / 15) * 100);
const bottomPercent = Math.min(100, ((endDecimal - 5) / 15) * 100);
const heightPercent = Math.max(0, bottomPercent - topPercent);
```

## Reference Files

See the `reference/` directory for complete implementation code:
- `reference/types.ts` - Full TypeScript interfaces
- `reference/api-routes.ts` - Complete Express API routes (add to existing Express app)
- `reference/roster-component-patterns.tsx` - Key React component patterns and helper functions

## Dependencies

### Frontend
```json
{
  "@tanstack/react-query": "^5.x",
  "date-fns": "^3.x",
  "date-fns-tz": "^3.x",
  "lucide-react": "^0.x",
  "@radix-ui/react-accordion": "^1.x",
  "@radix-ui/react-select": "^2.x"
}
```

### Backend
```json
{
  "express": "^4.x"
}
```

## Mobile Design Considerations

1. Use `useIsMobile()` hook to detect mobile viewport
2. Collapse multi-column weekly view into single-column cards
3. Replace dropdown selects with expandable filter buttons
4. Add mobile-specific header with back navigation
5. Use accordion for department expansion on mobile

## Error Handling

Always provide fallback demo data when Tanda API fails:
```typescript
catch (error) {
  console.error('Error fetching roster:', error);
  
  // Return demo data
  const demoEmployees = [
    { id: 1, name: 'Demo User', email: 'demo@example.com', status: 'active' }
  ];
  
  res.json({
    week_start: new Date().toISOString().split('T')[0],
    week_end: new Date().toISOString().split('T')[0],
    employees: demoEmployees,
    departments: [{ id: 1, name: 'Demo Dept', colour: '#3b82f6' }],
    shifts: []
  });
}
```

## Default Department Filtering

Pre-select commonly used departments on initial load:
```typescript
useEffect(() => {
  if (rosterData?.departments && selectedDepartments.length === 0) {
    const defaultDepartmentNames = [
      'online team', 
      'mobility admin', 
      'pharmacists'
    ];
    
    const defaultDeptIds = rosterData.departments
      .filter(dept => defaultDepartmentNames.some(name => 
        dept.name.toLowerCase().includes(name.toLowerCase())
      ))
      .map(dept => dept.id.toString());
    
    if (defaultDeptIds.length > 0) {
      setSelectedDepartments(defaultDeptIds);
    }
  }
}, [rosterData, selectedDepartments.length]);
```

## Shift Hour Calculation

Include break time deduction:
```typescript
const calculateShiftHours = (shift: TandaShift): number => {
  const start = new Date(shift.start * 1000);
  const finish = new Date(shift.finish * 1000);
  
  let hours = (finish.getTime() - start.getTime()) / (1000 * 60 * 60);
  
  // Subtract break time if present
  if (shift.break_start && shift.break_finish) {
    const breakStart = new Date(shift.break_start * 1000);
    const breakEnd = new Date(shift.break_finish * 1000);
    const breakHours = (breakEnd.getTime() - breakStart.getTime()) / (1000 * 60 * 60);
    hours -= breakHours;
  }
  
  return Math.max(0, hours);
};
```
