const { S3Client, GetObjectCommand, PutObjectCommand } = require("@aws-sdk/client-s3");
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, PutCommand } = require("@aws-sdk/lib-dynamodb");
const { TextractClient, StartDocumentAnalysisCommand, GetDocumentAnalysisCommand } = require("@aws-sdk/client-textract");
const { BedrockAgentClient, StartIngestionJobCommand, ListKnowledgeBasesCommand, ListDataSourcesCommand } = require("@aws-sdk/client-bedrock-agent");
const pdfParse = require("pdf-parse");

const REGION = process.env.AWS_REGION || "ap-southeast-1";
const DDB_TABLE = process.env.DDB_CONTEXT_TABLE; // Injected via Terraform
const CLEAN_BUCKET = process.env.S3_CLEAN_BUCKET; // Injected via Terraform for 2-S3-bucket architecture


const s3Client = new S3Client({ region: REGION });
const ddbClient = new DynamoDBClient({ region: REGION });
const dbDocClient = DynamoDBDocumentClient.from(ddbClient);
const textractClient = new TextractClient({ region: REGION });
const bedrockAgent = new BedrockAgentClient({ region: REGION });

// Helper to convert readable stream to Buffer
function streamToBuffer(stream) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on("data", (chunk) => chunks.push(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

// Reconstruct structured paragraphs and markdown tables from Amazon Textract blocks
function reconstructTextAndTables(blocks) {
  if (!blocks || blocks.length === 0) return "";

  const blockMap = {};
  blocks.forEach(b => {
    blockMap[b.Id] = b;
  });

  const lines = [];
  const processedBlockIds = new Set();

  // 1. Process and format TABLE blocks first
  blocks.forEach(block => {
    if (block.BlockType === "TABLE") {
      processedBlockIds.add(block.Id);
      const cells = [];
      let maxRow = 0;
      let maxCol = 0;

      if (block.Relationships) {
        block.Relationships.forEach(rel => {
          if (rel.Type === "CHILD") {
            rel.Ids.forEach(childId => {
              const cellBlock = blockMap[childId];
              if (cellBlock && cellBlock.BlockType === "CELL") {
                processedBlockIds.add(childId);
                const rowIndex = cellBlock.RowIndex - 1;
                const colIndex = cellBlock.ColumnIndex - 1;
                maxRow = Math.max(maxRow, rowIndex);
                maxCol = Math.max(maxCol, colIndex);

                let cellText = "";
                if (cellBlock.Relationships) {
                  cellBlock.Relationships.forEach(cRel => {
                    if (cRel.Type === "CHILD") {
                      cRel.Ids.forEach(wordId => {
                        const wordBlock = blockMap[wordId];
                        if (wordBlock && wordBlock.BlockType === "WORD") {
                          processedBlockIds.add(wordId);
                          cellText += wordBlock.Text + " ";
                        }
                      });
                    }
                  });
                }
                cells.push({ row: rowIndex, col: colIndex, text: cellText.trim() });
              }
            });
          }
        });
      }

      if (cells.length > 0) {
        const grid = Array.from({ length: maxRow + 1 }, () => Array(maxCol + 1).fill(""));
        cells.forEach(c => {
          grid[c.row][c.col] = c.text;
        });

        const markdownTableLines = [];
        grid.forEach((row, rIdx) => {
          markdownTableLines.push("| " + row.join(" | ") + " |");
          if (rIdx === 0) {
            markdownTableLines.push("| " + row.map(() => "---").join(" | ") + " |");
          }
        });

        lines.push("\n[BẢNG BIỂU ĐÃ TRÍCH XUẤT]\n" + markdownTableLines.join("\n") + "\n");
      }
    }
  });

  // 2. Reconstruct normal lines of text
  blocks.forEach(block => {
    if (block.BlockType === "LINE") {
      let isPartOfTable = false;
      if (block.Relationships) {
        isPartOfTable = block.Relationships.some(rel => 
          rel.Ids.some(id => processedBlockIds.has(id))
        );
      }
      if (!isPartOfTable) {
        lines.push(block.Text);
      }
    }
  });

  return lines.join("\n");
}

// Asynchronously poll Amazon Textract to parse multi-page slide documents
async function extractWithTextract(bucket, key) {
  console.log(`[Textract Async] Starting document analysis for s3://${bucket}/${key}...`);
  
  const startRes = await textractClient.send(new StartDocumentAnalysisCommand({
    DocumentLocation: {
      S3Object: {
        Bucket: bucket,
        Name: key
      }
    },
    FeatureTypes: ["TABLES", "LAYOUT"]
  }));

  const jobId = startRes.JobId;
  console.log(`[Textract Async] Job successfully started. JobId: ${jobId}`);

  // Polling loop (Max 25 attempts * 2 seconds = 50 seconds total wait time)
  let attempts = 0;
  while (attempts < 25) {
    attempts++;
    console.log(`[Textract Async] Polling job status (Attempt ${attempts}/25)...`);
    await new Promise(resolve => setTimeout(resolve, 2000));

    const result = await textractClient.send(new GetDocumentAnalysisCommand({ JobId: jobId }));
    const status = result.JobStatus;
    
    if (status === "SUCCEEDED") {
      console.log(`[Textract Async] Job SUCCEEDED. Retrieving parsed blocks...`);
      let blocks = result.Blocks || [];
      let nextToken = result.NextToken;
      
      // Page through all blocks if results are paginated
      while (nextToken) {
        const nextResult = await textractClient.send(new GetDocumentAnalysisCommand({ JobId: jobId, NextToken: nextToken }));
        blocks = blocks.concat(nextResult.Blocks || []);
        nextToken = nextResult.NextToken;
      }
      
      return reconstructTextAndTables(blocks);
    } else if (status === "FAILED") {
      throw new Error(`Textract analysis failed: ${result.StatusMessage || "Unknown error"}`);
    }
  }

  throw new Error("Textract analysis timed out after 50 seconds.");
}

// Discovers active Bedrock Knowledge Base and triggers sync Ingestion Job
async function triggerKbSync(bucket) {
  let kbId = process.env.BEDROCK_KB_ID;

  try {
    if (!kbId) {
      console.log("[KB Discovery] BEDROCK_KB_ID env variable not set. Discovering active Knowledge Base...");
      const listKbRes = await bedrockAgent.send(new ListKnowledgeBasesCommand({ maxResults: 10 }));
      const kbs = listKbRes.knowledgeBaseSummaries || [];
      const match = kbs.find(k => k.name.includes("W7Capstone") || k.status === "ACTIVE");
      if (match) {
        kbId = match.knowledgeBaseId;
        console.log(`[KB Discovery] Automatically discovered Knowledge Base: "${match.name}" (ID: ${kbId})`);
      } else if (kbs.length > 0) {
        kbId = kbs[0].knowledgeBaseId;
        console.log(`[KB Discovery] Defaulted to first discovered Knowledge Base: "${kbs[0].name}" (ID: ${kbId})`);
      }
    }

    if (!kbId) {
      console.warn("[KB Discovery] No Knowledge Bases found on this AWS account. Skipping sync.");
      return;
    }

    console.log(`[KB Sync] Fetching Data Sources for Knowledge Base: ${kbId}...`);
    const listDsRes = await bedrockAgent.send(new ListDataSourcesCommand({ knowledgeBaseId: kbId, maxResults: 5 }));
    const dataSources = listDsRes.dataSourceSummaries || [];
    if (dataSources.length === 0) {
      console.warn(`[KB Sync] No Data Sources found for Knowledge Base ${kbId}. Skipping sync.`);
      return;
    }

    const dataSourceId = dataSources[0].dataSourceId;
    console.log(`[KB Sync] Discovered Data Source: "${dataSources[0].name}" (ID: ${dataSourceId})`);

    console.log(`[KB Sync] Triggering StartIngestionJob for KB: ${kbId}, DS: ${dataSourceId}...`);
    const syncRes = await bedrockAgent.send(new StartIngestionJobCommand({
      knowledgeBaseId: kbId,
      dataSourceId: dataSourceId,
      clientToken: `sync-${Date.now()}`
    }));
    
    console.log(`[KB Sync Success] Ingestion job started: ${syncRes.ingestionJob.ingestionJobId} (Status: ${syncRes.ingestionJob.status})`);
  } catch (err) {
    console.error("[KB Sync Error] Failed to auto-sync Knowledge Base:", err.message);
  }
}

exports.handler = async (event) => {
  console.log("Extractor Lambda triggered with event:", JSON.stringify(event));

  try {
    if (!event.Records || event.Records.length === 0) {
      console.warn("No S3 records found in event payload.");
      return { status: "ignored" };
    }

    const record = event.Records[0];
    const bucket = record.s3.bucket.name;
    const key = decodeURIComponent(record.s3.object.key.replace(/\+/g, " "));

    // Safety check: Bypass processing if the event was triggered by our own processed-context files
    if (key.startsWith("processed-context/")) {
      console.log(`[S3 Self-Trigger Check] Skipping key "${key}" to prevent loop.`);
      return { status: "ignored" };
    }

    console.log(`[S3 Trigger] Processing bucket: "${bucket}", key: "${key}"`);

    // Fetch raw document/slide from S3
    const getCommand = new GetObjectCommand({ Bucket: bucket, Key: key });
    const s3Response = await s3Client.send(getCommand);
    const fileBuffer = await streamToBuffer(s3Response.Body);

    // Extract SessionId and filename from the key (Naming format: uploads/session-<id>-<filename>)
    const filenameWithSession = key.replace("uploads/", "");
    
    let sessionId = "default-session";
    let originalFilename = filenameWithSession;

    if (filenameWithSession.includes("-")) {
      const parts = filenameWithSession.split("-");
      if (filenameWithSession.startsWith("session-") && parts.length > 2) {
        sessionId = parts[0] + "-" + parts[1];
        originalFilename = parts.slice(2).join("-");
      } else {
        const dashIndex = filenameWithSession.indexOf("-");
        sessionId = filenameWithSession.substring(0, dashIndex);
        originalFilename = filenameWithSession.substring(dashIndex + 1);
      }
    }

    console.log(`[Extractor Parsing] Resolved SessionId/User ID: "${sessionId}", Filename: "${originalFilename}"`);

    let extractedText = "";
    let isLayoutHeavy = false;

    if (key.endsWith(".pdf")) {
      console.log(`[pdf-parse] Parsing PDF file: ${originalFilename}`);
      const pdfData = await pdfParse(fileBuffer);
      const rawText = pdfData.text || "";
      const numPages = pdfData.numpages || 1;

      // Text Density Analysis: Trigger Textract if character-per-page average is low (< 100)
      const textDensity = rawText.length / numPages;
      console.log(`[Text Density Check] Total length: ${rawText.length}, Pages: ${numPages}, Average characters/page: ${textDensity.toFixed(2)}`);

      if (textDensity < 100) {
        console.log(`[Hybrid Pipeline] Sparse text density detected (< 100 chars/page). Routing to Textract Fallback Path!`);
        isLayoutHeavy = true;
        extractedText = await extractWithTextract(bucket, key);
      } else {
        console.log(`[Hybrid Pipeline] Standard text density detected. Proceeding with standard pdf-parse.`);
        extractedText = rawText;
      }
    } else if (key.endsWith(".txt") || key.endsWith(".md") || key.endsWith(".json")) {
      console.log(`[text-parse] Reading text file: ${originalFilename}`);
      extractedText = fileBuffer.toString("utf-8");
    } else {
      console.warn(`[Unsupported Format] File format not natively extractable. Storing notification.`);
      extractedText = `Tài liệu: ${originalFilename}. Định dạng không được hỗ trợ để bóc tách tự động.`;
    }

    const targetBucket = CLEAN_BUCKET || bucket;

    // 1. Write Cleaned, Isolated Processed Text File to S3
    const processedTextKey = `processed-context/${sessionId}/${originalFilename}.txt`;
    console.log(`[S3 Storage] Writing processed text to s3://${targetBucket}/${processedTextKey}`);
    await s3Client.send(new PutObjectCommand({
      Bucket: targetBucket,
      Key: processedTextKey,
      Body: Buffer.from(extractedText, "utf-8"),
      ContentType: "text/plain; charset=utf-8"
    }));

    // 2. Write Bedrock User-Isolation Metadata File to S3
    const metadataKey = `processed-context/${sessionId}/${originalFilename}.txt.metadata.json`;
    const metadataPayload = {
      metadataAttributes: {
        userId: sessionId
      }
    };
    console.log(`[S3 Storage] Writing user-isolation metadata to s3://${targetBucket}/${metadataKey}`);
    await s3Client.send(new PutObjectCommand({
      Bucket: targetBucket,
      Key: metadataKey,
      Body: JSON.stringify(metadataPayload, null, 2),
      ContentType: "application/json"
    }));

    // 3. Keep Backwards Compatibility: Save context to DynamoDB
    if (DDB_TABLE) {
      console.log(`[DynamoDB Cache] Saving text to legacy table: "${DDB_TABLE}"`);
      await dbDocClient.send(
        new PutCommand({
          TableName: DDB_TABLE,
          Item: {
            SessionId: sessionId,
            ExtractedText: extractedText,
            Filename: originalFilename,
            UpdatedAt: new Date().toISOString()
          }
        })
      );
    }

    // 4. Trigger Bedrock Knowledge Base Ingestion Sync Job
    await triggerKbSync(bucket);

    console.log(`[Success] Process completed successfully for session: "${sessionId}".`);
    return { status: "success", sessionId, filename: originalFilename, isLayoutHeavy };

  } catch (err) {
    console.error("Extractor execution failed:", err);
    throw err;
  }
};
