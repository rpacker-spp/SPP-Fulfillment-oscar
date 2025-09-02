/**
 * Quote Rules Engine
 * 
 * Processes B2B quote rules and applies actions based on conditions
 */

import type { RuleCondition, RuleAction, B2bQuoteRule } from "../shared/schema";

export interface QuoteData {
  buyerEmail?: string;
  buyerName?: string;
  contactInfo?: {
    name?: string;
    email?: string;
    company?: string;
  };
  companyName?: string;
  totalAmount?: number;
  productList?: any[];
  shippingCost?: number;
}

export class QuoteRulesEngine {
  
  /**
   * Apply all active quote rules to quote data
   */
  static async applyRules(quoteData: QuoteData, rules: B2bQuoteRule[]): Promise<QuoteData> {
    if (!rules || rules.length === 0) {
      return quoteData;
    }

    // Sort by priority (higher number = higher priority)
    const sortedRules = rules
      .filter(rule => rule.isActive)
      .sort((a, b) => b.priority - a.priority);

    let processedData = { ...quoteData };

    for (const rule of sortedRules) {
      if (this.evaluateConditions(processedData, rule.conditions)) {
        processedData = this.applyActions(processedData, rule.actions);
        console.log(`✅ Applied quote rule: ${rule.ruleName}`);
      }
    }

    return processedData;
  }

  /**
   * Evaluate if all conditions in a rule are met
   */
  private static evaluateConditions(quoteData: QuoteData, conditions: RuleCondition[]): boolean {
    if (!conditions || conditions.length === 0) {
      return false;
    }

    return conditions.every(condition => this.evaluateCondition(quoteData, condition));
  }

  /**
   * Evaluate a single condition
   */
  private static evaluateCondition(quoteData: QuoteData, condition: RuleCondition): boolean {
    const fieldValue = this.getFieldValue(quoteData, condition.field);
    const conditionValue = condition.value;

    switch (condition.operator) {
      case 'equals':
        return fieldValue === conditionValue;
      
      case 'contains':
        return String(fieldValue || '').toLowerCase().includes(String(conditionValue || '').toLowerCase());
      
      case 'greater_than':
        return Number(fieldValue || 0) > Number(conditionValue || 0);
      
      case 'less_than':
        return Number(fieldValue || 0) < Number(conditionValue || 0);
      
      case 'greater_than_or_equal':
        return Number(fieldValue || 0) >= Number(conditionValue || 0);
      
      case 'less_than_or_equal':
        return Number(fieldValue || 0) <= Number(conditionValue || 0);
      
      case 'not_equals':
        return fieldValue !== conditionValue;
      
      default:
        console.warn(`Unknown operator: ${condition.operator}`);
        return false;
    }
  }

  /**
   * Get field value from quote data using dot notation
   */
  private static getFieldValue(quoteData: QuoteData, fieldPath: string): any {
    const fields = fieldPath.split('.');
    let value: any = quoteData;

    for (const field of fields) {
      if (value && typeof value === 'object') {
        value = value[field];
      } else {
        return undefined;
      }
    }

    return value;
  }

  /**
   * Apply actions to quote data
   */
  private static applyActions(quoteData: QuoteData, actions: RuleAction[]): QuoteData {
    if (!actions || actions.length === 0) {
      return quoteData;
    }

    let result = { ...quoteData };

    for (const action of actions) {
      result = this.applyAction(result, action);
    }

    return result;
  }

  /**
   * Apply a single action to quote data
   */
  private static applyAction(quoteData: QuoteData, action: RuleAction): QuoteData {
    const result = { ...quoteData };

    switch (action.type) {
      case 'set_contact_name':
        if (!result.contactInfo) {
          result.contactInfo = {};
        }
        result.contactInfo.name = String(action.value);
        result.buyerName = String(action.value);
        console.log(`📝 Set contact name to: ${action.value}`);
        break;

      case 'set_company_name':
        result.companyName = String(action.value);
        if (!result.contactInfo) {
          result.contactInfo = {};
        }
        result.contactInfo.company = String(action.value);
        console.log(`🏢 Set company name to: ${action.value}`);
        break;

      case 'add_shipping':
        const shippingAmount = action.valueType === 'percentage' 
          ? (Number(result.totalAmount || 0) * Number(action.value) / 100)
          : Number(action.value);
        result.shippingCost = (Number(result.shippingCost || 0)) + shippingAmount;
        console.log(`🚚 Added shipping: $${shippingAmount}`);
        break;

      case 'apply_discount':
        const discountAmount = action.valueType === 'percentage'
          ? (Number(result.totalAmount || 0) * Number(action.value) / 100)
          : Number(action.value);
        result.totalAmount = (Number(result.totalAmount || 0)) - discountAmount;
        console.log(`💰 Applied discount: $${discountAmount}`);
        break;

      case 'apply_markup':
        const markupAmount = action.valueType === 'percentage'
          ? (Number(result.totalAmount || 0) * Number(action.value) / 100)
          : Number(action.value);
        result.totalAmount = (Number(result.totalAmount || 0)) + markupAmount;
        console.log(`📈 Applied markup: $${markupAmount}`);
        break;

      default:
        console.warn(`Unknown action type: ${action.type}`);
        break;
    }

    return result;
  }
}