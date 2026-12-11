// Stockage local (IndexedDB) : clients et séances d'analyse. Rien n'est envoyé sur un serveur.

const DB_NAME = 'coachvision';
const DB_VERSION = 1;
let dbPromise = null;

function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('clients')) d.createObjectStore('clients', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('sessions')) {
          const s = d.createObjectStore('sessions', { keyPath: 'id' });
          s.createIndex('clientId', 'clientId');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

const p = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
async function store(name, mode = 'readonly') { return (await db()).transaction(name, mode).objectStore(name); }

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const Clients = {
  all: async () => (await p((await store('clients')).getAll())).sort((a, b) => a.name.localeCompare(b.name, 'fr')),
  get: async (id) => p((await store('clients')).get(id)),
  put: async (c) => p((await store('clients', 'readwrite')).put(c)),
  del: async (id) => {
    const sessions = await Sessions.byClient(id);
    for (const s of sessions) await Sessions.del(s.id);
    return p((await store('clients', 'readwrite')).delete(id));
  },
};

export const Sessions = {
  all: async () => (await p((await store('sessions')).getAll())).sort((a, b) => b.date.localeCompare(a.date)),
  byClient: async (id) => (await p((await store('sessions')).index('clientId').getAll(id))).sort((a, b) => b.date.localeCompare(a.date)),
  get: async (id) => p((await store('sessions')).get(id)),
  put: async (s) => p((await store('sessions', 'readwrite')).put(s)),
  del: async (id) => p((await store('sessions', 'readwrite')).delete(id)),
};
