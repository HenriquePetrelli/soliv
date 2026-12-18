// Verificação do CRP no CFP, lado do painel. A comparação em si fica em
// supabase/functions/_shared/crp.ts (a função do servidor usa a mesma).
export * from '../../supabase/functions/_shared/crp';
import { parseCrp } from '../../supabase/functions/_shared/crp';

/** Página de consulta do Cadastro Nacional de Psicólogas(os). */
export const CFP_SEARCH_URL = 'https://cadastro.cfp.org.br/';
export const CFP_ORIGIN = 'https://cadastro.cfp.org.br';

/**
 * Endereço do CFP com o CRP no fragmento (#veliv-crp=08%2F09958). O fragmento
 * não vai ao servidor do CFP; o atalho lê dali, então preenche mesmo quando a
 * aba perdeu a ligação com o painel (window.opener).
 */
export const buildCfpSearchUrl = (crpNumber: string | null | undefined): string => {
  const crp = (crpNumber ?? '').trim();
  return crp ? `${CFP_SEARCH_URL}#veliv-crp=${encodeURIComponent(crp)}` : CFP_SEARCH_URL;
};

/** Nome da janela do CFP aberta pelo painel (reaproveitada entre consultas). */
export const CFP_WINDOW_NAME = 'veliv-cfp';

/** Pedido de preenchimento que o painel manda para a janela do CFP. */
export interface CfpFillRequest {
  source: 'veliv-panel';
  type: 'fill';
  /** Região (número do prefixo do CRP: "08/09958" → 8). Null se o CRP não tem prefixo. */
  region: number | null;
  /** Número de registro como vai no campo do CFP, com ao menos 5 dígitos ("9958" → "09958"). */
  registration: string;
  crp: string;
}

/** Monta o pedido de preenchimento a partir do CRP cadastrado. Null se o CRP não tem número. */
export const buildCfpFillRequest = (crpNumber: string | null | undefined): CfpFillRequest | null => {
  const parsed = parseCrp(crpNumber);
  if (!parsed) return null;
  return {
    source: 'veliv-panel',
    type: 'fill',
    region: parsed.region,
    registration: parsed.registration.padStart(5, '0'),
    crp: (crpNumber ?? '').trim(),
  };
};

/** A janela do CFP avisou que o atalho rodou na busca e espera o CRP? */
export const isCfpReadyMessage = (data: unknown): boolean =>
  !!data && typeof data === 'object' && (data as Record<string, unknown>).source === 'veliv-cfp' && (data as Record<string, unknown>).type === 'ready';

/** Lote: no máximo tantos CRPs por vez (o endereço leva a lista). */
export const CFP_BATCH_MAX = 60;

/**
 * Ritmo do lote, em ms: [espera antes da 1ª busca, pausa mínima entre buscas,
 * acréscimo aleatório, tempo máximo esperando a resposta]. Pausa de 3 a 6 s:
 * dá tempo para a página do CFP gerar o token do reCAPTCHA de novo e mantém
 * um ritmo de pessoa, não de robô.
 */
export const CFP_BATCH_PACE_MS: [number, number, number, number] = [1500, 3000, 3000, 30000];

/**
 * Código do atalho do navegador. Roda na página do CFP e faz uma de três coisas:
 *
 * 0. Lote (#veliv-lote=08/09958,06/12345 no endereço, posto pelo botão
 *    "Verificar todos no CFP"): para cada CRP, preenche região e número,
 *    clica em Buscar, espera a tabela, lê e manda ao painel, com 3 a 6 s
 *    entre as buscas. O reCAPTCHA do CFP é o invisível (v3): a própria
 *    página gera o token a cada busca, no navegador do admin; o atalho não
 *    mexe nele. Ao fim, manda tudo de novo (ou mostra "Copiar", sem painel).
 * 1. Sem resultados na tela: preenche a busca exata. O CRP vem do endereço
 *    (#veliv-crp=…, posto pelo botão do painel); sem ele, pede à janela do
 *    painel que abriu o CFP (postMessage, só com a origem do painel); se o CFP
 *    foi aberto por fora, pergunta o CRP. Escolhe a região pelo prefixo do CRP
 *    ("08/…" → "CRP 8ª Região"), abre a busca avançada e põe o número de
 *    registro. O reCAPTCHA e o clique em Buscar continuam com o admin. Depois
 *    fica olhando a página: quando a tabela aparece, lê e envia sozinho.
 * 2. Com resultados na tela: lê a tabela, envia ao painel e copia o resultado,
 *    para colar no painel se a janela não estiver ligada.
 *
 * Os índices das colunas vêm dos títulos (Situação, Nome, Região, Nº de
 * registro, Data de Inscrição), então a ordem das colunas pode mudar. Os
 * campos da busca são achados pelo rótulo/placeholder, não por id.
 */
export const buildCfpBookmarkletSource = (appOrigin: string): string => `(function(){
var O=${JSON.stringify(appOrigin)};
function t(e){return (e&&e.textContent||'').replace(/\\s+/g,' ').trim();}
function low(s){return (s||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();}
function readRows(){
var rows=[],tables=document.querySelectorAll('table');
for(var i=0;i<tables.length;i++){
var tb=tables[i],hc=tb.querySelectorAll('thead th'),trs=[].slice.call(tb.querySelectorAll('tbody tr'));
if(!hc.length){var all=[].slice.call(tb.querySelectorAll('tr'));if(!all.length)continue;hc=all[0].querySelectorAll('th,td');trs=all.slice(1);}
var hs=[].map.call(hc,function(h){return t(h).toLowerCase();});
var ix=function(k){for(var j=0;j<hs.length;j++){if(hs[j].indexOf(k)>=0)return j;}return -1;};
var cS=ix('situa'),cN=ix('nome'),cR=ix('regi'),cG=ix('registro'),cD=ix('inscri');
if(cN<0||cG<0)continue;
trs.forEach(function(tr){var d=tr.querySelectorAll('td');if(d.length<=Math.max(cN,cG))return;
rows.push({situacao:cS<0?'':t(d[cS]),nome:t(d[cN]),regiao:cR<0?'':t(d[cR]),registro:t(d[cG]),inscricao:cD<0?'':t(d[cD])});});
}
return rows;}
function inputs(){return [].slice.call(document.querySelectorAll('input')).filter(function(i){var y=(i.type||'text').toLowerCase();return y==='text'||y==='search'||y==='tel'||y==='number';});}
function byLabel(k){
var ls=document.querySelectorAll('label');
for(var i=0;i<ls.length;i++){if(low(t(ls[i])).indexOf(k)<0)continue;
var f=ls[i].getAttribute('for'),el=f?document.getElementById(f):ls[i].querySelector('input');
if(!el){var p=ls[i].parentElement;el=p&&p.querySelector('input');}
if(el)return el;}
return null;}
function regInput(){
var el=byLabel('registro');if(el)return el;
var ins=inputs();
for(var i=0;i<ins.length;i++){var a=low((ins[i].name||'')+' '+(ins[i].id||'')+' '+(ins[i].placeholder||''));if(a.indexOf('regist')>=0||/^0+$/.test(ins[i].placeholder||''))return ins[i];}
return null;}
function nameInput(){var ins=inputs();for(var i=0;i<ins.length;i++){if(low(ins[i].placeholder).indexOf('nome')>=0||low(ins[i].name).indexOf('nome')>=0)return ins[i];}return null;}
function setVal(el,v){
var pr=el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;
var d=Object.getOwnPropertyDescriptor(pr,'value');if(d&&d.set)d.set.call(el,v);else el.value=v;
['input','change','blur'].forEach(function(n){el.dispatchEvent(new Event(n,{bubbles:true}));});}
function pickRegion(r){
var ss=document.querySelectorAll('select');
for(var i=0;i<ss.length;i++){var os=ss[i].options;
for(var j=0;j<os.length;j++){var m=low(os[j].text).match(/(\\d+)\\s*(?:ª|a|º|o)?\\s*regiao/)||low(os[j].text).match(/crp\\s*0*(\\d+)/);
if(m&&Number(m[1])===r){setVal(ss[i],os[j].value);return t(os[j]);}}}
return null;}
function query(){var g=regInput(),n=nameInput()||inputs().filter(function(i){return i!==g;})[0],q=[];if(n&&n.value)q.push(n.value);if(g&&g.value)q.push('nº '+g.value);return q.join(' · ');}
var banner;
function say(msg,bad){
if(!banner){banner=document.createElement('div');banner.style.cssText='position:fixed;z-index:2147483647;top:12px;left:50%;transform:translateX(-50%);max-width:90vw;padding:12px 16px;border-radius:8px;font:15px/1.4 sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.25);color:#fff';document.body.appendChild(banner);}
banner.style.background=bad?'#b42318':'#1f6f43';banner.textContent='Veliv: '+msg;}
function sendRows(rows){
var p={source:'veliv-cfp',version:1,rows:rows,query:query(),capturedAt:new Date().toISOString()};
var sent=false;
try{if(window.opener&&!window.opener.closed){window.opener.postMessage(p,O);sent=true;}}catch(e){}
var s=JSON.stringify(p);
function done(c){alert('Veliv: '+rows.length+' resultado(s) lido(s). '+(sent?'Enviado(s) ao painel: volte para a aba do Veliv.':(c?'Copiado(s): volte ao painel do Veliv e cole em "Colar resultado".':'Não foi possível enviar nem copiar. Abra o CFP pelo botão do painel.')));}
function fb(){try{var a=document.createElement('textarea');a.value=s;document.body.appendChild(a);a.select();var ok=document.execCommand('copy');a.remove();done(ok);}catch(e){done(false);}}
if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(s).then(function(){done(true);},fb);}else{fb();}}
function prep(req){
var miss=[];
var g=regInput();
if(!g||!g.offsetParent){var bs=document.querySelectorAll('button,a,input[type=button]');for(var i=0;i<bs.length;i++){if(low(t(bs[i])||bs[i].value).indexOf('avancada')>=0){bs[i].click();break;}}g=regInput();}
var regionText=req.region?pickRegion(req.region):null;
if(req.region&&!regionText)miss.push('região '+req.region);
if(g)setVal(g,req.registration);else miss.push('nº de registro');
var n=nameInput();if(n&&n.value)setVal(n,'');
return {miss:miss,regionText:regionText,input:g};}
function fill(req){
var pr=prep(req),miss=pr.miss,regionText=pr.regionText,g=pr.input;
if(miss.length){say('não achei o campo de '+miss.join(' e ')+'. Preencha à mão: CRP '+req.crp+'.',true);}
else{say('CRP '+req.crp+' preenchido'+(regionText?' ('+regionText+')':'')+'. Resolva o reCAPTCHA e clique em Buscar: o resultado vai sozinho para o painel.');}
if(g)try{g.focus();}catch(e){}
var before=readRows().length,stop=false;
var mo=new MutationObserver(function(){if(stop)return;var rows=readRows();if(rows.length&&rows.length!==before){stop=true;mo.disconnect();sendRows(rows);if(banner)banner.remove();}});
mo.observe(document.body,{childList:true,subtree:true});
setTimeout(function(){stop=true;mo.disconnect();},600000);}
function parseReq(v){
var gs=(v||'').match(/\\d+/g);if(!gs)return null;
var r=gs.length>1?Number(gs[0]):null,num=(gs.length>1?gs.slice(1).join(''):gs[0]).replace(/^0+(?=\\d)/,'');
while(num.length<5)num='0'+num;
return {region:r,registration:num.slice(0,12),crp:v.trim().slice(0,40)};}
function fromText(v){var r=parseReq(v);if(!r)return false;fill(r);return true;}
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function busy(){return !!document.querySelector('.fa-spin');}
function shown(){var hs=document.querySelectorAll('h1,h2,h3,h4');for(var i=0;i<hs.length;i++){if(low(t(hs[i])).indexOf('encontrad')>=0)return true;}return false;}
function failMsg(){var a=document.querySelectorAll('.alert-danger,.invalid-feedback'),m=[];for(var i=0;i<a.length;i++){var x=t(a[i]);if(x)m.push(x);}return m.join(' ');}
function searchBtn(){var bs=document.querySelectorAll('button,input[type=submit]');for(var i=0;i<bs.length;i++){var x=low(t(bs[i])||bs[i].value);if(x.indexOf('buscar')===0&&x.indexOf('avanc')<0)return bs[i];}return null;}
function post(m){try{if(window.opener&&!window.opener.closed){window.opener.postMessage(m,O);return true;}}catch(e){}return false;}
function copyOut(s,cb){function fb(){try{var a=document.createElement('textarea');a.value=s;document.body.appendChild(a);a.select();var ok=document.execCommand('copy');a.remove();cb(ok);}catch(e){cb(false);}}
if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(s).then(function(){cb(true);},fb);}else{fb();}}
var stopped=false;
function bar(msg,bad,btn){say(msg,bad);if(btn){var b=document.createElement('button');b.textContent=btn.label;b.style.cssText='margin-left:12px;padding:4px 10px;border-radius:6px;border:0;background:#fff;color:#111;font:inherit;cursor:pointer';b.onclick=btn.onClick;banner.appendChild(b);}}
function batch(list){
var out=[],P=${JSON.stringify(CFP_BATCH_PACE_MS)},n=list.length;
post({source:'veliv-cfp',version:2,type:'batch-start',total:n});
function progress(i){bar('lote '+(i+1)+' de '+n+': CRP '+list[i]+'. Não feche esta aba.',false,{label:'Parar',onClick:function(){stopped=true;say('parando depois deste CRP…');}});}
function one(i){
var crp=list[i],item={source:'veliv-cfp',version:2,type:'batch-item',index:i,crp:crp,rows:[],query:''};
progress(i);
var req=parseReq(crp);
if(!req){item.error='CRP sem número';return Promise.resolve(item);}
var pr=prep(req);
if(pr.miss.length){item.error='não achei o campo de '+pr.miss.join(' e ');return Promise.resolve(item);}
var b=searchBtn();
if(!b){item.error='não achei o botão Buscar';return Promise.resolve(item);}
var tries=0;
function attempt(){
var old=document.querySelector('table');
return sleep(i===0&&tries===0?P[0]:P[1]+Math.random()*P[2]).then(function(){
b.click();
var t0=Date.now();
function check(){
var tb=document.querySelector('table'),f=failMsg();
if(!busy()&&shown()&&tb&&tb!==old){item.rows=readRows();item.query=query();return item;}
if(!busy()&&f&&!shown()){if(tries++<1)return attempt();item.error=('CFP: '+f).slice(0,200);return item;}
if(Date.now()-t0>P[3]){item.error='o CFP não respondeu a tempo';return item;}
return sleep(200).then(check);}
return sleep(300).then(check);});}
return attempt();}
function loop(i){
if(i>=n||stopped)return finish();
return one(i).then(function(item){out.push(item);post(item);return loop(i+1);},function(e){out.push({source:'veliv-cfp',version:2,type:'batch-item',index:i,crp:list[i],rows:[],query:'',error:String(e&&e.message||e).slice(0,200)});return loop(i+1);});}
function finish(){
var done={source:'veliv-cfp',version:2,type:'batch-done',total:n,stopped:stopped,items:out};
var sent=post(done),s=JSON.stringify(done),bad=out.filter(function(x){return x.error;}).length;
var msg=(stopped?'lote parado: ':'lote concluído: ')+out.length+' de '+n+' CRP(s) buscado(s)'+(bad?', '+bad+' com erro':'')+'. ';
if(sent){bar(msg+'Resultados enviados ao painel: volte para a aba do Veliv.');}
else{bar(msg+'Clique em Copiar e cole no painel do Veliv ("Colar resultado").',false,{label:'Copiar',onClick:function(){copyOut(s,function(ok){say(ok?'copiado. Cole no painel do Veliv em "Colar resultado".':'não deu para copiar. Abra o CFP pelo botão do painel e rode o lote de novo.',!ok);});}});}}
return loop(0);}
function ask(){var v=prompt('Veliv: CRP para buscar (ex.: 08/09958)');if(v)fromText(v);}
var lm=location.hash.match(/veliv-lote=([^&]+)/);
if(lm){var lv='';try{lv=decodeURIComponent(lm[1]);}catch(e){}
var list=lv.split(',').map(function(x){return x.trim().slice(0,40);}).filter(Boolean).slice(0,${JSON.stringify(CFP_BATCH_MAX)});
if(list.length){batch(list);return;}}
var rows=readRows();
if(rows.length){sendRows(rows);return;}
var hm=location.hash.match(/veliv-crp=([^&]+)/),hv='';
try{hv=hm?decodeURIComponent(hm[1]):'';}catch(e){}
if(hv&&fromText(hv))return;
var op=null;try{if(window.opener&&!window.opener.closed)op=window.opener;}catch(e){}
if(!op){ask();return;}
var got=false;
function onMsg(e){if(e.origin!==O||e.source!==op)return;var d=e.data;if(!d||d.source!=='veliv-panel'||d.type!=='fill'||typeof d.registration!=='string')return;
got=true;window.removeEventListener('message',onMsg);fill({region:typeof d.region==='number'?d.region:null,registration:String(d.registration).replace(/\\D/g,'').slice(0,12),crp:String(d.crp||'').slice(0,40)});}
window.addEventListener('message',onMsg);
try{op.postMessage({source:'veliv-cfp',type:'ready'},O);}catch(e){}
setTimeout(function(){if(!got){window.removeEventListener('message',onMsg);ask();}},2500);
})();`;

/** Link "javascript:" do atalho, para arrastar até a barra de favoritos. */
export const buildCfpBookmarkletHref = (appOrigin: string): string =>
  `javascript:${encodeURIComponent(buildCfpBookmarkletSource(appOrigin))}`;
