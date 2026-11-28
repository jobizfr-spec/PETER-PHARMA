/* PETER PHARMA - application logic
   Offline prototype. Use test data until security, fiscal and regulatory review. */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const money=(n,c="CDF")=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(Number(n)||0)+" "+c;
const today=()=>new Date().toISOString().slice(0,10);
const state={cart:[],lastSale:null};
const DB=()=>window.PeterDB;
function toast(msg,error=false){const el=$("toast");el.textContent=msg;el.className="toast show"+(error?" error":"");setTimeout(()=>el.className="toast",2800);}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function unitsFor(p,unit){if(unit==="box")return Number(p.unitsPerBox)||1;if(unit==="strip")return Number(p.unitsPerStrip)||1;return 1;}
function packFactor(p,pack){return unitsFor(p,pack);}
function updateProductCalculation(){
 const strips=Math.max(1,Number($("unitsPerStrip").value)||1),perBox=Math.max(1,Number($("stripsPerBox").value)||1),units=strips*perBox;
 const qty=Math.max(0,Number($("initialStockQty").value)||0),price=Math.max(0,Number($("purchasePackPrice").value)||0),sellUnit=Math.max(0,Number($("sellUnitPrice").value)||0),currency=$("productCurrency").value;
 const buyStrip=price/perBox,buyUnit=price/units,sellStrip=sellUnit*strips,sellBox=sellUnit*units;
 $("unitsPerBox").value=units;$("purchasePack").value="box";$("purchaseUnitPrice").value=buyUnit.toFixed(4);$("sellStripPrice").value=sellStrip.toFixed(2);$("sellBoxPrice").value=sellBox.toFixed(2);
 $("purchaseUnitPriceLine").textContent=`Prix d'achat calculés : ${buyUnit.toFixed(2)} ${currency} / unité • ${buyStrip.toFixed(2)} ${currency} / plaquette • ${price.toFixed(2)} ${currency} / boîte`;
 $("stockCalculation").innerHTML=`<strong>Calcul automatique</strong><br>Stock : <b>${qty*units}</b> ${esc($("baseUnit").value||"unités")} (${qty} boîte(s))<br>Prix de vente : <b>${sellUnit.toFixed(2)}</b> ${currency} / unité • <b>${sellStrip.toFixed(2)}</b> ${currency} / plaquette • <b>${sellBox.toFixed(2)}</b> ${currency} / boîte<br>Coût total d'achat : <b>${(qty*price).toFixed(2)} ${currency}</b>`;
}
function updateRestockCalculation(){const p=window._restockProduct,pack=$("restockPack").value,qty=Number($("stockPackQty").value)||0,price=Number($("stockPackPrice").value)||0;if(!p){$("stockUnits").value="";$("stockCost").value="0";return;}$("stockUnits").value=qty*packFactor(p,pack);$("stockCost").value=(qty*price).toFixed(2);}
function priceFor(p,unit){return Number(unit==="box"?p.sellBoxPrice:unit==="strip"?p.sellStripPrice:p.sellUnitPrice)||0;}
function unitLabel(p,unit){return unit==="box"?"boîte":unit==="strip"?"plaquette":(p.baseUnit||"unité");}
async function stockOf(productId){const lots=(await DB().all("batches")).filter(b=>b.productId===productId);return lots.reduce((s,b)=>s+Math.max(0,Number(b.quantityUnits)||0),0);}
async function productById(id){return DB().get("products",id);}
async function refresh(){
  await renderDashboard();await renderProducts();await renderSelects();await renderBatches();await renderPartners();await renderFinance();await renderSales();await renderMovements();await renderExpenses();
}
function navigate(page){document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id==="page-"+page));document.querySelectorAll(".nav-btn").forEach(b=>b.classList.toggle("active",b.dataset.page===page));}
document.querySelectorAll(".nav-btn").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.page)));
async function renderDashboard(){
  const products=await DB().all("products"),sales=await DB().all("sales"),batches=await DB().all("batches");
  $("statProducts").textContent=products.length;
  $("statStock").textContent=batches.reduce((s,b)=>s+(Number(b.quantityUnits)||0),0).toLocaleString("fr-FR");
  const day=sales.filter(s=>s.date.slice(0,10)===today());
  const cdf=day.filter(s=>s.currency==="CDF");
  $("statSales").textContent=money(cdf.reduce((s,x)=>s+x.total,0),"CDF");
  $("statMargin").textContent=money(cdf.reduce((s,x)=>s+(x.grossMargin||0),0),"CDF");
  const low=[];
  for(const p of products){const q=await stockOf(p.id);if(q<=Number(p.minimumStock||0))low.push(`<div>⚠️ ${esc(p.name)} — ${q} ${esc(p.baseUnit||"unités")}</div>`);}
  $("stockAlerts").innerHTML=low.join("")||'<div class="empty">Aucune alerte de stock.</div>';
  const limit=new Date();limit.setDate(limit.getDate()+90);const exp=batches.filter(b=>b.expiryDate&&b.quantityUnits>0&&new Date(b.expiryDate+"T00:00:00")<=limit).sort((a,b)=>a.expiryDate.localeCompare(b.expiryDate));
  $("expiryAlerts").innerHTML=exp.map(b=>`<div>${new Date(b.expiryDate+"T00:00:00").toLocaleDateString("fr-FR")} — ${esc((products.find(p=>p.id===b.productId)||{}).name||"Produit")} (${esc(b.batchNumber)})</div>`).join("")||'<div class="empty">Aucune alerte dans les 90 jours.</div>';
  const acts=(await DB().all("activities")).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,8);
  $("recentActivities").innerHTML=acts.map(a=>`<tr><td>${new Date(a.date).toLocaleString("fr-FR")}</td><td>${esc(a.type)}</td><td>${esc(a.detail)}</td></tr>`).join("");
}
async function renderProducts(){
  const list=await DB().all("products"),q=$("productSearch").value.toLowerCase();
  const filtered=list.filter(p=>[p.name,p.genericName,p.barcode].join(" ").toLowerCase().includes(q));
  $("productCount").textContent=filtered.length+" produit(s)";
  const rows=[];
  for(const p of filtered){const stock=await stockOf(p.id);rows.push(`<tr><td><strong>${esc(p.name)}</strong><br><small>${esc(p.genericName||"")}</small></td><td>${esc(p.category||"")}</td><td>${stock} ${esc(p.baseUnit||"")}</td><td>${money(p.sellUnitPrice,p.currency)}</td><td>${esc(p.currency||"CDF")}</td><td><button class="action" data-edit="${p.id}">Modifier</button><button class="action danger" data-delete="${p.id}">Archiver</button></td></tr>`);}
  $("productsTable").innerHTML=rows.join("")||'<tr><td colspan="6">Aucun produit enregistré.</td></tr>';
}
function productFormData(){
 const strips=Math.max(1,Number($("unitsPerStrip").value)||1),perBox=Math.max(1,Number($("stripsPerBox").value)||1),price=Number($("purchasePackPrice").value)||0,factor=strips*perBox;
 return {name:$("productName").value.trim(),genericName:$("genericName").value.trim(),category:$("productCategory").value,form:$("productFormType").value.trim(),strength:$("productStrength").value.trim(),barcode:$("productBarcode").value.trim(),baseUnit:$("baseUnit").value.trim(),unitsPerStrip:strips,stripsPerBox:perBox,unitsPerBox:strips*perBox,purchaseUnitPrice:price/factor,sellBoxPrice:Number($("sellBoxPrice").value)||0,sellStripPrice:Number($("sellStripPrice").value)||0,sellUnitPrice:Number($("sellUnitPrice").value)||0,minimumStock:Number($("minimumStock").value)||0,currency:$("productCurrency").value,updatedAt:new Date().toISOString()};
}
function setInitialStockFieldsDisabled(disabled){["unitsPerStrip","stripsPerBox","purchasePack","initialStockQty","purchasePackPrice","initialBatch","initialExpiry","initialManufacture","initialSupplier"].forEach(id=>$(id).disabled=disabled);}
["unitsPerStrip","stripsPerBox","initialStockQty","purchasePackPrice","sellUnitPrice","productCurrency","baseUnit"].forEach(id=>$(id).addEventListener("input",updateProductCalculation));
["unitsPerStrip","stripsPerBox","initialStockQty","purchasePackPrice","sellUnitPrice","productCurrency","baseUnit"].forEach(id=>$(id).addEventListener("change",updateProductCalculation));
["restockPack","stockPackQty","stockPackPrice"].forEach(id=>$(id).addEventListener("input",updateRestockCalculation));
["restockPack","stockPackQty","stockPackPrice","stockProduct"].forEach(id=>$(id).addEventListener("change",async()=>{window._restockProduct=await productById($("stockProduct").value);updateRestockCalculation();}));
$("productForm").addEventListener("submit",async e=>{
 e.preventDefault();$("initialBatch").value=$("initialBatchVisible").value.trim()||"LOT-INITIAL";$("initialExpiry").value=$("initialExpiryVisible").value;const data=productFormData();if(!data.name||!data.baseUnit)return toast("Nom et unité de base obligatoires.",true);
 const id=$("productId").value;
 if(id){const old=await productById(id);await DB().put("products",{...old,...data,id});await DB().log("MODIFICATION PRODUIT",data.name);toast("Produit modifié. Le stock existant est conservé.");}
 else{
  const qty=Number($("initialStockQty").value),pack=$("purchasePack").value,price=Number($("purchasePackPrice").value),factor=packFactor(data,pack),baseQty=qty*factor,batchNo=$("initialBatch").value.trim(),expiry=$("initialExpiry").value;
  if(!Number.isInteger(qty)||qty<1||!Number.isFinite(price)||price<=0||!batchNo)return toast("Renseignez la quantité, le prix d'achat et le numéro de lot.",true);
  if(expiry&&expiry<today())return toast("La date d'expiration ne peut pas être passée.",true);
  const p={...data,id:DB().id("prod"),createdAt:new Date().toISOString()};
  const batch={id:DB().id("batch"),productId:p.id,batchNumber:batchNo,quantityUnits:baseQty,expiryDate:expiry||"",manufactureDate:$("initialManufacture").value||"",costTotal:qty*price,currency:p.currency,supplierId:$("initialSupplier").value||"",createdAt:new Date().toISOString()};
  await DB().add("products",p);try{await DB().addBatch(batch,p);}catch(err){await DB().remove("products",p.id);throw err;}
  await DB().log("CREATION PRODUIT + STOCK",`${p.name} / ${baseQty} ${p.baseUnit} / lot ${batchNo}`);toast(`Produit et stock enregistrés : ${baseQty} ${p.baseUnit}.`);
 }
 e.target.reset();$("productId").value="";$("unitsPerBox").value=100;$("unitsPerStrip").value=10;$("stripsPerBox").value=10;$("baseUnit").value="comprimé";$("productCurrency").value="CDF";$("purchasePack").value="box";$("initialStockQty").value=1;$("initialBatchVisible").value="";$("initialExpiryVisible").value="";$("cancelProductEdit").hidden=true;setInitialStockFieldsDisabled(false);updateProductCalculation();await refresh();
});
$("cancelProductEdit").addEventListener("click",()=>{$("productForm").reset();$("productId").value="";$("cancelProductEdit").hidden=true;setInitialStockFieldsDisabled(false);updateProductCalculation();});
$("productSearch").addEventListener("input",renderProducts);
$("productsTable").addEventListener("click",async e=>{
 const id=e.target.dataset.edit||e.target.dataset.delete;if(!id)return;const p=await productById(id);
 if(e.target.dataset.edit){$("productId").value=p.id;$("productName").value=p.name;$("genericName").value=p.genericName||"";$("productCategory").value=p.category||"Autres";$("productFormType").value=p.form||"";$("productStrength").value=p.strength||"";$("productBarcode").value=p.barcode||"";$("baseUnit").value=p.baseUnit||"unité";$("unitsPerBox").value=p.unitsPerBox;$("unitsPerStrip").value=p.unitsPerStrip;$("stripsPerBox").value=p.stripsPerBox||Math.max(1,Math.round((p.unitsPerBox||1)/(p.unitsPerStrip||1)));$("purchasePack").value="box";$("purchasePackPrice").value=(Number(p.purchaseUnitPrice)||0)*(Number(p.unitsPerBox)||1);$("purchaseUnitPrice").value=p.purchaseUnitPrice;$("sellUnitPrice").value=p.sellUnitPrice;$("initialBatchVisible").value="";$("initialExpiryVisible").value="";$("minimumStock").value=p.minimumStock;$("productCurrency").value=p.currency||"CDF";$("cancelProductEdit").hidden=false;setInitialStockFieldsDisabled(true);updateProductCalculation();window.scrollTo({top:0,behavior:"smooth"});}
 else{if(!confirm("Archiver ce produit ? Il ne sera plus proposé à la vente. L'historique sera conservé."))return;p.archived=true;await DB().put("products",p);await DB().log("ARCHIVAGE PRODUIT",p.name);await refresh();toast("Produit archivé.");}
});
async function renderSelects(){
 const products=(await DB().all("products")).filter(p=>!p.archived);
 const opts='<option value="">Choisir un produit</option>'+products.map(p=>`<option value="${p.id}">${esc(p.name)} — ${esc(p.baseUnit)}</option>`).join("");
 $("saleProduct").innerHTML=opts;$("stockProduct").innerHTML=opts;
 const suppliers=await DB().all("suppliers");$("stockSupplier").innerHTML='<option value="">Non précisé</option>'+suppliers.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join("");$("initialSupplier").innerHTML='<option value="">Non précisé</option>'+suppliers.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join("");
}
async function updateSalePrice(){const p=await productById($("saleProduct").value);$("salePricePreview").value=p?money(priceFor(p,$("saleUnit").value),$("saleCurrency").value):"";}
$("saleProduct").addEventListener("change",updateSalePrice);$("saleUnit").addEventListener("change",updateSalePrice);$("saleCurrency").addEventListener("change",updateSalePrice);
$("cartForm").addEventListener("submit",async e=>{
 e.preventDefault();const p=await productById($("saleProduct").value);if(!p||p.archived)return toast("Sélectionnez un produit actif.",true);
 const unit=$("saleUnit").value,qty=Number($("saleQuantity").value),factor=unitsFor(p,unit),price=priceFor(p,unit);
 if(!Number.isInteger(qty)||qty<1||price<=0)return toast("Quantité ou prix invalide.",true);
 const baseQty=qty*factor,available=await stockOf(p.id);
 const already=state.cart.filter(x=>x.productId===p.id).reduce((s,x)=>s+x.baseQty,0);
 if(available<already+baseQty)return toast("Stock insuffisant. Disponible : "+available+" "+p.baseUnit,true);
 const currency=$("saleCurrency").value;if(p.currency&&p.currency!==currency)return toast("La devise du produit et celle de la vente doivent correspondre.",true);
 state.cart.push({productId:p.id,name:p.name,unit,unitLabel:unitLabel(p,unit),quantity:qty,baseQty,price,currency,lineTotal:qty*price,purchaseUnitCost:Number(p.purchaseUnitPrice)||0});
 renderCart();$("saleQuantity").value=1;
});
function renderCart(){
 $("cartTable").innerHTML=state.cart.map((x,i)=>`<tr><td>${esc(x.name)}<br><small>${esc(x.unitLabel)}</small></td><td>${x.quantity}</td><td>${money(x.lineTotal,x.currency)}</td><td><button class="action danger" data-remove-cart="${i}">Retirer</button></td></tr>`).join("")||'<tr><td colspan="4">Panier vide.</td></tr>';
 const total=state.cart.reduce((s,x)=>s+x.lineTotal,0)-Number($("saleDiscount").value||0);$("cartTotal").textContent=money(Math.max(0,total),$("saleCurrency").value);updateChange();
}
$("cartTable").addEventListener("click",e=>{if(e.target.dataset.removeCart!==undefined){state.cart.splice(Number(e.target.dataset.removeCart),1);renderCart();}});
function updateChange(){const total=Math.max(0,state.cart.reduce((s,x)=>s+x.lineTotal,0)-Number($("saleDiscount").value||0));$("changeDue").textContent=money(Math.max(0,Number($("amountReceived").value||0)-total),$("saleCurrency").value);}
$("saleDiscount").addEventListener("input",()=>{renderCart();});$("amountReceived").addEventListener("input",updateChange);$("clearCart").addEventListener("click",()=>{state.cart=[];renderCart();});
async function allocateStock(cart){
 const all=await DB().all("batches"),remaining=new Map(all.map(b=>[b.id,Number(b.quantityUnits)||0])),allocations=[];
 for(const line of cart){let need=line.baseQty;
  const lots=all.filter(b=>b.productId===line.productId&&Number(remaining.get(b.id))>0&&(!b.expiryDate||b.expiryDate>=today())).sort((a,b)=>(a.expiryDate||"9999-12-31").localeCompare(b.expiryDate||"9999-12-31"));
  const total=lots.reduce((sum,b)=>sum+Number(remaining.get(b.id)||0),0);
  if(total<need)throw new Error("Stock utilisable insuffisant pour "+line.name+". Vérifiez les lots et les dates d'expiration.");
  for(const lot of lots){if(!need)break;const take=Math.min(need,Number(remaining.get(lot.id)||0));const costUnit=Number(lot.quantityUnits)>0?Number(lot.costTotal||0)/Number(lot.quantityUnits):0;allocations.push({batchId:lot.id,productId:line.productId,units:take,costUnit,costTotal:take*costUnit});remaining.set(lot.id,Number(remaining.get(lot.id))-take);need-=take;}
 }
 return allocations;
}
$("completeSale").addEventListener("click",async()=>{
 try{
  if(!state.cart.length)return toast("Le panier est vide.",true);
  const currency=$("saleCurrency").value;
  if(state.cart.some(x=>x.currency!==currency))return toast("Une seule devise par vente est autorisée.",true);
  const subtotal=state.cart.reduce((s,x)=>s+x.lineTotal,0),discount=Number($("saleDiscount").value)||0,total=subtotal-discount,paid=Number($("amountReceived").value)||0;
  if(discount<0||discount>subtotal||total<=0)return toast("Réduction ou total invalide.",true);
  if(paid<total)return toast("Le montant reçu est insuffisant.",true);
  const allocations=await allocateStock(state.cart);
  const cost=allocations.reduce((sum,a)=>sum+(Number(a.costTotal)||0),0);
  const sale={id:DB().id("sale"),number:"PP-"+Date.now(),date:new Date().toISOString(),items:state.cart.map(x=>({...x})),subtotal,discount,total,paid,change:paid-total,currency,paymentMethod:$("paymentMethod").value,costOfGoods:cost,grossMargin:total-cost,allocations};
  await DB().commitSale(sale,allocations);
  state.lastSale=sale;state.cart=[];renderCart();$("saleDiscount").value=0;$("amountReceived").value=0;renderReceipt(sale);await refresh();toast("Vente enregistrée.");
 }catch(err){console.error(err);toast(err.message||"Vente non enregistrée.",true);}
});
function renderReceipt(s){
 const settings=window._pharmacySettings||{};const lines=s.items.map(i=>`<tr><td>${esc(i.name)} (${esc(i.unitLabel)}) × ${i.quantity}</td><td style="text-align:right">${money(i.lineTotal,s.currency)}</td></tr>`).join("");
 $("receiptArea").classList.remove("empty");
 $("receiptArea").innerHTML=`<h3>${esc(settings.name||"PETER PHARMA")}</h3><div class="center">${esc(settings.address||"")}<br>${esc(settings.phone||"")}</div><hr><div>N° ${esc(s.number)}<br>${new Date(s.date).toLocaleString("fr-FR")}</div><table>${lines}</table><hr><p>Sous-total : ${money(s.subtotal,s.currency)}<br>Réduction : ${money(s.discount,s.currency)}<br><strong>Total : ${money(s.total,s.currency)}</strong><br>Payé : ${money(s.paid,s.currency)}<br>Monnaie : ${money(s.change,s.currency)}<br>Paiement : ${esc(s.paymentMethod)}</p><div class="center">Merci de votre confiance.</div>`;
}
$("printReceipt").addEventListener("click",()=>{if(!state.lastSale)return toast("Aucun ticket à imprimer.",true);window.print();});
async function renderSales(){
 const sales=(await DB().all("sales")).sort((a,b)=>b.date.localeCompare(a.date));
 $("salesTable").innerHTML=sales.slice(0,100).map(s=>`<tr><td>${esc(s.number)}</td><td>${new Date(s.date).toLocaleString("fr-FR")}</td><td>${money(s.total,s.currency)}</td><td>${esc(s.currency)}</td><td>${esc(s.paymentMethod)}</td></tr>`).join("")||'<tr><td colspan="5">Aucune vente.</td></tr>';
}
$("stockForm").addEventListener("submit",async e=>{
 e.preventDefault();const p=await productById($("stockProduct").value),qty=Number($("stockUnits").value),packQty=Number($("stockPackQty").value),batchNo=$("stockBatch").value.trim(),expiry=$("stockExpiry").value;
 if(!p||!Number.isInteger(packQty)||packQty<=0||!Number.isInteger(qty)||qty<=0||!batchNo)return toast("Informations de lot invalides.",true);
 if(expiry&&expiry<today())return toast("La date d'expiration ne peut pas être passée.",true);
 const batch={id:DB().id("batch"),productId:p.id,batchNumber:batchNo,quantityUnits:qty,expiryDate:expiry||"",manufactureDate:$("stockManufacture").value||"",costTotal:Number($("stockCost").value)||0,currency:p.currency||$("stockCurrency").value,supplierId:$("stockSupplier").value||"",createdAt:new Date().toISOString()};
 await DB().addBatch(batch,p);await DB().log("ENTREE STOCK",p.name+" / lot "+batchNo+" / "+qty+" unités de base");e.target.reset();window._restockProduct=null;await refresh();toast("Entrée de stock enregistrée.");
});
async function renderBatches(){
 const products=await DB().all("products"),batches=(await DB().all("batches")).sort((a,b)=>(a.expiryDate||"9999").localeCompare(b.expiryDate||"9999"));
 $("batchesTable").innerHTML=batches.map(b=>`<tr><td>${esc((products.find(p=>p.id===b.productId)||{}).name||"Produit supprimé")}</td><td>${esc(b.batchNumber)}</td><td>${b.expiryDate?new Date(b.expiryDate+"T00:00:00").toLocaleDateString("fr-FR"):"Non renseignée"}</td><td>${b.quantityUnits}</td><td>${money(b.quantityUnits?b.costTotal/b.quantityUnits:0,b.currency||"CDF")}</td></tr>`).join("")||'<tr><td colspan="5">Aucun lot.</td></tr>';
}
async function renderMovements(){
 const products=await DB().all("products"),moves=(await DB().all("movements")).sort((a,b)=>b.date.localeCompare(a.date));
 $("movementsTable").innerHTML=moves.slice(0,100).map(m=>`<tr><td>${new Date(m.date).toLocaleString("fr-FR")}</td><td>${esc((products.find(p=>p.id===m.productId)||{}).name||"Produit")}</td><td>${esc(m.type)}</td><td>${m.quantity}</td><td>${esc(m.reason||"")}</td></tr>`).join("")||'<tr><td colspan="5">Aucun mouvement.</td></tr>';
}
$("supplierForm").addEventListener("submit",async e=>{e.preventDefault();const s={id:DB().id("sup"),name:$("supplierName").value.trim(),phone:$("supplierPhone").value.trim(),address:$("supplierAddress").value.trim(),createdAt:new Date().toISOString()};await DB().add("suppliers",s);await DB().log("FOURNISSEUR AJOUTE",s.name);e.target.reset();await refresh();toast("Fournisseur enregistré.");});
$("customerForm").addEventListener("submit",async e=>{e.preventDefault();const c={id:DB().id("cust"),name:$("customerName").value.trim(),phone:$("customerPhone").value.trim(),createdAt:new Date().toISOString()};await DB().add("customers",c);await DB().log("CLIENT AJOUTE",c.name);e.target.reset();await renderPartners();toast("Client enregistré.");});
async function renderPartners(){
 const suppliers=await DB().all("suppliers"),customers=await DB().all("customers");
 $("suppliersList").innerHTML=suppliers.map(s=>`<div class="item"><strong>${esc(s.name)}</strong><br><small>${esc(s.phone||"")} ${esc(s.address||"")}</small></div>`).join("")||"Aucun fournisseur.";
 $("customersList").innerHTML=customers.map(c=>`<div class="item"><strong>${esc(c.name)}</strong><br><small>${esc(c.phone||"")}</small></div>`).join("")||"Aucun client.";
}
$("expenseForm").addEventListener("submit",async e=>{e.preventDefault();const x={id:DB().id("exp"),description:$("expenseDescription").value.trim(),amount:Number($("expenseAmount").value),currency:$("expenseCurrency").value,date:new Date().toISOString()};if(!x.description||x.amount<=0)return toast("Dépense invalide.",true);await DB().add("expenses",x);await DB().log("DEPENSE",x.description+" / "+x.amount+" "+x.currency);e.target.reset();await refresh();toast("Dépense enregistrée.");});
async function renderExpenses(){const rows=(await DB().all("expenses")).sort((a,b)=>b.date.localeCompare(a.date));$("expensesTable").innerHTML=rows.map(x=>`<tr><td>${new Date(x.date).toLocaleString("fr-FR")}</td><td>${esc(x.description)}</td><td>${money(x.amount,x.currency)}</td><td>${esc(x.currency)}</td></tr>`).join("")||'<tr><td colspan="4">Aucune dépense.</td></tr>';}
async function renderFinance(){
 const sales=await DB().all("sales"),expenses=await DB().all("expenses");
 for(const c of ["CDF","USD"]){const rev=sales.filter(s=>s.currency===c).reduce((a,s)=>a+s.total,0),cost=sales.filter(s=>s.currency===c).reduce((a,s)=>a+(s.costOfGoods||0),0),exp=expenses.filter(x=>x.currency===c).reduce((a,x)=>a+x.amount,0);
 if(c==="CDF"){$("financeRevenue").textContent=money(rev,c);$("financeCost").textContent=money(cost,c);$("financeGross").textContent=money(rev-cost,c);$("financeExpenses").textContent=money(exp,c);}
 }
}
$("pharmacyForm").addEventListener("submit",async e=>{e.preventDefault();const s={name:$("pharmacyName").value.trim(),phone:$("pharmacyPhone").value.trim(),address:$("pharmacyAddress").value.trim(),mainCurrency:$("mainCurrency").value,exchangeRate:Number($("exchangeRate").value)||2800};await DB().put("settings",{key:"pharmacy",...s});window._pharmacySettings=s;await DB().log("PARAMETRES","Informations pharmacie modifiées");toast("Paramètres enregistrés.");});
async function loadSettings(){const s=await DB().get("settings","pharmacy");if(s){window._pharmacySettings=s;$("pharmacyName").value=s.name||"";$("pharmacyPhone").value=s.phone||"";$("pharmacyAddress").value=s.address||"";$("mainCurrency").value=s.mainCurrency||"CDF";$("exchangeRate").value=s.exchangeRate||2800;}else window._pharmacySettings={name:"PETER PHARMA"};}
$("backupExport").addEventListener("click",async()=>{try{const data=await DB().exportAll(),blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="PETER_PHARMA_SAUVEGARDE_"+today()+".json";a.click();URL.revokeObjectURL(url);toast("Sauvegarde exportée.");}catch(e){toast("Export impossible : "+e.message,true);}});
$("backupImport").addEventListener("change",async e=>{const f=e.target.files[0];if(!f)return;if(!confirm("Importer cette sauvegarde remplacera les données locales correspondantes. Exportez d'abord une copie actuelle. Continuer ?")){e.target.value="";return;}try{const data=JSON.parse(await f.text());await DB().importAll(data);await loadSettings();await refresh();toast("Sauvegarde importée.");}catch(err){toast("Import refusé : "+err.message,true);}e.target.value="";});
$("syncNow").addEventListener("click",async()=>{const r=await window.PeterSync.syncNow();toast(r.message,!r.ok);});
$("generateReport").addEventListener("click",async()=>{
 const start=$("reportStart").value||"0000-01-01",end=$("reportEnd").value||"9999-12-31",sales=(await DB().all("sales")).filter(s=>s.date.slice(0,10)>=start&&s.date.slice(0,10)<=end);
 const summary={CDF:{count:0,total:0,margin:0},USD:{count:0,total:0,margin:0}};
 sales.forEach(s=>{const x=summary[s.currency]||summary.CDF;x.count++;x.total+=s.total;x.margin+=s.grossMargin||0;});
 $("reportResult").innerHTML=`<h2>Rapport du ${esc(start)} au ${esc(end)}</h2><p>Nombre de ventes : ${sales.length}</p><p>CDF : ${summary.CDF.count} vente(s), chiffre d'affaires ${money(summary.CDF.total,"CDF")}, marge brute ${money(summary.CDF.margin,"CDF")}</p><p>USD : ${summary.USD.count} vente(s), chiffre d'affaires ${money(summary.USD.total,"USD")}, marge brute ${money(summary.USD.margin,"USD")}</p>`;
});
$("exportCSV").addEventListener("click",async()=>{const sales=await DB().all("sales"),rows=[["Numero","Date","Total","Devise","Paiement","Marge brute"],...sales.map(s=>[s.number,s.date,s.total,s.currency,s.paymentMethod,s.grossMargin||0])];const csv=rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";")).join("\n");const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="PETER_PHARMA_VENTES_"+today()+".csv";a.click();URL.revokeObjectURL(url);});
document.addEventListener("DOMContentLoaded",async()=>{
 try{await DB().open();updateProductCalculation();await loadSettings();await refresh();renderCart();$("connectionBadge").textContent=navigator.onLine?"Mode local — Internet disponible":"Mode hors ligne";addEventListener("online",()=>$("connectionBadge").textContent="Mode local — Internet disponible");addEventListener("offline",()=>$("connectionBadge").textContent="Mode hors ligne");}
 catch(e){console.error(e);toast("Erreur d'ouverture de la base locale : "+e.message,true);}
});
})();