const DB_NAME = 'rizzlabus_db';
const DB_VERSION = 2; // Incremented version to ensure fresh setup

export function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = request.result;
      
      if (!db.objectStoreNames.contains('timetable')) {
        db.createObjectStore('timetable', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('notes')) {
        db.createObjectStore('notes', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('flashcards')) {
        db.createObjectStore('flashcards', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('assignments')) {
        db.createObjectStore('assignments', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
  });
}

// Generic Store Operations
function performTransaction(storeName, mode, callback) {
  return initDB().then((db) => {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const request = callback(store);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  });
}

export const dbOps = {
  // Timetable Store
  getTimetable() {
    return performTransaction('timetable', 'readonly', (store) => store.getAll());
  },
  saveTimetableItem(item) {
    return performTransaction('timetable', 'readwrite', (store) => store.put(item));
  },
  deleteTimetableItem(id) {
    return performTransaction('timetable', 'readwrite', (store) => store.delete(id));
  },
  clearTimetable() {
    return performTransaction('timetable', 'readwrite', (store) => store.clear());
  },

  // Notes Store
  getNotes() {
    return performTransaction('notes', 'readonly', (store) => store.getAll());
  },
  saveNote(note) {
    return performTransaction('notes', 'readwrite', (store) => store.put(note));
  },
  deleteNote(id) {
    return performTransaction('notes', 'readwrite', (store) => store.delete(id));
  },

  // Flashcards Store
  getFlashcards() {
    return performTransaction('flashcards', 'readonly', (store) => store.getAll());
  },
  saveFlashcard(card) {
    return performTransaction('flashcards', 'readwrite', (store) => store.put(card));
  },
  deleteFlashcard(id) {
    return performTransaction('flashcards', 'readwrite', (store) => store.delete(id));
  },

  // Assignments Store
  getAssignments() {
    return performTransaction('assignments', 'readonly', (store) => store.getAll());
  },
  saveAssignment(assignment) {
    return performTransaction('assignments', 'readwrite', (store) => store.put(assignment));
  },
  deleteAssignment(id) {
    return performTransaction('assignments', 'readwrite', (store) => store.delete(id));
  },

  // Settings Store
  getSetting(key, defaultValue) {
    return initDB().then((db) => {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction('settings', 'readonly');
        const store = transaction.objectStore('settings');
        const request = store.get(key);

        request.onsuccess = () => {
          if (request.result) {
            resolve(request.result.value);
          } else {
            resolve(defaultValue);
          }
        };
        request.onerror = () => reject(request.error);
      });
    });
  },
  saveSetting(key, value) {
    return performTransaction('settings', 'readwrite', (store) => store.put({ key, value }));
  }
};
