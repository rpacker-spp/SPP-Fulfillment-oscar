/**
 * Initialize default quote rules
 */

import { storage } from "./storage";

export async function initializeDefaultQuoteRules() {
  try {
    // Check if Suncare rule already exists
    const existingRules = await storage.getB2bQuoteRules();
    const suncareRuleExists = existingRules.some(rule => 
      rule.ruleName === "Suncare Supplier Management Team Contact Name"
    );

    if (!suncareRuleExists) {
      console.log("🔧 Creating default Suncare contact name rule...");
      
      await storage.createB2bQuoteRule({
        ruleName: "Suncare Supplier Management Team Contact Name",
        ruleType: "contact_name",
        conditions: [
          {
            field: "buyerEmail",
            operator: "equals",
            value: "suppliermanagement@suncare.org.au"
          }
        ],
        actions: [
          {
            type: "set_contact_name",
            value: "Supplier Management Team",
            valueType: "text",
            description: "Set contact name to Supplier Management Team for Suncare supplier management emails"
          }
        ],
        priority: 10,
        isActive: true,
        createdBy: 1 // System-created rule
      });

      console.log("✅ Suncare contact name rule created successfully");
    } else {
      console.log("ℹ️ Suncare contact name rule already exists");
    }
  } catch (error) {
    console.error("❌ Error initializing quote rules:", error);
  }
}