# Rizzlabus — your syllabus but it actually slaps 📚⚡

Rizzlabus is a Gen-Z-styled, privacy-first student productivity web application built for the **Gemma 4 Hackathon Sprint** (Edge / On-Device track). 

It runs completely on-device, storing all personal notes, timetable grids, and assignment checklists locally in browser **IndexedDB**. It reasons using a local quantized LLM via **Ollama**, ensuring zero personal academic data ever leaves the user's machine.

---

## 🚀 Key Features

1. **Timetable Photo Ingestion**
   Upload a photo of a messy course timetable. Local AI parses the visual layout, extracts class names, days, times, rooms, and exam dates, and loads them into a structured weekly grid.
   
2. **Grounded Notes Q&A (RAG-lite)**
   Upload course notes (`.txt` or `.pdf`). Chunks are stored in IndexedDB. When you ask a study question, a client-side keyword similarity search selects the most relevant chunks and feeds them to the local model to generate a grounded, slang-inflected answer.
   
3. **Smart Study-Load Balancer**
   AI reviews all active deadlines and upcoming exam dates, generating a day-by-day revision roadmap for the next 7 days, ensuring balanced work spreads and no cramming.
   
4. **Assignment Brief Parser**
   Paste or snapshot messy assignment instructions. AI extracts Word Count, submission formats, due dates, and rubric checkpoints into an interactive checklist.
   
5. **Local Offline Notifications**
   A registered Service Worker schedules interval background checks against database deadlines, firing browser notifications at configurable thresholds (7 days / 3 days / 1 day / day-of).
   
6. **Local Data Portability**
   Export your timetable to standard `.ics` (Google/Apple Calendar) and study cards to `.md` (Markdown notes) at any time.

---

## 🛠️ Technology Stack

* **Frontend:** React + Vite, styled with custom Vanilla CSS (Glassmorphism & Neon accents).
* **Backend:** Node.js + Express (thin coordination layer for local model calls and PDF parsing).
* **AI Engine:** Ollama serving `gemma2:2b` (quantized variant) locally on port `11434`.
* **Fallback:** Hosted Gemini API integration (optional) or mock static responses for judging-day stability.
* **Storage:** HTML5 Browser IndexedDB.

---

## 💻 Setup & Run

### 1. Run Ollama & Pull Model
Make sure [Ollama](https://ollama.com) is installed and running, then pull the model:
```bash
ollama pull gemma2:2b
```

### 2. Install & Start Servers
Make sure you are in the root project directory, then run the unified execution script:
```bash
./run.sh
```

This will concurrently launch:
* **Express API backend** on `http://localhost:5000`
* **Vite React frontend** on `http://localhost:5173`

---

## 🔒 Privacy Guarantee
* **No signups / No Logins.**
* **No Cloud database.**
* **No trackers.**
* **All data stays on your machine. Period.**
