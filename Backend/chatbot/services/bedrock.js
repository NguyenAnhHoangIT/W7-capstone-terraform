const { BedrockRuntimeClient, InvokeModelCommand } = require("@aws-sdk/client-bedrock-runtime");
const { BedrockAgentRuntimeClient, InvokeAgentCommand, RetrieveCommand } = require("@aws-sdk/client-bedrock-agent-runtime");
const { BedrockAgentClient, ListKnowledgeBasesCommand } = require("@aws-sdk/client-bedrock-agent");

const REGION = process.env.AWS_REGION || "ap-southeast-1";
const MODEL_ID = process.env.BEDROCK_MODEL_ID || "us.amazon.nova-pro-v1:0"; 

const AGENT_ID = process.env.BEDROCK_AGENT_ID;
const AGENT_ALIAS_ID = process.env.BEDROCK_AGENT_ALIAS_ID;

let bedrockClient = null;
let agentClient = null;
let agentRuntimeClient = null;
let agentDiscoveryClient = null;
let useLocalFallback = false;

try {
  bedrockClient = new BedrockRuntimeClient({
    region: REGION,
    maxAttempts: 1, // Fail fast on local runs
  });
  agentClient = new BedrockAgentRuntimeClient({
    region: REGION,
    maxAttempts: 1,
  });
  agentRuntimeClient = new BedrockAgentRuntimeClient({ region: REGION });
  agentDiscoveryClient = new BedrockAgentClient({ region: REGION });
  console.log("Bedrock Clients and Agent Runtimes initialized successfully.");
} catch (err) {
  console.warn("Unable to initialize real Bedrock Clients. Falling back to local offline mock LLM.");
  useLocalFallback = true;
}

let discoveredKbId = null;

// Programmatically resolve active Knowledge Base ID
async function getKbId() {
  if (process.env.BEDROCK_KB_ID) return process.env.BEDROCK_KB_ID;
  if (discoveredKbId) return discoveredKbId;

  try {
    console.log("[KB Discovery] BEDROCK_KB_ID not set. Discovering active Knowledge Base...");
    const listRes = await agentDiscoveryClient.send(new ListKnowledgeBasesCommand({ maxResults: 10 }));
    const kbs = listRes.knowledgeBaseSummaries || [];
    const match = kbs.find(k => k.name.includes("W7Capstone") || k.status === "ACTIVE");
    if (match) {
      discoveredKbId = match.knowledgeBaseId;
      console.log(`[KB Discovery] Automatically discovered Knowledge Base: "${match.name}" (ID: ${discoveredKbId})`);
      return discoveredKbId;
    } else if (kbs.length > 0) {
      discoveredKbId = kbs[0].knowledgeBaseId;
      console.log(`[KB Discovery] Defaulted to first discovered Knowledge Base: "${kbs[0].name}" (ID: ${discoveredKbId})`);
      return discoveredKbId;
    }
  } catch (err) {
    console.error("[KB Discovery Error] Failed to discover Knowledge Bases:", err.message);
  }
  return null;
}

// Query S3 Vector store with strict userId metadata isolation filter to prevent leakage
async function retrieveKnowledgeBaseChunks(message, userId) {
  const kbId = await getKbId();
  if (!kbId) {
    console.warn("[KB Retrieve] No active Knowledge Base ID found. Skipping semantic retrieval.");
    return "";
  }

  console.log(`[KB Retrieve] Fetching semantic chunks for KB: ${kbId}, User: "${userId}", Query: "${message}"`);

  try {
    const command = new RetrieveCommand({
      knowledgeBaseId: kbId,
      retrievalQuery: { text: message },
      retrievalConfiguration: {
        vectorSearchConfiguration: {
          numberOfResults: 3,
          filter: {
            equals: {
              key: "userId",
              value: userId
            }
          }
        }
      }
    });

    const res = await agentRuntimeClient.send(command);
    const results = res.retrievalResults || [];
    console.log(`[KB Retrieve] Successfully retrieved ${results.length} chunks from S3 Vector store.`);

    if (results.length === 0) {
      return "";
    }

    const formattedChunks = results.map((result, idx) => {
      const location = result.location?.s3Location?.uri || "Tài liệu";
      const filename = location.substring(location.lastIndexOf("/") + 1);
      return `[TÀI LIỆU S3 VECTOR - TRÍCH XUẤT TỪ SLIDE: ${filename}]\n----------------------------------------\n${result.content?.text}\n----------------------------------------`;
    });

    return formattedChunks.join("\n\n");
  } catch (err) {
    console.error("[KB Retrieve Error] Failed to retrieve context from Bedrock KB:", err.message);
    return "";
  }
}

/**
 * Generate conversational response using Amazon Bedrock (via Agent if configured, else fallback to raw foundation model)
 */
async function generateResponse(message, history = [], documentContent = "", sessionId = "default-session") {
  const useDirectModel = process.env.USE_DIRECT_MODEL === "true" || !AGENT_ID || !AGENT_ALIAS_ID;
  
  if (useDirectModel && bedrockClient && !useLocalFallback) {
    try {
      console.log(`[Bedrock Direct Model] Invoking raw Foundation Model: "${MODEL_ID || "us.amazon.nova-pro-v1:0"}"`);
      
      // 1. Query secure S3 Vector KB with user isolation filter
      let vectorContext = "";
      if (sessionId) {
        vectorContext = await retrieveKnowledgeBaseChunks(message, sessionId);
      }

      // 2. Build high-fidelity unified prompt context
      let combinedContent = "";
      if (vectorContext) {
        combinedContent += `[Tài liệu S3 Vector RAG - Đã bảo mật & cách ly theo User ID]:\n${vectorContext}\n\n`;
      }
      if (documentContent) {
        combinedContent += `[Tài liệu Legacy Cache]:\n${documentContent}`;
      }
      if (!combinedContent) {
        combinedContent = "Không có tài liệu nào được chọn.";
      }

      const systemPrompt = `Bạn là trợ lý học tập AI Study Buddy của hệ thống HexaBrain. 
Hãy giúp học sinh ôn tập bằng cách trả lời câu hỏi dựa trên tài liệu bài giảng dưới đây và lịch sử cuộc trò chuyện.

Yêu cầu cực kỳ quan trọng:
1. Hãy trả lời chính xác, chi tiết, dễ hiểu bằng Tiếng Việt dựa vào nội dung tài liệu học tập được cung cấp.
2. Nếu câu hỏi không liên quan đến tài liệu bài giảng, hãy giải đáp một cách thông thái dựa trên kiến thức học thuật tổng quan.
3. Lịch sử trò chuyện được cung cấp để giữ ngữ cảnh câu chuyện, hãy tham khảo khi cần thiết.

Nội dung tài liệu học tập:
=======
${combinedContent}
=======
`;

      let payload = {};
      const modelId = MODEL_ID || "us.amazon.nova-pro-v1:0";

      if (modelId.includes("nova")) {
        const messages = [];
        if (history && history.length > 0) {
          history.forEach(h => {
            messages.push({
              role: h.role === "user" ? "user" : "assistant",
              content: [{ text: h.text }]
            });
          });
        }
        messages.push({
          role: "user",
          content: [{ text: message }]
        });

        payload = {
          system: [{ text: systemPrompt }],
          inferenceConfig: {
            max_new_tokens: 1500,
            temperature: 0.5
          },
          messages: messages
        };
      } else {
        const messages = [];
        if (history && history.length > 0) {
          history.forEach(h => {
            messages.push({
              role: h.role === "user" ? "user" : "assistant",
              content: h.text
            });
          });
        }
        messages.push({
          role: "user",
          content: message
        });

        payload = {
          anthropic_version: "bedrock-2023-05-31",
          max_tokens: 1500,
          system: systemPrompt,
          messages: messages,
          temperature: 0.5
        };
      }

      const command = new InvokeModelCommand({
        modelId: modelId,
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify(payload)
      });

      const response = await bedrockClient.send(command);
      const responseBody = JSON.parse(new TextDecoder().decode(response.body));
      
      let rawText = "";
      if (modelId.includes("nova")) {
        rawText = responseBody.output.message.content[0].text;
      } else {
        rawText = responseBody.content[0].text;
      }

      return rawText.trim();
    } catch (err) {
      console.error("[Bedrock Direct Model Error] Invocation failed, falling back to local offline mock:", err.message);
    }
  }

  // If Bedrock Agent is enabled and we are not forcing direct model invocation:
  if (AGENT_ID && AGENT_ALIAS_ID && agentClient && !useLocalFallback) {
    try {
      console.log(`[Bedrock Agent] Invoking Agent: "${AGENT_ID}" (Alias: "${AGENT_ALIAS_ID}") for Session: "${sessionId}"`);
      
      const cleanSessionId = sessionId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) || "default-session";
      
      let agentInput = message;
      if (documentContent) {
        console.log(`[Bedrock Agent] Appending extracted document context of ${documentContent.length} chars to agent input.`);
        agentInput = `[NỘI DUNG TÀI LIỆU BÀI GIẢNG ĐÃ TẢI LÊN]\n=======\n${documentContent}\n=======\n\nTin nhắn của học sinh: ${message}`;
      }
      
      const command = new InvokeAgentCommand({
        agentId: AGENT_ID,
        agentAliasId: AGENT_ALIAS_ID,
        sessionId: cleanSessionId,
        inputText: agentInput,
      });

      const response = await agentClient.send(command);
      
      let completion = "";
      if (response.completion) {
        for await (const chunk of response.completion) {
          if (chunk.chunk) {
            const bytes = chunk.chunk.bytes;
            completion += new TextDecoder("utf-8").decode(bytes);
          }
        }
      }
      return completion.trim();
    } catch (err) {
      console.error("[Bedrock Agent] Agent invocation failed:", err.message);
      return `[Lỗi Hệ Thống] Không thể kết nối với AI Agent: ${err.message}. Vui lòng kiểm tra lại cấu hình Agent Alias, môi trường Lambda hoặc Model Access của Nova Pro.`;
    }
  }

  // Local mock fallback ONLY for offline local development
  return simulateLLMResponse(message, documentContent);
}

/**
 * Generate a structured quiz JSON array based on document content.
 * Question difficulties are determined dynamically by the model ('easy', 'medium', 'hard')
 */
async function generateQuiz(documentContent = "", count = 10) {
  const systemInstructions = `
Bạn là AI chuyên gia giáo dục. Hãy tạo ra một bộ câu hỏi trắc nghiệm ôn tập gồm đúng ${count} câu hỏi dựa trên tài liệu bài giảng được cung cấp.

Yêu cầu cực kỳ quan trọng:
1. ĐỘ KHÓ: Hãy tự quyết định độ khó của từng câu hỏi dựa trên độ phức tạp của kiến thức kiểm tra. Gán nhãn độ khó của từng câu hỏi bằng một trong các giá trị: "easy", "medium", hoặc "hard". Các câu hỏi phải có độ khó đan xen, khác nhau (ví dụ: có cả câu dễ, câu vừa, câu khó) để thử thách người học.
2. FORMAT TRẢ VỀ: Trả về duy nhất định dạng JSON nguyên bản, không chứa Markdown block (\`\`\`json ... \`\`\`), không chứa lời giải thích hay lời mở đầu nào ngoài JSON.

JSON Structure:
{
  "questions": [
    {
      "questionId": "string (ví dụ: q1, q2...)",
      "text": "Nội dung câu hỏi ôn tập...",
      "options": ["Lựa chọn A", "Lựa chọn B", "Lựa chọn C", "Lựa chọn D"],
      "answer": 0, // chỉ mục của câu trả lời đúng (0 đến 3)
      "difficulty": "easy | medium | hard" // Độ khó cụ thể của câu hỏi do bạn đánh giá
    }
  ]
}

Nội dung tài liệu học tập:
=======
${documentContent || "Kiến thức khoa học phổ thông, xã hội, toán học tư duy logic và kiến thức học thuật tổng quan cho học sinh sinh viên"}
=======
`;

  if (useLocalFallback || !bedrockClient) {
    return simulateQuizGeneration(documentContent, count);
  }

  try {
    let payload = {};
    if (MODEL_ID && MODEL_ID.includes("nova")) {
      // Structure payload for Amazon Nova Pro / Nova Lite
      payload = {
        inferenceConfig: {
          max_new_tokens: 2500,
          temperature: 0.5
        },
        messages: [
          {
            role: "user",
            content: [
              {
                text: systemInstructions
              }
            ]
          }
        ]
      };
    } else {
      // Structure payload for Anthropic Claude
      payload = {
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 2500,
        messages: [
          {
            role: "user",
            content: systemInstructions
          }
        ],
        temperature: 0.5
      };
    }

    const command = new InvokeModelCommand({
      modelId: MODEL_ID || "us.amazon.nova-pro-v1:0",
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify(payload)
    });

    const response = await bedrockClient.send(command);
    const responseBody = JSON.parse(new TextDecoder().decode(response.body));
    
    let rawText = "";
    if (MODEL_ID && MODEL_ID.includes("nova")) {
      rawText = responseBody.output.message.content[0].text.trim();
    } else {
      rawText = responseBody.content[0].text.trim();
    }
    
    // Clean potential markdown blocks
    const cleanJsonText = rawText.replace(/```json/g, "").replace(/```/g, "").trim();
    return JSON.parse(cleanJsonText);
  } catch (err) {
    console.error("Bedrock quiz generation failed, using simulated quiz:", err.message);
    return simulateQuizGeneration(documentContent, count);
  }
}

// --- Fallback Simulators for Local Development ---

function simulateLLMResponse(message, documentContent) {
  const msgLower = message.toLowerCase();
  
  if (documentContent) {
    return `[Local Offline AI Buddy] Mình đã đọc tài liệu học tập của bạn. Trả lời cho câu hỏi "${message}": Dựa vào tài liệu bạn cung cấp, nội dung này nói về các điểm mấu chốt cấu hình hệ thống học tập. Bạn muốn mình làm rõ phần nào hay muốn nhấn nút "Tạo Flashcards" bên phải để kiểm tra kiến thức luôn?`;
  }

  if (msgLower.includes("hello") || msgLower.includes("chào")) {
    return "[Local Offline AI Buddy] Chào bạn! Mình là AI Study Buddy. Bạn có thể tải slide hoặc tệp PDF/TXT lên ở bên phải, mình sẽ giúp bạn ôn tập và tự động tạo Game Quiz/Flashcard để chiến đấu với Boss nhé!";
  }
  
  if (msgLower.includes("boss") || msgLower.includes("đại ca") || msgLower.includes("battle")) {
    return "[Local Offline AI Buddy] Trong chế độ Battle, bạn sẽ chiến đấu với Boss 'Deep dark fantasy' có 1000 máu. Mỗi câu hỏi do mình tạo ra sẽ có độ khó khác nhau (easy, medium, hard). Trả lời đúng câu khó sẽ trừ máu boss cực mạnh (150 HP!), nhưng trả lời sai câu khó cũng khiến bạn mất 30 máu đấy! Hãy chọn bắt đầu Battle ở góc phải nhé!";
  }

  return `[Local Offline AI Buddy] Cảm ơn câu hỏi của bạn: "${message}". Đây là câu trả lời mô phỏng từ AI trợ lý học tập. Trong chế độ AWS thực tế, yêu cầu này sẽ được gửi trực tiếp đến Bedrock Claude 3.5 Sonnet để phân tích tài liệu bài giảng của bạn và đưa ra câu trả lời chi tiết nhất.`;
}

function simulateQuizGeneration(documentContent, count) {
  console.log(`[Offline AI Generator] Generating ${count} mixed-difficulty questions.`);
  
  const mockDB = [
    { text: "Trong các hành vi sau, hành vi nào thể hiện rõ nhất đạo đức nghề nghiệp của sinh viên?", options: ["Chăm chỉ đi học và làm bài đầy đủ", "Tôn trọng giảng viên, trung thực trong thi cử và học tập", "Tham gia mọi hoạt động ngoại khóa của trường", "Nhận học bổng mỗi kỳ học"], answer: 1, difficulty: "easy" },
    { text: "Đặc điểm cơ bản nhất của đạo đức nghề nghiệp là gì?", options: ["Tính pháp lý bắt buộc", "Mang tính lịch sử, giai cấp và gắn liền với hoạt động nghề nghiệp cụ thể", "Giống nhau hoàn toàn ở mọi ngành nghề", "Do nhà nước ban hành bằng văn bản luật"], answer: 1, difficulty: "medium" },
    { text: "Ai là người sáng lập ra học thuyết Tiến hóa bằng con đường Chọn lọc tự nhiên?", options: ["Albert Einstein", "Isaac Newton", "Charles Darwin", "Gregor Mendel"], answer: 2, difficulty: "easy" },
    { text: "Trái Đất mất bao lâu để tự quay quanh trục của nó một vòng?", options: ["12 giờ", "24 giờ", "365 ngày", "30 ngày"], answer: 1, difficulty: "easy" },
    { text: "Một Boss 'Deep dark fantasy' có 1000 HP. Bạn trả lời đúng một câu hỏi độ khó HARD. Sát thương gây ra cho Boss là bao nhiêu?", options: ["50 HP", "100 HP", "150 HP", "200 HP"], answer: 2, difficulty: "hard" },
    { text: "Nếu bạn chọn trả lời sai một câu hỏi độ khó EASY, lượng máu bạn bị Boss phản công trừ đi là bao nhiêu?", options: ["10 HP", "20 HP", "30 HP", "40 HP"], answer: 0, difficulty: "easy" },
    { text: "Hành tinh nào gần Mặt Trời nhất trong Hệ Mặt Trời?", options: ["Kim tinh", "Thủy tinh", "Hỏa tinh", "Trái Đất"], answer: 1, difficulty: "medium" },
    { text: "Trong câu chuyện ngụ ngôn Rùa và Thỏ, nhân vật nào đã chiến thắng cuộc chạy đua nhờ sự kiên trì?", options: ["Thỏ", "Rùa", "Sư tử", "Cáo"], answer: 1, difficulty: "easy" },
    { text: "Kim loại duy nhất ở thể lỏng trong điều kiện nhiệt độ thường là gì?", options: ["Sắt", "Đồng", "Thủy ngân", "Nhôm"], answer: 2, difficulty: "medium" },
    { text: "Số nguyên tố nhỏ nhất và cũng là số nguyên tố chẵn duy nhất là số nào?", options: ["0", "1", "2", "3"], answer: 2, difficulty: "hard" }
  ];

  // Take subset of mockDB, and pad with dynamic questions if count > 10
  const questions = [];
  for (let i = 0; i < count; i++) {
    const base = mockDB[i % mockDB.length];
    // Vary difficulty for items just to demonstrate model-driven dynamic choices
    let difficulty = base.difficulty;
    if (i >= mockDB.length) {
      const diffs = ["easy", "medium", "hard"];
      difficulty = diffs[i % 3];
    }
    
    questions.push({
      questionId: `q${i + 1}`,
      text: base.text,
      options: [...base.options],
      answer: base.answer,
      difficulty: difficulty
    });
  }

  return { questions };
}

module.exports = {
  generateResponse,
  generateQuiz
};
