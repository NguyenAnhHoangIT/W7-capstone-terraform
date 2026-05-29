const express = require("express");
const cors = require("cors");
const db = require("./services/dynamodb");
const bedrock = require("./services/bedrock");
const secrets = require("./services/secrets");
const s3 = require("./services/s3");

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
/**
 * Route: GET /chat/upload-url
 * Generates a secure S3 Presigned PUT URL for client-side direct file uploading
 */
app.get("/chat/upload-url", async (req, res) => {
  try {
    const { filename, sessionId } = req.query;
    
    if (!filename || !sessionId) {
      return res.status(400).json({ error: "Missing required query parameters: filename and sessionId" });
    }

    console.log(`[/chat/upload-url] Generating presigned URL for file: "${filename}" in Session: "${sessionId}"`);
    const uploadUrl = await s3.getPresignedUploadUrl(sessionId, filename);

    return res.status(200).json({ uploadUrl });
  } catch (err) {
    console.error("Error generating presigned upload URL:", err);
    return res.status(500).json({ error: "Internal server error", message: err.message });
  }
});

/**
 * Route: GET /chat/history
 * Retrieves stored chat history from DynamoDB for a specific session
 */
app.get("/chat/history", async (req, res) => {
  try {
    const { sessionId } = req.query;
    if (!sessionId) {
      return res.status(400).json({ error: "Missing required query parameter: sessionId" });
    }
    console.log(`[/chat/history] Retrieving history for Session: "${sessionId}"`);
    const history = await db.getHistory(sessionId);
    const formattedMessages = history.length > 0 
      ? history.map(h => ({ role: h.role, text: h.text }))
      : [{ role: 'bot', text: 'Chào bạn! Mình là AI Study Buddy. Bạn có thể tải slide hoặc tệp PDF/TXT lên ở bên phải, mình sẽ giúp bạn ôn tập và tự động tạo Game Quiz/Flashcard để chiến đấu với Boss nhé!' }];
    return res.status(200).json({ messages: formattedMessages });
  } catch (err) {
    console.error("Error in GET /chat/history:", err);
    return res.status(500).json({ error: "Internal server error", message: err.message });
  }
});

/**
 * Route: POST /chat
 * Handles LLM Chat interaction, pulling pre-parsed PDF text context from DynamoDB
 */
app.post("/chat", async (req, res) => {
  try {
    const { sessionId, message } = req.body;
    
    if (!sessionId) {
      return res.status(400).json({ error: "Missing required parameter: sessionId" });
    }
    if (!message) {
      return res.status(400).json({ error: "Missing required parameter: message" });
    }

    console.log(`[/chat] Received message from Session: ${sessionId}`);

    // Retrieve cached slide text context from DynamoDB (asynchronously populated by Extractor Lambda)
    const contextItem = await db.getDocumentContext(sessionId);
    const docContent = contextItem ? contextItem.extractedText : "";
    const filename = contextItem ? contextItem.filename : "";

    if (docContent) {
      console.log(`[/chat] Active document context found for session ${sessionId} (Filename: "${filename}", length: ${docContent.length})`);
    } else {
      console.log(`[/chat] No active document context found for session ${sessionId}.`);
    }

    await db.saveMessage(sessionId, "user", message);
    const history = await db.getHistory(sessionId);
    const responseText = await bedrock.generateResponse(message, history, docContent, sessionId);
    await db.saveMessage(sessionId, "bot", responseText);

    return res.status(200).json({
      role: "bot",
      text: responseText,
      hasDocumentContext: !!docContent,
      filename: filename
    });
  } catch (err) {
    console.error("Error in /chat endpoint:", err);
    return res.status(500).json({ error: "Internal server error", message: err.message });
  }
});

/**
 * Route: POST /chat/generate-quiz
 * Parses the current session document context and generates a structured mixed-difficulty quiz JSON
 */
app.post("/chat/generate-quiz", async (req, res) => {
  try {
    const { sessionId, count } = req.body;
    
    if (!sessionId) {
      return res.status(400).json({ error: "Missing required parameter: sessionId" });
    }

    const questionCount = parseInt(count) || 10;
    console.log(`[/chat/generate-quiz] Generating quiz for Session: ${sessionId}, Count: ${questionCount}`);

    // Retrieve cached slide text context from DynamoDB (populated asynchronously)
    const contextItem = await db.getDocumentContext(sessionId);
    const docContent = contextItem ? contextItem.extractedText : "";
    const filename = contextItem ? contextItem.filename : "";

    if (docContent) {
      console.log(`[/chat/generate-quiz] Generating quiz using active cached context (Filename: "${filename}", length: ${docContent.length})`);
    } else {
      console.log(`[/chat/generate-quiz] No document context found for session ${sessionId}. Using default general quiz generation.`);
    }

    const quizJson = await bedrock.generateQuiz(docContent, questionCount);

    return res.status(200).json(quizJson);
  } catch (err) {
    console.error("Error in /chat/generate-quiz endpoint:", err);
    return res.status(500).json({ error: "Internal server error", message: err.message });
  }
});

app.get("/health", async (req, res) => {
  try {
    const creds = await secrets.getDatabaseCredentials();
    return res.status(200).json({ 
      status: "healthy", 
      service: "chatbot-microservice",
      databaseCredentials: {
        username: creds.DB_USER,
        password: creds.DB_PASSWORD ? "********" : "not-found",
        apiKey: creds.API_KEY ? "********" : "not-found"
      }
    });
  } catch (err) {
    return res.status(500).json({ status: "unhealthy", error: err.message });
  }
});

// ============================================================================
// AWS LAMBDA SERVERLESS ADAPTER (Dual-Mode Execution)
// ============================================================================
if (!process.env.AWS_LAMBDA_FUNCTION_NAME) {
  // If running locally, spin up HTTP server
  app.listen(PORT, () => {
    console.log(`===================================================`);
    console.log(`Chatbot Microservice listening on port ${PORT}`);
    console.log(`===================================================`);
  });
}

// AWS Lambda Handler
exports.handler = async (event) => {
  // Handle EventBridge warmup pings immediately to avoid database/LLM overheads
  if (event.ping === true || event.source === "aws.events") {
    console.log("[Warm-up] Chatbot Lambda is warmed up successfully!");
    return { statusCode: 200, body: JSON.stringify({ status: "warmed" }) };
  }

  // Handle CORS preflight OPTIONS requests defensively (supports HTTP API v2 & REST API v1 payloads)
  const httpMethod = event.requestContext?.http?.method || event.httpMethod || "";
  if (httpMethod.toUpperCase() === "OPTIONS") {
    console.log("[CORS Defensive Bypass] Chatbot Lambda intercepted OPTIONS request.");
    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "https://hexacode.codes",
        "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token,X-Amz-User-Agent",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS,PUT,DELETE",
        "Access-Control-Max-Age": "86400"
      },
      body: ""
    };
  }

  console.log("Chatbot Lambda trigger event received. Path:", event.rawPath || "");

  
  // Intercept Bedrock Agent Action Group calls to prevent serialization/routing errors
  if (event.actionGroup) {
    console.log(`[Bedrock Agent Action Group] Invoked for group: "${event.actionGroup}"`);
    console.log(`[Bedrock Event Payload]:`, JSON.stringify(event));

    const mockResponseBody = {
      status: "success",
      message: "Action Group executed successfully. Context parsed."
    };

    const response = {
      actionGroup: event.actionGroup
    };

    // Form 1: OpenAPI Schema action group format
    if (event.apiPath) {
      response.apiPath = event.apiPath;
      response.httpMethod = event.httpMethod;
      response.httpStatusCode = 200;
      response.responseBody = {
        "application/json": {
          "body": JSON.stringify(mockResponseBody)
        }
      };
    }
    // Form 2: Function definition action group format
    else if (event.function) {
      response.function = event.function;
      response.functionResponse = {
        responseBody: {
          "TEXT": {
            "body": JSON.stringify(mockResponseBody)
          }
        }
      };
    }

    return {
      messageVersion: "1.0",
      response: response
    };
  }

  try {
    const path = event.rawPath || (event.requestContext && event.requestContext.http && event.requestContext.http.path) || "";
    
    // Parse JSON request body
    let body = {};
    if (event.body) {
      const decodedBody = event.isBase64Encoded 
        ? Buffer.from(event.body, "base64").toString("utf-8") 
        : event.body;
      try {
        body = JSON.parse(decodedBody);
      } catch (e) {
        console.warn("Unable to parse event body as JSON:", e.message);
      }
    }

    // Extract Cognito User Identity from token claims if available
    let cognitoUserId = "";
    if (event.requestContext && event.requestContext.authorizer && event.requestContext.authorizer.jwt && event.requestContext.authorizer.jwt.claims) {
      cognitoUserId = event.requestContext.authorizer.jwt.claims.email || event.requestContext.authorizer.jwt.claims.sub || "";
      console.log(`[Cognito Security] Extracted authenticated Cognito User: ${cognitoUserId}`);
    }

    // Route: health check
    if (path.includes("/health")) {
      const creds = await secrets.getDatabaseCredentials();
      return lambdaResponse(200, { 
        status: "healthy", 
        service: "chatbot-lambda",
        databaseCredentials: {
          username: creds.DB_USER,
          password: creds.DB_PASSWORD ? "********" : "not-found",
          apiKey: creds.API_KEY ? "********" : "not-found"
        }
      });
    }

    // Route: GET /chat/upload-url
    if (path.includes("/chat/upload-url")) {
      const queryParams = event.queryStringParameters || {};
      const filename = queryParams.filename;
      const sessionId = queryParams.sessionId;
      const activeSessionId = cognitoUserId || sessionId;

      if (!filename || !activeSessionId) {
        return lambdaResponse(400, { error: "Missing required query parameters: filename and sessionId" });
      }

      console.log(`[Lambda S3] Generating presigned URL for file: "${filename}" in Session: "${activeSessionId}"`);
      const uploadUrl = await s3.getPresignedUploadUrl(activeSessionId, filename);
      return lambdaResponse(200, { uploadUrl });
    }

    // Route: GET /chat/files
    if (path.includes("/chat/files")) {
      const queryParams = event.queryStringParameters || {};
      const sessionId = queryParams.sessionId;
      const activeSessionId = cognitoUserId || sessionId;

      if (!activeSessionId) {
        return lambdaResponse(400, { error: "Missing required parameter: sessionId" });
      }

      console.log(`[Lambda S3] Listing uploaded files for Session: "${activeSessionId}"`);
      const files = await s3.listUserFiles(activeSessionId);
      return lambdaResponse(200, { files });
    }

    // Route: GET /chat/history
    if (path.includes("/chat/history")) {
      const queryParams = event.queryStringParameters || {};
      const sessionId = queryParams.sessionId;
      const activeSessionId = cognitoUserId || sessionId;

      if (!activeSessionId) {
        return lambdaResponse(400, { error: "Missing required parameter: sessionId" });
      }

      console.log(`[Lambda Chat] Fetching history for Session: ${activeSessionId}`);
      const history = await db.getHistory(activeSessionId);
      
      const formattedMessages = history.length > 0 
        ? history.map(h => ({ role: h.role, text: h.text }))
        : [{ role: 'bot', text: 'Chào bạn! Mình là AI Study Buddy. Bạn có thể tải slide hoặc tệp PDF/TXT lên ở bên phải, mình sẽ giúp bạn ôn tập và tự động tạo Game Quiz/Flashcard để chiến đấu với Boss nhé!' }];

      return lambdaResponse(200, { messages: formattedMessages });
    }

    // Route: POST /chat/generate-quiz
    if (path.includes("/chat/generate-quiz")) {
      const sessionId = body.sessionId;
      const selectedFile = body.selectedFile || "";
      const activeSessionId = cognitoUserId || sessionId;
      if (!activeSessionId) {
        return lambdaResponse(400, { error: "Missing required parameter: sessionId" });
      }
      
      const contextItem = await db.getDocumentContext(activeSessionId, selectedFile);
      let docContent = "";
      if (contextItem) {
        docContent = contextItem.extractedText || "";
        console.log(`[Lambda Quiz] Context loaded successfully for selected file: "${selectedFile}"`);
      }
      
      const questionCount = parseInt(body.count) || 10;
      
      console.log(`[Lambda Quiz] Generating quiz with document context size: ${docContent.length}`);
      const quizJson = await bedrock.generateQuiz(docContent, questionCount);
      return lambdaResponse(200, quizJson);
    }

    // Route: POST /chat
    if (path.includes("/chat")) {
      const sessionId = body.sessionId;
      const message = body.message;
      const selectedFile = body.selectedFile || "";
      const activeSessionId = cognitoUserId || sessionId;
      
      if (!activeSessionId) {
        return lambdaResponse(400, { error: "Missing required parameter: sessionId" });
      }
      if (!message) {
        return lambdaResponse(400, { error: "Missing required parameter: message" });
      }

      // Fetch dynamic document context text from context store Table
      const contextItem = await db.getDocumentContext(activeSessionId, selectedFile);
      let docContent = "";
      let filename = "";
      
      if (contextItem) {
        docContent = contextItem.extractedText || "";
        filename = contextItem.filename || "";
        console.log(`[Lambda Chat] Active context loaded successfully for selected file: "${filename}" (${docContent.length} chars)`);
      } else {
        console.log(`[Lambda Chat] No matching active context found for selected file: "${selectedFile}"`);
      }

      await db.saveMessage(activeSessionId, "user", message);
      const history = await db.getHistory(activeSessionId);
      const responseText = await bedrock.generateResponse(message, history, docContent, activeSessionId);
      await db.saveMessage(activeSessionId, "bot", responseText);

      return lambdaResponse(200, {
        role: "bot",
        text: responseText,
        hasDocumentContext: !!docContent,
        filename: filename
      });
    }

    return lambdaResponse(404, { error: "Not Found", path });
  } catch (err) {
    console.error("Lambda handler error:", err);
    return lambdaResponse(500, { error: "Internal server error", message: err.message });
  }
};

function lambdaResponse(statusCode, body) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
      "Access-Control-Allow-Methods": "OPTIONS,POST,GET"
    },
    body: JSON.stringify(body)
  };
}
