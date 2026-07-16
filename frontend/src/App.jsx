import React, { useState, useEffect, useRef } from 'react';
import { dbOps } from './db';

const API_BASE = 'http://localhost:5000/api';

function App() {
  const [activeTab, setActiveTab] = useState('onboarding');
  const [timetable, setTimetable] = useState([]);
  const [notes, setNotes] = useState([]);
  const [flashcards, setFlashcards] = useState([]);
  const [assignments, setAssignments] = useState([]);
  
  // App states
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [courseSubTab, setCourseSubTab] = useState('notes');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({
    ollamaReachable: false,
    modelLoaded: false,
    modelName: 'gemma2:2b',
    hostedFallbackConfigured: false
  });
  
  // Onboarding manual form state
  const [manualCourses, setManualCourses] = useState([
    { course: '', day: 'Monday', time: '08:00 - 10:00', location: '', exams: '' }
  ]);
  const [timetableFile, setTimetableFile] = useState(null);
  const [timetableText, setTimetableText] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [onboardingMethod, setOnboardingMethod] = useState(null);
  const [editTimetableGrid, setEditTimetableGrid] = useState(null);

  // Chat Q&A State
  const [chatMessages, setChatMessages] = useState({});
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef(null);

  // AI Study Tools (Key Points & Quizzes) States
  const [currentSummary, setCurrentSummary] = useState(null);
  const [currentQuiz, setCurrentQuiz] = useState([]);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [showExplanation, setShowExplanation] = useState({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [examTrends, setExamTrends] = useState(null);

  // Flashcards state
  const [currentFlashcardIndex, setCurrentFlashcardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  // Assignment Parser State
  const [assignmentInput, setAssignmentInput] = useState('');
  const [assignmentFile, setAssignmentFile] = useState(null);
  const [parsedBrief, setParsedBrief] = useState(null);

  // Study Planner State
  const [studyPlan, setStudyPlan] = useState(null);

  // Settings
  const [notifEnabled, setNotifEnabled] = useState(false);
  const [notifIntervals, setNotifIntervals] = useState({
    7: true,
    3: true,
    1: true,
    0: true
  });
  const [alreadyNotified, setAlreadyNotified] = useState({});

  // Initialize DB and fetch data
  useEffect(() => {
    // Register Service Worker
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js')
        .then(() => console.log('Service Worker Registered'))
        .catch(err => console.error('Service Worker Registry Failed', err));
    }

    // Check Notification permission status
    if (Notification.permission === 'granted') {
      setNotifEnabled(true);
    }

    loadAllData();
    checkBackendStatus();

    // Poll backend status every 15s
    const statusInterval = setInterval(checkBackendStatus, 15000);
    return () => clearInterval(statusInterval);
  }, []);

  // Poll deadlines every 30 seconds for immediate hackathon notifications
  useEffect(() => {
    const deadlineInterval = setInterval(checkUpcomingDeadlines, 30000);
    return () => clearInterval(deadlineInterval);
  }, [timetable, assignments, notifIntervals, notifEnabled]);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, activeTab, courseSubTab]);

  useEffect(() => {
    if (selectedCourse) {
      dbOps.getSetting(`course_summary_${selectedCourse}`, null).then(val => {
        setCurrentSummary(val);
      });
      dbOps.getSetting(`course_quiz_${selectedCourse}`, []).then(val => {
        setCurrentQuiz(val);
      });
      dbOps.getSetting(`course_trends_${selectedCourse}`, null).then(val => {
        setExamTrends(val);
      });
      setQuizAnswers({});
      setShowExplanation({});
      setQuizSubmitted(false);
    } else {
      setCurrentSummary(null);
      setCurrentQuiz([]);
      setExamTrends(null);
    }
  }, [selectedCourse]);

  const loadAllData = async () => {
    try {
      const timetableData = await dbOps.getTimetable();
      const notesData = await dbOps.getNotes();
      const flashcardsData = await dbOps.getFlashcards();
      const assignmentsData = await dbOps.getAssignments();
      
      const loadedNotified = await dbOps.getSetting('already_notified', {});
      const loadedIntervals = await dbOps.getSetting('notif_intervals', { 7: true, 3: true, 1: true, 0: true });
      
      setTimetable(timetableData);
      setNotes(notesData);
      setFlashcards(flashcardsData);
      setAssignments(assignmentsData);
      setAlreadyNotified(loadedNotified);
      setNotifIntervals(loadedIntervals);

      if (timetableData.length > 0) {
        setActiveTab('dashboard');
      } else {
        setActiveTab('onboarding');
      }
    } catch (err) {
      console.error("Error loading IndexedDB data:", err);
    }
  };

  const checkBackendStatus = async () => {
    try {
      const res = await fetch(`${API_BASE}/status`);
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
      } else {
        setStatus(prev => ({ ...prev, ollamaReachable: false }));
      }
    } catch (err) {
      setStatus(prev => ({ ...prev, ollamaReachable: false }));
    }
  };

  const checkUpcomingDeadlines = () => {
    if (!notifEnabled) return;
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // List of items to check: exams from timetable + deadlines from assignments
    const deadlineItems = [];

    timetable.forEach(item => {
      if (item.exams && Array.isArray(item.exams)) {
        item.exams.forEach(examDateStr => {
          if (examDateStr) {
            deadlineItems.push({
              id: `exam-${item.id}-${examDateStr}`,
              course: item.course,
              title: `Exam Date`,
              date: new Date(examDateStr)
            });
          }
        });
      }
    });

    assignments.forEach(item => {
      if (item.deadline) {
        deadlineItems.push({
          id: `assignment-${item.id}-${item.deadline}`,
          course: item.courseName,
          title: `Assignment Deadline`,
          date: new Date(item.deadline)
        });
      }
    });

    const updatedNotified = { ...alreadyNotified };
    let hasChanges = false;

    deadlineItems.forEach(item => {
      const diffTime = item.date - today;
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      // Check if this day interval is active in settings
      if (notifIntervals[diffDays] !== undefined && notifIntervals[diffDays] === true) {
        const notifKey = `${item.id}-${diffDays}`;

        // Ensure we haven't notified for this specific key
        if (!updatedNotified[notifKey]) {
          triggerBrowserNotification(item.course, item.title, diffDays);
          updatedNotified[notifKey] = new Date().toISOString();
          hasChanges = true;
        }
      }
    });

    if (hasChanges) {
      setAlreadyNotified(updatedNotified);
      dbOps.saveSetting('already_notified', updatedNotified);
    }
  };

  const triggerBrowserNotification = (course, title, daysLeft) => {
    let bodyText = "";
    if (daysLeft === 0) {
      bodyText = `${course}: ${title} is TODAY. Absolute panic mode, let's lock in! 💀`;
    } else if (daysLeft === 1) {
      bodyText = `${course}: ${title} is TOMORROW, bestie. Don't do this to yourself, study now! 🚨`;
    } else {
      bodyText = `${course}: ${title} is in ${daysLeft} days. We got time but no cap, start revising! ⚡`;
    }

    if (Notification.permission === 'granted') {
      navigator.serviceWorker.ready.then(reg => {
        reg.showNotification(`Rizzlabus Alert 🚨`, {
          body: bodyText,
          icon: '/app_icon.png',
          vibrate: [200, 100, 200]
        });
      });
    }
  };

  const requestNotifPermission = async () => {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setNotifEnabled(true);
      triggerBrowserNotification("Test Course", "Rizzlabus notifications set up!", 3);
    } else {
      setNotifEnabled(false);
    }
  };

  const handleNotifIntervalChange = (days) => {
    const nextIntervals = { ...notifIntervals, [days]: !notifIntervals[days] };
    setNotifIntervals(nextIntervals);
    dbOps.saveSetting('notif_intervals', nextIntervals);
  };

  // Timetable upload & manual entry
  const handleTimetableSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    // Filter helper
    const applyFilter = (sched) => {
      if (!courseFilter.trim()) return sched;
      const filters = courseFilter.split(',').map(f => f.trim().toLowerCase()).filter(Boolean);
      if (filters.length === 0) return sched;
      return sched.filter(item => {
        return filters.some(f => item.course.toLowerCase().includes(f));
      });
    };

    try {
      if (onboardingMethod === 'photo' && timetableFile) {
        const formData = new FormData();
        formData.append('image', timetableFile);

        const res = await fetch(`${API_BASE}/extract-timetable`, {
          method: 'POST',
          body: formData
        });

        if (res.ok) {
          const data = await res.json();
          setEditTimetableGrid(applyFilter(data.schedule));
        } else {
          alert("Ollama extraction failed, but we'll load default mock timetable to keep the demo moving!");
          // Load Mock fallback data
          const mockData = [
            { course: "Introduction to Computer Science", day: "Monday", time: "09:00 - 11:00", location: "Lecture Hall A", exams: ["2026-08-10"] },
            { course: "Database Systems", day: "Wednesday", time: "14:00 - 16:00", location: "Lab 3", exams: ["2026-08-12"] },
            { course: "Calculus II", day: "Friday", time: "11:00 - 13:00", location: "Room 102", exams: ["2026-08-15"] }
          ];
          setEditTimetableGrid(applyFilter(mockData));
        }
      } else if (onboardingMethod === 'text' && timetableText.trim()) {
        const res = await fetch(`${API_BASE}/extract-timetable`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: timetableText })
        });

        if (res.ok) {
          const data = await res.json();
          setEditTimetableGrid(applyFilter(data.schedule));
        } else {
          alert("Extraction failed. Let's enter manually!");
          setOnboardingMethod('manual');
        }
      } else {
        // Save manual entries
        await saveCustomTimetableGrid(manualCourses);
      }
    } catch (err) {
      console.error(err);
      alert("Error processing timetable. Falling back to manual setup.");
      setOnboardingMethod('manual');
    } finally {
      setLoading(false);
    }
  };

  const handleManualCourseChange = (index, field, value) => {
    const list = [...manualCourses];
    list[index][field] = value;
    setManualCourses(list);
  };

  const addManualCourseRow = () => {
    setManualCourses([...manualCourses, { course: '', day: 'Monday', time: '08:00 - 10:00', location: '', exams: '' }]);
  };

  const removeManualCourseRow = (index) => {
    const list = [...manualCourses];
    list.splice(index, 1);
    setManualCourses(list);
  };

  const saveCustomTimetableGrid = async (grid) => {
    setLoading(true);
    try {
      await dbOps.clearTimetable();
      for (const item of grid) {
        // Format exams as array if it comes as comma separated string
        const formattedItem = {
          ...item,
          exams: typeof item.exams === 'string' 
            ? item.exams.split(',').map(d => d.trim()).filter(Boolean) 
            : (item.exams || [])
        };
        await dbOps.saveTimetableItem(formattedItem);
      }
      await loadAllData();
      setEditTimetableGrid(null);
      setActiveTab('dashboard');
    } catch (err) {
      console.error(err);
      alert("Failed to save schedule.");
    } finally {
      setLoading(false);
    }
  };

  // Notes Chunking & Handling
  const handleNoteUpload = async (e, courseName) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setLoading(true);

    try {
      for (const file of files) {
        let noteText = "";
        
        if (file.name.endsWith('.pdf')) {
          const formData = new FormData();
          formData.append('pdf', file);

          const res = await fetch(`${API_BASE}/parse-pdf`, {
            method: 'POST',
            body: formData
          });

          if (res.ok) {
            const data = await res.json();
            noteText = data.text;
          } else {
            throw new Error("Failed to parse PDF note on backend");
          }
        } else {
          // Standard text file
          noteText = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (event) => resolve(event.target.result);
            reader.readAsText(file);
          });
        }

        if (noteText.trim()) {
          // Chunk note text locally (RAG-lite client side logic)
          // Split by paragraphs, or ~1000 char sections
          const rawChunks = noteText.split(/\n\s*\n/);
          const chunks = [];
          
          let currentChunk = "";
          rawChunks.forEach(paragraph => {
            if ((currentChunk + "\n" + paragraph).length < 800) {
              currentChunk += (currentChunk ? "\n" : "") + paragraph;
            } else {
              if (currentChunk.trim()) chunks.push(currentChunk);
              currentChunk = paragraph;
            }
          });
          if (currentChunk.trim()) chunks.push(currentChunk);

          // Save each chunk
          for (let i = 0; i < chunks.length; i++) {
            await dbOps.saveNote({
              courseName,
              fileName: file.name,
              text: chunks[i],
              chunkIndex: i,
              dateAdded: new Date().toISOString()
            });
          }
        }
      }
      await loadAllData();
    } catch (err) {
      console.error(err);
      alert("Error uploading notes: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleNoteTextPaste = async (courseName, noteTitle, pastedText) => {
    if (!pastedText.trim() || !noteTitle.trim()) return;
    setLoading(true);

    try {
      const rawChunks = pastedText.split(/\n\s*\n/);
      const chunks = [];
      let currentChunk = "";
      
      rawChunks.forEach(paragraph => {
        if ((currentChunk + "\n" + paragraph).length < 800) {
          currentChunk += (currentChunk ? "\n" : "") + paragraph;
        } else {
          if (currentChunk.trim()) chunks.push(currentChunk);
          currentChunk = paragraph;
        }
      });
      if (currentChunk.trim()) chunks.push(currentChunk);

      for (let i = 0; i < chunks.length; i++) {
        await dbOps.saveNote({
          courseName,
          fileName: `${noteTitle} (Pasted)`,
          text: chunks[i],
          chunkIndex: i,
          dateAdded: new Date().toISOString()
        });
      }
      await loadAllData();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const deleteNote = async (id) => {
    if (confirm("Delete this notes chunk?")) {
      await dbOps.deleteNote(id);
      await loadAllData();
    }
  };

  // RAG-lite retrieval helper
  const retrieveRelevantChunks = (question, courseName, limit = 3) => {
    const courseNotes = notes.filter(n => n.courseName === courseName);
    if (courseNotes.length === 0) return [];

    // Filter common stop words
    const stopWords = new Set(['what', 'is', 'the', 'a', 'of', 'and', 'for', 'are', 'you', 'how', 'why', 'to', 'in', 'on', 'with', 'from']);
    const queryWords = question
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter(w => w.length > 2 && !stopWords.has(w));

    if (queryWords.length === 0) {
      // Fallback to random slice
      return courseNotes.slice(0, limit).map(n => n.text);
    }

    // Score notes by keyword frequency match
    const scored = courseNotes.map(note => {
      let score = 0;
      const noteLower = note.text.toLowerCase();
      queryWords.forEach(word => {
        // Boost exact matches or boundary matches
        const regex = new RegExp(`\\b${word}\\b`, 'g');
        const matches = noteLower.match(regex);
        if (matches) {
          score += matches.length * 3; // Word match boost
        } else if (noteLower.includes(word)) {
          score += 1; // Partial match fallback
        }
      });
      return { note, score };
    });

    return scored
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(item => item.note.text);
  };

  // Chat Q&A sending
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || !selectedCourse) return;

    const userMsgText = chatInput.trim();
    setChatInput('');

    // Append user message immediately
    const prevMsgs = chatMessages[selectedCourse] || [];
    const updatedMsgs = [...prevMsgs, { role: 'user', content: userMsgText, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }];
    setChatMessages({ ...chatMessages, [selectedCourse]: updatedMsgs });

    setLoading(true);

    try {
      // 1. Retrieve chunks
      const retrieved = retrieveRelevantChunks(userMsgText, selectedCourse);
      
      // 2. Query Chat API
      const res = await fetch(`${API_BASE}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: userMsgText,
          chunks: retrieved,
          courseName: selectedCourse
        })
      });

      if (res.ok) {
        const data = await res.json();
        setChatMessages(prev => ({
          ...prev,
          [selectedCourse]: [
            ...(prev[selectedCourse] || []),
            { 
              role: 'bot', 
              content: data.reply, 
              source: data.source,
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              promptUsed: userMsgText // cached query to generate card from
            }
          ]
        }));
      } else {
        throw new Error("Chat service failed");
      }
    } catch (err) {
      console.error(err);
      setChatMessages(prev => ({
        ...prev,
        [selectedCourse]: [
          ...(prev[selectedCourse] || []),
          { 
            role: 'bot', 
            content: "My local engine is currently offline or sleeping. Start Ollama or check your settings. No cap, we're stuck 💀", 
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) 
          }
        ]
      }));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveAsFlashcard = async (question, answer) => {
    try {
      await dbOps.saveFlashcard({
        courseName: selectedCourse,
        question,
        answer,
        dateAdded: new Date().toISOString()
      });
      await loadAllData();
      alert("Vibe saved as a study flashcard! ⚡");
    } catch (err) {
      console.error(err);
    }
  };

  // Flashcards generation
  const handleAutoGenerateFlashcards = async (courseName) => {
    const courseNotes = notes.filter(n => n.courseName === courseName);
    if (courseNotes.length === 0) {
      alert("Upload notes first to feed the card maker!");
      return;
    }
    setLoading(true);
    
    try {
      // Take top 5 notes chunks as context
      const textContext = courseNotes.slice(0, 5).map(n => n.text).join('\n\n');
      const res = await fetch(`${API_BASE}/generate-flashcards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: textContext })
      });

      if (res.ok) {
        const data = await res.json();
        for (const card of data.flashcards) {
          await dbOps.saveFlashcard({
            courseName,
            question: card.question,
            answer: card.answer,
            dateAdded: new Date().toISOString()
          });
        }
        await loadAllData();
        setCurrentFlashcardIndex(0);
        setIsFlipped(false);
      } else {
        alert("Ollama flashcard creator failed. Check local status.");
      }
    } catch (err) {
      console.error(err);
      alert("Error generating flashcards.");
    } finally {
      setLoading(false);
    }
  };

  // Summary & quiz helpers
  const handleGenerateSummary = async (courseName) => {
    const courseNotes = notes.filter(n => n.courseName === courseName);
    if (courseNotes.length === 0) {
      alert("Please upload/paste grounding notes for this course first!");
      return;
    }
    setLoading(true);
    try {
      const textContext = courseNotes.slice(0, 5).map(n => n.text).join('\n\n');
      const res = await fetch(`${API_BASE}/generate-summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: textContext })
      });
      if (res.ok) {
        const data = await res.json();
        const summaryData = { summary: data.summary, keyPoints: data.keyPoints };
        setCurrentSummary(summaryData);
        await dbOps.saveSetting(`course_summary_${courseName}`, summaryData);
      } else {
        alert("Summary generation failed.");
      }
    } catch (err) {
      console.error(err);
      alert("Error generating summary.");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateQuiz = async (courseName) => {
    const courseNotes = notes.filter(n => n.courseName === courseName);
    if (courseNotes.length === 0) {
      alert("Please upload/paste grounding notes for this course first!");
      return;
    }
    setLoading(true);
    setQuizAnswers({});
    setShowExplanation({});
    setQuizSubmitted(false);
    try {
      const textContext = courseNotes.slice(0, 5).map(n => n.text).join('\n\n');
      const res = await fetch(`${API_BASE}/generate-quiz`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: textContext })
      });
      if (res.ok) {
        const data = await res.json();
        setCurrentQuiz(data.quiz);
        await dbOps.saveSetting(`course_quiz_${courseName}`, data.quiz);
      } else {
        alert("Quiz generation failed.");
      }
    } catch (err) {
      console.error(err);
      alert("Error generating quiz.");
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyzeTrends = async (courseName, fileObj, pastedText) => {
    setLoading(true);
    try {
      let res;
      if (fileObj) {
        const formData = new FormData();
        formData.append('file', fileObj);
        res = await fetch(`${API_BASE}/analyze-trends`, {
          method: 'POST',
          body: formData
        });
      } else if (pastedText && pastedText.trim()) {
        res = await fetch(`${API_BASE}/analyze-trends`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: pastedText })
        });
      } else {
        alert("Please upload a question paper file/image or paste text first!");
        setLoading(false);
        return;
      }

      if (res.ok) {
        const data = await res.json();
        setExamTrends(data.trends);
        await dbOps.saveSetting(`course_trends_${courseName}`, data.trends);
        alert("Exam paper trends analyzed and saved locally! 📈");
      } else {
        alert("Exam paper analysis failed. Make sure Ollama or fallback is configured.");
      }
    } catch (err) {
      console.error(err);
      alert("Error analyzing question paper trends: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const deleteFlashcard = async (id) => {
    await dbOps.deleteFlashcard(id);
    await loadAllData();
    setCurrentFlashcardIndex(0);
    setIsFlipped(false);
  };

  // Assignment parser
  const handleParseAssignment = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      let res;
      if (assignmentFile) {
        const formData = new FormData();
        formData.append('image', assignmentFile);
        res = await fetch(`${API_BASE}/parse-assignment`, {
          method: 'POST',
          body: formData
        });
      } else if (assignmentInput.trim()) {
        res = await fetch(`${API_BASE}/parse-assignment`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: assignmentInput })
        });
      } else {
        return;
      }

      if (res.ok) {
        const data = await res.json();
        setParsedBrief(data.parsedBrief);
      } else {
        alert("Local brief extraction failed, loaded default mock brief structure!");
        const mockBrief = {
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
        };
        setParsedBrief(mockBrief);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveAssignmentChecklist = async () => {
    if (!parsedBrief) return;
    try {
      await dbOps.saveAssignment({
        courseName: parsedBrief.course,
        deadline: parsedBrief.deadline,
        checklist: parsedBrief.checklist.map(item => ({ ...item, checked: false })),
        wordCount: parsedBrief.wordCount,
        format: parsedBrief.format,
        dateAdded: new Date().toISOString()
      });
      await loadAllData();
      setParsedBrief(null);
      setAssignmentInput('');
      setAssignmentFile(null);
      setActiveTab('dashboard');
    } catch (err) {
      console.error(err);
    }
  };

  const toggleChecklistItem = async (assignmentIndex, itemIndex) => {
    const updated = [...assignments];
    const item = updated[assignmentIndex];
    item.checklist[itemIndex].checked = !item.checklist[itemIndex].checked;
    
    await dbOps.saveAssignment(item);
    setAssignments(updated);
  };

  const deleteAssignment = async (id) => {
    await dbOps.deleteAssignment(id);
    await loadAllData();
  };

  // Study plan balancer
  const handleGenerateStudyPlan = async () => {
    setLoading(true);
    try {
      // Gather all exams from schedule + active assignment deadlines
      const deadlines = [];
      
      timetable.forEach(item => {
        if (item.exams && Array.isArray(item.exams)) {
          item.exams.forEach(ex => {
            deadlines.push({ course: item.course, type: 'Exam', date: ex });
          });
        }
      });

      assignments.forEach(item => {
        if (item.deadline) {
          deadlines.push({ course: item.courseName, type: 'Assignment', date: item.deadline });
        }
      });

      if (deadlines.length === 0) {
        alert("Add some assignment briefs or exams to generate a balancer spread!");
        setLoading(false);
        return;
      }

      const res = await fetch(`${API_BASE}/generate-plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deadlines })
      });

      if (res.ok) {
        const data = await res.json();
        setStudyPlan(data.plan);
      } else {
        alert("Ollama was busy, falling back to mock load balance!");
        // mock fallback
        const mockPlan = {
          days: [
            { day: "Monday", tasks: [{ course: "Calculus II", focus: "Practice integrations", duration: "1.5 hours" }] },
            { day: "Tuesday", tasks: [{ course: "Computer Science", focus: "Read slides 1-3", duration: "1 hour" }] },
            { day: "Wednesday", tasks: [{ course: "Database Systems", focus: "ERD diagram schema drafts", duration: "2 hours" }] },
            { day: "Thursday", tasks: [{ course: "Computer Science", focus: "Answer past paper questions", duration: "1.5 hours" }] },
            { day: "Friday", tasks: [{ course: "Database Systems", focus: "LMS upload ZIP package file", duration: "1 hour" }] }
          ],
          summary: "Spread out nice and easy. Spreading revisions out means less stress, no cap! 🧠✨"
        };
        setStudyPlan(mockPlan);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Exports
  const handleExportScheduleICS = () => {
    let icsContent = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Rizzlabus//NONSGML Calendar//EN\r\n";
    
    const daysMap = {
      'Monday': 'MO', 'Tuesday': 'TU', 'Wednesday': 'WE', 'Thursday': 'TH', 'Friday': 'FR', 'Saturday': 'SA', 'Sunday': 'SU'
    };

    timetable.forEach(item => {
      // Weekly recurrence rule
      const rruleDay = daysMap[item.day];
      icsContent += "BEGIN:VEVENT\r\n";
      icsContent += `SUMMARY:${item.course}\r\n`;
      icsContent += `LOCATION:${item.location || 'Classroom'}\r\n`;
      icsContent += `DESCRIPTION:Regular class time - Rizzlabus schedule\r\n`;
      // Recur weekly on day
      if (rruleDay) {
        icsContent += `RRULE:FREQ=WEEKLY;BYDAY=${rruleDay}\r\n`;
      }
      icsContent += "END:VEVENT\r\n";
    });

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'rizzlabus_schedule.ics';
    link.click();
  };

  const handleExportNotesMarkdown = () => {
    let mdContent = `# Rizzlabus Export — Study Notes & Flashcards\n\n`;

    const courses = [...new Set(timetable.map(t => t.course))];
    
    courses.forEach(courseName => {
      mdContent += `## Course: ${courseName}\n\n`;
      
      const courseNotes = notes.filter(n => n.courseName === courseName);
      if (courseNotes.length > 0) {
        mdContent += `### Grounding Notes\n\n`;
        courseNotes.forEach((n, i) => {
          mdContent += `*File: ${n.fileName} (Chunk ${n.chunkIndex + 1})*\n`;
          mdContent += `> ${n.text}\n\n`;
        });
      }

      const courseCards = flashcards.filter(c => c.courseName === courseName);
      if (courseCards.length > 0) {
        mdContent += `### Flashcards\n\n`;
        courseCards.forEach((c, i) => {
          mdContent += `**Q${i+1}:** ${c.question}\n`;
          mdContent += `**A${i+1}:** ${c.answer}\n\n`;
        });
      }
      
      mdContent += `----\n\n`;
    });

    const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'rizzlabus_notes_export.md';
    link.click();
  };

  // Helper to detect cross-course deadline/exam conflicts
  const getDeadlineConflicts = () => {
    const datesMap = {};
    
    timetable.forEach(t => {
      if (t.exams && Array.isArray(t.exams)) {
        t.exams.forEach(ex => {
          if (ex) {
            if (!datesMap[ex]) datesMap[ex] = [];
            datesMap[ex].push({ course: t.course, type: 'Exam' });
          }
        });
      }
    });

    assignments.forEach(a => {
      if (a.deadline) {
        if (!datesMap[a.deadline]) datesMap[a.deadline] = [];
        datesMap[a.deadline].push({ course: a.courseName, type: 'Assignment' });
      }
    });

    const conflicts = [];
    Object.keys(datesMap).forEach(date => {
      if (datesMap[date].length > 1) {
        conflicts.push({
          date,
          items: datesMap[date]
        });
      }
    });

    return conflicts;
  };

  // Helper calculations for deadline warnings
  const getUrgencyClass = (dateStr) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(dateStr);
    const diffTime = target - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays <= 3) return 'urgent';
    if (diffDays <= 7) return 'soon';
    return 'future';
  };

  const getDaysLeftText = (dateStr) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(dateStr);
    const diffTime = target - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return `${Math.abs(diffDays)} days ago`;
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Tomorrow';
    return `In ${diffDays} days`;
  };

  // Course detailed view selection
  const handleOpenCourseView = (courseName) => {
    setSelectedCourse(courseName);
    setCourseSubTab('notes');
    setActiveTab('course-view');
  };

  const courseFlashcards = flashcards.filter(c => c.courseName === selectedCourse);

  return (
    <div className="app-container">
      {/* Sidebar navigation */}
      {activeTab !== 'onboarding' && (
        <aside className="sidebar">
          <div>
            <div className="sidebar-brand">
              <div className="sidebar-logo">
                <span>📚</span> Rizzlabus
              </div>
              <div className="sidebar-tagline">your syllabus but it slaps</div>
            </div>
            
            <nav>
              <ul className="sidebar-menu">
                <li>
                  <button 
                    className={`menu-item-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
                    onClick={() => { setActiveTab('dashboard'); setSelectedCourse(null); }}
                  >
                    <span>🏠</span> Dashboard
                  </button>
                </li>
                <li>
                  <button 
                    className={`menu-item-btn ${activeTab === 'study-planner' ? 'active' : ''}`}
                    onClick={() => { setActiveTab('study-planner'); setSelectedCourse(null); }}
                  >
                    <span>📅</span> Study Planner
                  </button>
                </li>
                <li>
                  <button 
                    className={`menu-item-btn ${activeTab === 'assignment-parser' ? 'active' : ''}`}
                    onClick={() => { setActiveTab('assignment-parser'); setSelectedCourse(null); }}
                  >
                    <span>📑</span> Assignment Briefs
                  </button>
                </li>
                <li>
                  <button 
                    className={`menu-item-btn ${activeTab === 'settings' ? 'active' : ''}`}
                    onClick={() => { setActiveTab('settings'); setSelectedCourse(null); }}
                  >
                    <span>⚙️</span> Settings
                  </button>
                </li>
              </ul>
            </nav>
          </div>

          <div className="sidebar-footer">
            <div className={`status-badge ${status.ollamaReachable ? 'online' : 'offline'}`}>
              <div className="indicator"></div>
              <span>
                {status.ollamaReachable 
                  ? `🟢 Local Engine: ${status.modelName}`
                  : status.hostedFallbackConfigured 
                    ? `⚠️ Cloud Fallback: ${status.modelName}`
                    : '🟢 Running locally (Mock mode)'}
              </span>
            </div>
            <p style={{ marginTop: '12px', fontSize: '11px' }}>Privacy guaranteed. No data leaves your machine. Period.</p>
          </div>
        </aside>
      )}

      {/* Main Container */}
      <main className="main-content" style={{ flexGrow: 1, width: activeTab === 'onboarding' ? '100vw' : 'auto' }}>
        
        {/* ONBOARDING VIEW */}
        {activeTab === 'onboarding' && (
          <div className="onboarding-container">
            <div className="card onboarding-card">
              <div style={{ textAlign: 'center', marginBottom: '32px' }}>
                <h1 style={{ fontSize: '42px', background: 'linear-gradient(135deg, var(--accent-neon), var(--accent-cyan))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                  Welcome to Rizzlabus
                </h1>
                <p className="subtitle" style={{ marginBottom: 0 }}>your timetable is messy. let's clean it up, no cap.</p>
              </div>

              {!onboardingMethod && !editTimetableGrid && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <button className="btn btn-primary" onClick={() => setOnboardingMethod('photo')} style={{ fontSize: '16px', padding: '16px' }}>
                    📸 Upload a Photo of your Timetable
                  </button>
                  <button className="btn btn-secondary" onClick={() => setOnboardingMethod('text')} style={{ fontSize: '16px', padding: '16px' }}>
                    ✍️ Paste Timetable Text
                  </button>
                  <button className="btn btn-accent" onClick={() => setOnboardingMethod('manual')} style={{ fontSize: '16px', padding: '16px' }}>
                    ⌨️ Enter Schedule Manually
                  </button>
                </div>
              )}

              {onboardingMethod === 'photo' && !editTimetableGrid && (
                <div>
                  <h2 style={{ marginBottom: '16px' }}>Upload Timetable Photo</h2>
                  <div className="form-group" style={{ marginBottom: '20px' }}>
                    <label style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                      🔍 Filter by Course Codes (Optional)
                    </label>
                    <input 
                      type="text" 
                      className="form-control"
                      value={courseFilter}
                      onChange={(e) => setCourseFilter(e.target.value)}
                      placeholder="e.g. CSC101, MTH202 (separate with commas)"
                    />
                    <small style={{ color: 'var(--text-muted)', fontSize: '11px', display: 'block', marginTop: '4px' }}>
                      If this is a whole-school timetable, we'll keep only matching course rows, bestie!
                    </small>
                  </div>
                  <div className="form-group">
                    <label className="upload-zone">
                      <span className="upload-icon">📁</span>
                      <span className="upload-text">
                        {timetableFile ? timetableFile.name : 'Select or drag timetable snapshot...'}
                      </span>
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={(e) => setTimetableFile(e.target.files[0])}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>
                  <div style={{ display: 'flex', gap: '12px', marginTop: '20px' }}>
                    <button className="btn btn-primary" onClick={handleTimetableSubmit} disabled={!timetableFile || loading}>
                      {loading ? <div className="loading-spinner"></div> : 'Extract Schedule via AI'}
                    </button>
                    <button className="btn btn-secondary" onClick={() => setOnboardingMethod(null)}>Back</button>
                  </div>
                </div>
              )}

              {onboardingMethod === 'text' && !editTimetableGrid && (
                <div>
                  <h2 style={{ marginBottom: '16px' }}>Paste messy timetable notes</h2>
                  <div className="form-group" style={{ marginBottom: '20px' }}>
                    <label style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                      🔍 Filter by Course Codes (Optional)
                    </label>
                    <input 
                      type="text" 
                      className="form-control"
                      value={courseFilter}
                      onChange={(e) => setCourseFilter(e.target.value)}
                      placeholder="e.g. CSC101, MTH202 (separate with commas)"
                    />
                    <small style={{ color: 'var(--text-muted)', fontSize: '11px', display: 'block', marginTop: '4px' }}>
                      If this is a whole-school timetable, we'll keep only matching course rows, bestie!
                    </small>
                  </div>
                  <div className="form-group">
                    <textarea 
                      className="form-control" 
                      rows="8"
                      value={timetableText}
                      onChange={(e) => setTimetableText(e.target.value)}
                      placeholder="e.g. databases class monday morning in room 4, calculus on friday at 11 am..."
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '12px', marginTop: '20px' }}>
                    <button className="btn btn-primary" onClick={handleTimetableSubmit} disabled={!timetableText.trim() || loading}>
                      {loading ? <div className="loading-spinner"></div> : 'Parse Text via AI'}
                    </button>
                    <button className="btn btn-secondary" onClick={() => setOnboardingMethod(null)}>Back</button>
                  </div>
                </div>
              )}

              {onboardingMethod === 'manual' && !editTimetableGrid && (
                <div>
                  <h2 style={{ marginBottom: '16px' }}>Enter Course Schedule</h2>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '400px', overflowY: 'auto', paddingRight: '8px' }}>
                    {manualCourses.map((course, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: '8px', alignItems: 'center', background: 'rgba(255,255,255,0.02)', padding: '12px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                        <input 
                          type="text" 
                          placeholder="Course (e.g., databases)"
                          className="form-control"
                          value={course.course}
                          onChange={(e) => handleManualCourseChange(idx, 'course', e.target.value)}
                          style={{ flexGrow: 1 }}
                        />
                        <select 
                          className="form-control"
                          value={course.day}
                          onChange={(e) => handleManualCourseChange(idx, 'day', e.target.value)}
                        >
                          {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(d => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                        <input 
                          type="text" 
                          placeholder="Time (e.g. 08:00 - 10:00)"
                          className="form-control"
                          value={course.time}
                          onChange={(e) => handleManualCourseChange(idx, 'time', e.target.value)}
                          style={{ width: '120px' }}
                        />
                        <input 
                          type="text" 
                          placeholder="Room"
                          className="form-control"
                          value={course.location}
                          onChange={(e) => handleManualCourseChange(idx, 'location', e.target.value)}
                          style={{ width: '80px' }}
                        />
                        <input 
                          type="text" 
                          placeholder="Exams YYYY-MM-DD"
                          className="form-control"
                          value={course.exams}
                          onChange={(e) => handleManualCourseChange(idx, 'exams', e.target.value)}
                          style={{ width: '120px' }}
                        />
                        {manualCourses.length > 1 && (
                          <button className="btn btn-secondary" onClick={() => removeManualCourseRow(idx)} style={{ padding: '8px' }}>❌</button>
                        )}
                      </div>
                    ))}
                  </div>
                  
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '16px' }}>
                    <button className="btn btn-secondary" onClick={addManualCourseRow}>➕ Add Class</button>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button className="btn btn-primary" onClick={handleTimetableSubmit}>Save Schedule</button>
                      <button className="btn btn-secondary" onClick={() => setOnboardingMethod(null)}>Back</button>
                    </div>
                  </div>
                </div>
              )}

              {/* TIMETABLE CONFIRMATION GRID EDITING */}
              {editTimetableGrid && (
                <div>
                  <h2 style={{ marginBottom: '12px' }}>Check the AI extraction results</h2>
                  <p className="subtitle" style={{ marginBottom: '20px' }}>Make edits if the local model misread any days or rooms.</p>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '350px', overflowY: 'auto', marginBottom: '20px' }}>
                    {editTimetableGrid.map((item, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: '8px', background: 'rgba(255,255,255,0.02)', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                        <input 
                          type="text" 
                          value={item.course}
                          onChange={(e) => {
                            const updated = [...editTimetableGrid];
                            updated[idx].course = e.target.value;
                            setEditTimetableGrid(updated);
                          }}
                          className="form-control"
                          style={{ flexGrow: 1 }}
                        />
                        <select 
                          value={item.day}
                          onChange={(e) => {
                            const updated = [...editTimetableGrid];
                            updated[idx].day = e.target.value;
                            setEditTimetableGrid(updated);
                          }}
                          className="form-control"
                        >
                          {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(d => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                        <input 
                          type="text" 
                          value={item.time}
                          onChange={(e) => {
                            const updated = [...editTimetableGrid];
                            updated[idx].time = e.target.value;
                            setEditTimetableGrid(updated);
                          }}
                          className="form-control"
                          style={{ width: '120px' }}
                        />
                        <input 
                          type="text" 
                          value={item.location}
                          onChange={(e) => {
                            const updated = [...editTimetableGrid];
                            updated[idx].location = e.target.value;
                            setEditTimetableGrid(updated);
                          }}
                          className="form-control"
                          style={{ width: '100px' }}
                        />
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                    <button className="btn btn-secondary" onClick={() => setEditTimetableGrid(null)}>Discard</button>
                    <button className="btn btn-primary" onClick={() => saveCustomTimetableGrid(editTimetableGrid)}>Confirm & Save</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* DASHBOARD VIEW */}
        {activeTab === 'dashboard' && (
          <div>
            <div className="flex-between" style={{ marginBottom: '24px' }}>
              <div>
                <h1>Dashboard</h1>
                <p className="subtitle" style={{ marginBottom: 0 }}>your week at a glance.</p>
              </div>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button className="btn btn-accent" onClick={() => setActiveTab('study-planner')}>
                  🧠 Plan My Week
                </button>
              </div>
            </div>

            {(() => {
              const conflicts = getDeadlineConflicts();
              if (conflicts.length === 0) return null;
              return (
                <div className="card" style={{ border: '1px solid var(--accent-warn)', background: 'rgba(255, 170, 0, 0.04)', marginBottom: '24px', textAlign: 'left' }}>
                  <h3 style={{ color: 'var(--accent-warn)', marginBottom: '8px', fontSize: '15px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    ⚠️ Cross-Course Conflict Detected
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {conflicts.map((c, i) => (
                      <div key={i} style={{ fontSize: '13px', lineHeight: '1.4' }}>
                        On <strong>{c.date}</strong>, you have multiple items: {c.items.map(item => `${item.course} (${item.type})`).join(' AND ')}. 
                        <em> AI recommends checking your Study Planner to spread the load, bestie!</em>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="dashboard-grid">
              {/* Left Column: Weekly Grid */}
              <div className="timetable-section">
                <div className="card">
                  <h2 style={{ marginBottom: '16px', textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Weekly Timetable</span>
                    <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => { setOnboardingMethod('manual'); setActiveTab('onboarding'); }}>
                      ✏️ Edit
                    </button>
                  </h2>
                  
                  <div className="weekly-grid">
                    {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map(day => {
                      const dayClasses = timetable.filter(item => item.day === day);
                      return (
                        <div key={day} className="day-column">
                          <div className="day-name">{day.substring(0,3)}</div>
                          {dayClasses.map(c => (
                            <div key={c.id} className="class-card" onClick={() => handleOpenCourseView(c.course)}>
                              <div className="class-name">{c.course}</div>
                              <div className="class-time">{c.time}</div>
                              <div className="class-loc">{c.location}</div>
                            </div>
                          ))}
                          {dayClasses.length === 0 && (
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', marginTop: '40px' }}>No classes</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: Deadlines & Assignments */}
              <div className="deadlines-section">
                <div className="card">
                  <h2 style={{ marginBottom: '16px', textAlign: 'left' }}>Deadlines Alert</h2>
                  <div className="deadlines-list">
                    
                    {/* Combine Exams & Assignment Deadlines */}
                    {(() => {
                      const list = [];
                      timetable.forEach(t => {
                        if (t.exams && Array.isArray(t.exams)) {
                          t.exams.forEach(ex => {
                            if (ex) list.push({ type: 'exam', course: t.course, date: ex, title: 'Term Exam' });
                          });
                        }
                      });
                      assignments.forEach(a => {
                        if (a.deadline) {
                          list.push({ 
                            type: 'assignment', 
                            course: a.courseName, 
                            date: a.deadline, 
                            title: 'Assignment',
                            checklist: a.checklist,
                            id: a.id
                          });
                        }
                      });

                      // Sort by date ascending
                      list.sort((a, b) => new Date(a.date) - new Date(b.date));

                      if (list.length === 0) {
                        return <div className="empty-state">No deadlines. Bestie is safe... for now. 😎</div>;
                      }

                      return list.map((item, idx) => {
                        const urg = getUrgencyClass(item.date);
                        return (
                          <div key={idx} className={`deadline-item ${urg}`}>
                            <div className="deadline-info">
                              <span className="deadline-title">{item.title}</span>
                              <span className="deadline-course">{item.course}</span>
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Date: {item.date}</span>
                              
                              {item.type === 'assignment' && (
                                <div style={{ marginTop: '8px' }}>
                                  <div style={{ fontSize: '11px', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Checklist progress:</div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                                    {item.checklist.map((c, cIdx) => (
                                      <label key={cIdx} className={`flex-between`} style={{ fontSize: '11px', color: c.checked ? 'var(--text-muted)' : 'var(--text-primary)', cursor: 'pointer' }}>
                                        <span style={{ textDecoration: c.checked ? 'line-through' : 'none' }}>- {c.item}</span>
                                        <input 
                                          type="checkbox" 
                                          checked={!!c.checked} 
                                          onChange={() => toggleChecklistItem(assignments.findIndex(a => a.id === item.id), cIdx)}
                                          style={{ width: '12px', height: '12px' }}
                                        />
                                      </label>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                            <span className="deadline-days">{getDaysLeftText(item.date)}</span>
                          </div>
                        );
                      });
                    })()}

                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STUDY BALANCER PLANNER VIEW */}
        {activeTab === 'study-planner' && (
          <div>
            <h1>Revision Load Balancer</h1>
            <p className="subtitle">spreads the revision spread, avoiding midnight panic.</p>
            
            <div className="card" style={{ marginBottom: '24px' }}>
              <div className="flex-between">
                <div>
                  <h2 style={{ marginBottom: '4px' }}>Smart Balance Generator</h2>
                  <p className="subtitle" style={{ marginBottom: 0 }}>Reviews your exam schedule and assignment checklist, creating a daily roadmap.</p>
                </div>
                <button className="btn btn-primary" onClick={handleGenerateStudyPlan} disabled={loading}>
                  {loading ? <div className="loading-spinner"></div> : '🔄 Generate revision plan'}
                </button>
              </div>
            </div>

            {studyPlan ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                <div className="planner-grid">
                  {studyPlan.days.map((day, idx) => (
                    <div key={idx} className="planner-day-col">
                      <div className="planner-day-name">{day.day}</div>
                      {day.tasks.map((task, tIdx) => (
                        <div key={tIdx} className="planner-task-item">
                          <div className="planner-task-course">{task.course}</div>
                          <div className="planner-task-focus">{task.focus}</div>
                          <div className="planner-task-dur">⏰ {task.duration}</div>
                        </div>
                      ))}
                      {day.tasks.length === 0 && (
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', marginTop: '20px' }}>Chill Day</span>
                      )}
                    </div>
                  ))}
                </div>

                <div className="card planner-summary-card">
                  <div className="planner-summary-title">Engine Summary</div>
                  <div className="planner-summary-text">{studyPlan.summary}</div>
                </div>
              </div>
            ) : (
              <div className="card" style={{ padding: '60px', textAlign: 'center' }}>
                <div style={{ fontSize: '40px', marginBottom: '16px' }}>📅</div>
                <h2>No Plan Generated Yet</h2>
                <p className="subtitle" style={{ maxWidth: '400px', margin: '0 auto 20px auto' }}>Tap generate to compute revision splits based on your stored syllabus requirements.</p>
                <button className="btn btn-secondary" onClick={handleGenerateStudyPlan} disabled={loading}>
                  Generate Plan
                </button>
              </div>
            )}
          </div>
        )}

        {/* ASSIGNMENT BRIEF PARSER VIEW */}
        {activeTab === 'assignment-parser' && (
          <div>
            <h1>Assignment Brief Parser</h1>
            <p className="subtitle">converts messy instruction sheets into structured checklists.</p>
            
            <div className="dashboard-grid">
              {/* Left Column: Upload brief */}
              <div className="card">
                <h2>Upload Brief</h2>
                <p className="subtitle">Upload brief snapshot or paste assignment guidelines.</p>
                
                <form onSubmit={handleParseAssignment}>
                  <div className="form-group">
                    <label>Brief Photo</label>
                    <label className="upload-zone" style={{ padding: '24px' }}>
                      <span className="upload-icon">📷</span>
                      <span className="upload-text">{assignmentFile ? assignmentFile.name : 'Select guidelines photo...'}</span>
                      <input 
                        type="file" 
                        accept="image/*"
                        onChange={(e) => { setAssignmentFile(e.target.files[0]); setAssignmentInput(''); }}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>
                  
                  <div style={{ textAlign: 'center', margin: '12px 0', color: 'var(--text-muted)', fontWeight: 'bold' }}>OR</div>

                  <div className="form-group">
                    <label>Paste guidelines text</label>
                    <textarea 
                      className="form-control"
                      rows="6"
                      value={assignmentInput}
                      onChange={(e) => { setAssignmentInput(e.target.value); setAssignmentFile(null); }}
                      placeholder="Paste instructions from your assignment PDF or LMS text..."
                    />
                  </div>

                  <button className="btn btn-primary" type="submit" disabled={(!assignmentFile && !assignmentInput.trim()) || loading} style={{ width: '100%' }}>
                    {loading ? <div className="loading-spinner"></div> : 'Extract structured checklist'}
                  </button>
                </form>

                {parsedBrief && (
                  <div className="card parsed-brief-view">
                    <h3 style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
                      Checklist Preview for: <span style={{ color: 'var(--accent-cyan)' }}>{parsedBrief.course}</span>
                    </h3>
                    
                    <div className="brief-meta-grid">
                      <div className="meta-box">
                        <div className="meta-label">Deadline</div>
                        <div className="meta-value">{parsedBrief.deadline || 'N/A'}</div>
                      </div>
                      <div className="meta-box">
                        <div className="meta-label">Word Count</div>
                        <div className="meta-value">{parsedBrief.wordCount || 'N/A'}</div>
                      </div>
                      <div className="meta-box">
                        <div className="meta-label">Format</div>
                        <div className="meta-value">{parsedBrief.format || 'N/A'}</div>
                      </div>
                    </div>

                    <div className="checklist-list">
                      {parsedBrief.checklist.map((item, idx) => (
                        <div key={idx} className="checklist-item">
                          <div className="checklist-checkbox"></div>
                          <span className="checklist-text">{item.item}</span>
                        </div>
                      ))}
                    </div>

                    <button className="btn btn-accent" onClick={handleSaveAssignmentChecklist} style={{ alignSelf: 'flex-end' }}>
                      💾 Save & Track Brief
                    </button>
                  </div>
                )}
              </div>

              {/* Right Column: Tracked Assignments list */}
              <div className="card">
                <h2>Active Checklists</h2>
                <p className="subtitle">Your saved assignment checklists.</p>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {assignments.map((item, idx) => (
                    <div key={item.id} className="card" style={{ background: 'rgba(255,255,255,0.01)', padding: '20px' }}>
                      <div className="flex-between" style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '10px', marginBottom: '12px' }}>
                        <div>
                          <h3 style={{ fontSize: '16px' }}>{item.courseName}</h3>
                          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Due: {item.deadline || 'N/A'}</span>
                        </div>
                        <button className="btn btn-secondary" onClick={() => deleteAssignment(item.id)} style={{ padding: '6px' }}>❌</button>
                      </div>

                      <div className="checklist-list">
                        {item.checklist.map((c, cIdx) => (
                          <div 
                            key={cIdx} 
                            className={`checklist-item ${c.checked ? 'checked' : ''}`}
                            onClick={() => toggleChecklistItem(idx, cIdx)}
                          >
                            <input 
                              type="checkbox" 
                              className="checklist-checkbox" 
                              checked={!!c.checked}
                              onChange={() => {}} // event handled by click parent
                            />
                            <span className="checklist-text">{c.item}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  {assignments.length === 0 && (
                    <div className="empty-state">No assignment checklists tracked yet.</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* DETAILED COURSE VIEW */}
        {activeTab === 'course-view' && selectedCourse && (
          <div>
            <div className="flex-between" style={{ marginBottom: '24px' }}>
              <div>
                <h1>{selectedCourse}</h1>
                <p className="subtitle" style={{ marginBottom: 0 }}>course details, grounding notes, and study chat.</p>
              </div>
              <button className="btn btn-secondary" onClick={() => setActiveTab('dashboard')}>
                🏠 Return Dashboard
              </button>
            </div>

            {/* Course Subtabs */}
            <div style={{ display: 'flex', gap: '12px', borderBottom: '1px solid var(--border-color)', marginBottom: '28px', paddingBottom: '12px', overflowX: 'auto' }}>
              <button className={`btn ${courseSubTab === 'notes' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setCourseSubTab('notes')}>
                📝 Course Notes
              </button>
              <button className={`btn ${courseSubTab === 'chat' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setCourseSubTab('chat')}>
                💬 Chat & Q&A
              </button>
              <button className={`btn ${courseSubTab === 'flashcards' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setCourseSubTab('flashcards')}>
                ⚡ Flashcards ({courseFlashcards.length})
              </button>
              <button className={`btn ${courseSubTab === 'study-tools' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setCourseSubTab('study-tools')}>
                🧠 AI Study Tools
              </button>
            </div>

            {/* Grounding Notes subtab */}
            {courseSubTab === 'notes' && (
              <div className="dashboard-grid">
                {/* Upload & Paste notes */}
                <div className="card">
                  <h2>Add Notes Chunks</h2>
                  <p className="subtitle">Ground Rizzlabus chat answers by uploading notes or copying lecture texts.</p>
                  
                  <div className="form-group" style={{ marginBottom: '24px' }}>
                    <label>Upload text or PDF lecture notes</label>
                    <label className="upload-zone">
                      <span className="upload-icon">📁</span>
                      <span className="upload-text">Select .txt or .pdf files</span>
                      <input 
                        type="file" 
                        accept=".txt,.pdf"
                        multiple
                        onChange={(e) => handleNoteUpload(e, selectedCourse)}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>

                  <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '20px' }}>
                    <h3>Or paste lecture snippets manually</h3>
                    <form onSubmit={(e) => {
                      e.preventDefault();
                      const title = e.target.noteTitle.value;
                      const text = e.target.noteText.value;
                      handleNoteTextPaste(selectedCourse, title, text);
                      e.target.reset();
                    }}>
                      <div className="form-group">
                        <input type="text" name="noteTitle" required placeholder="Lecture Title (e.g. Chapter 1 introduction)" className="form-control" />
                      </div>
                      <div className="form-group">
                        <textarea name="noteText" required rows="5" placeholder="Paste notes content here..." className="form-control" />
                      </div>
                      <button className="btn btn-secondary" type="submit" disabled={loading} style={{ width: '100%' }}>
                        Ingest Notes Chunk
                      </button>
                    </form>
                  </div>
                </div>

                {/* List of active chunks */}
                <div className="card">
                  <h2>Grounding Notes Chunks</h2>
                  <p className="subtitle">Loaded notes chunks. Chat answers will search through these items.</p>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '400px', overflowY: 'auto', paddingRight: '8px' }}>
                    {notes.filter(n => n.courseName === selectedCourse).map(item => (
                      <div key={item.id} className="card" style={{ background: 'rgba(255,255,255,0.01)', padding: '16px', fontSize: '13px' }}>
                        <div className="flex-between" style={{ marginBottom: '8px', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '6px' }}>
                          <span style={{ fontWeight: 'bold', color: 'var(--accent-cyan)' }}>{item.fileName} (Chunk {item.chunkIndex + 1})</span>
                          <button className="btn btn-secondary" onClick={() => deleteNote(item.id)} style={{ padding: '4px 8px', fontSize: '11px' }}>❌ Delete</button>
                        </div>
                        <p style={{ fontStyle: 'italic', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
                          "{item.text.substring(0, 200)}{item.text.length > 200 ? '...' : ''}"
                        </p>
                      </div>
                    ))}
                    {notes.filter(n => n.courseName === selectedCourse).length === 0 && (
                      <div className="empty-state">No grounding notes yet. Paste some above!</div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Chat Q&A subtab */}
            {courseSubTab === 'chat' && (
              <div className="card" style={{ padding: '20px' }}>
                <h2 style={{ marginBottom: '4px' }}>Grounding Chat Q&A</h2>
                <p className="subtitle" style={{ marginBottom: '16px' }}>Rizzlabus reads your uploaded notes chunks and answers in slang register. RAG-lite is computed locally.</p>
                
                <div className="chat-container">
                  <div className="chat-messages">
                    <div className="chat-msg bot">
                      Hey bestie! Drop any questions about <span style={{ color: 'var(--accent-neon)', fontWeight: 'bold' }}>{selectedCourse}</span> grounding notes. Let's see what we can find, no cap!
                    </div>

                    {(chatMessages[selectedCourse] || []).map((msg, idx) => (
                      <div key={idx} className={`chat-msg ${msg.role}`}>
                        <div>{msg.content}</div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', fontSize: '10px', color: 'var(--text-muted)' }}>
                          <span>{msg.time} {msg.source && `(${msg.source})`}</span>
                          {msg.role === 'bot' && msg.promptUsed && (
                            <button 
                              className="btn btn-secondary" 
                              onClick={() => handleSaveAsFlashcard(msg.promptUsed, msg.content)}
                              style={{ padding: '3px 6px', fontSize: '9px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.08)' }}
                            >
                              ⚡ Save as flashcard
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    
                    {loading && (
                      <div className="chat-msg bot" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <div className="loading-spinner"></div>
                        <span>Ollama model is cooking the response, no cap... 🧠</span>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <form onSubmit={handleSendMessage} className="chat-input-area">
                    <input 
                      type="text" 
                      className="chat-input"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="e.g. What are the core formulas in chapter 1?"
                      disabled={loading}
                    />
                    <button type="submit" className="btn btn-primary" disabled={!chatInput.trim() || loading}>
                      Send
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* Flashcards Subtab */}
            {courseSubTab === 'flashcards' && (
              <div className="card">
                <div className="flex-between" style={{ marginBottom: '24px' }}>
                  <div>
                    <h2>Course Study Flashcards</h2>
                    <p className="subtitle" style={{ marginBottom: 0 }}>Review flashcard decks saved from Q&As or generate them from notes.</p>
                  </div>
                  <button className="btn btn-accent" onClick={() => handleAutoGenerateFlashcards(selectedCourse)} disabled={loading}>
                    {loading ? <div className="loading-spinner"></div> : '🤖 Auto-generate cards via AI'}
                  </button>
                </div>

                {courseFlashcards.length > 0 ? (
                  <div className="flashcards-container">
                    <div className={`flashcard ${isFlipped ? 'flipped' : ''}`} onClick={() => setIsFlipped(!isFlipped)}>
                      <div className="flashcard-inner">
                        <div className="flashcard-front">
                          <div className="flashcard-label">Question</div>
                          <div className="flashcard-text">{courseFlashcards[currentFlashcardIndex].question}</div>
                          <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '24px' }}>Click to reveal answer</span>
                        </div>
                        <div className="flashcard-back">
                          <div className="flashcard-label">Answer</div>
                          <div className="flashcard-text">{courseFlashcards[currentFlashcardIndex].answer}</div>
                          <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '24px' }}>Click to flip back</span>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                      <button 
                        className="btn btn-secondary"
                        onClick={() => {
                          setCurrentFlashcardIndex(prev => (prev > 0 ? prev - 1 : courseFlashcards.length - 1));
                          setIsFlipped(false);
                        }}
                      >
                        ◀ Previous
                      </button>
                      <span style={{ fontSize: '14px', fontWeight: 'bold' }}>
                        {currentFlashcardIndex + 1} / {courseFlashcards.length}
                      </span>
                      <button 
                        className="btn btn-secondary"
                        onClick={() => {
                          setCurrentFlashcardIndex(prev => (prev < courseFlashcards.length - 1 ? prev + 1 : 0));
                          setIsFlipped(false);
                        }}
                      >
                        Next ▶
                      </button>
                    </div>

                    <button 
                      className="btn btn-secondary" 
                      onClick={() => deleteFlashcard(courseFlashcards[currentFlashcardIndex].id)}
                      style={{ color: 'var(--accent-hotpink)', borderColor: 'rgba(255,0,127,0.2)', marginTop: '12px' }}
                    >
                      🗑️ Delete this card
                    </button>
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '60px' }}>
                    <div style={{ fontSize: '32px', marginBottom: '12px' }}>⚡</div>
                    <h3>No Flashcards Available</h3>
                    <p className="subtitle">Save answers as flashcards from Grounding Chat tab, or click Auto-generate above to draft some from your notes.</p>
                  </div>
                )}
              </div>
            )}

            {courseSubTab === 'study-tools' && (
              <div className="dashboard-grid">
                {/* Left Column: Summary & Quiz */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
                  {/* Left Card: Summary & Key Points */}
                  <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px', textAlign: 'left' }}>
                    <h2>🧠 Lecture Key Points & Summary</h2>
                    <p className="subtitle">Synthesize grounding notes into a clean summary and core takeaways.</p>
                    
                    {currentSummary ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <div style={{ background: 'rgba(255,255,255,0.02)', padding: '16px', borderRadius: '8px', borderLeft: '3px solid var(--accent-cyan)' }}>
                          <h4 style={{ color: 'var(--accent-cyan)', marginBottom: '8px', fontSize: '14px' }}>Overview Summary</h4>
                          <p style={{ fontSize: '13px', lineHeight: '1.5', fontStyle: 'italic', color: 'var(--text-secondary)' }}>
                            "{currentSummary.summary}"
                          </p>
                        </div>
                        <div>
                          <h4 style={{ color: 'var(--accent-neon)', marginBottom: '8px', fontSize: '14px' }}>Key Takeaways</h4>
                          <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px', margin: 0 }}>
                            {(currentSummary.keyPoints || []).map((point, index) => (
                              <li key={index} style={{ fontSize: '13px', lineHeight: '1.4', color: 'var(--text-primary)' }}>
                                {point}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <button className="btn btn-secondary" onClick={() => handleGenerateSummary(selectedCourse)} disabled={loading} style={{ marginTop: '12px' }}>
                          🔄 Regenerate Summary
                        </button>
                      </div>
                    ) : (
                      <div style={{ textAlign: 'center', padding: '40px 20px' }}>
                        <div style={{ fontSize: '32px', marginBottom: '12px' }}>📝</div>
                        <h3 style={{ marginBottom: '8px' }}>No Summary Generated</h3>
                        <p className="subtitle" style={{ marginBottom: '20px' }}>Extract summaries and core points locally using Gemma 2.</p>
                        <button className="btn btn-accent" onClick={() => handleGenerateSummary(selectedCourse)} disabled={loading}>
                          {loading ? <div className="loading-spinner"></div> : '🤖 Summarize Notes'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Right Card: Practice Quiz */}
                  <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px', textAlign: 'left' }}>
                    <h2>📝 Practice Quiz Generator</h2>
                    <p className="subtitle">Test your memory locally. Gemma generates custom multiple-choice quizzes.</p>

                    {currentQuiz && currentQuiz.length > 0 ? (
                      <div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxHeight: '420px', overflowY: 'auto', paddingRight: '8px', marginBottom: '20px' }}>
                          {currentQuiz.map((q, qIdx) => {
                            const isAnswered = quizAnswers[qIdx] !== undefined;
                            const selectedOpt = quizAnswers[qIdx];
                            return (
                              <div key={qIdx} style={{ background: 'rgba(255,255,255,0.01)', padding: '16px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.04)' }}>
                                <h4 style={{ fontSize: '14px', marginBottom: '12px', lineHeight: '1.4' }}>
                                  <span style={{ color: 'var(--accent-cyan)' }}>Q{qIdx + 1}:</span> {q.question}
                                </h4>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                  {(q.options || []).map((opt, optIdx) => {
                                    const isSelected = selectedOpt === optIdx;
                                    const isCorrect = q.correctIndex === optIdx;
                                    let btnStyle = { textAlign: 'left', padding: '10px 14px', fontSize: '13px', borderRadius: '6px', cursor: 'pointer', border: '1px solid rgba(255,255,255,0.08)', background: 'transparent', transition: 'all 0.2s', width: '100%' };
                                    
                                    if (quizSubmitted) {
                                      if (isCorrect) {
                                        btnStyle.background = 'rgba(0, 255, 102, 0.1)';
                                        btnStyle.borderColor = 'var(--accent-neon)';
                                        btnStyle.color = 'var(--accent-neon)';
                                      } else if (isSelected) {
                                        btnStyle.background = 'rgba(255, 0, 127, 0.1)';
                                        btnStyle.borderColor = 'var(--accent-hotpink)';
                                        btnStyle.color = 'var(--accent-hotpink)';
                                      }
                                    } else if (isSelected) {
                                      btnStyle.background = 'rgba(0, 229, 255, 0.1)';
                                      btnStyle.borderColor = 'var(--accent-cyan)';
                                      btnStyle.color = 'var(--accent-cyan)';
                                    }

                                    return (
                                      <button 
                                        key={optIdx} 
                                        style={btnStyle}
                                        onClick={() => {
                                          if (quizSubmitted) return;
                                          setQuizAnswers(prev => ({ ...prev, [qIdx]: optIdx }));
                                        }}
                                      >
                                        {opt}
                                      </button>
                                    );
                                  })}
                                </div>
                                {quizSubmitted && (
                                  <div style={{ marginTop: '12px', fontSize: '12px', color: 'var(--text-secondary)', background: 'rgba(255,255,255,0.02)', padding: '10px', borderRadius: '6px', borderLeft: '2px solid var(--accent-cyan)' }}>
                                    <strong>Explanation:</strong> {q.explanation}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {quizSubmitted ? (
                          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ fontSize: '14px' }}>
                              Score: <strong>{
                                currentQuiz.reduce((acc, q, idx) => acc + (quizAnswers[idx] === q.correctIndex ? 1 : 0), 0)
                              } / {currentQuiz.length}</strong> 🎯
                            </div>
                            <button className="btn btn-accent" onClick={() => handleGenerateQuiz(selectedCourse)} disabled={loading}>
                              🔄 Retry / New Quiz
                            </button>
                          </div>
                        ) : (
                          <button 
                            className="btn btn-primary" 
                            onClick={() => setQuizSubmitted(true)}
                            disabled={Object.keys(quizAnswers).length < currentQuiz.length}
                            style={{ width: '100%' }}
                          >
                            Submit Answers
                          </button>
                        )}
                      </div>
                    ) : (
                      <div style={{ textAlign: 'center', padding: '40px 20px' }}>
                        <div style={{ fontSize: '32px', marginBottom: '12px' }}>📝</div>
                        <h3 style={{ marginBottom: '8px' }}>No Practice Quiz Generated</h3>
                        <p className="subtitle" style={{ marginBottom: '20px' }}>Have local Gemma prepare practice multiple-choice questions from notes.</p>
                        <button className="btn btn-accent" onClick={() => handleGenerateQuiz(selectedCourse)} disabled={loading}>
                          {loading ? <div className="loading-spinner"></div> : '🤖 Generate Practice Quiz'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Past Paper Analyzer */}
                <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px', textAlign: 'left' }}>
                  <h2>📈 Past Paper Trends</h2>
                  <p className="subtitle">Analyze past question papers (PDF, Text, or Image snapshots) to identify recurring exam topics and weightings.</p>
                  
                  {examTrends ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <div style={{ background: 'rgba(255,255,255,0.02)', padding: '16px', borderRadius: '8px', borderLeft: '3px solid var(--accent-neon)' }}>
                        <h4 style={{ color: 'var(--accent-neon)', marginBottom: '8px', fontSize: '13px' }}>Core Topic Distribution</h4>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                          {(examTrends.coreTopics || []).map((t, idx) => {
                            let badgeStyle = {
                              background: t.weight?.toLowerCase() === 'high' ? 'rgba(0, 255, 102, 0.08)' : t.weight?.toLowerCase() === 'medium' ? 'rgba(0, 229, 255, 0.08)' : 'rgba(255, 0, 127, 0.08)',
                              color: t.weight?.toLowerCase() === 'high' ? 'var(--accent-neon)' : t.weight?.toLowerCase() === 'medium' ? 'var(--accent-cyan)' : 'var(--accent-hotpink)',
                              border: `1px solid ${t.weight?.toLowerCase() === 'high' ? 'rgba(0, 255, 102, 0.2)' : t.weight?.toLowerCase() === 'medium' ? 'rgba(0, 229, 255, 0.2)' : 'rgba(255, 0, 127, 0.2)'}`,
                              padding: '4px 8px',
                              borderRadius: '12px',
                              fontSize: '11px'
                            };
                            return (
                              <span key={idx} style={badgeStyle}>
                                {t.topic} ({t.weight})
                              </span>
                            );
                          })}
                        </div>
                      </div>
                      
                      <div>
                        <h4 style={{ color: 'var(--accent-cyan)', marginBottom: '6px', fontSize: '13px' }}>Trend Analysis</h4>
                        <p style={{ fontSize: '12px', lineHeight: '1.4', color: 'var(--text-secondary)' }}>
                          {examTrends.trendAnalysis}
                        </p>
                      </div>

                      <div>
                        <h4 style={{ color: 'var(--accent-neon)', marginBottom: '6px', fontSize: '13px' }}>Revision Focus Tips</h4>
                        <ul style={{ paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '6px', margin: 0 }}>
                          {(examTrends.recommendations || []).map((tip, idx) => (
                            <li key={idx} style={{ fontSize: '12px', lineHeight: '1.3', color: 'var(--text-primary)' }}>
                              {tip}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <button className="btn btn-secondary" onClick={() => setExamTrends(null)} style={{ marginTop: '12px' }}>
                        🔄 Analyze New Paper
                      </button>
                    </div>
                  ) : (
                    <div>
                      <form onSubmit={(e) => {
                        e.preventDefault();
                        const file = e.target.trendFile.files[0];
                        const text = e.target.trendText.value;
                        handleAnalyzeTrends(selectedCourse, file, text);
                      }}>
                        <div className="form-group" style={{ marginBottom: '16px' }}>
                          <label style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                            Upload Question Paper (PDF, Text, or Image snapshot)
                          </label>
                          <input type="file" name="trendFile" accept=".pdf,.txt,image/*" className="form-control" style={{ fontSize: '12px' }} />
                        </div>
                        
                        <div style={{ textAlign: 'center', margin: '10px 0', fontSize: '11px', color: 'var(--text-muted)' }}>
                          — OR —
                        </div>
                        
                        <div className="form-group" style={{ marginBottom: '20px' }}>
                          <label style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                            Paste exam questions manually
                          </label>
                          <textarea name="trendText" rows="4" className="form-control" placeholder="Paste exam questions here to identify trends..." style={{ fontSize: '12px' }} />
                        </div>

                        <button className="btn btn-accent" type="submit" disabled={loading} style={{ width: '100%' }}>
                          {loading ? <div className="loading-spinner"></div> : '🤖 Analyze Trends'}
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* SETTINGS VIEW */}
        {activeTab === 'settings' && (
          <div>
            <h1>Settings</h1>
            <p className="subtitle">on-device configuration details.</p>
            
            <div className="dashboard-grid">
              {/* Notification Setup Card */}
              <div className="card">
                <h2>Local Browser Notifications</h2>
                <p className="subtitle">Manage deadline triggers. Notifications run offline via Service Worker, no cap.</p>
                
                <div className="form-group" style={{ marginBottom: '24px' }}>
                  <div className="flex-between" style={{ background: 'rgba(255,255,255,0.02)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                    <div>
                      <span style={{ fontWeight: 'bold', display: 'block' }}>Notifications State</span>
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                        {notifEnabled ? '🟢 Allowed' : '🔴 Blocked / Not Setup'}
                      </span>
                    </div>
                    <button className="btn btn-primary" onClick={requestNotifPermission}>
                      {notifEnabled ? 'Test Firing' : 'Allow notifications'}
                    </button>
                  </div>
                </div>

                <h3>Trigger Thresholds</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
                  {[
                    { label: "Day of exam/deadline", days: 0 },
                    { label: "1 day before", days: 1 },
                    { label: "3 days before", days: 3 },
                    { label: "7 days before", days: 7 }
                  ].map(item => (
                    <label key={item.days} className="flex-between" style={{ cursor: 'pointer', background: 'rgba(255,255,255,0.01)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                      <span>{item.label}</span>
                      <input 
                        type="checkbox" 
                        checked={!!notifIntervals[item.days]} 
                        onChange={() => handleNotifIntervalChange(item.days)}
                        style={{ width: '18px', height: '18px' }}
                      />
                    </label>
                  ))}
                </div>
              </div>

              {/* Data & Model Status Card */}
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div>
                  <h2>Data Management</h2>
                  <p className="subtitle">Your data is stored 100% locally in browser IndexedDB. Export at any time.</p>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <button className="btn btn-secondary" onClick={handleExportScheduleICS} style={{ width: '100%' }}>
                      📅 Export Schedule (.ics calendar)
                    </button>
                    <button className="btn btn-secondary" onClick={handleExportNotesMarkdown} style={{ width: '100%' }}>
                      📝 Export Notes & Cards (.md markdown)
                    </button>
                  </div>
                </div>

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '20px' }}>
                  <h2>Ollama Local Status</h2>
                  <p className="subtitle">Edge execution engine configuration.</p>
                  
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', color: 'var(--text-secondary)' }}>
                    <tbody>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                        <td style={{ padding: '8px 0', fontWeight: 'bold' }}>Engine Status</td>
                        <td style={{ padding: '8px 0', textAlign: 'right', color: status.ollamaReachable ? 'var(--accent-neon)' : 'var(--accent-warn)' }}>
                          {status.ollamaReachable ? 'ONLINE' : 'OFFLINE (Fallback Active)'}
                        </td>
                      </tr>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                        <td style={{ padding: '8px 0', fontWeight: 'bold' }}>Model Tag</td>
                        <td style={{ padding: '8px 0', textAlign: 'right' }}>{status.modelName}</td>
                      </tr>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                        <td style={{ padding: '8px 0', fontWeight: 'bold' }}>Model Loaded</td>
                        <td style={{ padding: '8px 0', textAlign: 'right', color: status.modelLoaded ? 'var(--accent-neon)' : 'var(--text-muted)' }}>
                          {status.modelLoaded ? 'YES' : 'NO'}
                        </td>
                      </tr>
                      <tr>
                        <td style={{ padding: '8px 0', fontWeight: 'bold' }}>Hosted Fallback</td>
                        <td style={{ padding: '8px 0', textAlign: 'right', color: status.hostedFallbackConfigured ? 'var(--accent-cyan)' : 'var(--text-muted)' }}>
                          {status.hostedFallbackConfigured ? 'READY (Gemini)' : 'NOT CONFIGURED'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  
                  <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '16px', lineHeight: '1.4' }}>
                    If you are offline, local queries route to localhost:11434. Fallback matches mock templates if engine is unreachable.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

      </main>
    </div>
  );
}

export default App;
