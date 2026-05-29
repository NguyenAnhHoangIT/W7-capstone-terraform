const http = require("http");

function makeRequest(url, method, data = null) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const options = {
      hostname: u.hostname,
      port: u.port,
      path: u.pathname,
      method: method,
      headers: {
        "Content-Type": "application/json"
      }
    };

    const req = http.request(options, (res) => {
      let body = "";
      res.on("data", (chunk) => body += chunk);
      res.on("end", () => {
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          resolve(body);
        }
      });
    });

    req.on("error", (e) => reject(e));

    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

async function runTests() {
  console.log("=========================================");
  console.log("Starting Backend Verification Tests...");
  console.log("=========================================\n");

  const chatbotUrl = "http://localhost:3001";
  const quizUrl = "http://localhost:3002";

  try {
    // -------------------------------------------------------------
    // Test 1: Start Quiz Room
    // -------------------------------------------------------------
    console.log("[Test 1] POST /quiz/start - Initializing battle session...");
    const startRes = await makeRequest(`${quizUrl}/quiz/start`, "POST", {
      roomId: "test-battle-room",
      difficulty: "medium"
    });

    console.log("Response:", JSON.stringify(startRes, null, 2));
    
    // Assert initial state rules in doc.md
    if (startRes.bossName !== "Deep dark fantasy") throw new Error("Mismatched Boss Name. Expected: 'Deep dark fantasy'");
    if (startRes.bossHp !== 1000) throw new Error("Mismatched Boss HP. Expected: 1000");
    if (startRes.playerHp !== 100) throw new Error("Mismatched Player HP. Expected: 100");
    console.log("✔ Test 1 PASS: Boss 'Deep dark fantasy' has 1000 HP, Player has 100 HP.\n");

    // Grab first question details
    const firstQ = startRes.firstQuestion;
    console.log("First Question details:", JSON.stringify(firstQ, null, 2));

    // -------------------------------------------------------------
    // Test 2: Submit Correct Answer for first question (q1 - easy difficulty)
    // -------------------------------------------------------------
    console.log(`\n[Test 2] POST /quiz/submit - Submitting correct answer for ${firstQ.questionId} (${firstQ.difficulty} difficulty)...`);
    // q1 correct answer index is 0
    const submitCorrectRes = await makeRequest(`${quizUrl}/quiz/submit`, "POST", {
      roomId: "test-battle-room",
      questionId: firstQ.questionId,
      answerIndex: 0
    });

    console.log("Response:", JSON.stringify(submitCorrectRes, null, 2));

    // Assert correct answer deals 50 damage to Boss (since difficulty is easy)
    if (!submitCorrectRes.isCorrect) throw new Error("Expected answer to be marked correct.");
    if (submitCorrectRes.damageDealt !== 50) throw new Error("Expected 50 damage dealt for Correct Easy question.");
    if (submitCorrectRes.bossHp !== 950) throw new Error("Expected Boss HP to decrease to 950.");
    if (submitCorrectRes.playerHp !== 100) throw new Error("Expected Player HP to remain at 100.");
    console.log("✔ Test 2 PASS: Correct Easy question dealt exactly 50 damage to Boss.\n");

    // Grab second question
    const secondQ = submitCorrectRes.nextQuestion;
    console.log("Second Question details:", JSON.stringify(secondQ, null, 2));

    // -------------------------------------------------------------
    // Test 3: Submit Incorrect Answer for second question (q2 - easy difficulty)
    // -------------------------------------------------------------
    console.log(`\n[Test 3] POST /quiz/submit - Submitting incorrect answer for ${secondQ.questionId} (${secondQ.difficulty} difficulty)...`);
    // q2 correct answer index is 2, submitting index 1 (incorrect)
    const submitIncorrectRes = await makeRequest(`${quizUrl}/quiz/submit`, "POST", {
      roomId: "test-battle-room",
      questionId: secondQ.questionId,
      answerIndex: 1
    });

    console.log("Response:", JSON.stringify(submitIncorrectRes, null, 2));

    // Assert wrong answer on easy question inflicts 10 counter-attack damage to Player
    if (submitIncorrectRes.isCorrect) throw new Error("Expected answer to be marked incorrect.");
    if (submitIncorrectRes.damageReceived !== 10) throw new Error("Expected 10 counter-damage received for Incorrect Easy question.");
    if (submitIncorrectRes.bossHp !== 950) throw new Error("Expected Boss HP to remain at 950.");
    if (submitIncorrectRes.playerHp !== 90) throw new Error("Expected Player HP to decrease to 90.");
    console.log("✔ Test 3 PASS: Incorrect Easy question inflicted exactly 10 counter-damage to Player.\n");

    // -------------------------------------------------------------
    // Test 4: Chatbot Conversation response
    // -------------------------------------------------------------
    console.log("[Test 4] POST /chat - Chatbot interaction...");
    const chatRes = await makeRequest(`${chatbotUrl}/chat`, "POST", {
      sessionId: "session-123",
      message: "Hello! Tell me about the battle mode."
    });

    console.log("Response:", JSON.stringify(chatRes, null, 2));
    if (chatRes.role !== "bot") throw new Error("Mismatched response format.");
    console.log("✔ Test 4 PASS: Chatbot conversation matches structural output.\n");

    // -------------------------------------------------------------
    // Test 5: Chatbot Generate Quiz from Document Context
    // -------------------------------------------------------------
    console.log("[Test 5] POST /chat/generate-quiz - Mixed difficulty quiz generation...");
    const quizGenRes = await makeRequest(`${chatbotUrl}/chat/generate-quiz`, "POST", {
      sessionId: "session-123",
      count: 3
    });

    console.log("Response:", JSON.stringify(quizGenRes, null, 2));
    if (!quizGenRes.questions || !Array.isArray(quizGenRes.questions)) throw new Error("Mismatched quiz generation structure.");
    
    // Verify dynamic model-driven difficulties are set per question
    quizGenRes.questions.forEach((q, index) => {
      console.log(`Question ${index + 1}: "${q.text}" | AI Selected Difficulty: [${q.difficulty.toUpperCase()}]`);
      if (!["easy", "medium", "hard"].includes(q.difficulty.toLowerCase())) {
        throw new Error(`Invalid dynamic difficulty in generated question: ${q.difficulty}`);
      }
    });
    console.log("✔ Test 5 PASS: Quiz generation successfully created mixed-difficulty questions.\n");

    console.log("=========================================");
    console.log("ALL TESTS COMPLETED SUCCESSFULLY! ✔");
    console.log("=========================================");

  } catch (err) {
    console.error("\n❌ Verification Test Failed:", err);
    process.exit(1);
  }
}

runTests();
