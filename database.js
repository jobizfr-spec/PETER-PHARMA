/* PETER PHARMA - IndexedDB data layer
   Local-first storage. Critical sale writes use one IndexedDB transaction. */
(function(){
"use strict";
const DB_NAME="PETER_PHARMA_PRO";
const DB_VERSION=2;
const STORES=["products","batches","sales","movements","suppliers","customers","expenses","settings","activities","users","cashSessions","purchases"];
function reqPromise(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||new Error("Erreur IndexedDB"));});}
function txDone(tx){return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error||new Error("Transaction échouée"));tx.onabort=()=>reject(tx.error||new Error("Transaction annulée"));});}
const DB={
  db:null,
  async open(){
    if(this.db) return this.db;
    this.db=await new Promise((resolve,reject)=>{
      const r=indexedDB.open(DB_NAME,DB_VERSION);
      r.onupgradeneeded=()=>{
        const d=r.result;
        const defs={
          products:{keyPath:"id"},batches:{keyPath:"id"},sales:{keyPath:"id"},
          movements:{keyPath:"id"},suppliers:{keyPath:"id"},customers:{keyPath:"id"},
          expenses:{keyPath:"id"},settings:{keyPath:"key"},activities:{keyPath:"id"},
          users:{keyPath:"id"},cashSessions:{keyPath:"id"},purchases:{keyPath:"id"}
        };
        for(const [name,opts] of Object.entries(defs)) if(!d.objectStoreNames.contains(name)) d.createObjectStore(name,opts);
      };
      r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
      r.onblocked=()=>reject(new Error("Fermez les autres onglets de PETER PHARMA puis réessayez."));
    });
    this.db.onversionchange=()=>{this.db.close();this.db=null;};
    return this.db;
  },
  id(prefix="id"){return prefix+"_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,9);},
  async all(store){const d=await this.open();const tx=d.transaction(store,"readonly");const p=reqPromise(tx.objectStore(store).getAll());await txDone(tx);return p;},
  async get(store,key){const d=await this.open();const tx=d.transaction(store,"readonly");const p=reqPromise(tx.objectStore(store).get(key));await txDone(tx);return p;},
  async put(store,value){const d=await this.open();const tx=d.transaction(store,"readwrite");tx.objectStore(store).put(value);await txDone(tx);return value;},
  async add(store,value){const d=await this.open();const tx=d.transaction(store,"readwrite");tx.objectStore(store).add(value);await txDone(tx);return value;},
  async remove(store,key){const d=await this.open();const tx=d.transaction(store,"readwrite");tx.objectStore(store).delete(key);await txDone(tx);},
  async clear(store){const d=await this.open();const tx=d.transaction(store,"readwrite");tx.objectStore(store).clear();await txDone(tx);},
  async log(type,detail,user="local"){
    const item={id:this.id("audit"),date:new Date().toISOString(),type,detail,user};
    await this.add("activities",item);return item;
  },
  async addBatch(batch,product){
    const d=await this.open();const tx=d.transaction(["batches","movements"],"readwrite");
    tx.objectStore("batches").add(batch);
    tx.objectStore("movements").add({id:this.id("mov"),date:new Date().toISOString(),productId:product.id,batchId:batch.id,type:"ENTREE",quantity:batch.quantityUnits,reason:"Réception de stock"});
    await txDone(tx);
  },
  // Atomic: batch deductions + sale + stock movements commit together or not at all.
  async commitSale(sale,allocations){
    const d=await this.open();const tx=d.transaction(["batches","sales","movements","activities"],"readwrite");
    const batchStore=tx.objectStore("batches"),moveStore=tx.objectStore("movements");
    // Agréger les lignes utilisant le même lot pour éviter les doubles lectures/écrasements.
    const grouped=new Map();
    for(const a of allocations){const old=grouped.get(a.batchId)||{...a,units:0};old.units+=Number(a.units)||0;grouped.set(a.batchId,old);}
    for(const a of grouped.values()){
      const get=batchStore.get(a.batchId);
      get.onsuccess=()=>{
        const batch=get.result;
        if(!batch || Number(batch.quantityUnits)<a.units){try{tx.abort();}catch(e){}return;}
        batch.quantityUnits=Number(batch.quantityUnits)-a.units;
        batch.updatedAt=new Date().toISOString();
        batchStore.put(batch);
        moveStore.add({id:this.id("mov"),date:new Date().toISOString(),productId:a.productId,batchId:a.batchId,type:"VENTE",quantity:-a.units,reason:"Vente "+sale.number});
      };
    }
    tx.objectStore("sales").add(sale);
    tx.objectStore("activities").add({id:this.id("audit"),date:new Date().toISOString(),type:"VENTE",detail:"Vente "+sale.number,user:"local"});
    await txDone(tx);
    return sale;
  },
  async exportAll(){
    const data={schema:DB_VERSION,app:"PETER PHARMA",exportedAt:new Date().toISOString(),stores:{}};
    for(const s of STORES) data.stores[s]=await this.all(s);
    return data;
  },
  async importAll(data){
    if(!data||data.app!=="PETER PHARMA"||!data.stores) throw new Error("Fichier de sauvegarde PETER PHARMA invalide.");
    const d=await this.open();const tx=d.transaction(STORES,"readwrite");
    for(const s of STORES){
      if(!Array.isArray(data.stores[s])) continue;
      const st=tx.objectStore(s);st.clear();
      for(const row of data.stores[s]) st.put(row);
    }
    await txDone(tx);
  },
  STORES
};
window.PeterDB=DB;
})();