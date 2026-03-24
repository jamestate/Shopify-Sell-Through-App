
import React from 'react';

export const GRAPHQL_QUERY = `
query getInventoryAndSales($first: Int!, $locationId: ID!) {
  products(first: $first) {
    edges {
      node {
        id
        title
        variants(first: 20) {
          edges {
            node {
              id
              sku
              selectedOptions {
                name
                value
              }
              inventoryItem {
                inventoryLevel(locationId: $locationId) {
                  quantities(names: ["available"]) {
                    quantity
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}
`.trim();

export const BACKEND_HANDLER = `
import { shopifyApi, LATEST_API_VERSION } from '@shopify/shopify-api';
import express from 'express';

const shopify = shopifyApi({
  apiKey: process.env.SHOPIFY_API_KEY,
  apiSecretKey: process.env.SHOPIFY_API_SECRET,
  scopes: process.env.SCOPES?.split(','),
  hostName: process.env.HOST?.replace(/https?:\\/\\//, ''),
  apiVersion: LATEST_API_VERSION,
  isEmbeddedApp: true,
});

const app = express();

/**
 * IMPLEMENTATION: Leaky Bucket Rate Limiting
 * Shopify uses a leaky bucket algorithm. We monitor 'extensions.cost'
 * to prevent 429 errors.
 */
async function executeWithRateLimit(client, query, variables) {
  const response = await client.query({ data: query, variables });
  
  // Extract Leaky Bucket stats from Shopify response
  const { actualQueryCost, throttleStatus } = response.body.extensions.cost;
  const { currentlyAvailable, restoreRate, maximumAvailable } = throttleStatus;

  console.log(\`Bucket Status: \${currentlyAvailable}/\${maximumAvailable} (Restores @ \${restoreRate}/sec)\`);

  // If we're running low (e.g., < 10% of max), we "leak" or wait
  if (currentlyAvailable < (actualQueryCost * 2)) {
    const waitTime = Math.ceil((actualQueryCost / restoreRate) * 1000);
    console.warn(\`Bucket near empty. Throttling for \${waitTime}ms...\`);
    await new Promise(resolve => setTimeout(resolve, waitTime));
  }

  return response.body.data;
}

app.get('/api/sell-through', async (req, res) => {
  const client = new shopify.api.clients.Graphql({ session: req.session });

  try {
    // Fetch with Leaky Bucket awareness
    const inventoryData = await executeWithRateLimit(client, GRAPHQL_QUERY, { 
      first: 50, 
      locationId: "gid://shopify/Location/1" 
    });

    // ... process sales data and calculate STR ...
    
    res.json({ success: true, data: inventoryData });
  } catch (error) {
    if (error.response?.status === 429) {
      res.status(429).json({ error: "Leaky bucket overflow! Rate limit exceeded." });
    } else {
      res.status(500).json({ error: error.message });
    }
  }
});
`.trim();

export const SECURITY_CHECKLIST = [
  "Use a .env file to store SHOPIFY_API_SECRET and never commit it to version control.",
  "Never expose Shopify API Secret or Access Tokens on the client-side/frontend.",
  "Implement 'Leaky Bucket' logic to gracefully handle Shopify's 429 Rate Limit responses.",
  "Use the 'state' parameter in OAuth flow to prevent Cross-Site Request Forgery (CSRF).",
  "Validate all webhooks using HMAC signatures to ensure authenticity.",
  "Store Access Tokens in an encrypted database at rest.",
  "Implement scopes strictly based on Least Privilege (e.g., read_inventory, read_orders).",
  "Use secure, HTTP-only, SameSite=None cookies for session management."
];
