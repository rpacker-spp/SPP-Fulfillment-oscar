// Australian date utilities for dd-mm-yyyy format
import { format, parse } from 'date-fns';

// Convert Date to Australian dd-mm-yyyy format
export const formatAustralianDate = (date: Date): string => {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
};

// Parse Australian dd-mm-yyyy format to Date
export const parseAustralianDate = (dateStr: string): Date | null => {
  if (!dateStr || dateStr.trim() === '') return null;
  
  // Handle dd-mm-yyyy format
  const dashPattern = /^(\d{1,2})-(\d{1,2})-(\d{4})$/;
  const dashMatch = dateStr.match(dashPattern);
  
  if (dashMatch) {
    const day = parseInt(dashMatch[1], 10);
    const month = parseInt(dashMatch[2], 10) - 1; // JavaScript months are 0-indexed
    const year = parseInt(dashMatch[3], 10);
    
    const date = new Date(year, month, day);
    
    // Validate the date
    if (date.getFullYear() === year && 
        date.getMonth() === month && 
        date.getDate() === day) {
      return date;
    }
  }
  
  // Handle dd/mm/yyyy format (alternative)
  const slashPattern = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
  const slashMatch = dateStr.match(slashPattern);
  
  if (slashMatch) {
    const day = parseInt(slashMatch[1], 10);
    const month = parseInt(slashMatch[2], 10) - 1; // JavaScript months are 0-indexed
    const year = parseInt(slashMatch[3], 10);
    
    const date = new Date(year, month, day);
    
    // Validate the date
    if (date.getFullYear() === year && 
        date.getMonth() === month && 
        date.getDate() === day) {
      return date;
    }
  }
  
  console.warn(`Invalid Australian date format: ${dateStr}. Expected dd-mm-yyyy or dd/mm/yyyy`);
  return null;
};

// Convert Australian date to ISO string for API calls
export const australianDateToISO = (australianDate: string): string | null => {
  const date = parseAustralianDate(australianDate);
  return date ? date.toISOString() : null;
};

// Convert Australian date to HTML date input format (yyyy-mm-dd)
export const australianToHtmlDate = (australianDate: string): string => {
  const date = parseAustralianDate(australianDate);
  if (!date) return '';
  
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Convert HTML date input format (yyyy-mm-dd) to Australian format
export const htmlToAustralianDate = (htmlDate: string): string => {
  if (!htmlDate) return '';
  
  try {
    const [year, month, day] = htmlDate.split('-');
    return `${day}-${month}-${year}`;
  } catch (error) {
    console.warn(`Invalid HTML date format: ${htmlDate}`);
    return '';
  }
};

// Convert ISO date to Australian format
export const isoToAustralianDate = (isoDate: string): string => {
  try {
    const date = new Date(isoDate);
    return formatAustralianDate(date);
  } catch (error) {
    console.warn(`Invalid ISO date: ${isoDate}`);
    return '';
  }
};

// Get today's date in Australian format
export const getTodayAustralian = (): string => {
  return formatAustralianDate(new Date());
};