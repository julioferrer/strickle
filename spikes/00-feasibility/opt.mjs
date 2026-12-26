import {solve} from './fem.mjs';
const br={E:1.0e11,nu:.35,rho:8700};
// control: outer-ish midline (r,z) + thickness, mouth diameter 1 m, lip -> shoulder -> crown centre
const base=[[.478,.012,.035],[.445,.075,.072],[.385,.17,.045],[.335,.30,.033],[.305,.45,.030],[.288,.60,.030],[.262,.715,.036],[.16,.765,.040],[.04,.775,.045]];
const cr=(p,t)=>{const n=p.length-1,x=Math.min(t*n,n-1e-9),i=x|0,u=x-i,a=p[Math.max(0,i-1)],b=p[i],c=p[i+1],d=p[Math.min(n,i+2)];return[0,1,2].map(k=>.5*(2*b[k]+(c[k]-a[k])*u+(2*a[k]-5*b[k]+4*c[k]-d[k])*u*u+(3*b[k]-a[k]-3*c[k]+d[k])*u*u*u));};
export function mesh(p,ns=20,nt=1){const R=[],Z=[];for(let i=0;i<=2*ns;i++){const t=i/2/ns,[r,z,h]=cr(p,t),A=cr(p,Math.max(0,t-1e-4)),B=cr(p,Math.min(1,t+1e-4));const l=Math.hypot(B[0]-A[0],B[1]-A[1]),nx=(B[1]-A[1])/l,nz=-(B[0]-A[0])/l;for(let j=0;j<=2*nt;j++){const o=h*(j/2/nt-.5);R.push(r+nx*o);Z.push(z+nz*o);}}const fixed=[];const m=2*nt+1,N=R.length;for(let j=0;j<m;j++)for(let q=0;q<3;q++)fixed.push((N-m+j)*3+q);return{R,Z,ns,nt,fixed};}
export const partials=(p,ns,nt)=>{const m=mesh(p,ns,nt);const f=n=>solve(m,n,br,2,m.fixed).map(x=>x.f);const a=f(2),b=f(3),c=f(4);return[a[0],a[1],b[0],b[1],c[0]];};
const nm=['hum','prime','tierce','quint','nominal'];
let t0=performance.now();const f0=partials(base);console.log('baseline Hz',f0.map(x=>x.toFixed(1)).join(' '),'ratio to prime',f0.map(x=>(x/f0[1]).toFixed(3)).join(' '),'ms',(performance.now()-t0).toFixed(1));
console.log('mesh check 40x2',partials(base,40,2).map(x=>x.toFixed(1)).join(' '));
const dec=q=>base.map((b,i)=>[b[0]*Math.exp(q[3*i]),b[1]*Math.exp(q[3*i+1]),b[2]*Math.exp(q[3*i+2])]);
function lin(A,b){const n=b.length;A=A.map((r,i)=>[...r,b[i]]);for(let i=0;i<n;i++){let p=i;for(let k=i;k<n;k++)if(Math.abs(A[k][i])>Math.abs(A[p][i]))p=k;[A[i],A[p]]=[A[p],A[i]];for(let k=i+1;k<n;k++){const f=A[k][i]/A[i][i];for(let j=i;j<=n;j++)A[k][j]-=f*A[i][j];}}const x=Array(n);for(let i=n-1;i>=0;i--){let v=A[i][n];for(let j=i+1;j<n;j++)v-=A[i][j]*x[j];x[i]=v/A[i][i];}return x;}
function optimise(T){let q=Array(27).fill(0);const wt=i=>i%3===2?1:2.5;const res=q=>{const f=partials(dec(q));return[...f.map((x,i)=>1200*Math.log2(x/f[1]/T[i])).filter((_,i)=>i!==1)];};
 let r=res(q),best=r,mu=300;for(let it=0;it<25;it++){const J=q.map((_,k)=>{const d=[...q];d[k]+=1e-4;return res(d).map((x,i)=>(x-r[i])/1e-4);});
  // min |r+J dq|^2 + mu*|W(q+dq)|^2
  const A=q.map((_,a)=>q.map((_,b)=>J[a].reduce((s,x,i)=>s+x*J[b][i],0)+(a===b?mu*wt(a)**2:0)));const g=q.map((_,a)=>-J[a].reduce((s,x,i)=>s+x*r[i],0)-mu*wt(a)**2*q[a]);let dq=lin(A,g);const mx=Math.max(...dq.map(Math.abs));const sc=Math.min(1,.12/mx);
  let ok=false;for(let s=sc;s>sc/40;s/=2){const c=q.map((x,i)=>x+s*dq[i]);let rc;try{rc=res(c);}catch{continue;}if(rc.every(Number.isFinite)&&Math.hypot(...rc)<Math.hypot(...r)*1.0+ .05){q=c;r=rc;ok=true;break;}}mu*=.5;if(!ok||Math.hypot(...r)<.3)break;}
 return{q,r};}
for(const [n,T] of Object.entries({minor:[.5,1,1.2,1.5,2],major:[.5,1,1.25,1.5,2],sus4:[.5,1,4/3,1.5,2],majorFlat7:[.5,1,1.25,1.5,1.75],dim:[.5,1,1.2,1.414,2],aug:[.5,1,1.25,1.6,2],harmonic12345:[1/2,1,1.5,2,2.5],h23456:[2/3,1,4/3,5/3,2]})){t0=performance.now();const o=optimise(T);const p=dec(o.q);const ts=p.map(x=>x[2]*1000|0);console.log(n.padEnd(14),'err cents',o.r.map(x=>x.toFixed(1)).join(' '),'| max shape change',(100*(Math.exp(Math.max(...o.q.map(Math.abs)))-1)).toFixed(0)+'%','| r',p.map(x=>x[0].toFixed(3)).join(' '),'| t mm',ts.join(' '),'|',((performance.now()-t0)/1000).toFixed(1)+'s');}
