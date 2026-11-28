/* PETER PHARMA - Cloud sync adapter.
   Deliberately disabled until a real backend, authentication and RLS are configured.
   Never place a Supabase service-role/secret key in this browser application. */
(function(){
"use strict";
const Sync={
  config:{enabled:false,provider:"supabase",url:"",publishableKey:""},
  busy:false,
  init(){
    this.status(navigator.onLine?"Internet disponible — serveur non configuré":"Hors ligne — données conservées sur cet appareil");
    addEventListener("online",()=>this.status("Internet rétabli — serveur à configurer"));
    addEventListener("offline",()=>this.status("Hors ligne — données conservées localement"));
  },
  status(message){
    const el=document.getElementById("syncStatus");
    if(el) el.textContent=message;
  },
  async syncNow(){
    if(this.busy) return {ok:false,message:"Synchronisation déjà en cours."};
    if(!navigator.onLine){this.status("Hors ligne — aucune donnée envoyée.");return {ok:false,message:"Pas de connexion Internet."};}
    if(!this.config.enabled||!this.config.url||!this.config.publishableKey){
      this.status("Synchronisation désactivée : configuration serveur et sécurité nécessaires.");
      return {ok:false,message:"Le serveur n'est pas configuré. Les données locales ne sont pas supprimées."};
    }
    // Intentionally fail closed. A complete sync needs authenticated user identity,
    // schema, row-level security, idempotency keys and conflict policy.
    this.status("Configuration serveur incomplète — synchronisation non exécutée.");
    return {ok:false,message:"Le connecteur serveur doit être finalisé et testé avant activation."};
  }
};
window.PeterSync=Sync;
document.addEventListener("DOMContentLoaded",()=>Sync.init());
})();