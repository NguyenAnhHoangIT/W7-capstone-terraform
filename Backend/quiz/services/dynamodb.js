const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, PutCommand, GetCommand } = require("@aws-sdk/lib-dynamodb");

const REGION = process.env.AWS_REGION || "ap-southeast-1";
const TABLE_NAME = process.env.DDB_ROOMS || "W7Capstone-quiz-rooms";

let docClient = null;
let useLocalFallback = false;

// Local In-Memory Database for offline local development
const inMemoryStore = {};

try {
  const client = new DynamoDBClient({ 
    region: REGION,
    maxAttempts: 1, // Fail fast on local run
  });
  docClient = DynamoDBDocumentClient.from(client);
  console.log("DynamoDB client initialized successfully for Quiz Service.");
} catch (err) {
  console.warn("Unable to initialize real DynamoDB Client for Quiz. Falling back to local in-memory storage.");
  useLocalFallback = true;
}

/**
 * Save/Create a new battle room session state
 */
async function saveRoom(roomId, roomState) {
  // Sync to local memory
  inMemoryStore[roomId] = { ...roomState };

  if (useLocalFallback || !docClient) {
    console.log(`[Local Quiz Store] Saved/Created RoomId: ${roomId}`);
    return roomState;
  }

  try {
    const command = new PutCommand({
      TableName: TABLE_NAME,
      Item: {
        RoomId: roomId,
        UserId: roomState.userId || "anonymous",
        BossName: roomState.bossName,
        BossMaxHp: roomState.bossMaxHp,
        BossHp: roomState.bossHp,
        BossImageUrl: roomState.bossImageUrl, // Save S3 migrated boss asset URL
        PlayerMaxHp: roomState.playerMaxHp,
        PlayerHp: roomState.playerHp,
        RoomDifficulty: roomState.roomDifficulty,
        CurrentQuestionIdx: roomState.currentQuestionIdx,
        Questions: roomState.questions,
        UserAnswers: roomState.userAnswers,
        Status: roomState.status,
        CreatedAt: new Date().toISOString()
      }
    });
    await docClient.send(command);
    return roomState;
  } catch (err) {
    console.error("Failed to save room to DynamoDB:", err.message);
    return roomState;
  }
}

/**
 * Retrieve an existing battle room state
 */
async function getRoom(roomId) {
  if (useLocalFallback || !docClient) {
    console.log(`[Local Quiz Store] Fetching RoomId: ${roomId}`);
    return inMemoryStore[roomId] || null;
  }

  try {
    const command = new GetCommand({
      TableName: TABLE_NAME,
      Key: {
        RoomId: roomId
      }
    });
    const result = await docClient.send(command);
    if (!result.Item) {
      // Check if it exists in local memory as secondary fallback
      return inMemoryStore[roomId] || null;
    }
    const item = result.Item;
    // Map database properties back to JS casing
    return {
      roomId: item.RoomId,
      userId: item.UserId || "anonymous",
      bossName: item.BossName,
      bossMaxHp: item.BossMaxHp,
      bossHp: item.BossHp,
      bossImageUrl: item.BossImageUrl, // Retrieve S3 migrated boss asset URL
      playerMaxHp: item.PlayerMaxHp,
      playerHp: item.PlayerHp,
      roomDifficulty: item.RoomDifficulty,
      currentQuestionIdx: item.CurrentQuestionIdx,
      questions: item.Questions,
      userAnswers: item.UserAnswers,
      status: item.Status
    };
  } catch (err) {
    console.error("Failed to fetch room from DynamoDB, checking local store:", err.message);
    return inMemoryStore[roomId] || null;
  }
}

module.exports = {
  saveRoom,
  getRoom
};
