import express from 'express';
import cors from 'cors';
import multer from 'multer';
import pdf from 'pdf-parse';
import dotenv from 'dotenv';
import fs from 'fs';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const upload = multer({ dest: 'uploads/' });

// Utility to clean model JSON responses
function cleanJSONResponse(text) {
  let cleaned = text.trim();
  // Remove markdown block wraps if present
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.substring(7);
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.substring(3);
  }
  if (cleaned.endsWith('```')) {
    cleaned = cleaned.substring(0, cleaned.length - 3);
  }
  return cleaned.trim();
}

// Call local Ollama or hosted fallback
async function callLLM(prompt, isVision = false, base64Image = null, systemInstruction = null) {
  const ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
  const ollamaModel = process.env.OLLAMA_MODEL || 'gemma2:2b';
  const fallbackModel = process.env.FALLBACK_MODEL || 'gemini-1.5-flash';
  const geminiKey = process.env.GEMINI_API_KEY;

  // 1. Try Local Ollama Primary
  try {
    console.log(`[LLM] Attempting local Ollama with model: ${ollamaModel}`);
    
    // Construct messages array for Ollama Chat API
    const messages = [];
    if (systemInstruction) {
      messages.push({
        role: 'system',
        content: systemInstruction
      });
    }

    const userMessage = {
      role: 'user',
      content: prompt
    };

    if (isVision && base64Image) {
      // Remove data URL prefix if present
      const cleanBase64 = base64Image.replace(/^data:image\/[a-zA-Z]+;base64,/, '');
      userMessage.images = [cleanBase64];
    }

    messages.push(userMessage);

    const response = await fetch(`${ollamaUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: ollamaModel,
        messages: messages,
        stream: false,
        options: {
          temperature: 0.2
        }
      })
    });

    if (response.ok) {
      const data = await response.json();
      console.log(`[LLM] Success via Local Ollama`);
      return {
        source: 'local-ollama',
        text: data.message.content
      };
    } else {
      console.warn(`[LLM] Ollama returned status: ${response.status}`);
    }
  } catch (err) {
    console.warn(`[LLM] Local Ollama failed/unreachable: ${err.message}`);
  }

  // 2. Try Hosted Fallback (Gemini API) if key is provided
  if (geminiKey) {
    try {
      console.log(`[LLM] Attempting hosted fallback: ${fallbackModel}`);
      
      const contents = [];
      const parts = [];

      if (isVision && base64Image) {
        const match = base64Image.match(/^data:(image\/[a-zA-Z]+);base64,(.+)$/);
        if (match) {
          parts.push({
            inlineData: {
              mimeType: match[1],
              data: match[2]
            }
          });
        } else {
          // Fallback if raw base64
          parts.push({
            inlineData: {
              mimeType: 'image/jpeg',
              data: base64Image.replace(/^data:image\/[a-zA-Z]+;base64,/, '')
            }
          });
        }
      }

      parts.push({ text: prompt });
      contents.push({ role: 'user', parts: parts });

      const body = { contents };
      if (systemInstruction) {
        body.systemInstruction = {
          parts: [{ text: systemInstruction }]
        };
      }

      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${fallbackModel}:generateContent?key=${geminiKey}`;
      const response = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (response.ok) {
        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          console.log(`[LLM] Success via Hosted Fallback (Gemini)`);
          return {
            source: 'hosted-gemini',
            text: text
          };
        }
      } else {
        console.warn(`[LLM] Gemini API returned status: ${response.status}`);
      }
    } catch (err) {
      console.error(`[LLM] Hosted Fallback failed: ${err.message}`);
    }
  }

  // 3. Simulated Mock Fallback if completely offline & Ollama is not running
  // (to allow judging day safety even without any LLM access)
  console.log(`[LLM] Both Ollama and Gemini fallback failed. Returning mock data.`);
  return {
    source: 'mock-fallback',
    text: getMockResponse(prompt, isVision)
  };
}

function getMockResponse(prompt, isVision) {
  if (isVision) {
    return JSON.stringify([
      {
        course: "Introduction to Computer Science",
        day: "Monday",
        time: "09:00 - 11:00",
        location: "Lecture Hall A",
        exams: ["2026-08-10"]
      },
      {
        course: "Database Systems",
        day: "Wednesday",
        time: "14:00 - 16:00",
        location: "Lab 3",
        exams: ["2026-08-12"]
      },
      {
        course: "Calculus II",
        day: "Friday",
        time: "11:00 - 13:00",
        location: "Room 102",
        exams: ["2026-08-15"]
      }
    ]);
  }

  if (prompt.includes("study-load") || prompt.includes("Revision spread") || prompt.includes("balancer")) {
    return JSON.stringify({
      days: [
        {
          day: "Monday",
          tasks: [{ course: "Computer Science", focus: "Review Lecture 1-4 notes", duration: "1.5 hours" }]
        },
        {
          day: "Tuesday",
          tasks: [{ course: "Database Systems", focus: "Work on Schema Assignment brief", duration: "2 hours" }]
        },
        {
          day: "Wednesday",
          tasks: [{ course: "Calculus II", focus: "Integration practice questions", duration: "2 hours" }]
        },
        {
          day: "Thursday",
          tasks: [{ course: "Computer Science", focus: "Solve past paper 2025", duration: "1.5 hours" }]
        },
        {
          day: "Friday",
          tasks: [
            { course: "Database Systems", focus: "Final review and submission", duration: "1 hour" },
            { course: "Calculus II", focus: "Formula cheat sheet review", duration: "1 hour" }
          ]
        }
      ],
      summary: "We got this bestie! Spreading it out so your brain doesn't melt. No cramming allowed! 🔥"
    });
  }

  if (prompt.includes("flashcard")) {
    return JSON.stringify([
      { question: "What is RAG-lite in Rizzlabus?", answer: "A lightweight local search using simple chunk keyword overlap before feeding chunks to local Gemma 4." },
      { question: "Where is user data stored in Rizzlabus?", answer: "Fully on-device in browser IndexedDB. Your study materials never leave your device, no cap!" }
    ]);
  }

  if (prompt.includes("keyPoints") || prompt.includes("summarize") || prompt.includes("key points")) {
    return JSON.stringify({
      summary: "This lecture outlines the core foundations of the topic, highlighting standard methodologies and frameworks necessary for exam preparations, no cap.",
      keyPoints: [
        "First major takeaway: Always optimize for local performance.",
        "Second major takeaway: IndexedDB is your bestie for local persistence.",
        "Third major takeaway: Gemma 2 2B provides state-of-the-art quantized performance at the edge."
      ]
    });
  }

  if (prompt.includes("quiz") || prompt.includes("multiple choice")) {
    return JSON.stringify([
      {
        question: "Where is student data stored in Rizzlabus?",
        options: [
          "In the cloud",
          "In browser IndexedDB locally on-device",
          "On external hardware USB keys",
          "It isn't stored at all"
        ],
        correctIndex: 1,
        explanation: "IndexedDB is used for absolute privacy and offline execution, period!"
      },
      {
        question: "Which LLM engine is running locally?",
        options: [
          "Ollama running gemma2:2b",
          "Hosted ChatGPT API",
          "Llama on remote cluster",
          "Gemini 1.5 Pro in the cloud"
        ],
        correctIndex: 0,
        explanation: "Ollama gemma2:2b is configured as the local primary inference engine, bestie."
      }
    ]);
  }

  if (prompt.includes("coreTopics") || prompt.includes("question paper") || prompt.includes("trendAnalysis")) {
    return JSON.stringify({
      coreTopics: [
        { topic: "Database Schema Design & ERD", weight: "High", count: 3 },
        { topic: "Normal Form Normalization (1NF, 2NF, 3NF)", weight: "High", count: 2 },
        { topic: "SQL Complex SELECT Joins", weight: "Medium", count: 2 },
        { topic: "Concurrency & Transaction Locks", weight: "Low", count: 1 }
      ],
      trendAnalysis: "This past exam paper strongly focuses on conceptual entity mapping and schema normalization algorithms. Topics are heavily weighted toward normalization calculations and practical SQL query formulation, which accounts for over 60% of the total exam weight, no cap.",
      recommendations: [
        "Focus on Normalization steps from 1NF to 3NF. Practice normalization drills.",
        "Practice outer join queries and aggregation clauses like GROUP BY and HAVING.",
        "Draw ERD models for sample scenarios, paying special attention to cardinality mapping."
      ]
    });
  }

  if (prompt.includes("checklist") || prompt.includes("assignment brief")) {
    return JSON.stringify({
      course: "Database Systems Project",
      deadline: "2026-07-28",
      checklist: [
        { item: "Draw entity relationship diagram (ERD)", required: true },
        { item: "Write DDL script for schema creation", required: true },
        { item: "Insert at least 20 sample rows per table", required: true },
        { item: "Write 5 complex SELECT queries (joins & aggregates)", required: true },
        { item: "Submit ZIP file on LMS", required: true }
      ],
      wordCount: "N/A",
      format: "PDF report + SQL file script"
    });
  }

  return "Rizzlabus mock response: Ollama was unreachable, but we're still vibing! Double check your Ollama backend is running `gemma2:2b` at port 11434.";
}

// 1. Status Check
app.get('/api/status', async (req, res) => {
  const status = {
    ollamaReachable: false,
    modelLoaded: false,
    modelName: process.env.OLLAMA_MODEL || 'gemma2:2b',
    hostedFallbackConfigured: !!process.env.GEMINI_API_KEY
  };

  try {
    const response = await fetch(`${process.env.OLLAMA_URL || 'http://localhost:11434'}/api/tags`);
    if (response.ok) {
      status.ollamaReachable = true;
      const data = await response.json();
      const models = data.models || [];
      status.modelLoaded = models.some(m => m.name.startsWith(status.modelName) || status.modelName.startsWith(m.name));
    }
  } catch (err) {
    // Suppress error log, just return unreachable status
  }

  res.json(status);
});

// 2. Extract Timetable
app.post('/api/extract-timetable', upload.single('image'), async (req, res) => {
  try {
    let prompt = "";
    let isVision = false;
    let base64Image = null;

    if (req.file) {
      const buffer = fs.readFileSync(req.file.path);
      base64Image = `data:${req.file.mimetype};base64,${buffer.toString('base64')}`;
      isVision = true;
      // Cleanup temp uploaded file
      fs.unlinkSync(req.file.path);

      prompt = `Analyze this timetable image. Extract courses, classes, days, times, locations, and exam dates.
Return ONLY a valid JSON array of course objects, with absolutely NO other text, markdown blocks, formatting or explanation.
JSON format structure:
[
  {
    "course": "Course Name (slang-free, standard)",
    "day": "Monday",
    "time": "08:00 - 10:00",
    "location": "Room Name",
    "exams": ["2026-08-10"]
  }
]`;
    } else {
      const { text } = req.body;
      prompt = `Extract a structured schedule from the following timetable description:
"${text}"
Return ONLY a valid JSON array of course objects, with absolutely NO other text, markdown blocks, formatting or explanation.
JSON format structure:
[
  {
    "course": "Course Name",
    "day": "Monday",
    "time": "08:00 - 10:00",
    "location": "Room Name",
    "exams": ["2026-08-10"]
  }
]`;
    }

    const result = await callLLM(prompt, isVision, base64Image);
    const cleanedText = cleanJSONResponse(result.text);
    
    try {
      const schedule = JSON.parse(cleanedText);
      res.json({ source: result.source, schedule });
    } catch (parseError) {
      console.warn("[Parser] Failed to parse JSON, returning raw text:", cleanedText);
      res.status(422).json({ error: "Failed to parse model output into JSON", raw: cleanedText });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 3. Parse Assignment
app.post('/api/parse-assignment', upload.single('image'), async (req, res) => {
  try {
    let prompt = "";
    let isVision = false;
    let base64Image = null;

    if (req.file) {
      const buffer = fs.readFileSync(req.file.path);
      base64Image = `data:${req.file.mimetype};base64,${buffer.toString('base64')}`;
      isVision = true;
      fs.unlinkSync(req.file.path);

      prompt = `Extract structured checklist items and details from this assignment brief image.
Include requirements, word counts, submission format, and due dates.
Return ONLY a valid JSON object matching this schema, with no markdown tags or conversational text:
{
  "course": "Course Name",
  "deadline": "YYYY-MM-DD",
  "checklist": [
    { "item": "Checklist requirement description", "required": true }
  ],
  "wordCount": "Word count limits",
  "format": "e.g., PDF report, Git repo link"
}`;
    } else {
      const { text } = req.body;
      prompt = `Extract structured checklist items and details from this assignment description:
"${text}"
Return ONLY a valid JSON object matching this schema, with no markdown tags or conversational text:
{
  "course": "Course Name",
  "deadline": "YYYY-MM-DD",
  "checklist": [
    { "item": "Checklist requirement description", "required": true }
  ],
  "wordCount": "Word count limits",
  "format": "e.g., PDF report, Git repo link"
}`;
    }

    const result = await callLLM(prompt, isVision, base64Image);
    const cleanedText = cleanJSONResponse(result.text);

    try {
      const parsedBrief = JSON.parse(cleanedText);
      res.json({ source: result.source, parsedBrief });
    } catch (parseError) {
      res.status(422).json({ error: "Failed to parse assignment brief into JSON", raw: cleanedText });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 4. Notes Q&A (RAG-lite)
app.post('/api/chat', async (req, res) => {
  try {
    const { question, chunks, courseName } = req.body;

    const systemInstruction = `You are Rizzlabus, a student-friendly Gen-Z study guide assistant.
Answer the student's question grounded strictly and ONLY in the provided notes.
Keep the answer helpful and clear, but use playful Gen-Z vocabulary (no cap, bestie, cooked, slaps, lowkey, highkey, real, period, sus).
Detect the user's input language. If they ask in Sheng or Swahili, respond in a matching Sheng/Swahili register (e.g., use Sheng words like 'mambo', 'sasa', 'mbogi', 'rada', 'mzing', etc., combined with Gen-Z slang) while strictly remaining grounded in the notes.
If the answer cannot be found or inferred from the notes, respond by saying: "That's not in the notes bestie, you are lowkey cooked 💀" (or a matching Sheng/Swahili slang warning if applicable).`;

    const prompt = `Course Name: ${courseName}
Notes Chunks:
${chunks.map((c, i) => `[Chunk ${i+1}]: ${c}`).join('\n\n')}

Question: ${question}`;

    const result = await callLLM(prompt, false, null, systemInstruction);
    res.json({ source: result.source, reply: result.text });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 5. Generate Study Load Balance Plan
app.post('/api/generate-plan', async (req, res) => {
  try {
    const { deadlines } = req.body;
    
    const prompt = `You are a study-load balancer. Given the student's upcoming deadlines, create a day-by-day study and revision schedule for the next 7 days.
Distribute the revision tasks across days to reduce cramming and avoid burn out.
Upcoming Deadlines:
${JSON.stringify(deadlines, null, 2)}

Return ONLY a valid JSON object matching this schema, no markdown blocks, no explanation text:
{
  "days": [
    {
      "day": "Monday",
      "tasks": [
        { "course": "Course name", "focus": "Task details (e.g. review lecture notes on X, parse rubric, write draft)", "duration": "1.5 hours" }
      ]
    }
  ],
  "summary": "A brief, encouraging slang-filled message advising on how to tackle the week"
}`;

    const result = await callLLM(prompt);
    const cleanedText = cleanJSONResponse(result.text);

    try {
      const plan = JSON.parse(cleanedText);
      res.json({ source: result.source, plan });
    } catch (parseError) {
      res.status(422).json({ error: "Failed to parse generated plan into JSON", raw: cleanedText });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 6. Generate Flashcards
app.post('/api/generate-flashcards', async (req, res) => {
  try {
    const { notes } = req.body;

    const prompt = `Generate exactly 5 question & answer flashcard pairs from the following course notes.
Make the questions clear and specific, and the answers direct.
Return ONLY a valid JSON array, with absolutely no markdown formats, backticks or notes:
[
  {
    "question": "Question text?",
    "answer": "Answer text"
  }
]

Notes:
${notes}`;

    const result = await callLLM(prompt);
    const cleanedText = cleanJSONResponse(result.text);

    try {
      const flashcards = JSON.parse(cleanedText);
      res.json({ source: result.source, flashcards });
    } catch (parseError) {
      res.status(422).json({ error: "Failed to parse flashcards into JSON", raw: cleanedText });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 6b. Generate Summary & Key Points
app.post('/api/generate-summary', async (req, res) => {
  try {
    const { notes } = req.body;

    const prompt = `Generate a short summary and exactly 3 key points from the following course notes.
Return ONLY a valid JSON object, with absolutely no markdown formats, backticks or notes:
{
  "summary": "Overall summary paragraph text",
  "keyPoints": [
    "Key point 1 text",
    "Key point 2 text",
    "Key point 3 text"
  ]
}

Notes:
${notes}`;

    const result = await callLLM(prompt);
    const cleanedText = cleanJSONResponse(result.text);

    try {
      const summaryData = JSON.parse(cleanedText);
      res.json({ source: result.source, summary: summaryData.summary, keyPoints: summaryData.keyPoints });
    } catch (parseError) {
      res.status(422).json({ error: "Failed to parse summary into JSON", raw: cleanedText });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 6c. Generate Practice Quiz
app.post('/api/generate-quiz', async (req, res) => {
  try {
    const { notes } = req.body;

    const prompt = `Generate a 5-question multiple choice quiz based on the following course notes.
Return ONLY a valid JSON array, with absolutely no markdown formats, backticks or notes:
[
  {
    "question": "Question text?",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correctIndex": 0,
    "explanation": "Brief explanation of why this option is correct"
  }
]

Notes:
${notes}`;

    const result = await callLLM(prompt);
    const cleanedText = cleanJSONResponse(result.text);

    try {
      const quiz = JSON.parse(cleanedText);
      res.json({ source: result.source, quiz });
    } catch (parseError) {
      res.status(422).json({ error: "Failed to parse quiz into JSON", raw: cleanedText });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 6d. Analyze Past Question Paper Trends (Text, PDF, or Image)
app.post('/api/analyze-trends', upload.single('file'), async (req, res) => {
  try {
    let prompt = "";
    let isVision = false;
    let base64Image = null;

    if (req.file) {
      const filePath = req.file.path;
      const mime = req.file.mimetype;
      
      if (mime.startsWith('image/')) {
        const buffer = fs.readFileSync(filePath);
        base64Image = `data:${mime};base64,${buffer.toString('base64')}`;
        isVision = true;
        fs.unlinkSync(filePath);
        
        prompt = `Analyze this past question paper image. Identify the core topics tested, assess their weights/frequencies, explain the general trends, and give study recommendations for a student.
Return ONLY a valid JSON object, with absolutely no other text, markdown blocks, formatting or explanation:
{
  "coreTopics": [
    { "topic": "Topic Name", "weight": "High/Medium/Low", "count": 1 }
  ],
  "trendAnalysis": "Paragraph explaining the trends and patterns...",
  "recommendations": [
    "Recommended action tip 1",
    "Recommended action tip 2"
  ]
}`;
      } else if (mime === 'application/pdf') {
        const buffer = fs.readFileSync(filePath);
        const data = await pdfParse(buffer);
        const extractedText = data.text;
        fs.unlinkSync(filePath);
        
        prompt = `Analyze the following exam question paper text. Identify the core topics tested, assess their weights/frequencies, explain the general trends, and give study recommendations for a student.
Return ONLY a valid JSON object, with absolutely no other text, markdown blocks, formatting or explanation:
{
  "coreTopics": [
    { "topic": "Topic Name", "weight": "High/Medium/Low", "count": 1 }
  ],
  "trendAnalysis": "Paragraph explaining the trends and patterns...",
  "recommendations": [
    "Recommended action tip 1",
    "Recommended action tip 2"
  ]
}

Question Paper Text:
${extractedText}`;
      } else {
        // Assume text file
        const extractedText = fs.readFileSync(filePath, 'utf-8');
        fs.unlinkSync(filePath);

        prompt = `Analyze the following exam question paper text. Identify the core topics tested, assess their weights/frequencies, explain the general trends, and give study recommendations for a student.
Return ONLY a valid JSON object, with absolutely no other text, markdown blocks, formatting or explanation:
{
  "coreTopics": [
    { "topic": "Topic Name", "weight": "High/Medium/Low", "count": 1 }
  ],
  "trendAnalysis": "Paragraph explaining the trends and patterns...",
  "recommendations": [
    "Recommended action tip 1",
    "Recommended action tip 2"
  ]
}

Question Paper Text:
${extractedText}`;
      }
    } else {
      const { text } = req.body;
      prompt = `Analyze the following exam question paper text. Identify the core topics tested, assess their weights/frequencies, explain the general trends, and give study recommendations for a student.
Return ONLY a valid JSON object, with absolutely no other text, markdown blocks, formatting or explanation:
{
  "coreTopics": [
    { "topic": "Topic Name", "weight": "High/Medium/Low", "count": 1 }
  ],
  "trendAnalysis": "Paragraph explaining the trends and patterns...",
  "recommendations": [
    "Recommended action tip 1",
    "Recommended action tip 2"
  ]
}

Question Paper Text:
${text}`;
    }

    const result = await callLLM(prompt, isVision, base64Image);
    const cleanedText = cleanJSONResponse(result.text);

    try {
      const trends = JSON.parse(cleanedText);
      res.json({ source: result.source, trends });
    } catch (parseError) {
      res.status(422).json({ error: "Failed to parse exam trends into JSON", raw: cleanedText });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 7. Parse PDF notes
app.post('/api/parse-pdf', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No PDF file uploaded" });
    }
    const buffer = fs.readFileSync(req.file.path);
    const data = await pdf(buffer);
    fs.unlinkSync(req.file.path);
    res.json({ text: data.text });
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`[Server] Rizzlabus backend running on http://localhost:${PORT}`);
});

