---
name: smsglobal
description: SMSGlobal REST API v2 integration for sending SMS messages. Covers MAC authentication, phone number normalisation for Australian mobiles, payload format, template variable system, automated reminder scheduling, manual SMS sending, and required DB tables. Use when adding SMS notification features to a project using SMSGlobal as the provider.
---

# SMSGlobal Integration

## Environment Variables (Replit Secrets)

| Variable | Required | Description |
|---|---|---|
| `SMSGLOBAL_API_KEY` | Yes | API Key from SMSGlobal dashboard |
| `SMSGLOBAL_API_SECRET` | Yes | API Secret used to sign MAC auth headers |
| `SMSGLOBAL_SENDER_ID` | No | Alphanumeric sender ID shown to recipient (max 11 chars). Defaults to `SuperPharm`. Must be pre-approved by SMSGlobal. |

## API Details

- **Base URL:** `https://api.smsglobal.com`
- **Send endpoint:** `POST /v2/sms`
- **Balance endpoint:** `GET /v2/user/credit-balance/`
- **Auth method:** MAC (HMAC-SHA256) — NOT Basic Auth or Bearer tokens

## MAC Authentication

The MAC header must be generated fresh for every request. The signature does **not** include the request body.

```typescript
// server/services/smsglobal-client.ts
private generateMacHeader(method: string, uri: string): string {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonce = crypto.randomBytes(16).toString('hex');

  // Fields separated by newlines — trailing empty fields are required
  const hashString = [
    timestamp,
    nonce,
    method,        // e.g. 'POST' or 'GET'
    uri,           // e.g. '/v2/sms'
    'api.smsglobal.com',
    '443',
    '',            // body hash placeholder (always empty)
    ''             // trailing newline field
  ].join('\n');

  const mac = crypto
    .createHmac('sha256', this.config.apiSecret)
    .update(hashString)
    .digest('base64');

  return `MAC id="${this.config.apiKey}", ts="${timestamp}", nonce="${nonce}", mac="${mac}"`;
}
```

Add to every request:
```typescript
headers: {
  'Authorization': authHeader,   // the MAC string above
  'Content-Type': 'application/json',
  'Accept': 'application/json',
}
```

## Send SMS Payload

```json
{
  "destination": "61412345678",
  "message": "Your order is ready for collection.",
  "origin": "SuperPharm"
}
```

- `destination`: Phone number in international format, digits only (no `+`)
- `message`: Plain text, no HTML
- `origin`: Sender ID, max 11 chars, optional (falls back to account default)
- `notifyUrl`: Optional delivery receipt webhook URL

## Successful Response

```json
{
  "messages": [{
    "id": "abc123",
    "outgoing_id": "xyz456",
    "origin": "SuperPharm",
    "destination": "61412345678",
    "message": "Your order is ready for collection.",
    "status": "1"
  }]
}
```

Check `response.ok && data.messages?.length > 0` to confirm success.

## Phone Number Normalisation (Australian Mobiles)

Australian mobile numbers must be converted to 11-digit international format (`614XXXXXXXX`) before sending. The project uses a `normalizeAndValidatePhone` method:

```typescript
// Key steps (server/services/smsglobal-client.ts):
// 1. Strip whitespace, dashes, brackets, dots, slashes, commas
// 2. Remove international exit codes: strip leading '0011' or '00' (but not '004')
// 3. Remove leading '+'
// 4. Remove any remaining non-digits
// 5. If starts with '0', replace with '61'
// 6. If 9 digits starting with '4' (no country code), prepend '61'
// 7. Reject if doesn't start with '61'
// 8. Reject landlines: 612 (NSW/ACT), 613 (VIC/TAS), 617 (QLD), 618 (SA/WA/NT)
// 9. Reject if doesn't start with '614' (not a mobile)
// 10. Reject if not exactly 11 digits

// Returns: { number: "61412345678" } on success
// Returns: { number: '', error: "reason" } on failure
```

**Permanent failures** (landlines, wrong format) should be flagged and not retried. **Transient failures** (API errors) can be retried.

## Client Initialisation

```typescript
const client = await SMSGlobalClient.initialize();
// Returns null if env vars not set — check before using

if (client) {
  const result = await client.sendSMS({
    destination: '0412345678',  // will be normalised automatically
    message: 'Hello!',
    origin: 'MyApp',            // optional
  });
  if (result.success) {
    console.log('Sent, ID:', result.messageId);
  } else {
    console.error('Failed:', result.error);
  }
}
```

## Template System

Templates are stored in the DB (`click_collect_sms_templates`) and support variable substitution:

| Variable | Replaced with |
|---|---|
| `{customerName}` | Order customer's full name |
| `{orderNumber}` | Order number/ID |
| `{location}` | `upstairs` or `downstairs` based on order data |
| `{storeName}` | Hardcoded store name |

```typescript
// server/services/click-collect-sms.ts
private buildMessageFromTemplate(template: string, order: ClickCollectOrder): string {
  return template
    .replace(/\{customerName\}/g, order.customerName)
    .replace(/\{orderNumber\}/g, order.orderNumber)
    .replace(/\{location\}/g, order.isDownstairs ? 'downstairs' : 'upstairs')
    .replace(/\{storeName\}/g, 'Super Pharmacy Plus');
}
```

Extend the replacements for your own variables as needed.

## DB Tables (shared/schema.ts)

### `click_collect_sms_templates`
| Column | Type | Notes |
|---|---|---|
| `id` | serial PK | |
| `name` | text | Human-readable template name |
| `content` | text | Message body with `{variable}` placeholders |
| `trigger_status` | text | Status that triggers send: `ready_for_collection`, `collected`, `overdue` |
| `delay_amount` | integer | Delay before sending (e.g. 2) |
| `delay_unit` | text | `minutes`, `hours`, `days` |
| `is_active` | boolean | |

### `click_collect_sms_log`
Tracks every SMS send attempt — used to prevent duplicate sends and for audit.

| Column | Type | Notes |
|---|---|---|
| `id` | serial PK | |
| `order_id` | integer | FK to order |
| `template_id` | integer | FK to template (null for manual SMS) |
| `message` | text | Actual message sent |
| `destination` | text | Normalised phone number |
| `status` | text | `sent`, `failed`, `skipped` |
| `error_message` | text | Reason for failure/skip |
| `message_id` | text | SMSGlobal message ID |

### Order-level tracking: `sent_template_ids` (integer array)
On each order record, store an array of template IDs already sent to prevent re-sending on repeated scheduler runs:

```typescript
sentTemplateIds: integer("sent_template_ids").array().default([])
```

## Automated Reminder Flow

The scheduler (`click-collect-sms.ts → processReminders`) runs periodically:

1. Fetch all orders in relevant statuses
2. For each order, get active templates matching the order's current status
3. Check `sentTemplateIds` — skip templates already sent
4. Check `delay_amount + delay_unit` against the order's status change timestamp
5. Normalise the phone number — skip with logged reason if invalid (landline/missing)
6. Send via `SMSGlobalClient.sendSMS()`
7. On success: append template ID to `sentTemplateIds`, write to SMS log
8. On permanent failure: also append template ID (prevent infinite retry), log the error

## Manual SMS

```typescript
await smsService.sendManualSMS(orderId, phoneNumber, message, staffUserId);
// Logged to click_collect_sms_log with template_id = null
```

## Key Files
- `server/services/smsglobal-client.ts` — Low-level client: MAC auth, phone normalisation, `sendSMS`, `getBalance`
- `server/services/click-collect-sms.ts` — High-level service: templates, automated reminders, manual SMS
- `shared/schema.ts` — `clickCollectSmsTemplates`, `clickCollectSmsLog` table definitions
