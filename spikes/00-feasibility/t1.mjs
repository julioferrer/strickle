import {solve} from './fem.mjs';
const st={E:2e11,nu:.3,rho:7800};
const grid=(ns,nt,f)=>{const R=[],Z=[];for(let i=0;i<=2*ns;i++)for(let j=0;j<=2*nt;j++){const [r,z]=f(i/2/ns,j/2/nt);R.push(r);Z.push(z);}return{R,Z,ns,nt};};
// thin ring, in-plane: f=(n(n^2-1)/sqrt(n^2+1))/(2pi) sqrt(EI/(rho A a^4))
const a=.5,h=.005;const ring=grid(1,1,(s,t)=>[a+h*(t-.5),h*(s-.5)]);
for(const n of[2,3,4]){const th=n*(n*n-1)/Math.sqrt(n*n+1)/2/Math.PI*Math.sqrt(st.E*h*h/12/st.rho/a**4);console.log('ring n',n,'theory',th.toFixed(4),'fem',solve(ring,n,st,3,null,(2*Math.PI*5)**2).map(m=>m.f.toFixed(4)).join(' '));}
// hollow sphere: every l-mode must appear at the same freq for each azimuthal n<=l
const sph=grid(24,2,(s,t)=>{const p=Math.PI*s,q=.3+.2*t;return[q*Math.sin(p)+1e-9,q*Math.cos(p)];});
for(const n of[0,1,2,3])console.log('sphere n',n,solve(sph,n,st,6).map(m=>m.f.toFixed(2)).join(' '));
// torsional l=2 exact for near-solid sphere: kt*a=2.5011
const s2=grid(24,6,(s,t)=>{const p=Math.PI*s,q=.002+.498*t;return[q*Math.sin(p)+1e-9,q*Math.cos(p)];});
const ct=Math.sqrt(st.E/2/1.3/st.rho);console.log('solid 0T2 exact',(2.50113*ct/.5/2/Math.PI).toFixed(2),'fem',solve(s2,2,st,3).map(m=>m.f.toFixed(2)).join(' '));
