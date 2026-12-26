import {partials,base,lin} from './optlib.mjs';
const [,,w,W]=process.argv.map(Number);
let sd=12345;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
const T=[];for(let i=0;i<36;i++)T.push([-10-(rnd()*5|0),0,2+(rnd()*5|0),5+(rnd()*5|0),10+(rnd()*5|0)]);
const nP=27,wt=i=>i%3===2?1:2;
const dec=q=>base.map((b,i)=>[b[0]*Math.exp(q[3*i]),b[1]*Math.exp(q[3*i+1]),b[2]*Math.exp(q[3*i+2])]);
// penalty: second difference of q (smoothness), castable thickness 14mm..110mm at D=1m
function resid(q,t,mu){const f=partials(dec(q));const r=[];f.forEach((x,i)=>{if(i!==1)r.push(1200*Math.log2(x/f[1])-100*t[i]);});const e=r.slice();
 for(let i=0;i<nP;i++)r.push(mu*wt(i)*q[i]);for(let k=0;k<3;k++)for(let i=1;i<8;i++)r.push(2*mu*(q[3*i-3+k]-2*q[3*i+k]+q[3*i+3+k]));
 for(let i=0;i<9;i++){const h=base[i][2]*Math.exp(q[3*i+2]);r.push(3000*Math.max(0,Math.log(.016/h)),3000*Math.max(0,Math.log(h/.1)));}return{r,e};}
for(let ti=w;ti<T.length;ti+=W){const t=T[ti];let best=null;for(let st=0;st<3;st++){let q=Array.from({length:nP},()=>st?(rnd()-.5)*.2:0),mu=st===2?60:150,lm=1;let c;try{c=resid(q,t,mu);}catch{continue}
 for(let it=0;it<28;it++){const J=q.map((_,k)=>{const d=[...q];d[k]+=1e-4;return resid(d,t,mu).r.map((x,i)=>(x-c.r[i])/1e-4);});const n2=c.r.reduce((s,x)=>s+x*x,0);let ok=false;
  for(let tr=0;tr<6;tr++){const A=q.map((_,a)=>q.map((_,b)=>J[a].reduce((s,x,i)=>s+x*J[b][i],0)+(a===b?lm*1e4:0)));const dq=lin(A,q.map((_,a)=>-J[a].reduce((s,x,i)=>s+x*c.r[i],0)));const mx=Math.max(...dq.map(Math.abs)),s=Math.min(1,.15/mx),q2=q.map((x,i)=>x+s*dq[i]);let c2;try{c2=resid(q2,t,mu);}catch{lm*=4;continue}const m2=c2.r.reduce((s,x)=>s+x*x,0);if(m2<n2){q=q2;c=c2;lm=Math.max(lm/4,1e-4);ok=true;break;}lm*=4;}
  mu*=.7;c=resid(q,t,mu);if(!ok&&mu<1)break;if(Math.max(...c.e.map(Math.abs))<.5)break;}
 const worst=Math.max(...c.e.map(Math.abs));if(!best||worst<best.worst)best={worst,q,t};if(worst<1)break;}
 const p=dec(best.q);console.log(JSON.stringify({t,worst:+best.worst.toFixed(1),change:+(100*(Math.exp(Math.max(...best.q.map(Math.abs)))-1)).toFixed(0),r:p.map(x=>+x[0].toFixed(3)),mm:p.map(x=>Math.round(x[2]*1000))}));}
