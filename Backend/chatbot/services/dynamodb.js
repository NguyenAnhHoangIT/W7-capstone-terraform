const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, PutCommand, QueryCommand, GetCommand } = require("@aws-sdk/lib-dynamodb");

const REGION = process.env.AWS_REGION || "ap-southeast-1";
const TABLE_NAME = process.env.DDB_TABLE || "W7Capstone-chat-history";
const CONTEXT_TABLE_NAME = process.env.DDB_CONTEXT_TABLE || "W7Capstone-document-context";

let docClient = null;
let useLocalFallback = false;

// Local In-Memory Database for offline local development
const inMemoryStore = {};

try {
  const client = new DynamoDBClient({ 
    region: REGION,
    maxAttempts: 1, // Fail fast on local run without credentials
  });
  docClient = DynamoDBDocumentClient.from(client);
  console.log("DynamoDB client initialized successfully for Chatbot.");
} catch (err) {
  console.warn("Unable to initialize real DynamoDB Client. Falling back to local in-memory storage.");
  useLocalFallback = true;
}

/**
 * Fetch chat history for a session
 */
async function getHistory(sessionId) {
  if (useLocalFallback || !docClient) {
    console.log(`[Local Store] Reading history for SessionId: ${sessionId}`);
    return inMemoryStore[sessionId] || [];
  }

  try {
    const command = new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: "SessionId = :sid",
      ExpressionAttributeValues: {
        ":sid": sessionId
      },
      ScanIndexForward: true // Sort ascending (oldest messages first)
    });
    const result = await docClient.send(command);
    return (result.Items || []).map(item => ({
      role: item.Role,
      text: item.Text,
      timestamp: item.Timestamp
    }));
  } catch (err) {
    console.error("DynamoDB Query error, switching to local store for this query:", err.message);
    return inMemoryStore[sessionId] || [];
  }
}

/**
 * Save chat message to table
 */
async function saveMessage(sessionId, role, text) {
  const timestamp = new Date().toISOString();
  const messageItem = {
    SessionId: sessionId,
    Timestamp: timestamp,
    Role: role,
    Text: text
  };

  // Always keep in-memory sync'ed
  if (!inMemoryStore[sessionId]) {
    inMemoryStore[sessionId] = [];
  }
  inMemoryStore[sessionId].push({ role, text, timestamp });

  if (useLocalFallback || !docClient) {
    console.log(`[Local Store] Saved ${role} message in SessionId: ${sessionId}`);
    return messageItem;
  }

  try {
    const command = new PutCommand({
      TableName: TABLE_NAME,
      Item: messageItem
    });
    await docClient.send(command);
    return messageItem;
  } catch (err) {
    console.error("Failed to save message to DynamoDB:", err.message);
    return messageItem; // Graceful return
  }
}

// Local in-memory context store fallback
const inMemoryContextStore = {};

/**
 * Retrieve clean document text context cached inside DynamoDB table
 */
async function getDocumentContext(sessionId, filename) {
  if (!filename) {
    console.warn(`[DynamoDB Get Context] filename is empty, skipping read.`);
    return null;
  }

  const cacheKey = `${sessionId}::${filename}`;
  if (useLocalFallback || !docClient) {
    console.log(`[Local Store] Reading document context for Key: ${cacheKey}`);
    return inMemoryContextStore[cacheKey] || null;
  }

  try {
    const command = new GetCommand({
      TableName: CONTEXT_TABLE_NAME,
      Key: { 
        SessionId: sessionId,
        Filename: filename
      }
    });
    const result = await docClient.send(command);
    if (result.Item) {
      return {
        extractedText: result.Item.ExtractedText || "",
        filename: result.Item.Filename || "",
        updatedAt: result.Item.UpdatedAt || ""
      };
    }
    return null;
  } catch (err) {
    console.error("DynamoDB Get document context error, using local fallback:", err.message);
    return inMemoryContextStore[cacheKey] || null;
  }
}

/**
 * Helper to manually populate context store during mock tests
 */
function saveDocumentContextLocal(sessionId, extractedText, filename) {
  const cacheKey = `${sessionId}::${filename}`;
  inMemoryContextStore[cacheKey] = {
    extractedText,
    filename,
    updatedAt: new Date().toISOString()
  };
}

module.exports = {
  getHistory,
  saveMessage,
  getDocumentContext,
  saveDocumentContextLocal
};
