import { fromZonedTime, toZonedTime, format } from 'date-fns-tz';
import { parseISO, startOfDay, endOfDay } from 'date-fns';

const BRISBANE_TZ = 'Australia/Brisbane';

export interface AestUtcRange {
  aestStart: string;    // AEST time string (for logging)
  aestEnd: string;      // AEST time string (for logging) 
  utcStart: Date;       // UTC Date object for DB queries
  utcEnd: Date;         // UTC Date object for DB queries
  utcStartISO: string;  // UTC ISO string for BigCommerce API
  utcEndISO: string;    // UTC ISO string for BigCommerce API
}

/**
 * Convert AEST time range to UTC boundaries for database queries and API calls
 * This is the core function to fix timezone conversion issues
 * 
 * @param aestStartTime - AEST time string (e.g. "14:47" or "14:47:00")
 * @param aestEndTime - AEST time string (e.g. "23:00" or "23:00:00")  
 * @param dateStr - Date string in YYYY-MM-DD format (defaults to today)
 * @returns AestUtcRange with both AEST display values and UTC query values
 */
export function getAestUtcRange(
  aestStartTime: string, 
  aestEndTime: string, 
  dateStr?: string
): AestUtcRange {
  // Default to today if no date provided
  const targetDate = dateStr || format(new Date(), 'yyyy-MM-dd');
  
  // Ensure time strings have seconds
  const normalizeTime = (time: string) => {
    const parts = time.split(':');
    if (parts.length === 2) return `${time}:00`;
    if (parts.length === 3) return time;
    throw new Error(`Invalid time format: ${time}. Expected HH:mm or HH:mm:ss`);
  };
  
  const startTime = normalizeTime(aestStartTime);
  const endTime = normalizeTime(aestEndTime);
  
  // Build AEST datetime strings
  const aestStartStr = `${targetDate}T${startTime}`;
  const aestEndStr = `${targetDate}T${endTime}`;
  
  // Convert AEST boundaries to UTC using fromZonedTime
  const utcStart = fromZonedTime(aestStartStr, BRISBANE_TZ);
  const utcEnd = fromZonedTime(aestEndStr, BRISBANE_TZ);
  
  return {
    aestStart: aestStartStr,
    aestEnd: aestEndStr,
    utcStart,
    utcEnd,
    utcStartISO: utcStart.toISOString(),
    utcEndISO: utcEnd.toISOString()
  };
}

/**
 * Convert a UTC date to AEST for display/logging
 */
export function utcToAest(utcDate: Date | string): Date {
  const date = typeof utcDate === 'string' ? parseISO(utcDate) : utcDate;
  return toZonedTime(date, BRISBANE_TZ);
}

/**
 * Convert an AEST date to UTC for storage/API calls
 */
export function aestToUtc(aestDateStr: string): Date {
  return fromZonedTime(aestDateStr, BRISBANE_TZ);
}

/**
 * Format a UTC date as AEST string for display
 */
export function formatUtcAsAest(utcDate: Date | string, formatStr: string = 'yyyy-MM-dd HH:mm:ss'): string {
  const date = typeof utcDate === 'string' ? parseISO(utcDate) : utcDate;
  return format(toZonedTime(date, BRISBANE_TZ), formatStr, { timeZone: BRISBANE_TZ });
}

/**
 * Get full day range in AEST converted to UTC boundaries
 * Useful for querying all orders from a specific AEST date
 */
export function getAestDayUtcRange(aestDateStr: string): AestUtcRange {
  // Start of day: 00:00:00 AEST
  const dayStart = `${aestDateStr}T00:00:00`;
  // End of day: 23:59:59 AEST
  const dayEnd = `${aestDateStr}T23:59:59`;
  
  const utcStart = fromZonedTime(dayStart, BRISBANE_TZ);
  const utcEnd = fromZonedTime(dayEnd, BRISBANE_TZ);
  
  return {
    aestStart: dayStart,
    aestEnd: dayEnd,
    utcStart,
    utcEnd,
    utcStartISO: utcStart.toISOString(),
    utcEndISO: utcEnd.toISOString()
  };
}

/**
 * Debug helper: Log timezone conversion details
 */
export function debugTimezoneConversion(description: string, timeRange: AestUtcRange): void {
  console.log(`🌐 [${description}] Timezone Conversion:`);
  console.log(`   AEST Window: ${timeRange.aestStart} → ${timeRange.aestEnd}`);
  console.log(`   UTC Window:  ${timeRange.utcStartISO} → ${timeRange.utcEndISO}`);
  console.log(`   UTC Offset:  ${timeRange.utcStart.getTimezoneOffset() / -60}h`);
}