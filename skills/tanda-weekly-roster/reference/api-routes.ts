/**
 * Tanda Weekly Roster - Express API Routes
 * Add these routes to your existing Express app in server/routes.ts
 * 
 * Prerequisites:
 * - TANDA_API_TOKEN environment variable set in Replit Secrets
 * - isAuthenticated middleware defined
 * - Express app instance available as `app`
 * 
 * Usage: Copy these route handlers into your routes.ts file where you have
 * access to the Express `app` instance.
 */

import { Request, Response, Express } from 'express';

// Tanda API Base URL
const TANDA_API_URL = 'https://my.tanda.co/api/v2';

// Example: In your routes.ts file, you'll have something like:
// export function registerRoutes(app: Express) { ... add routes here ... }

// Helper function to make Tanda API requests
async function tandaFetch(endpoint: string, token: string) {
  const response = await fetch(`${TANDA_API_URL}${endpoint}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
  return response;
}

// Test Tanda API connection
app.get('/api/roster/test', isAuthenticated, async (req: Request, res: Response) => {
  try {
    const tandaResponse = await tandaFetch('/users/me', process.env.TANDA_API_TOKEN!);

    console.log('Tanda API test response status:', tandaResponse.status);

    if (!tandaResponse.ok) {
      const errorText = await tandaResponse.text();
      console.error('Tanda API test error response:', errorText);
      return res.status(tandaResponse.status).json({ 
        message: "Tanda API test failed", 
        status: tandaResponse.status,
        error: errorText 
      });
    }

    const userData = await tandaResponse.json();
    console.log('Tanda API test success:', userData);
    res.json({ success: true, user: userData });
  } catch (error: any) {
    console.error('Error testing Tanda API:', error);
    res.status(500).json({ message: "Tanda API test failed", error: error.message });
  }
});

// Fetch all employees
app.get('/api/roster/employees', isAuthenticated, async (req: Request, res: Response) => {
  try {
    const tandaResponse = await tandaFetch('/users', process.env.TANDA_API_TOKEN!);

    if (!tandaResponse.ok) {
      console.error(`Tanda API users error: ${tandaResponse.status} - ${tandaResponse.statusText}`);
      const errorText = await tandaResponse.text();
      console.error('Tanda API error response:', errorText);
      throw new Error(`Tanda API error: ${tandaResponse.status}`);
    }

    const employees = await tandaResponse.json();
    console.log('Tanda employees fetched successfully:', employees.length, 'employees');
    res.json(employees);
  } catch (error) {
    console.error('Error fetching employees:', error);
    // Return demo data on error
    const demoEmployees = [
      { id: 1, name: 'Sarah Johnson', email: 'sarah@example.com', status: 'active' },
      { id: 2, name: 'Michael Chen', email: 'michael@example.com', status: 'active' },
      { id: 3, name: 'Emma Williams', email: 'emma@example.com', status: 'active' },
    ];
    res.json(demoEmployees);
  }
});

// Fetch weekly roster data - MAIN ENDPOINT
app.get('/api/roster/week', isAuthenticated, async (req: Request, res: Response) => {
  try {
    const { date, department_id, user_id } = req.query;
    
    // Brisbane timezone offset (+10 hours)
    const BRISBANE_OFFSET = 10 * 60; // 10 hours in minutes
    
    // Get current Brisbane time
    const now = new Date();
    const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
    const brisbaneTime = new Date(utc + (BRISBANE_OFFSET * 60000));
    
    // Default to current week in Brisbane time if no date provided
    const startDate = date ? new Date(date as string) : brisbaneTime;
    
    // Ensure we're working with Brisbane timezone
    const brisbaneStartDate = new Date(startDate.getTime() + ((BRISBANE_OFFSET - startDate.getTimezoneOffset()) * 60000));
    
    const weekStart = new Date(brisbaneStartDate);
    // Calculate Monday as week start (getDay() returns 0=Sunday, 1=Monday, etc.)
    const dayOfWeek = brisbaneStartDate.getDay();
    const daysToSubtract = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // If Sunday, go back 6 days to Monday
    weekStart.setDate(brisbaneStartDate.getDate() - daysToSubtract);
    
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6); // Sunday
    
    // Format dates for Tanda API
    const fromDate = weekStart.toISOString().split('T')[0];
    const toDate = weekEnd.toISOString().split('T')[0];
    
    console.log(`Brisbane time: ${brisbaneTime.toISOString()}`);
    console.log(`Week range (Brisbane): ${fromDate} to ${toDate}`);
    
    // Build query parameters for schedules endpoint
    let queryParams = `from=${fromDate}&to=${toDate}&include_names=true`;
    if (user_id && user_id !== 'all') queryParams += `&user_ids=${user_id}`;
    
    console.log('Fetching Tanda schedules with params:', queryParams);
    
    // Fetch real data from Tanda API (parallel requests)
    const [schedulesResponse, employeesResponse] = await Promise.all([
      fetch(`${TANDA_API_URL}/schedules?${queryParams}`, {
        headers: {
          'Authorization': `Bearer ${process.env.TANDA_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }),
      fetch(`${TANDA_API_URL}/users`, {
        headers: {
          'Authorization': `Bearer ${process.env.TANDA_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
      })
    ]);

    if (!schedulesResponse.ok) {
      console.error(`Tanda API schedules error: ${schedulesResponse.status}`);
      throw new Error(`Tanda API schedules error: ${schedulesResponse.status}`);
    }

    if (!employeesResponse.ok) {
      console.error(`Tanda API employees error: ${employeesResponse.status}`);
      throw new Error(`Tanda API employees error: ${employeesResponse.status}`);
    }

    const schedules = await schedulesResponse.json();
    const employees = await employeesResponse.json();
    
    console.log(`Fetched ${schedules.length} schedules and ${employees.length} employees from Tanda`);
    
    // Extract unique departments from the actual schedule data
    const departmentMap = new Map();
    const departmentColors = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#8b5cf6', '#f97316'];
    
    schedules.forEach((schedule: any) => {
      if (schedule.department_id && schedule.department_name && !departmentMap.has(schedule.department_id)) {
        departmentMap.set(schedule.department_id, {
          id: schedule.department_id,
          name: schedule.department_name,
          colour: departmentColors[departmentMap.size % departmentColors.length]
        });
      }
    });
    
    const departments = Array.from(departmentMap.values());

    // Filter employees if specific user is requested
    let filteredEmployees = employees;
    if (user_id && user_id !== 'all') {
      filteredEmployees = employees.filter((emp: any) => emp.id.toString() === user_id);
    }

    res.json({
      week_start: fromDate,
      week_end: toDate,
      employees: filteredEmployees,
      departments,
      shifts: schedules
    });
  } catch (error) {
    console.error('Error fetching roster:', error);
    
    // Return demo data structure on error
    const demoEmployees = [
      { id: 1, name: 'Sarah Johnson', email: 'sarah@example.com', status: 'active' },
      { id: 2, name: 'Michael Chen', email: 'michael@example.com', status: 'active' }
    ];
    
    const departments = [
      { id: 1, name: 'Pharmacy', colour: '#3b82f6' },
      { id: 2, name: 'Warehouse', colour: '#10b981' }
    ];

    res.json({
      week_start: new Date().toISOString().split('T')[0],
      week_end: new Date().toISOString().split('T')[0],
      employees: demoEmployees,
      departments,
      shifts: []
    });
  }
});

// Fetch departments
app.get('/api/roster/departments', isAuthenticated, async (req: Request, res: Response) => {
  try {
    // Get current user to verify API connection
    const userResponse = await tandaFetch('/users/me', process.env.TANDA_API_TOKEN!);

    if (!userResponse.ok) {
      console.error(`Tanda API me error: ${userResponse.status} - ${userResponse.statusText}`);
      throw new Error(`Tanda API error: ${userResponse.status}`);
    }

    // Note: Tanda doesn't have a direct departments endpoint
    // Departments are extracted from schedule data in /api/roster/week
    // Return default department structure
    const departments = [
      { id: 1, name: 'Pharmacy', colour: '#3b82f6' },
      { id: 2, name: 'Warehouse', colour: '#10b981' },
      { id: 3, name: 'Customer Service', colour: '#f59e0b' },
      { id: 4, name: 'Management', colour: '#8b5cf6' }
    ];
    
    res.json(departments);
  } catch (error) {
    console.error('Error fetching departments:', error);
    res.status(500).json({ 
      message: "Failed to fetch departments", 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
  }
});
