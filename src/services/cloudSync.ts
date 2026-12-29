import { doc, setDoc, getDocs, collection, onSnapshot, deleteDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

type SyncListener = (key: string) => void;
export type CloudHydrateStatus = 'hydrated' | 'empty' | 'error';

const CHUNK_THRESHOLD = 500_000; // 500 KB safe threshold below Firestore 1 MB document limit
const CHUNK_SUFFIX = '__chunk_';

interface ChunkManifest {
  __simopChunked: true;
  count: number;
  updatedAt: string;
}

class CloudSyncService {
  private isListening = false;
  private listeners: Set<SyncListener> = new Set();
  private lastWrittenTimestamps: Record<string, string> = {};
  private isConnectedToCloud = false;
  private lastSyncAt: string | null = null;
  private lastFocusFetchMs = 0;

  // Coalesced per-key write queue so rapid bulk updates never race or drop the final state
  private pendingPayloads: Record<string, { payload: string; timestamp: string }> = {};
  private debounceTimers: Record<string, ReturnType<typeof setTimeout>> = {};
  private inFlightWrites: Record<string, Promise<void>> = {};
  private visibilityListenerAttached = false;

  public isConnected(): boolean {
    return this.isConnectedToCloud;
  }

  public getLastSyncAt(): string | null {
    return this.lastSyncAt;
  }

  public addListener(listener: SyncListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public notifyListeners(key: string) {
    this.listeners.forEach(fn => {
      try {
        fn(key);
      } catch (err) {
        console.error('Error in sync listener:', err);
      }
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('simop_cloud_sync', { detail: { key } }));
    }
  }

  /**
   * Reassemble normal & chunked documents from a Firestore snapshot map
   */
  private applySnapshotDocs(docsMap: Record<string, { key: string; payload: string; updatedAt: string }>): string[] {
    const updatedKeys: string[] = [];

    for (const [docKey, docData] of Object.entries(docsMap)) {
      if (!docKey || docKey.includes(CHUNK_SUFFIX)) continue;
      if (!docData || typeof docData.payload !== 'string') continue;
      if (this.pendingPayloads[docKey] || this.debounceTimers[docKey]) continue;

      const remoteTimestamp = docData.updatedAt || '';
      if (this.lastWrittenTimestamps[docKey] && this.lastWrittenTimestamps[docKey] === remoteTimestamp) {
        continue;
      }

      let resolvedPayload = docData.payload;

      // Check if this document is a chunked manifest
      if (resolvedPayload.startsWith('{"__simopChunked":true')) {
        try {
          const manifest = JSON.parse(resolvedPayload) as ChunkManifest;
          if (manifest && manifest.__simopChunked && typeof manifest.count === 'number') {
            const parts: string[] = [];
            let allChunksPresent = true;
            for (let i = 0; i < manifest.count; i++) {
              const chunkDoc = docsMap[`${docKey}${CHUNK_SUFFIX}${i}`];
              if (!chunkDoc || typeof chunkDoc.payload !== 'string') {
                allChunksPresent = false;
                break;
              }
              parts.push(chunkDoc.payload);
            }
            if (!allChunksPresent) {
              // Wait until all chunks arrive in snapshot
              continue;
            }
            resolvedPayload = parts.join('');
          }
        } catch {
          // Not valid JSON manifest, treat as normal string
        }
      }

      try {
        const currentLocal = localStorage.getItem(docKey);
        if (currentLocal !== resolvedPayload) {
          localStorage.setItem(docKey, resolvedPayload);
          updatedKeys.push(docKey);
        }
        if (remoteTimestamp) {
          this.lastWrittenTimestamps[docKey] = remoteTimestamp;
        }
      } catch (err) {
        console.error('Error applying cloud sync payload to localStorage:', err);
      }
    }

    return updatedKeys;
  }

  /**
   * Mengunduh seluruh data terbaru dari Google Cloud Firestore ke penyimpanan lokal.
   * Mengembalikan 'hydrated' jika cloud memiliki data, 'empty' jika benar-benar kosong,
   * atau 'error' jika koneksi gagal (agar data cloud tidak pernah tertimpa seed kosong).
   */
  public async fetchAndHydrateFromCloud(): Promise<CloudHydrateStatus> {
    try {
      const syncColRef = collection(db, 'systemSync');
      const snapshot = await getDocs(syncColRef);

      this.isConnectedToCloud = true;
      this.lastSyncAt = new Date().toISOString();

      if (snapshot.empty) {
        console.log('[CloudSync] Database cloud masih kosong.');
        this.attachRealtimeListener();
        return 'empty';
      }

      const docsMap: Record<string, { key: string; payload: string; updatedAt: string }> = {};
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        const docKey = (data?.key as string) || docSnap.id;
        if (data && typeof data.payload === 'string') {
          docsMap[docKey] = {
            key: docKey,
            payload: data.payload,
            updatedAt: (data.updatedAt as string) || '',
          };
        }
      });

      const updatedKeys = this.applySnapshotDocs(docsMap);
      console.log(`[CloudSync] Tersinkron dari Cloud Firestore (${snapshot.size} doc, ${updatedKeys.length} diperbarui).`);

      this.attachRealtimeListener();
      if (updatedKeys.length > 0) {
        this.notifyListeners('*');
      }
      return 'hydrated';
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'systemSync');
      console.warn('[CloudSync] Gagal mengunduh dari cloud, memakai cache lokal sementara:', err);
      this.attachRealtimeListener();
      return 'error';
    }
  }

  /**
   * Sinkronisasi paksa / penyegaran manual & otomatis saat tab aktif kembali
   */
  public async syncNow(): Promise<boolean> {
    const status = await this.fetchAndHydrateFromCloud();
    return status !== 'error';
  }

  /**
   * Memasang listener real-time (onSnapshot) lintas perangkat, server, jaringan publik, dan tab
   */
  public attachRealtimeListener(): void {
    if (typeof window !== 'undefined' && !this.visibilityListenerAttached) {
      this.visibilityListenerAttached = true;

      // Sinkronisasi antar tab di browser lokal
      window.addEventListener('storage', (event) => {
        if (event.key && event.key.startsWith('simop_')) {
          this.notifyListeners(event.key);
        }
      });

      // Re-sync saat tab/perangkat publik kembali aktif atau jaringan pulih (throttled 30 detik)
      const handleWakeUp = () => {
        const now = Date.now();
        if (now - this.lastFocusFetchMs < 30000) return;
        this.lastFocusFetchMs = now;
        if (!this.isListening) {
          this.attachRealtimeListener();
        }
        if (!this.isConnectedToCloud) {
          void this.fetchAndHydrateFromCloud();
        }
      };

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          handleWakeUp();
        }
      });
      window.addEventListener('online', () => {
        this.lastFocusFetchMs = Date.now();
        this.attachRealtimeListener();
        void this.fetchAndHydrateFromCloud();
      });
    }

    if (this.isListening) return;
    this.isListening = true;

    try {
      const syncColRef = collection(db, 'systemSync');
      onSnapshot(
        syncColRef,
        (snap) => {
          this.isConnectedToCloud = true;
          this.lastSyncAt = new Date().toISOString();

          const docsMap: Record<string, { key: string; payload: string; updatedAt: string }> = {};
          snap.forEach(docSnap => {
            const data = docSnap.data();
            const docKey = (data?.key as string) || docSnap.id;
            if (data && typeof data.payload === 'string') {
              docsMap[docKey] = {
                key: docKey,
                payload: data.payload,
                updatedAt: (data.updatedAt as string) || '',
              };
            }
          });

          const updatedKeys = this.applySnapshotDocs(docsMap);
          if (updatedKeys.length > 0) {
            console.log(`[CloudSync Realtime] Pembaruan diterima dari cloud:`, updatedKeys);
            updatedKeys.forEach(k => this.notifyListeners(k));
          }
        },
        (error) => {
          this.isConnectedToCloud = false;
          this.isListening = false;
          handleFirestoreError(error, OperationType.LIST, 'systemSync');
        }
      );
    } catch (err) {
      this.isListening = false;
      console.warn('[CloudSync] Gagal memasang realtime listener:', err);
    }
  }

  /**
   * Kirim perubahan data secara langsung ke Google Cloud Firestore (terurut & anti-race)
   */
  public pushToCloud(key: string, data: any): Promise<void> {
    const timestamp = `${new Date().toISOString()}-${Math.random().toString(36).substring(2, 6)}`;
    const payloadString = typeof data === 'string' ? data : JSON.stringify(data);

    this.lastWrittenTimestamps[key] = timestamp;
    this.pendingPayloads[key] = { payload: payloadString, timestamp };

    if (this.debounceTimers[key]) {
      clearTimeout(this.debounceTimers[key]);
    }

    return new Promise((resolve) => {
      this.debounceTimers[key] = setTimeout(async () => {
        delete this.debounceTimers[key];
        await this.flushKeyWrite(key);
        resolve();
      }, 250);
    });
  }

  private async flushKeyWrite(key: string): Promise<void> {
    // Chain behind any in-flight write for the same key so writes never arrive out of order
    const previousWrite = this.inFlightWrites[key] || Promise.resolve();
    const currentWrite = previousWrite.then(async () => {
      const pending = this.pendingPayloads[key];
      if (!pending) return;
      delete this.pendingPayloads[key];

      const { payload, timestamp } = pending;

      try {
        if (payload.length <= CHUNK_THRESHOLD) {
          const docRef = doc(db, 'systemSync', key);
          await setDoc(docRef, {
            key,
            payload,
            updatedAt: timestamp,
          });
        } else {
          // Split large payloads cleanly into <500KB chunks so Firestore 1MB limit is never exceeded
          const chunks: string[] = [];
          for (let i = 0; i < payload.length; i += CHUNK_THRESHOLD) {
            chunks.push(payload.slice(i, i + CHUNK_THRESHOLD));
          }

          for (let i = 0; i < chunks.length; i++) {
            const chunkKey = `${key}${CHUNK_SUFFIX}${i}`;
            await setDoc(doc(db, 'systemSync', chunkKey), {
              key: chunkKey,
              payload: chunks[i],
              updatedAt: timestamp,
            });
          }

          const manifest: ChunkManifest = {
            __simopChunked: true,
            count: chunks.length,
            updatedAt: timestamp,
          };
          await setDoc(doc(db, 'systemSync', key), {
            key,
            payload: JSON.stringify(manifest),
            updatedAt: timestamp,
          });
        }

        this.isConnectedToCloud = true;
        this.lastSyncAt = new Date().toISOString();
      } catch (error) {
        this.isConnectedToCloud = false;
        handleFirestoreError(error, OperationType.WRITE, `systemSync/${key}`);
      }
    });

    this.inFlightWrites[key] = currentWrite;
    await currentWrite;

    // Clean up obsolete chunks if needed (best effort)
    if (this.pendingPayloads[key]) {
      await this.flushKeyWrite(key);
    }
  }

  /**
   * Flush all pending writes immediately (e.g. after initial seed)
   */
  public async flushAll(): Promise<void> {
    const keys = Object.keys(this.pendingPayloads);
    for (const key of keys) {
      if (this.debounceTimers[key]) {
        clearTimeout(this.debounceTimers[key]);
        delete this.debounceTimers[key];
      }
      await this.flushKeyWrite(key);
    }
  }
}

export const cloudSync = new CloudSyncService();
