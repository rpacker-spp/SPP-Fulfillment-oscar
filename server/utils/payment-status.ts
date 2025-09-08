// Payment status utility functions
// Centralized logic for determining payment status based on payment method

export interface PaymentStatusResult {
  isPaid: boolean;
  paymentStatus: 'paid' | 'unpaid';
  displayText: string;
}

/**
 * Determines payment status based on payment method
 * User requirements: Money Order, Cheque, Check, Bank Deposit, Manual = unpaid
 * All others (Credit Card, PayPal, etc.) = paid
 */
export function determinePaymentStatus(paymentMethod: string | null | undefined): PaymentStatusResult {
  if (!paymentMethod) {
    return {
      isPaid: false,
      paymentStatus: 'unpaid',
      displayText: 'UNPAID'
    };
  }

  const method = paymentMethod.toLowerCase().trim();
  
  // Define unpaid payment methods as specified by user
  const unpaidMethods = [
    'money order',
    'cheque', 
    'check',
    'bank deposit',
    'bank transfer', 
    'manual',
    'cash on delivery',
    'cod',
    'direct deposit',
    'bank draft',
    'electronic funds transfer',
    'eft',
    'purchase order',
    'approved credit',
    'credit account',
    'invoice'
  ];
  
  // Check if payment method matches any unpaid method
  const isUnpaidMethod = unpaidMethods.some(unpaidMethod => 
    method.includes(unpaidMethod)
  );
  
  if (isUnpaidMethod) {
    return {
      isPaid: false,
      paymentStatus: 'unpaid',
      displayText: 'UNPAID'
    };
  }
  
  // All other payment methods are considered paid
  return {
    isPaid: true,
    paymentStatus: 'paid',
    displayText: 'PAID'
  };
}

/**
 * Legacy compatibility function for simple boolean check
 */
export function isPaymentMethodPaid(paymentMethod: string | null | undefined): boolean {
  return determinePaymentStatus(paymentMethod).isPaid;
}

/**
 * Get payment status string for database storage
 */
export function getPaymentStatusString(paymentMethod: string | null | undefined): 'paid' | 'unpaid' {
  return determinePaymentStatus(paymentMethod).paymentStatus;
}