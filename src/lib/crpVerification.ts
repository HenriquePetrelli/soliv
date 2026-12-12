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

/**
 * Código do atalho do navegador. Roda na página do CFP e faz uma de duas coisas:
 *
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
function fill(req){
var reg=req.registration,miss=[];
var g=regInput();
if(!g||!g.offsetParent){var bs=document.querySelectorAll('button,a,input[type=button]');for(var i=0;i<bs.length;i++){if(low(t(bs[i])||bs[i].value).indexOf('avancada')>=0){bs[i].click();break;}}g=regInput();}
var regionText=req.region?pickRegion(req.region):null;
if(req.region&&!regionText)miss.push('região '+req.region);
if(g)setVal(g,reg);else miss.push('nº de registro');
var n=nameInput();if(n&&n.value)setVal(n,'');
if(miss.length){say('não achei o campo de '+miss.join(' e ')+'. Preencha à mão: CRP '+req.crp+'.',true);}
else{say('CRP '+req.crp+' preenchido'+(regionText?' ('+regionText+')':'')+'. Resolva o reCAPTCHA e clique em Buscar: o resultado vai sozinho para o painel.');}
if(g)try{g.focus();}catch(e){}
var before=readRows().length,stop=false;
var mo=new MutationObserver(function(){if(stop)return;var rows=readRows();if(rows.length&&rows.length!==before){stop=true;mo.disconnect();sendRows(rows);if(banner)banner.remove();}});
mo.observe(document.body,{childList:true,subtree:true});
setTimeout(function(){stop=true;mo.disconnect();},600000);}
function fromText(v){
var gs=(v||'').match(/\\d+/g);if(!gs)return false;
var r=gs.length>1?Number(gs[0]):null,num=(gs.length>1?gs.slice(1).join(''):gs[0]).replace(/^0+(?=\\d)/,'');
while(num.length<5)num='0'+num;
fill({region:r,registration:num.slice(0,12),crp:v.trim().slice(0,40)});return true;}
function ask(){var v=prompt('Veliv: CRP para buscar (ex.: 08/09958)');if(v)fromText(v);}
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
