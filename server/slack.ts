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
 * Formats pick list items as a table for Slack
 */
function formatPickListForSlack(pickListName: string, items: any[]): string {
  const header = `*Pick List: ${pickListName}*\n\n`;
  
  // Create table header
  const tableHeader = "```\n| SKU          | Product Name                        | Bin     | Qty Needed | Qty Picked |\n";
  const separator = "|--------------|-------------------------------------|---------|------------|------------|\n";
  
  // Format each item as a table row
  const rows = items.map(item => {
    const sku = (item.sku || '').padEnd(12).substring(0, 12);
    const productName = (item.productName || '').padEnd(35).substring(0, 35);
    const bin = (item.binPickingNumber || '').padEnd(7).substring(0, 7);
    const qtyNeeded = String(item.quantityNeeded || 0).padStart(10);
    const qtyPicked = String(item.quantityPicked || 0).padStart(10);
    
    return `| ${sku} | ${productName} | ${bin} | ${qtyNeeded} | ${qtyPicked} |`;
  }).join('\n');
  
  const tableFooter = "\n```";
  
  return header + tableHeader + separator + rows + tableFooter;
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