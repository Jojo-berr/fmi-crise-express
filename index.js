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
const phases=['lobby','r1','res1','r2','res2','final'];
const phaseMs={r1:60000,res1:26000,r2:60000,res2:26000};
const id=()=>crypto.randomBytes(16).toString('hex');
function code(){let v;do{v=crypto.randomBytes(3).toString('hex').slice(0,5).toUpperCase()}while(rooms.has(v));return v}
function create(){const r={code:code(),host:id(),players:[],phase:'lobby',end:null,created:Date.now(),seed:id(),results:{r1:[],r2:[]}};rooms.set(r.code,r);return r}
function score(r,round){r.results['r'+round]=r.players.map(p=>{
const c=countries.find(x=>x[0]===p.country),policy=policies[p.choices['r'+round]||'balance'],[cid,cname,flag,base,omega,gamma]=c;
const e=policy.e,probability=omega*(1-e),aid=round===1?gamma:gamma+(1-gamma)*e;
const draw=crypto.createHash('sha256').update(r.seed+p.id).digest().readUInt32BE(0)/4294967296,crisis=draw<probability;
const loss=crisis?Math.round(35*(1+1.0*(1-aid))):0;
return {id:p.id,name:p.name,country:cname,flag,policy:policy.name,effort:e,probability,aid,crisis,loss,score:Math.max(0,Math.min(100,Math.round(base+policy.bonus-policy.cost-loss)))};
})}
function next(r){const old=r.phase,i=phases.indexOf(old);if(i>=phases.length-1)throw Error('Partie terminée');
if(old==='r1')score(r,1);if(old==='r2')score(r,2);
r.phase=phases[i+1];r.end=phaseMs[r.phase]?Date.now()+phaseMs[r.phase]:null}
function tick(r){while(r.end&&Date.now()>=r.end)next(r)}
function roomOf(c){const r=rooms.get(String(c||'').trim().toUpperCase());if(!r)throw Error('Salle introuvable');tick(r);return r}
function view(r,q){
const host=q.get('host')===r.host,playerId=q.get('playerId'),player=r.players.find(p=>p.id===playerId);
const results={r1:[],r2:[]};
for(const key of Object.keys(results))results[key]=host?r.results[key]:r.results[key].filter(x=>x.id===playerId);
const leaderboard=r.phase==='final'?r.results.r2.slice().sort((a,b)=>b.score-a.score).map(x=>({name:x.name,country:x.country,flag:x.flag,score:x.score})): [];
return {code:r.code,phase:r.phase,end:r.end,count:r.players.length,submitted:r.players.filter(p=>p.choices[r.phase]).length,countries:countries.map(c=>({id:c[0],name:c[1],flag:c[2],omega:c[4],gamma:c[5],taken:r.players.some(p=>p.country===c[0])})),players:host?r.players.map(p=>({name:p.name,country:p.country,ready:!!p.choices[r.phase]})):[],player:player?{id:player.id,name:player.name,country:player.country,choice:player.choices[r.phase]||null}:null,results,leaderboard,policies};
}
function send(res,code,body){res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(body))}
async function payload(req){let s='';for await(const c of req){s+=c;if(s.length>8000)throw Error('Requête trop longue')}try{return s?JSON.parse(s):{}}catch(e){throw Error('Requête incorrecte')}}
async function api(req,res,u){try{
const route=u.pathname.split('/').filter(Boolean).slice(1),b=req.method==='POST'?await payload(req):{};
if(req.method==='POST'&&route[0]==='create'){const r=create();return send(res,200,{code:r.code,host:r.host})}
const r=roomOf(route[0]),action=route[1];
if(req.method==='GET'&&action==='state')return send(res,200,view(r,u.searchParams));
if(req.method==='POST'&&action==='join'){if(r.phase!=='lobby')throw Error('La partie a commencé');if(r.players.length>=MAX)throw Error('Salle complète');const name=String(b.name||'').replace(/[<>]/g,'').trim().slice(0,22);if(name.length<2)throw Error('Prénom trop court');if(!countries.some(c=>c[0]===b.country))throw Error('Pays inconnu');if(r.players.some(p=>p.country===b.country))throw Error('Pays déjà choisi');const p={id:id(),token:id(),name,country:b.country,choices:{}};r.players.push(p);return send(res,200,{playerId:p.id,token:p.token})}
if(req.method==='POST'&&action==='choice'){if(!['r1','r2'].includes(r.phase))throw Error('La manche est fermée');const p=r.players.find(p=>p.id===b.playerId&&p.token===b.token);if(!p)throw Error('Joueur non reconnu');if(!policies[b.policy])throw Error('Choix inconnu');p.choices[r.phase]=b.policy;return send(res,200,{ok:true})}
if(req.method==='POST'&&action==='next'){if(r.host!==b.host)throw Error('Organisateur non reconnu');if(r.phase==='lobby'&&!r.players.length)throw Error('Attendez un joueur');next(r);return send(res,200,{ok:true})}
if(req.method==='POST'&&action==='reset'){if(r.host!==b.host)throw Error('Organisateur non reconnu');r.phase='lobby';r.end=null;r.results={r1:[],r2:[]};r.seed=id();r.players.forEach(p=>p.choices={});return send(res,200,{ok:true})}
throw Error('Adresse inconnue')
}catch(e){return send(res,400,{error:e.message||'Erreur'})}}
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const app=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/'))return api(req,res,u);
if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end('Method Not Allowed')}
let file=u.pathname==='/'?'/index.html':u.pathname;const safe=path.resolve(__dirname,'public','.'+file),base=path.resolve(__dirname,'public');
if(!safe.startsWith(base+path.sep)){res.writeHead(403);return res.end('Forbidden')}
fs.readFile(safe,(e,data)=>{if(e){res.writeHead(404);return res.end('Not found')}res.writeHead(200,{'content-type':types[path.extname(safe)]||'application/octet-stream','cache-control':'no-store'});res.end(req.method==='HEAD'?'':data)})
});
app.listen(PORT,'0.0.0.0',()=>console.log('FMI Express écoute le port '+PORT));
setInterval(()=>{for(const [key,r] of rooms){if(Date.now()-r.created>6*3600000)rooms.delete(key);else tick(r)}},4000).unref();
