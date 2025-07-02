import { type ChatPostMessageArguments, WebClient } from "@slack/web-api"

// Use
if (!process.env.SLACK_BOT_TOKEN) {
  throw new Error("SLACK_BOT_TOKEN environment variable must be set");
}

if (!process.env.SLACK_CHANNEL_ID) {
  throw new Error("SLACK_CHANNEL_ID environment variable must be set");
}

const slack = new WebClient(process.env.SLACK_BOT_TOKEN);

/**
 * Sends a structured message to a Slack channel using the Slack Web API
 * Prefer using Channel ID to Channel names because they don't change when the
 * channel is renamed.
 * @param message - Structured message to send
 * @returns Promise resolving to the sent message's timestamp
 */
async function sendSlackMessage(
  message: ChatPostMessageArguments
): Promise<string | undefined> {
  try {
    // Send the message
    const response = await slack.chat.postMessage(message);

    // Return the timestamp of the sent message
    return response.ts;
  } catch (error) {
    console.error('Error sending Slack message:', error);
    throw error;
  }
}

/**
 * Formats pick list items as a bullet point list for Slack (mobile-friendly)
 */
function formatPickListForSlack(pickListName: string, items: any[]): string {
  const header = `*Pick List: ${pickListName}*\n\n`;
  
  // Format each item as a bullet point: [qty]x [SKU] | [Product Name] [Variants] ([Bin picking number])
  const bulletPoints = items.map(item => {
    const qty = item.quantityNeeded || 0;
    const sku = item.sku || '';
    const productName = item.productName || '';
    const bin = item.binPickingNumber || '';
    
    // Format variant options if available
    let variantText = '';
    if (item.variantOptions && Array.isArray(item.variantOptions) && item.variantOptions.length > 0) {
      const variants = item.variantOptions.map((option: any) => 
        `${option.option_name}: ${option.option_value}`
      ).join(', ');
      variantText = ` [${variants}]`;
    }
    
    const binText = bin ? ` (${bin})` : '';
    return `• ${qty}x ${sku} | ${productName}${variantText}${binText}`;
  }).join('\n');
  
  return header + bulletPoints;
}

/**
 * Sends a pick list to Slack
 */
async function sendPickListToSlack(pickListName: string, items: any[]): Promise<string | undefined> {
  const channel = process.env.SLACK_CHANNEL_ID!;
  const formattedMessage = formatPickListForSlack(pickListName, items);
  
  return await sendSlackMessage({
    channel: channel,
    text: formattedMessage
  });
}

export { sendSlackMessage, sendPickListToSlack };