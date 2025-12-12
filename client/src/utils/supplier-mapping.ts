// Supplier mapping based on bin picking number shortcodes
// Maps the shortcode between "- " and "(" in bin picking numbers to supplier names

export interface SupplierMapping {
  supplier: string;
  shortcode: string;
  binCode: string;
}

// Complete supplier mapping data
export const supplierMappings: SupplierMapping[] = [
  { supplier: "3P", shortcode: "3P", binCode: "3P" },
  { supplier: "66fit Plus", shortcode: "66FIT", binCode: "66FIT" },
  { supplier: "A&D AUSTRALASIA", shortcode: "ADA", binCode: "ADA" },
  { supplier: "ACCESS Health", shortcode: "HH", binCode: "HH" },
  { supplier: "ACTAVIS", shortcode: "", binCode: "ACTAVIS" },
  { supplier: "Active Medical", shortcode: "HH", binCode: "HH" },
  { supplier: "AIDACARE", shortcode: "AIDA", binCode: "AIDA" },
  { supplier: "AirPhysio Pty Ltd", shortcode: "AP", binCode: "AP" },
  { supplier: "ALEVA", shortcode: "HH", binCode: "HH" },
  { supplier: "AliBabba", shortcode: "HH", binCode: "HH" },
  { supplier: "ALITA SALES", shortcode: "ALITA", binCode: "ALITA" },
  { supplier: "Alphacare", shortcode: "AC", binCode: "AC" },
  { supplier: "AMAZON", shortcode: "AMZ", binCode: "AMZ" },
  { supplier: "API", shortcode: "API", binCode: "API" },
  { supplier: "Arborvitae Health & Wellbing Pty Ltd", shortcode: "ARBO", binCode: "ARBO" },
  { supplier: "Arkon Health Australia", shortcode: "JM", binCode: "JM" },
  { supplier: "Astir Australia", shortcode: "HH", binCode: "HH" },
  { supplier: "ATHERTON PHARMACEUTICALS", shortcode: "ATH", binCode: "ATH" },
  { supplier: "ATOMO DIAGNOSTICS", shortcode: "JM", binCode: "JM" },
  { supplier: "AUSTRALIAN KUNZEA PTY LTD", shortcode: "ZEA", binCode: "ZEA" },
  { supplier: "BioCeuticals", shortcode: "BIOC", binCode: "BIOC" },
  { supplier: "BIOCEUTICALS", shortcode: "BIOCEUTICALS", binCode: "BIOCEUTICALS" },
  { supplier: "BLACKMORES", shortcode: "BMORE", binCode: "BMORE" },
  { supplier: "BLOCCS", shortcode: "HH", binCode: "HH" },
  { supplier: "BN Healthy", shortcode: "JM", binCode: "JM" },
  { supplier: "Body Armour", shortcode: "JM", binCode: "JM" },
  { supplier: "BOOBIE BRANDS PTY LTD", shortcode: "JM", binCode: "JM" },
  { supplier: "BSN Medical (JOBST)", shortcode: "BSN", binCode: "BSN" },
  { supplier: "Buckingham Healthcare Ltd", shortcode: "HH", binCode: "HH" },
  { supplier: "CANNOLOGY", shortcode: "JM", binCode: "JM" },
  { supplier: "CareQuip", shortcode: "CQ", binCode: "CQ" },
  { supplier: "Caruso's Natural Health", shortcode: "CARU", binCode: "CARU" },
  { supplier: "CH2", shortcode: "CH2", binCode: "CH2" },
  { supplier: "CHEMPAK", shortcode: "CPAK", binCode: "CPAK" },
  { supplier: "Collagen Straight Up", shortcode: "CSU", binCode: "CSU" },
  { supplier: "COMPLETE HEALTH PRODUCTS", shortcode: "CHP", binCode: "CHP" },
  { supplier: "CONNI", shortcode: "CONNI", binCode: "CONNI" },
  { supplier: "CONTACT LENS AUST LTD", shortcode: "CLA - JB", binCode: "CLA - JB" },
  { supplier: "CON", shortcode: "CON", binCode: "CON" },
  { supplier: "CPAP", shortcode: "CPAP", binCode: "CPAP" },
  { supplier: "DI", shortcode: "DI", binCode: "DI" },
  { supplier: "DIABETE-EZY", shortcode: "JB", binCode: "JB" },
  { supplier: "Diabetes Aust ( Queensland)", shortcode: "JB", binCode: "JB" },
  { supplier: "DIFRAX", shortcode: "JB", binCode: "JB" },
  { supplier: "DJO GLOBAL", shortcode: "DJO", binCode: "DJO" },
  { supplier: "ERSKINE DENTAL", shortcode: "JB", binCode: "JB" },
  { supplier: "Evidence Based Probiotics", shortcode: "JM", binCode: "JM" },
  { supplier: "EVOCARE", shortcode: "HH", binCode: "HH" },
  { supplier: "EZY-AS ABC", shortcode: "EZY", binCode: "EZY" },
  { supplier: "FC", shortcode: "FC", binCode: "FC" },
  { supplier: "FLAVOUR CREATIONS", shortcode: "HH", binCode: "HH" },
  { supplier: "FM", shortcode: "FM", binCode: "FM" },
  { supplier: "FOR-DE GROUP PTY LTD (SHOPRIDER)", shortcode: "4D", binCode: "4D" },
  { supplier: "Franjo's Kitchen", shortcode: "JM", binCode: "JM" },
  { supplier: "Freedom Health Care", shortcode: "FHC", binCode: "FHC" },
  { supplier: "Fridge-To-Go", shortcode: "JM", binCode: "JM" },
  { supplier: "Garnet Medical", shortcode: "GMED", binCode: "GMED" },
  { supplier: "GEN", shortcode: "GEN", binCode: "GEN" },
  { supplier: "GOURMET MEALS", shortcode: "GM", binCode: "GM" },
  { supplier: "GRIPPERZ", shortcode: "JM", binCode: "JM" },
  { supplier: "HAB SHIFA AUSTRALIA", shortcode: "HSHIFA", binCode: "HSHIFA" },
  { supplier: "Haddenham Australasia", shortcode: "HADH", binCode: "HADH" },
  { supplier: "Hartmann Australia", shortcode: "HART", binCode: "HART" },
  { supplier: "Heat Doward", shortcode: "DOW", binCode: "DOW" },
  { supplier: "Herbs of Gold", shortcode: "HOG", binCode: "HOG" },
  { supplier: "HMR HEALTHCARE", shortcode: "HMR", binCode: "HMR" },
  { supplier: "HospEquip", shortcode: "HOSP", binCode: "HOSP" },
  { supplier: "IAM Products Pty Ltd (Bakslap)", shortcode: "IAM", binCode: "IAM" },
  { supplier: "IBD MEDICAL", shortcode: "IBD", binCode: "IBD" },
  { supplier: "iCare", shortcode: "ICARE", binCode: "ICARE" },
  { supplier: "Independence Australia", shortcode: "I/A", binCode: "I/A" },
  { supplier: "Independent Living Specialists", shortcode: "ILC", binCode: "ILC" },
  { supplier: "Integria Healthcare", shortcode: "INTEGRIA", binCode: "INTEGRIA" },
  { supplier: "JA DAVEY CHGE-THRU", shortcode: "JADAVEY", binCode: "JADAVEY" },
  { supplier: "JADCO Time", shortcode: "HH", binCode: "HH" },
  { supplier: "JOHN MUNRO AGENCIES", shortcode: "JMUNRO", binCode: "JMUNRO" },
  { supplier: "K Care healthcare Solutions", shortcode: "KCARE", binCode: "KCARE" },
  { supplier: "KARMA NATURALS", shortcode: "KARMA", binCode: "KARMA" },
  { supplier: "KEY SUN LAB PTY LTD", shortcode: "KEYSUN", binCode: "KEYSUN" },
  { supplier: "LENAN CORPORATION", shortcode: "LENAN", binCode: "LENAN" },
  { supplier: "LIGHTNING BROKERS", shortcode: "LBROKER", binCode: "LBROKER" },
  { supplier: "Linds Rehabilitation Equipment", shortcode: "LINDS", binCode: "LINDS" },
  { supplier: "Lion Healthcare", shortcode: "LION", binCode: "LION" },
  { supplier: "LIVINGSTONE INTERNATIONAL", shortcode: "LSTONE", binCode: "LSTONE" },
  { supplier: "LOVE OIL COLLECTION", shortcode: "JM", binCode: "JM" },
  { supplier: "Macarthur Physiotherapy (iWALK)", shortcode: "HH", binCode: "HH" },
  { supplier: "MacMed", shortcode: "HH", binCode: "HH" },
  { supplier: "Martin & Pleasance", shortcode: "JM", binCode: "JM" },
  { supplier: "MCGLOINS", shortcode: "MCGLOINS", binCode: "MCGLOINS" },
  { supplier: "MCPHERSONS", shortcode: "MCPH", binCode: "MCPH" },
  { supplier: "MEDELA", shortcode: "MEDELA", binCode: "MEDELA" },
  { supplier: "Medi Australia Pty Ltd", shortcode: "MEDI", binCode: "MEDI" },
  { supplier: "MEDSUPPLY AUSTRALIA", shortcode: "MEDSUP", binCode: "MEDSUP" },
  { supplier: "Metagenics Australia", shortcode: "META", binCode: "META" },
  { supplier: "MHH", shortcode: "MHH", binCode: "MHH" },
  { supplier: "MNB IMPORTS", shortcode: "MNB", binCode: "MNB" },
  { supplier: "Mobility Designed", shortcode: "MD", binCode: "MD" },
  { supplier: "MooGoo Skin Care", shortcode: "MooGoo Skin Care", binCode: "MooGoo Skin Care" },
  { supplier: "Morfit", shortcode: "HH", binCode: "HH" },
  { supplier: "MORRIS MEDICAL PTY LTD", shortcode: "HH", binCode: "HH" },
  { supplier: "NATURAL INSTINCT", shortcode: "JM", binCode: "JM" },
  { supplier: "NATUROBEST", shortcode: "NATUROBEST", binCode: "NATUROBEST" },
  { supplier: "Neeki Designs Pty Ltd", shortcode: "JB", binCode: "JB" },
  { supplier: "NIPRO DIABETES AUST", shortcode: "NIPRO", binCode: "NIPRO" },
  { supplier: "Novis Healthcare", shortcode: "NOVIS", binCode: "NOVIS" },
  { supplier: "OBORNE HEALTH SUPPLIES", shortcode: "OBORNE", binCode: "OBORNE" },
  { supplier: "OPTICA", shortcode: "OPTICA", binCode: "OPTICA" },
  { supplier: "OPTIMED", shortcode: "OPTIMED", binCode: "OPTIMED" },
  { supplier: "OPTIPHARM", shortcode: "OPTIPHARM", binCode: "OPTIPHARM" },
  { supplier: "PC", shortcode: "PC", binCode: "PC" },
  { supplier: "PCP", shortcode: "HH", binCode: "HH" },
  { supplier: "Performance Health (Patterson Medical)", shortcode: "PH", binCode: "PH" },
  { supplier: "Pharmacare Laboratories", shortcode: "PCARE", binCode: "PCARE" },
  { supplier: "PHARMACO", shortcode: "PHARMACO", binCode: "PHARMACO" },
  { supplier: "PHH", shortcode: "PHH", binCode: "PHH" },
  { supplier: "PPC The Pharmaceutical Plant Company", shortcode: "PPC", binCode: "PPC" },
  { supplier: "PQUIP", shortcode: "PQ", binCode: "PQ" },
  { supplier: "Puremedic Pty Ltd", shortcode: "PUREMEDIC", binCode: "PUREMEDIC" },
  { supplier: "QUALITY FOOD SERVICES", shortcode: "QFS", binCode: "QFS" },
  { supplier: "Quintro Healthcare", shortcode: "QUINTRO", binCode: "QUINTRO" },
  { supplier: "REBOTEC", shortcode: "REBOTEC", binCode: "REBOTEC" },
  { supplier: "Rehab and Mobility Wholesalers", shortcode: "RM", binCode: "RM" },
  { supplier: "SC", shortcode: "SC", binCode: "SC" },
  { supplier: "SHELDON & HAMMOND", shortcode: "SHAM", binCode: "SHAM" },
  { supplier: "SIGMA", shortcode: "SIG", binCode: "SIG" },
  { supplier: "SNOTTY", shortcode: "SNOTTY", binCode: "SNOTTY" },
  { supplier: "SP", shortcode: "SP", binCode: "SP" },
  { supplier: "SPEC", shortcode: "SPEC", binCode: "SPEC" },
  { supplier: "SRC HEALTH", shortcode: "SRC", binCode: "SRC" },
  { supplier: "SSS AUSTRALIA", shortcode: "SSS", binCode: "SSS" },
  { supplier: "STRASSBURG MEDICAL", shortcode: "STRAS", binCode: "STRAS" },
  { supplier: "SUNRISE MEDICAL", shortcode: "SUNRISE", binCode: "SUNRISE" },
  { supplier: "Supacore Coretech", shortcode: "SUPACORE", binCode: "SUPACORE" },
  { supplier: "Sutherland Medical", shortcode: "SUTH", binCode: "SUTH" },
  { supplier: "SYMBION", shortcode: "SYM", binCode: "SYM" },
  { supplier: "TABTIMER", shortcode: "TT", binCode: "TT" },
  { supplier: "TeArai BioFarma", shortcode: "TeArai", binCode: "TeArai" },
  { supplier: "The Tomato Pill Co. Pty Ltd", shortcode: "TPILL", binCode: "TPILL" },
  { supplier: "Tickleflex", shortcode: "HH", binCode: "HH" },
  { supplier: "TYPE STRONG", shortcode: "TS", binCode: "TS" },
  { supplier: "VEGESORB AUSTRALIA", shortcode: "VEGESORB", binCode: "VEGESORB" },
  { supplier: "VS2", shortcode: "VS2", binCode: "VS2" },
  { supplier: "VW", shortcode: "VW", binCode: "VW" },
  { supplier: "WC", shortcode: "WC", binCode: "WC" },
  { supplier: "WHITELEY HEALTHCARE", shortcode: "WHITELY", binCode: "WHITELY" },
  { supplier: "WYMEDICAL", shortcode: "WYMED", binCode: "WYMED" },
  { supplier: "BA", shortcode: "BA", binCode: "BA" },
  { supplier: "COM", shortcode: "COM", binCode: "COM" },
  { supplier: "EE", shortcode: "EE", binCode: "EE" },
  { supplier: "MDL", shortcode: "MDL", binCode: "MDL" }
];

// Create a map for faster lookups
const shortcodeToSupplier = new Map<string, string>();
supplierMappings.forEach(mapping => {
  if (mapping.shortcode) {
    shortcodeToSupplier.set(mapping.shortcode, mapping.supplier);
  }
});

/**
 * Extract supplier from bin picking number
 * Bin picking numbers are in format: "PREFIX - SHORTCODE(details)"
 * We extract the SHORTCODE between "- " and "("
 */
export function getSupplierFromBinPickingNumber(binPickingNumber?: string): string {
  if (!binPickingNumber) return "";
  
  // First try to extract the shortcode between "- " and "("
  const match = binPickingNumber.match(/- ([^(]+)\(/);
  if (match && match[1]) {
    const shortcode = match[1].trim();
    const supplier = shortcodeToSupplier.get(shortcode);
    if (supplier) return supplier;
  }
  
  // If no parentheses, try to extract after "- "
  const dashMatch = binPickingNumber.match(/- ([^ ]+)/);
  if (dashMatch && dashMatch[1]) {
    const shortcode = dashMatch[1].trim();
    const supplier = shortcodeToSupplier.get(shortcode);
    if (supplier) return supplier;
  }
  
  // Check if the bin picking number starts with a known shortcode
  for (const shortcode of Array.from(shortcodeToSupplier.keys())) {
    if (binPickingNumber.startsWith(shortcode + " ")) {
      return shortcodeToSupplier.get(shortcode) || "";
    }
  }
  
  return "";
}

/**
 * Export SKU summary data to Excel with "Draft" worksheet
 */
export async function exportSkuSummaryToCSV(items: any[]): Promise<void> {
  // Filter items for "needs-ordering" flag
  const itemsToExport = items.filter(item => item.manualOrderFlag === 'needs-ordering');
  
  if (itemsToExport.length === 0) {
    alert('No items flagged as "needs ordering" to export');
    return;
  }
  
  try {
    // Dynamic import to avoid module issues
    const ExcelJSModule = await import('exceljs');
    const ExcelJS = ExcelJSModule.default || ExcelJSModule;
    
    // Create a new workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Draft');
    
    // Define columns with headers and widths
    worksheet.columns = [
      { header: 'Supplier', key: 'supplier', width: 30 },
      { header: 'Reorder Number', key: 'reorderNumber', width: 20 },
      { header: 'MinimumOrderQty', key: 'minimumOrderQty', width: 15 }
    ];
    
    // Add data rows
    itemsToExport.forEach(item => {
      const supplier = getSupplierFromBinPickingNumber(item.binPickingNumber);
      worksheet.addRow({
        supplier: supplier,
        reorderNumber: item.sku,
        minimumOrderQty: item.quantity
      });
    });
    
    // Generate filename with current date in dd-mm-yyyy format
    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    const dateStr = `${day}-${month}-${year}`;
    const filename = `needs-ordering-${dateStr}.xlsx`;
    
    // Write to buffer and trigger download
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  } catch (error) {
    console.error('Failed to export to Excel:', error);
    alert('Export failed: Could not generate Excel file');
  }
}