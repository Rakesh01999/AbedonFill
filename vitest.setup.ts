// IndexedDB mock for happy-dom environment
// Required by Dexie.js for vault database operations

// Mock IDBDatabase
class MockIDBDatabase {
  name = 'AbedonFillVault';
  version = 1;
  objectStoreNames: { contains: (name: string) => boolean } = {
    contains: (name: string) => this[name] !== undefined,
  };
  onversionchange = null;
  onabort = null;
  onerror = null;

  createObjectStore(name: string, options?: any): MockIDBObjectStore {
    const store = new MockIDBObjectStore(name, this);
    this[name] = store;
    return store;
  }
  deleteObjectStore(name: string): void {
    delete this[name];
  }
}

// Mock IDBObjectStore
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
    this._values.set(value.id || crypto.randomUUID(), value);
    if (callback) callback(value);
  }

  put(value: any, callback?: any): void {
    const key = value.id || crypto.randomUUID();
    this._values.set(key, value);
    if (callback) callback(value);
  }

  delete(key: any, callback?: any): void {
    this._values.delete(key);
    if (callback) callback();
  }

  get(key: any, callback?: any): any | null {
    const value = this._values.get(key) || null;
    if (callback) callback(value);
    return value;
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
    if (callback) callback({
      continue: function() { return undefined; },
      event: {},
      target: { result: entries.length > 0 ? entries[0] : null },
    });
  }
}

// Mock IDBIndex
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
    if (callback) callback({
      continue: function() { return undefined; },
      event: {},
      target: { result: entries.length > 0 ? entries[0] : null },
    });
  }
}

// Mock IDBTransaction
class MockIDBTransaction {
  db: MockIDBDatabase;
  objectStore(name: string): MockIDBObjectStore {
    return this.db.objectStoreNames.contains(name) ? this.db.createObjectStore(name) : null;
  }
  oncomplete = null;
  onerror = null;
  abort(): void {}
}

// Minimal IndexedDB mock - only what Dexie needs
// Dexie uses: indexedDB.open(dbName) -> IDBOpenDBRequest { onsuccess, onerror, result }
const mockRequest = {
  onsuccess: null,
  onerror: null,
  result: null as MockIDBDatabase | null,
};

// Create the database mock
const mockDb = new MockIDBDatabase();

// Set up indexedDB.open to return our mock request
// Dexie expects indexedDB.open(dbName) to return a request object
// The request's onsuccess is called to populate result
(globalThis as any).indexedDB = {
  // Mock open as a property that returns a request when accessed
  // Dexie calls: const request = indexedDB.open('dbName')
  // Then: request.onsuccess = ...; db = request.result
  open: () => ({ ...mockRequest }),
  // Also provide the old API names
  webkitIndexedDB: globalThis.indexedDB,
  msIndexedDB: globalThis.indexedDB,
  // cmp function Dexie may need
  cmp: (a: any, b: any) => a === b ? 0 : a > b ? 1 : -1,
};

// When indexedDB.open is called, Dexie will set onsuccess which sets result
// We need to handle this - let's use a proxy approach
// Actually, let's just make open a function that returns the request
// and let tests manually trigger onsuccess if needed

export {};