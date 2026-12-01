'use strict';
const http=require('node:http'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const PORT=Number(process.env.PORT||3000),rooms=new Map(),MAX=60;
const countries=[
['FR','France','🇫🇷',72,.61,.38],['JP','Japon','🇯🇵',76,.59,.49],['BR','Brésil','🇧🇷',66,.73,.28],['US','États-Unis','🇺🇸',78,.56,.57],['DE','Allemagne','🇩🇪',77,.53,.45],['IT','Italie','🇮🇹',70,.68,.36],['ES','Espagne','🇪🇸',70,.66,.35],['GB','Royaume-Uni','🇬🇧',75,.61,.46],['CA','Canada','🇨🇦',75,.57,.40],['MX','Mexique','🇲🇽',65,.72,.27],
['IN','Inde','🇮🇳',66,.71,.33],['CN','Chine','🇨🇳',73,.67,.51],['KR','Corée du Sud','🇰🇷',76,.60,.36],['ZA','Afrique du Sud','🇿🇦',61,.80,.25],['NG','Nigeria','🇳🇬',59,.81,.23],['EG','Égypte','🇪🇬',60,.79,.27],['TR','Turquie','🇹🇷',63,.77,.30],['AR','Argentine','🇦🇷',59,.84,.29],['CH','Suisse','🇨🇭',79,.49,.40],['SE','Suède','🇸🇪',78,.52,.39],
['NO','Norvège','🇳🇴',80,.50,.36],['DK','Danemark','🇩🇰',79,.52,.37],['NL','Pays-Bas','🇳🇱',77,.53,.39],['BE','Belgique','🇧🇪',73,.58,.38],['PL','Pologne','🇵🇱',69,.65,.33],['PT','Portugal','🇵🇹',69,.65,.32],['GR','Grèce','🇬🇷',64,.75,.31],['IE','Irlande','🇮🇪',75,.59,.34],['FI','Finlande','🇫🇮',78,.53,.38],['AU','Australie','🇦🇺',78,.56,.36],
['NZ','Nouvelle-Zélande','🇳🇿',77,.56,.33],['SG','Singapour','🇸🇬',81,.51,.43],['ID','Indonésie','🇮🇩',65,.73,.31],['TH','Thaïlande','🇹🇭',67,.72,.29],['VN','Vietnam','🇻🇳',66,.73,.28],['MY','Malaisie','🇲🇾',69,.67,.31],['PH','Philippines','🇵🇭',63,.78,.27],['CO','Colombie','🇨🇴',64,.76,.30],['CL','Chili','🇨🇱',71,.65,.29],['PE','Pérou','🇵🇪',64,.75,.25],
['MA','Maroc','🇲🇦',67,.70,.27],['TN','Tunisie','🇹🇳',63,.77,.27],['KE','Kenya','🇰🇪',62,.77,.24],['GH','Ghana','🇬🇭',63,.76,.25],['AE','Émirats arabes unis','🇦🇪',77,.58,.41],['SA','Arabie saoudite','🇸🇦',75,.62,.40],['IL','Israël','🇮🇱',75,.61,.39],['PK','Pakistan','🇵🇰',60,.81,.26],['BD','Bangladesh','🇧🇩',60,.79,.24],['UA','Ukraine','🇺🇦',58,.85,.29],
['RO','Roumanie','🇷🇴',66,.73,.29],['CZ','Tchéquie','🇨🇿',72,.62,.30],['HU','Hongrie','🇭🇺',67,.72,.30],['AT','Autriche','🇦🇹',76,.57,.38],['CR','Costa Rica','🇨🇷',69,.68,.27],['UY','Uruguay','🇺🇾',69,.68,.28],['PY','Paraguay','🇵🇾',62,.75,.24],['RS','Serbie','🇷🇸',64,.75,.28],['SN','Sénégal','🇸🇳',62,.76,.26],['ET','Éthiopie','🇪🇹',60,.80,.24]
];
const policies={reforms:{name:'Réformes ambitieuses',effort:.80,cost:12,bonus:0},balance:{name:'Réformes modérées',effort:.45,cost:5,bonus:3},gamble:{name:'Privilégier le court terme',effort:.05,cost:0,bonus:11}};
// Coûts, gains immédiats, variation du risque et variation de l'aide : valeurs fictives.
const responses={
reserve:{name:'Constituer des réserves',cost:11,bonus:0,risk:-.31,aid:0,description:'Épargne de précaution : moins de risque, mais un coût immédiat.'},
agreement:{name:'Signer un accord conditionnel',cost:7,bonus:1,risk:-.20,aid:.22,description:'Réformes et engagement : davantage de protection et d’aide possible.'},
stimulus:{name:'Soutenir la croissance immédiate',cost:0,bonus:12,risk:.06,aid:-.07,description:'Des gains rapides, mais une exposition plus importante en cas de crise.'}
};
// Chaque crise touche différemment les stratégies : il n'existe pas de choix gagnant universel.
const shocks=[
{name:'Fuite mondiale des capitaux',description:'Les investisseurs retirent massivement leurs fonds des pays fragiles.',severity:.21,loss:8,effects:{reserve:-.05,agreement:-.04,stimulus:.03}},
{name:'Panique bancaire internationale',description:'La confiance s’effondre et les banques subissent de nombreux retraits.',severity:.24,loss:10,effects:{reserve:-.075,agreement:-.08,stimulus:.06}},
{name:'Hausse brutale des taux mondiaux',description:'Le crédit devient plus cher et la dette plus difficile à financer.',severity:.17,loss:7,effects:{reserve:-.03,agreement:-.05,stimulus:-.03}},
{name:'Contagion financière',description:'La crise d’un pays se propage à ses partenaires commerciaux.',severity:.20,loss:9,effects:{reserve:-.095,agreement:-.09,stimulus:.04}}
];
const clamp=(v,min=0,max=100)=>Math.max(min,Math.min(max,v));
const phases=['lobby','r1','res1','r2','res2','r3','res3','final'];
const phaseMs={r1:60000,res1:26000,r2:60000,res2:26000,r3:75000,res3:28000};
const id=()=>crypto.randomBytes(16).toString('hex');
function code(){let v;do{v=crypto.randomBytes(3).toString('hex').slice(0,5).toUpperCase()}while(rooms.has(v));return v}
function create(){const r={code:code(),host:id(),players:[],phase:'lobby',end:null,paused:false,remainingMs:null,created:Date.now(),seed:id(),results:{r1:[],r2:[],r3:[]}};r.shock=shocks[parseInt(r.seed.slice(0,2),16)%shocks.length];rooms.set(r.code,r);return r}
function score(r,round){
r.results['r'+round]=r.players.map(p=>{
const c=countries.find(x=>x[0]===p.country),policy=policies[p.choices['r'+round]||'balance'],[cid,cname,flag,base,omega,gamma]=c;
const e=policy.e,probability=omega*(1-e),aid=round===1?gamma:gamma+(1-gamma)*e;
const draw=crypto.createHash('sha256').update(r.seed+p.id).digest().readUInt32BE(0)/4294967296,crisis=draw<probability;
const crisisLoss=Math.round(35*(2-aid)),loss=crisis?crisisLoss:0;
const expectedRaw=base+policy.bonus-policy.cost-probability*crisisLoss,rawScore=base+policy.bonus-policy.cost-loss;
return {id:p.id,name:p.name,country:cname,flag,policy:policy.name,effort:e,probability,aid,crisis,loss,base,expectedRaw,rawScore,expected:clamp(expectedRaw),score:clamp(Math.round(rawScore))};
})}
// Calcul commun pour afficher des prévisions et évaluer la manche 3.
function evaluateShock(r,p,key){
const c=countries.find(x=>x[0]===p.country),[cid,cname,flag,base,omega,gamma]=c;
const e1=policies[p.choices.r1||'balance'].effort,e2=policies[p.choices.r2||'balance'].effort;
const response=responses[key],previous=r.results.r2.find(v=>v.id===p.id);
const preparedness=.06*e1+.13*e2;
const probability=clamp(omega*.68+r.shock.severity+(previous?.crisis?.055:0)-preparedness+response.risk+r.shock.effects[key],.05,.95);
const aid=clamp(gamma+(1-gamma)*e2+response.aid,.10,.98);
const crisisLoss=Math.round(40*(2-aid)+r.shock.loss);
return {base,cname,flag,e2,probability,aid,crisisLoss,preparedness,response};
}
function scoreShock(r){
r.results.r3=r.players.map(p=>{
const key=p.choices.r3||'agreement';
const v=evaluateShock(r,p,key),{base,cname,flag,e2,probability,aid,crisisLoss,preparedness,response}=v;
const draw=crypto.createHash('sha256').update(r.seed+p.id+':choc-final').digest().readUInt32BE(0)/4294967296;
const crisis=draw<probability,loss=crisis?crisisLoss:0;
const expectedRaw=base+response.bonus-response.cost-probability*crisisLoss,rawScore=base+response.bonus-response.cost-loss;
return {id:p.id,name:p.name,country:cname,flag,policy:response.name,effort:e2,probability,aid,crisis,loss,base,expectedRaw,rawScore,expected:clamp(expectedRaw),score:clamp(Math.round(rawScore)),preparedness};
})}
function preview(r,p){
if(!p||!['r1','r2','r3'].includes(r.phase))return {};
if(r.phase==='r3')return Object.fromEntries(Object.keys(responses).map(key=>{const v=evaluateShock(r,p,key);return [key,{probability:v.probability,aid:v.aid,cost:v.response.cost,bonus:v.response.bonus}]}));
const c=countries.find(x=>x[0]===p.country),fixed=r.phase==='r1';
return Object.fromEntries(Object.entries(policies).map(([key,v])=>[key,{probability:c[4]*(1-v.effort),aid:fixed?c[5]:c[5]+(1-c[5])*v.effort,cost:v.cost,bonus:v.bonus}]));
}
function leaderboard(r){
return r.players.map(p=>{
const c=countries.find(x=>x[0]===p.country),base=c[3];
const rs=['r1','r2','r3'].map(k=>r.results[k].find(v=>v.id===p.id)).filter(Boolean);
// La comparaison se fait à base économique égale, avant plafonnement des scores d'affichage.
const observed=rs.reduce((sum,v)=>sum+((v.rawScore??v.score)-base+70),0)/(rs.length||1);
const expected=rs.reduce((sum,v)=>sum+((v.expectedRaw??v.expected)-base+70),0)/(rs.length||1);
const score=Math.round(clamp(.35*observed+.65*expected));
return {name:p.name,country:c[1],flag:c[2],score,observed:Math.round(clamp(observed)),expected:Math.round(clamp(expected))};
}).sort((a,b)=>b.score-a.score||b.expected-a.expected);
}
function next(r){
if(r.paused)throw Error('Reprenez la partie avant de passer à la suite');
const old=r.phase,i=phases.indexOf(old);if(i>=phases.length-1)throw Error('Partie terminée');
if(old==='r1')score(r,1);if(old==='r2')score(r,2);if(old==='r3')scoreShock(r);
r.phase=phases[i+1];r.end=phaseMs[r.phase]?Date.now()+phaseMs[r.phase]:null;r.remainingMs=null;r.paused=false}
function tick(r){while(!r.paused&&r.end&&Date.now()>=r.end)next(r)}
function togglePause(r){
if(!phaseMs[r.phase])throw Error('La pause est disponible pendant les manches et les résultats');
if(r.paused){
r.end=Date.now()+Math.max(0,r.remainingMs??0);
r.remainingMs=null;r.paused=false;
}else{
r.remainingMs=Math.max(0,r.end-Date.now());
r.end=null;r.paused=true;
}
}
function roomOf(c){const r=rooms.get(String(c||'').trim().toUpperCase());if(!r)throw Error('Salle introuvable');tick(r);return r}
function view(r,q){
const host=q.get('host')===r.host,playerId=q.get('playerId'),player=r.players.find(p=>p.id===playerId);
const results={r1:[],r2:[],r3:[]};
for(const key of Object.keys(results))results[key]=host?r.results[key]:r.results[key].filter(x=>x.id===playerId);
const rankings=r.phase==='final'?leaderboard(r): [];
return {code:r.code,phase:r.phase,end:r.end,paused:r.paused,remainingMs:r.paused?r.remainingMs:null,count:r.players.length,submitted:r.players.filter(p=>p.choices[r.phase]).length,countries:countries.map(c=>({id:c[0],name:c[1],flag:c[2],omega:c[4],gamma:c[5],taken:r.players.some(p=>p.country===c[0])})),players:host?r.players.map(p=>({name:p.name,country:p.country,ready:!!p.choices[r.phase]})):[],player:player?{id:player.id,name:player.name,country:player.country,choice:player.choices[r.phase]||null}:null,results,leaderboard:rankings,playerRanking:player&&r.phase==='final'?rankings.find(x=>x.name===player.name&&x.country===countries.find(c=>c[0]===player.country)?.[1]):null,previews:host?{}:preview(r,player),policies,responses,shock:['r3','res3','final'].includes(r.phase)?r.shock:null};
}
function send(res,code,body){res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(body))}
async function payload(req){let s='';for await(const c of req){s+=c;if(s.length>8000)throw Error('Requête trop longue')}try{return s?JSON.parse(s):{}}catch(e){throw Error('Requête incorrecte')}}
async function api(req,res,u){try{
const route=u.pathname.split('/').filter(Boolean).slice(1),b=req.method==='POST'?await payload(req):{};
if(req.method==='POST'&&route[0]==='create'){const r=create();return send(res,200,{code:r.code,host:r.host})}
const r=roomOf(route[0]),action=route[1];
if(req.method==='GET'&&action==='state')return send(res,200,view(r,u.searchParams));
if(req.method==='POST'&&action==='join'){if(r.phase!=='lobby')throw Error('La partie a commencé');if(r.players.length>=MAX)throw Error('Salle complète');const name=String(b.name||'').replace(/[<>]/g,'').trim().slice(0,22);if(name.length<2)throw Error('Prénom trop court');if(!countries.some(c=>c[0]===b.country))throw Error('Pays inconnu');if(r.players.some(p=>p.country===b.country))throw Error('Pays déjà choisi');const p={id:id(),token:id(),name,country:b.country,choices:{}};r.players.push(p);return send(res,200,{playerId:p.id,token:p.token})}
if(req.method==='POST'&&action==='choice'){if(!['r1','r2','r3'].includes(r.phase))throw Error('La manche est fermée');if(r.paused)throw Error('La partie est en pause : attendez la reprise pour répondre');const p=r.players.find(p=>p.id===b.playerId&&p.token===b.token);if(!p)throw Error('Joueur non reconnu');if(!(r.phase==='r3'?responses:policies)[b.policy])throw Error('Choix inconnu');p.choices[r.phase]=b.policy;return send(res,200,{ok:true})}
if(req.method==='POST'&&action==='pause'){if(r.host!==b.host)throw Error('Organisateur non reconnu');togglePause(r);return send(res,200,{ok:true,paused:r.paused,remainingMs:r.remainingMs})}
if(req.method==='POST'&&action==='next'){if(r.host!==b.host)throw Error('Organisateur non reconnu');if(r.phase==='lobby'&&!r.players.length)throw Error('Attendez un joueur');next(r);return send(res,200,{ok:true})}
if(req.method==='POST'&&action==='reset'){if(r.host!==b.host)throw Error('Organisateur non reconnu');r.phase='lobby';r.end=null;r.paused=false;r.remainingMs=null;r.results={r1:[],r2:[],r3:[]};r.seed=id();r.shock=shocks[parseInt(r.seed.slice(0,2),16)%shocks.length];r.players.forEach(p=>p.choices={});return send(res,200,{ok:true})}
throw Error('Adresse inconnue')
}catch(e){return send(res,400,{error:e.message||'Erreur'})}}
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const app=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/'))return api(req,res,u);
if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end('Method Not Allowed')}
let file=u.pathname==='/'?'/index.html':u.pathname;const safe=path.resolve(__dirname,'public','.'+file),base=path.resolve(__dirname,'public');
if(!safe.startsWith(base+path.sep)){res.writeHead(403);return res.end('Forbidden')}
fs.readFile(safe,(e,data)=>{if(e){res.writeHead(404);return res.end('Not found')}res.writeHead(200,{'content-type':types[path.extname(safe)]||'application/octet-stream','cache-control':'no-store'});res.end(req.method==='HEAD'?'':data)})
});
app.listen(PORT,'0.0.0.0',()=>console.log('FMI écoute le port '+PORT));
setInterval(()=>{for(const [key,r] of rooms){if(Date.now()-r.created>6*3600000)rooms.delete(key);else tick(r)}},4000).unref();
