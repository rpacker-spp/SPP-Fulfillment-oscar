---
name: email-sending
description: SendGrid email integration for sending transactional emails including plain HTML emails and emails with PDF attachments. Covers SDK setup, credentials, sender/reply-to/CC configuration, generic sendEmail() function, attachment handling, template variable substitution, email validation, and a DB-backed queue/worker pattern for reliable delivery with exponential backoff retries. Use when adding email sending to a project.
---

# Email Sending — SendGrid Integration

## Package

```bash
npm install @sendgrid/mail
```

## Environment Variable

| Variable | Required | Description |
|---|---|---|
| `SENDGRID_API_KEY` | Yes | SendGrid API key from the SendGrid dashboard |

The sending domain/address must be verified in SendGrid (domain authentication or single sender verification) or emails will be rejected.

## Initialisation

```typescript
import sgMail from '@sendgrid/mail';
sgMail.setApiKey(process.env.SENDGRID_API_KEY || '');
```

Do this once at module load time. All `sgMail.send()` calls in that module will use it.

## Generic Email (No Attachment)

**File:** `server/services/email-service.ts`

```typescript
import sgMail from '@sendgrid/mail';

sgMail.setApiKey(process.env.SENDGRID_API_KEY || '');

export interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
  cc?: string;           // comma-separated addresses allowed
}): Promise<EmailResult> {
  const { to, subject, html, cc } = params;

  try {
    const msg: any = {
      to,
      from: 'donotreply@yourdomain.com',   // must be SendGrid-verified
      subject,
      html,
    };

    if (cc) {
      msg.cc = cc;   // can be a string or array of strings
    }

    const response = await sgMail.send(msg);
    const messageId = response[0].headers['x-message-id'] || '';

    return { success: true, messageId };

  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
```

## Email with PDF Attachment

Convert the PDF `Buffer` to base64 and include it in the `attachments` array:

```typescript
const msg: any = {
  to: toEmail,
  from: 'donotreply@yourdomain.com',
  replyTo: 'support@yourdomain.com',   // optional — replies go here
  subject: `Invoice – Order #${orderId}`,
  html: htmlBody,
  cc: ['accounts@yourdomain.com'],     // always-CC address
};

if (pdfBuffer) {
  msg.attachments = [{
    content: pdfBuffer.toString('base64'),
    filename: fileName,               // e.g. 'invoice-12345.pdf'
    type: 'application/pdf',
    disposition: 'attachment',
  }];
}

const response = await sgMail.send(msg);
```

## Message Object Fields

| Field | Type | Notes |
|---|---|---|
| `to` | string \| string[] | Recipient(s) |
| `from` | string | Must be SendGrid-verified sender |
| `replyTo` | string | Optional — overrides reply-to header |
| `cc` | string \| string[] | Optional CC address(es) |
| `bcc` | string \| string[] | Optional BCC address(es) |
| `subject` | string | Email subject line |
| `html` | string | HTML email body |
| `text` | string | Plain-text fallback (optional but recommended) |
| `attachments` | array | See attachment format above |

## Email Validation

Validate before calling `sgMail.send()` to get a clear error rather than a SendGrid API error:

```typescript
function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// For comma-separated CC list:
const ccEmails = cc.split(',').map(e => e.trim()).filter(Boolean);
const invalid = ccEmails.filter(e => !isValidEmail(e));
if (invalid.length > 0) throw new Error(`Invalid CC: ${invalid.join(', ')}`);
```

## Template Variable Substitution

Use `{{variableName}}` placeholders in your template strings and replace them at send time:

```typescript
function substituteVariables(template: string, variables: Record<string, any>): string {
  let result = template;
  for (const [key, value] of Object.entries(variables)) {
    result = result.replace(new RegExp(`{{${key}}}`, 'g'), value ?? '');
  }
  return result;
}
```

**Available variables** (from `extractTemplateVariables` in `invoice-email.ts`):

| Variable | Source |
|---|---|
| `{{customerName}}` | `billing_address.first_name + last_name` |
| `{{customerEmail}}` | `billing_address.email` |
| `{{companyName}}` | `billing_address.company` |
| `{{orderId}}` | Order number |
| `{{orderTotal}}` | `total_inc_tax` formatted as `$X.XX` |
| `{{orderDate}}` | `date_created` formatted as `dd/MM/yyyy` |
| `{{paymentMethod}}` | `payment_method` |
| `{{shippingMethod}}` | `shipping_method` |
| `{{shippingFirstName}}` | `shipping_addresses[0].first_name` |
| `{{shippingLastName}}` | `shipping_addresses[0].last_name` |
| `{{shippingCompany}}` | `shipping_addresses[0].company` |
| `{{trackingNumber}}` | `tracking_number` |
| `{{supportEmail}}` | Hardcoded support address |
| `{{currentDate}}` | Today formatted as `dd/MM/yyyy` |

Templates can be stored in DB (e.g. `invoice_settings` table, key `email_template`) and fetched at send time, with the default template as fallback.

## DB-Backed Queue + Worker Pattern

For emails that require heavy preprocessing (e.g. PDF generation before sending), use a job queue to ensure reliability and avoid blocking the request cycle.

### Queue Table (`invoice_jobs`)

Key columns: `id`, `order_id`, `status` (`pending`/`processing`/`completed`/`failed`), `attempts`, `max_attempts` (default 5), `next_run_at`, `last_error`, `locked_at`, `created_at`

### Enqueue a Job

```typescript
// server/services/invoice-queue-service.ts
await queueService.enqueueJob({ orderId, triggeredBy: 'webhook' });
// Sets status='pending', attempts=0, next_run_at=NOW()
```

### Worker Poll Loop

```typescript
// server/services/invoice-worker.ts
const POLL_INTERVAL_MS = 10 * 1000;   // poll every 10 seconds

async function poll() {
  const job = await queueService.claimNextJob();  // SELECT ... FOR UPDATE SKIP LOCKED
  if (job) {
    await processJob(job);
  }
  setTimeout(poll, POLL_INTERVAL_MS);
}
```

Use `SELECT ... FOR UPDATE SKIP LOCKED` to safely claim jobs without race conditions across concurrent workers.

### Exponential Backoff Retry

```typescript
// Retry delays in ms (server/services/invoice-queue-service.ts)
const RETRY_DELAYS = [
  1  * 60 * 1000,   // attempt 1 → retry in 1 min
  5  * 60 * 1000,   // attempt 2 → retry in 5 min
  15 * 60 * 1000,   // attempt 3 → retry in 15 min
  30 * 60 * 1000,   // attempt 4 → retry in 30 min
  60 * 60 * 1000,   // attempt 5 → retry in 60 min
];

// On failure:
const backoffDelay = RETRY_DELAYS[Math.min(currentAttempts, RETRY_DELAYS.length - 1)];
const nextRunAt = new Date(Date.now() + backoffDelay);

if (currentAttempts >= maxAttempts) {
  await markPermanentlyFailed(jobId, error);
} else {
  await scheduleRetry(jobId, nextRunAt, currentAttempts + 1, error);
}
```

### Stale Lock Cleanup

Jobs locked for more than 5 minutes (e.g. worker crashed mid-job) are released by a cleanup task running every 5 minutes:

```typescript
const LOCK_TIMEOUT_MS = 5 * 60 * 1000;
// UPDATE invoice_jobs SET locked_at=NULL, status='pending'
// WHERE locked_at < NOW() - LOCK_TIMEOUT_MS AND status='processing'
```

### Idempotency

Before processing, check if an invoice was already sent for the order:

```typescript
const existing = await storage.getInvoiceByOrderId(orderId);
if (existing?.lastSentAt) {
  console.log(`Already sent ${minutesAgo} minutes ago — skipping`);
  await queueService.markComplete(jobId);
  return;
}
```

## Error Notification Emails (Staff Alerts)

Send a plain-text alert to staff when a job fails permanently:

```typescript
await sgMail.send({
  to: staffEmail,
  from: 'donotreply@yourdomain.com',
  replyTo: 'support@yourdomain.com',
  subject: `[ERROR] Processing Failed – Order #${orderId}`,
  text: `Error: ${errorMessage}\nOrder: ${orderId}\nTimestamp: ${new Date().toISOString()}`,
  html: `<p>Error: <strong>${errorMessage}</strong></p><p>Order #${orderId}</p>`,
});
```

## Key Files

| File | Purpose |
|---|---|
| `server/services/email-service.ts` | Generic `sendEmail()` wrapper — no attachments |
| `server/services/invoice-email.ts` | `sendInvoiceEmail()` with PDF attachment, template variables, error notifications |
| `server/services/invoice-queue-service.ts` | DB queue: enqueue, claim, retry, complete, fail |
| `server/services/invoice-worker.ts` | Background poll loop, stale lock cleanup, idempotency check |
| `server/services/invoice-sweep-service.ts` | Periodic sweep to catch missed/failed jobs |
| `shared/schema.ts` | `invoiceJobs`, `invoices` table definitions |
