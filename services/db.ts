import { Notebook, SheetPage } from '../types';

// Simple implementation of IDB wrapper to avoid external heavy dependencies
const DB_NAME = 'OMRFocusDB';
const DB_VERSION = 1;
const STORE_NOTEBOOKS = 'notebooks';
const STORE_PAGES = 'pages';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NOTEBOOKS)) {
        db.createObjectStore(STORE_NOTEBOOKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PAGES)) {
        const pageStore = db.createObjectStore(STORE_PAGES, { keyPath: 'id' });
        pageStore.createIndex('notebookId', 'notebookId', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export const dbService = {
  async getAllNotebooks(): Promise<Notebook[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NOTEBOOKS, 'readonly');
      const store = tx.objectStore(STORE_NOTEBOOKS);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  async saveNotebook(notebook: Notebook): Promise<void> {
    const db = await openDB();
    const tx = db.transaction(STORE_NOTEBOOKS, 'readwrite');
    tx.objectStore(STORE_NOTEBOOKS).put(notebook);
    return new Promise((resolve) => {
      tx.oncomplete = () => resolve();
    });
  },

  async deleteNotebook(id: string): Promise<void> {
    const db = await openDB();
    const tx = db.transaction([STORE_NOTEBOOKS, STORE_PAGES], 'readwrite');
    
    // Delete the notebook
    tx.objectStore(STORE_NOTEBOOKS).delete(id);

    // Delete associated pages
    const pageStore = tx.objectStore(STORE_PAGES);
    const index = pageStore.index('notebookId');
    const request = index.getAllKeys(id);
    
    request.onsuccess = () => {
      const keys = request.result;
      keys.forEach(key => pageStore.delete(key));
    };

    return new Promise((resolve) => {
      tx.oncomplete = () => resolve();
    });
  },

  async getPagesForNotebook(notebookId: string): Promise<SheetPage[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PAGES, 'readonly');
      const store = tx.objectStore(STORE_PAGES);
      const index = store.index('notebookId');
      const request = index.getAll(notebookId);
      
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  async savePage(page: SheetPage): Promise<void> {
    const db = await openDB();
    const tx = db.transaction([STORE_PAGES, STORE_NOTEBOOKS], 'readwrite');
    const pageStore = tx.objectStore(STORE_PAGES);
    
    // We update the page count in the notebook as well
    const notebookStore = tx.objectStore(STORE_NOTEBOOKS);
    
    pageStore.put(page);

    // We can't easily count efficiently in one atomic go without reading first, 
    // but for this scale, it's fine.
    // Ideally, we just save the page here. The UI updates the count.
    
    return new Promise((resolve) => {
      tx.oncomplete = () => resolve();
    });
  },

  async deletePage(pageId: string): Promise<void> {
    const db = await openDB();
    const tx = db.transaction(STORE_PAGES, 'readwrite');
    tx.objectStore(STORE_PAGES).delete(pageId);
    return new Promise((resolve) => {
        tx.oncomplete = () => resolve();
    });
  }
};