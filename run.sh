#!/bin/bash

# Rizzlabus — Hackathon Sprint Runner

echo "🚀 Starting Rizzlabus..."

# Check Ollama
if ! curl -s http://localhost:11434/api/tags > /dev/null; then
  echo "⚠️  [WARNING] Ollama is not running on http://localhost:11434!"
  echo "👉 Local AI features will fall back to mock data or Gemini API (if key is set)."
else
  echo "🟢 [Ollama] Local LLM server detected on port 11434."
fi

# Clean up processes on exit
trap "echo 'Stopping servers...'; kill 0" EXIT

# Start Backend Express API
echo "🔌 Launching Express backend on http://localhost:5000..."
cd backend
npm run dev &
BACKEND_PID=$!

# Give backend a moment to bind to the port
sleep 1.5

# Start Frontend React app
echo "💻 Launching React+Vite frontend on http://localhost:5173..."
cd ../frontend
npm run dev

# Wait for backend process
wait $BACKEND_PID
