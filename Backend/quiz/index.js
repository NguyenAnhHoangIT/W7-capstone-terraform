const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const db = require("./services/dynamodb");
const { DEFAULT_QUESTIONS } = require("./questions");
const secrets = require("./services/secrets");

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors());
app.use(express.json());

/**
 * Route: POST /quiz/start
 * Initializes a new battle session.
 * Integrates optional AI-generated questions from the Chatbot microservice.
 */
app.post("/quiz/start", async (req, res) => {
  try {
    const { roomId, difficulty, quizQuestions } = req.body;
    
    const activeRoomId = roomId || crypto.randomBytes(8).toString("hex");
    const activeDifficulty = difficulty || "medium";

    console.log(`[/quiz/start] Initializing room: ${activeRoomId}, Difficulty: ${activeDifficulty}`);

    let questionsToUse = DEFAULT_QUESTIONS;
    if (quizQuestions && Array.isArray(quizQuestions) && quizQuestions.length > 0) {
      console.log(`[/quiz/start] Using AI-generated quiz questions (${quizQuestions.length} items) for this room.`);
      questionsToUse = quizQuestions;
    }

    // Calculate balanced dynamic Boss HP based on the question difficulties
    const maxPossibleDamage = questionsToUse.reduce((acc, q) => {
      const diff = (q.difficulty || "medium").toLowerCase();
      if (diff === "easy") return acc + 50;
      if (diff === "hard") return acc + 150;
      return acc + 100; // medium is 100
    }, 0);
    // Boss can be defeated if player answers ~80% of the questions correctly (or equivalent damage)
    const calculatedBossHp = Math.max(100, Math.round(maxPossibleDamage * 0.8));

    const initialRoomState = {
      roomId: activeRoomId,
      bossName: "Deep dark fantasy", // Cố định boss là Deep dark fantasy
      bossMaxHp: calculatedBossHp,  // Máu tối đa được tính toán động
      bossHp: calculatedBossHp,     // Máu hiện tại động
      bossImageUrl: "/assets/boss 1.gif", // S3 migrated boss asset URL
      playerMaxHp: 100,              // Máu nhân vật user mặc định 100
      playerHp: 100,
      roomDifficulty: activeDifficulty,
      currentQuestionIdx: 0,
      questions: questionsToUse,
      userAnswers: {},
      status: "ACTIVE"
    };

    await db.saveRoom(activeRoomId, initialRoomState);

    const sanitizedQuestions = questionsToUse.map(q => ({
      questionId: q.questionId,
      text: q.text,
      options: q.options,
      difficulty: q.difficulty
    }));

    return res.status(200).json({
      roomId: activeRoomId,
      bossName: initialRoomState.bossName,
      bossMaxHp: initialRoomState.bossMaxHp,
      bossHp: initialRoomState.bossHp,
      bossImageUrl: initialRoomState.bossImageUrl, // S3 migrated boss asset URL
      playerMaxHp: initialRoomState.playerMaxHp,
      playerHp: initialRoomState.playerHp,
      status: initialRoomState.status,
      currentQuestionIdx: 0,
      totalQuestions: sanitizedQuestions.length,
      firstQuestion: sanitizedQuestions[0]
    });
  } catch (err) {
    console.error("Error starting quiz session:", err);
    return res.status(500).json({ error: "Internal server error", message: err.message });
  }
});

/**
 * Route: POST /quiz/submit
 * Compares selected answer, calculates dynamic damage, counter-attacks, updates state and checks game status
 */
app.post("/quiz/submit", async (req, res) => {
  try {
    const { roomId, questionId, answerIndex } = req.body;

    if (!roomId) {
      return res.status(400).json({ error: "Missing required parameter: roomId" });
    }
    if (!questionId) {
      return res.status(400).json({ error: "Missing required parameter: questionId" });
    }
    if (answerIndex === undefined || answerIndex === null) {
      return res.status(400).json({ error: "Missing required parameter: answerIndex" });
    }

    const roomState = await db.getRoom(roomId);
    if (!roomState) {
      return res.status(404).json({ error: `Room session not found: ${roomId}` });
    }

    if (roomState.status !== "ACTIVE") {
      return res.status(400).json({ error: "Battle has already ended.", status: roomState.status });
    }

    const questions = roomState.questions;
    const currentQ = questions.find(q => q.questionId === questionId);

    if (!currentQ) {
      return res.status(400).json({ error: `QuestionId ${questionId} not found in this quiz session.` });
    }

    const isCorrect = parseInt(answerIndex) === currentQ.answer;
    const qDifficulty = (currentQ.difficulty || "medium").toLowerCase();

    let damageDealt = 0;   
    let damageReceived = 0; 

    if (isCorrect) {
      if (qDifficulty === "easy") {
        damageDealt = 50;
      } else if (qDifficulty === "medium") {
        damageDealt = 100;
      } else if (qDifficulty === "hard") {
        damageDealt = 150;
      }
      roomState.bossHp = Math.max(0, roomState.bossHp - damageDealt);
    } else {
      if (qDifficulty === "easy") {
        damageReceived = 10;
      } else if (qDifficulty === "medium") {
        damageReceived = 20;
      } else if (qDifficulty === "hard") {
        damageReceived = 30;
      }
      roomState.playerHp = Math.max(0, roomState.playerHp - damageReceived);
    }

    roomState.userAnswers[questionId] = parseInt(answerIndex);
    roomState.currentQuestionIdx += 1;

    if (roomState.bossHp <= 0) {
      roomState.status = "WON";
    } else if (roomState.playerHp <= 0) {
      roomState.status = "LOST";
    } else if (roomState.currentQuestionIdx >= questions.length) {
      roomState.status = roomState.bossHp > 0 ? "LOST" : "WON";
    }

    await db.saveRoom(roomId, roomState);

    let nextQuestion = null;
    if (roomState.status === "ACTIVE" && roomState.currentQuestionIdx < questions.length) {
      const nextQ = questions[roomState.currentQuestionIdx];
      nextQuestion = {
        questionId: nextQ.questionId,
        text: nextQ.text,
        options: nextQ.options,
        difficulty: nextQ.difficulty
      };
    }

    return res.status(200).json({
      isCorrect,
      correctAnswerIndex: currentQ.answer,
      damageDealt,
      damageReceived,
      bossHp: roomState.bossHp,
      playerHp: roomState.playerHp,
      status: roomState.status,
      currentQuestionIdx: roomState.currentQuestionIdx,
      nextQuestion
    });
  } catch (err) {
    console.error("Error submitting quiz answer:", err);
    return res.status(500).json({ error: "Internal server error", message: err.message });
  }
});

app.get("/health", async (req, res) => {
  try {
    const creds = await secrets.getDatabaseCredentials();
    return res.status(200).json({ 
      status: "healthy", 
      service: "quiz-microservice",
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
    console.log(`Quiz Microservice listening on port ${PORT}`);
    console.log(`===================================================`);
  });
}

// AWS Lambda Handler
exports.handler = async (event) => {
  // Handle EventBridge warmup pings immediately to avoid database/LLM overheads
  if (event.ping === true || event.source === "aws.events") {
    console.log("[Warm-up] Quiz Lambda is warmed up successfully!");
    return { statusCode: 200, body: JSON.stringify({ status: "warmed" }) };
  }

  // Handle CORS preflight OPTIONS requests defensively (supports HTTP API v2 & REST API v1 payloads)
  const httpMethod = event.requestContext?.http?.method || event.httpMethod || "";
  if (httpMethod.toUpperCase() === "OPTIONS") {
    console.log("[CORS Defensive Bypass] Quiz Lambda intercepted OPTIONS request.");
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

  console.log("Quiz Lambda trigger event:", JSON.stringify(event));
  try {

    const path = event.rawPath || (event.requestContext && event.requestContext.http && event.requestContext.http.path) || "";

    let body = {};
    if (event.body) {
      const decodedBody = event.isBase64Encoded 
        ? Buffer.from(event.body, "base64").toString("utf-8") 
        : event.body;
      body = JSON.parse(decodedBody);
    }

    // Extract Cognito User Identity from token claims if available
    let cognitoUserId = "";
    if (event.requestContext && event.requestContext.authorizer && event.requestContext.authorizer.jwt && event.requestContext.authorizer.jwt.claims) {
      cognitoUserId = event.requestContext.authorizer.jwt.claims.email || event.requestContext.authorizer.jwt.claims.sub || "";
      console.log(`[Cognito Security] Extracted authenticated Cognito User for Room: ${cognitoUserId}`);
    }

    // Route: /quiz/start
    if (path.includes("/quiz/start")) {
      const { roomId, difficulty, quizQuestions } = body;
      const activeRoomId = roomId || crypto.randomBytes(8).toString("hex");
      const activeDifficulty = difficulty || "medium";

      let questionsToUse = DEFAULT_QUESTIONS;
      if (quizQuestions && Array.isArray(quizQuestions) && quizQuestions.length > 0) {
        questionsToUse = quizQuestions;
      }

      // Calculate balanced dynamic Boss HP based on the question difficulties
      const maxPossibleDamage = questionsToUse.reduce((acc, q) => {
        const diff = (q.difficulty || "medium").toLowerCase();
        if (diff === "easy") return acc + 50;
        if (diff === "hard") return acc + 150;
        return acc + 100; // medium is 100
      }, 0);
      const calculatedBossHp = Math.max(100, Math.round(maxPossibleDamage * 0.8));

      const initialRoomState = {
        roomId: activeRoomId,
        userId: cognitoUserId || "anonymous", // Store the Cognito User ID!
        bossName: "Deep dark fantasy",
        bossMaxHp: calculatedBossHp,
        bossHp: calculatedBossHp,
        bossImageUrl: "/assets/boss 1.gif", // S3 migrated boss asset URL
        playerMaxHp: 100,
        playerHp: 100,
        roomDifficulty: activeDifficulty,
        currentQuestionIdx: 0,
        questions: questionsToUse,
        userAnswers: {},
        status: "ACTIVE"
      };

      await db.saveRoom(activeRoomId, initialRoomState);

      const sanitizedQuestions = questionsToUse.map(q => ({
        questionId: q.questionId,
        text: q.text,
        options: q.options,
        difficulty: q.difficulty
      }));

      return lambdaResponse(200, {
        roomId: activeRoomId,
        bossName: initialRoomState.bossName,
        bossMaxHp: initialRoomState.bossMaxHp,
        bossHp: initialRoomState.bossHp,
        bossImageUrl: initialRoomState.bossImageUrl, // S3 migrated boss asset URL
        playerMaxHp: initialRoomState.playerMaxHp,
        playerHp: initialRoomState.playerHp,
        status: initialRoomState.status,
        currentQuestionIdx: 0,
        totalQuestions: sanitizedQuestions.length,
        firstQuestion: sanitizedQuestions[0]
      });
    }

    // Route: /quiz/submit
    if (path.includes("/quiz/submit")) {
      const { roomId, questionId, answerIndex } = body;

      if (!roomId || !questionId || answerIndex === undefined) {
        return lambdaResponse(400, { error: "Missing required parameters" });
      }

      const roomState = await db.getRoom(roomId);
      if (!roomState) {
        return lambdaResponse(404, { error: `Room not found: ${roomId}` });
      }

      if (roomState.status !== "ACTIVE") {
        return lambdaResponse(400, { error: "Battle has already ended.", status: roomState.status });
      }

      const questions = roomState.questions;
      const currentQ = questions.find(q => q.questionId === questionId);

      if (!currentQ) {
        return lambdaResponse(400, { error: `QuestionId ${questionId} not found.` });
      }

      const isCorrect = parseInt(answerIndex) === currentQ.answer;
      const qDifficulty = (currentQ.difficulty || "medium").toLowerCase();

      let damageDealt = 0;   
      let damageReceived = 0; 

      if (isCorrect) {
        if (qDifficulty === "easy") {
          damageDealt = 50;
        } else if (qDifficulty === "medium") {
          damageDealt = 100;
        } else if (qDifficulty === "hard") {
          damageDealt = 150;
        }
        roomState.bossHp = Math.max(0, roomState.bossHp - damageDealt);
      } else {
        if (qDifficulty === "easy") {
          damageReceived = 10;
        } else if (qDifficulty === "medium") {
          damageReceived = 20;
        } else if (qDifficulty === "hard") {
          damageReceived = 30;
        }
        roomState.playerHp = Math.max(0, roomState.playerHp - damageReceived);
      }

      roomState.userAnswers[questionId] = parseInt(answerIndex);
      roomState.currentQuestionIdx += 1;

      if (roomState.bossHp <= 0) {
        roomState.status = "WON";
      } else if (roomState.playerHp <= 0) {
        roomState.status = "LOST";
      } else if (roomState.currentQuestionIdx >= questions.length) {
        roomState.status = roomState.bossHp > 0 ? "LOST" : "WON";
      }

      await db.saveRoom(roomId, roomState);

      let nextQuestion = null;
      if (roomState.status === "ACTIVE" && roomState.currentQuestionIdx < questions.length) {
        const nextQ = questions[roomState.currentQuestionIdx];
        nextQuestion = {
          questionId: nextQ.questionId,
          text: nextQ.text,
          options: nextQ.options,
          difficulty: nextQ.difficulty
        };
      }

      return lambdaResponse(200, {
        isCorrect,
        correctAnswerIndex: currentQ.answer,
        damageDealt,
        damageReceived,
        bossHp: roomState.bossHp,
        playerHp: roomState.playerHp,
        status: roomState.status,
        currentQuestionIdx: roomState.currentQuestionIdx,
        nextQuestion
      });
    }

    if (path.includes("/health")) {
      const creds = await secrets.getDatabaseCredentials();
      return lambdaResponse(200, { 
        status: "healthy", 
        service: "quiz-lambda",
        databaseCredentials: {
          username: creds.DB_USER,
          password: creds.DB_PASSWORD ? "********" : "not-found",
          apiKey: creds.API_KEY ? "********" : "not-found"
        }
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
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Methods": "OPTIONS,POST,GET"
    },
    body: JSON.stringify(body)
  };
}
