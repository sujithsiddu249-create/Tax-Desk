const DB_NAME = 'taxdesk-clean-attachments';
const STORE = 'files';
type StoredFile = { id: string; applicationId: number; customerId: number; checklistId: number; name: string; type: string; size: number; blob: Blob };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB_NAME,1);
    request.onupgradeneeded=()=>request.result.createObjectStore(STORE,{keyPath:'id'});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error||new Error('Could not open local attachment storage.'));
  });
}
async function withStore<T>(mode:IDBTransactionMode,action:(store:IDBObjectStore,resolve:(v:T)=>void,reject:(e:unknown)=>void)=>void):Promise<T>{
  const db=await openDb();
  return new Promise<T>((resolve,reject)=>{const tx=db.transaction(STORE,mode);action(tx.objectStore(STORE),resolve,reject);tx.oncomplete=()=>db.close();tx.onerror=()=>{db.close();reject(tx.error)};});
}
export function putAttachment(file:File,link:{applicationId:number;customerId:number;checklistId:number},id:string){
  const item:StoredFile={...link,id,name:file.name,type:file.type||'application/octet-stream',size:file.size,blob:file};
  return withStore<void>('readwrite',(store,resolve,reject)=>{const req=store.put(item);req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error)});
}
export function getAttachment(id:string){return withStore<StoredFile|undefined>('readonly',(store,resolve,reject)=>{const req=store.get(id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});}
export function renameAttachment(id:string,name:string){return withStore<void>('readwrite',(store,resolve,reject)=>{const req=store.get(id);req.onsuccess=()=>{if(!req.result){resolve();return}store.put({...req.result,name});resolve()};req.onerror=()=>reject(req.error)});}
export function deleteAttachment(id:string){return withStore<void>('readwrite',(store,resolve,reject)=>{const req=store.delete(id);req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error)});}
export function deleteApplicationFiles(applicationId:number){return withStore<void>('readwrite',(store,resolve,reject)=>{const req=store.getAll();req.onsuccess=()=>{for(const item of req.result as StoredFile[])if(item.applicationId===applicationId)store.delete(item.id);resolve()};req.onerror=()=>reject(req.error)});}
export function clearAllAttachments(){return withStore<void>('readwrite',(store,resolve,reject)=>{const req=store.clear();req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error)});}
