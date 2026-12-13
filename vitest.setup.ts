// IndexedDB mock for happy-dom environment
// Required by Dexie.js for vault database operations
// This mock provides a minimal but functional IndexedDB implementation
// that satisfies Dexie's API expectations.

// ============================================================
// Mock IDBDatabase
// ============================================================

class MockIDBDatabase {
  name = 'AbedonFillVault';
  version = 1;
  _storeNames: Set<string> = new Set('profiles vault education experience documents'.split(' '));
  objectStoreNames: { contains: (name: string) => boolean } = {
    contains: (name: string) => this._storeNames.has(name),
  };
  onversionchange = null;
  onabort = null;
  onerror = null;

  createObjectStore(name: string, options?: any): MockIDBObjectStore {
    const store = new MockIDBObjectStore(name, this);
    this[name] = store;
    this._storeNames.add(name);
    return store;
  }

  deleteObjectStore(name: string): void {
    delete this[name];
    this._storeNames.delete(name);
  }
}

// ============================================================
// Mock IDBObjectStore
// ============================================================

class MockIDBObjectStore {
  name: string;
  keyPath: string | null;
  autoIncrement: boolean;
  _values: Map<any, any> = new Map();

  constructor(name: string, db: MockIDBDatabase) {
    this.name = name;
    this.keyPath = null;
    this.autoIncrement = false;
  }

  add(value: any, callback?: any): void {
    const key = value.id || crypto.randomUUID();
    this._values.set(key, value);
    if (callback) callback(value);
  }

  put(value: any, key?: any, callback?: any): void {
    const storeKey = key !== undefined ? key : (value.id || crypto.randomUUID());
    this._values.set(storeKey, value);
    if (callback) callback(value);
  }

  delete(key: any, callback?: any): void {
    this._values.delete(key);
    if (callback) callback();
  }

  clear(callback?: any): void {
    this._values.clear();
    if (callback) callback();
  }

  get(key: any, callback?: any): any | null {
    const value = this._values.get(key) || null;
    if (callback) callback(value);
    // Return a Promise that resolves to the value, to match Dexie's API
    return Promise.resolve(value);
  }

  getAllKeys(callback?: any): any[] {
    const keys = Array.from(this._values.keys());
    if (callback) callback(keys);
    return keys;
  }

  getAll(callback?: any): any[] {
    const values = Array.from(this._values.values());
    if (callback) callback(values);
    return values;
  }

  count(callback?: any): number {
    if (callback) callback(this._values.size);
    return this._values.size;
  }

  openCursor(range: any, direction?: string, callback?: any): void {
    const entries = Array.from(this._values.entries());
    if (callback) {
      callback({
        continue: function () { return undefined; },
        event: {},
        target: { result: entries.length > 0 ? entries[0] : null },
      });
    }
  }
}

// ============================================================
// Mock IDBIndex
// ============================================================

class MockIDBIndex {
  name: string;
  keyPath: string | string[] | null;
  unique: boolean;
  _store: MockIDBObjectStore;

  constructor(name: string, store: MockIDBObjectStore) {
    this.name = name;
    this.keyPath = null;
    this.unique = false;
    this._store = store;
  }

  get(value: any, callback?: any): void {
    const result = this._store.get(value, callback);
    if (callback && result !== undefined) callback(result);
  }

  getAllKeys(callback?: any): any[] {
    const keys = Array.from(this._store._values.keys());
    if (callback) callback(keys);
    return keys;
  }

  openCursor(range: any, direction?: string, callback?: any): void {
    const entries = Array.from(this._store._values.entries());
    if (callback) {
      callback({
        continue: function () { return undefined; },
        event: {},
        target: { result: entries.length > 0 ? entries[0] : null },
      });
    }
  }
}

// ============================================================
// Mock IDBTransaction
// ============================================================

class MockIDBTransaction {
  db: MockIDBDatabase;
  objectStoreNames: { contains: (name: string) => boolean };

  constructor(db: MockIDBDatabase) {
    this.db = db;
    this.objectStoreNames = db.objectStoreNames;
  }

  objectStore(name: string): MockIDBObjectStore {
    return this.db.objectStoreNames.contains(name)
      ? new MockIDBObjectStore(name, this.db)
      : null;
  }

  oncomplete = null;
  onerror = null;

  abort(): void {}
}

// ============================================================
// Mock IDBOpenDBRequest
// ============================================================

// Track open databases by name so we return the same request
const openDatabases: Map<string, { request: MockIDBOpenDBRequest; db: MockIDBDatabase }> = new Map();

class MockIDBOpenDBRequest {
  onsuccess: ((this: MockIDBOpenDBRequest, ev: Event) => any) | null;
  onerror: ((this: MockIDBOpenDBRequest, ev: Event) => any) | null;
  readyPromise: Promise<MockIDBDatabase>;
  result: MockIDBDatabase | null;
  error: any | null;

  constructor() {
    this.onsuccess = null;
    this.onerror = null;
    this.result = null;
    this.error = null;

    // Create a promise that resolves when onsuccess is called
    this.readyPromise = new Promise<MockIDBDatabase>((resolve) => {
      ;(this as any)._resolve = resolve;
    });
  }

  // Call this to simulate onsuccess firing
  resolveResult(db: MockIDBDatabase): void {
    this.result = db;
    this.error = null;
    if (this.onsuccess) {
      const event = new Event('success');
      this.onsuccess(event);
    }
    if (this._resolve) {
      this._resolve(db);
      this._resolve = null;
    }
  }

  // Call this to simulate onerror firing
  rejectError(err: any): void {
    this.error = err;
    this.result = null;
    if (this.onerror) {
      const event = new ErrorEvent('error', { error: err });
      this.onerror(event);
    }
  }
}

// ============================================================
// Mock IndexedDB global object
// ============================================================

// Set up global indexedDB mock
;(globalThis as any).indexedDB = {
  // open(dbName) returns a request object
  // Dexie calls: const request = indexedDB.open('dbName')
  // The request's onsuccess will be called by Dexie to get the database
  open: (dbName: string) => {
    // If this database was already opened, return the existing request
    if (openDatabases.has(dbName)) {
      const existing = openDatabases.get(dbName)!;
      // Return a fresh request that resolves with the existing db
      const request = new MockIDBOpenDBRequest();
      request.onsuccess = (ev: Event) => {
        request.result = existing.db;
      };
      request.onerror = (ev: ErrorEvent) => {
        request.error = ev.error;
      };
      return request;
    }

    const db = new MockIDBDatabase();
    const request = new MockIDBOpenDBRequest();

    // Store for future opens
    openDatabases.set(dbName, { request, db });

    // When onsuccess is called, set the result
    request.onsuccess = (ev: Event) => {
      request.result = db;
      // Dispatch versionchange event if needed
      if (db.onversionchange) {
        const versionEvent = new Event('versionchange');
        db.onversionchange(versionEvent);
      }
    };

    // Handle onerror
    request.onerror = (ev: ErrorEvent) => {
      request.error = ev.error;
      console.error('IndexedDB error:', ev.error);
    };

    return request;
  },

  // Provide the old API names for compatibility
  webkitIndexedDB: globalThis.indexedDB,
  msIndexedDB: globalThis.indexedDB,

  // cmp function Dexie may need
  cmp: (a: any, b: any) => (a === b ? 0 : a > b ? 1 : -1),
};

// ============================================================
// Test helpers
// ============================================================

/** Reset all indexedDB state (call in test beforeEach) */
export function resetIndexedDB(): void {
  openDatabases.clear();
  ;(globalThis as any).indexedDB = {
    open: (dbName: string) => {
      const db = new MockIDBDatabase();
      const request = new (globalThis.indexedDB.constructor ? globalThis.indexedDB.constructor : MockIDBOpenDBRequest)();
      request.onsuccess = (ev: Event) => {
        request.result = db;
      };
      request.onerror = (ev: ErrorEvent) => {
        request.error = ev.error;
      };
      return request;
    },
    webkitIndexedDB: globalThis.indexedDB,
    msIndexedDB: globalThis.indexedDB,
    cmp: (a: any, b: any) => (a === b ? 0 : a > b ? 1 : -1),
  };
}

/** Get the current mock database for a given name */
export function getMockDatabase(dbName: string = 'AbedonFillVault'): MockIDBDatabase | null {
  const entry = openDatabases.get(dbName);
  return entry?.db ?? null;
}

export {};