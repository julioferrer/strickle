// Axisymmetric body, Fourier harmonic n: u=(U cos, V sin, W cos). Q9 elements, banded shift-invert Lanczos.
const G=[-Math.sqrt(.6),0,Math.sqrt(.6)],GW=[5/9,8/9,5/9];
const L=[x=>x*(x-1)/2,x=>1-x*x,x=>x*(x+1)/2],DL=[x=>x-.5,x=>-2*x,x=>x+.5];
const SH=[];for(let a=0;a<3;a++)for(let b=0;b<3;b++){const N=[],A=[],B=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++){N.push(L[i](G[a])*L[j](G[b]));A.push(DL[i](G[a])*L[j](G[b]));B.push(L[i](G[a])*DL[j](G[b]));}SH.push({N,A,B,w:GW[a]*GW[b]});}
// element K,M (27x27) for node coords R[9],Z[9]
export function elem(R,Z,n,mat,K,M){K.fill(0);M.fill(0);const {E,nu,rho}=mat;const c=E/((1+nu)*(1-2*nu)),d1=c*(1-nu),d2=c*nu,g=E/2/(1+nu);
 const Bm=new Float64Array(6*27),DB=new Float64Array(6*27);
 for(const s of SH){let r=0,ra=0,rb=0,za=0,zb=0;for(let i=0;i<9;i++){r+=s.N[i]*R[i];ra+=s.A[i]*R[i];rb+=s.B[i]*R[i];za+=s.A[i]*Z[i];zb+=s.B[i]*Z[i];}
  const J=ra*zb-rb*za;const w=Math.abs(J)*r*s.w;Bm.fill(0);
  for(let i=0;i<9;i++){const Nr=(s.A[i]*zb-s.B[i]*za)/J,Nz=(-s.A[i]*rb+s.B[i]*ra)/J,N=s.N[i],k=3*i;
   Bm[k]=Nr;Bm[27+k]=N/r;Bm[27+k+1]=n*N/r;Bm[54+k+2]=Nz;Bm[81+k]=Nz;Bm[81+k+2]=Nr;Bm[108+k]=-n*N/r;Bm[108+k+1]=Nr-N/r;Bm[135+k+1]=Nz;Bm[135+k+2]=-n*N/r;
   for(let j=0;j<9;j++){const m=rho*w*N*s.N[j];for(let q=0;q<3;q++)M[(k+q)*27+3*j+q]+=m;}}
  for(let j=0;j<27;j++){const a=Bm[j],b=Bm[27+j],e=Bm[54+j];DB[j]=d1*a+d2*(b+e);DB[27+j]=d1*b+d2*(a+e);DB[54+j]=d1*e+d2*(a+b);for(let q=3;q<6;q++)DB[q*27+j]=g*Bm[q*27+j];}
  for(let q=0;q<6;q++)for(let i=0;i<27;i++){const b=Bm[q*27+i]*w;if(b)for(let j=0;j<27;j++)K[i*27+j]+=b*DB[q*27+j];}}}
// mesh: ns x nt elements, node (i along, j thick) id=i*(2nt+1)+j ; R,Z arrays
export function conn(ns,nt){const m=2*nt+1,c=[];for(let e=0;e<ns;e++)for(let t=0;t<nt;t++){const a=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)a.push((2*e+i)*m+2*t+j);c.push(a);}return c;}
export function solve(mesh,n,mat,nev=4,fixed=null,shift=null){const {R,Z,ns,nt}=mesh,c=conn(ns,nt),N=R.length*3,bw=3*(2*(2*nt+1)+2*nt+1);
 const K=new Float64Array(N*bw),M=new Float64Array(N*bw),ke=new Float64Array(729),me=new Float64Array(729),rr=new Array(9),zz=new Array(9);
 for(const a of c){for(let i=0;i<9;i++){rr[i]=R[a[i]];zz[i]=Z[a[i]];}elem(rr,zz,n,mat,ke,me);
  for(let i=0;i<27;i++){const I=3*a[(i/3)|0]+i%3;for(let j=0;j<27;j++){const Jj=3*a[(j/3)|0]+j%3;if(Jj<=I){K[I*bw+I-Jj]+=ke[i*27+j];M[I*bw+I-Jj]+=me[i*27+j];}}}}
 let tk=0,tm=0;for(let i=0;i<N;i++){tk+=K[i*bw];tm+=M[i*bw];}
 if(fixed)for(const d of fixed)K[d*bw]+=1e6*tk/N;
 const s=shift??(2*Math.PI*60)**2;const A=new Float64Array(N*bw);for(let i=0;i<A.length;i++)A[i]=K[i]+s*M[i];
 for(let i=0;i<N;i++){const lo=Math.max(0,i-bw+1);for(let j=lo;j<=i;j++){let v=A[i*bw+i-j];const l=Math.max(lo,j-bw+1);for(let k=l;k<j;k++)v-=A[i*bw+i-k]*A[j*bw+j-k];A[i*bw+i-j]=i===j?Math.sqrt(v):v/A[j*bw];}}
 const mul=x=>{const y=new Float64Array(N);for(let i=0;i<N;i++){let v=M[i*bw]*x[i];for(let k=1;k<bw&&k<=i;k++){const m=M[i*bw+k];v+=m*x[i-k];y[i-k]+=m*x[i];}y[i]+=v;}return y;};
 const sol=x=>{const y=Float64Array.from(x);for(let i=0;i<N;i++){let v=y[i];for(let k=1;k<bw&&k<=i;k++)v-=A[i*bw+k]*y[i-k];y[i]=v/A[i*bw];}for(let i=N-1;i>=0;i--){const v=y[i]/=A[i*bw];for(let k=1;k<bw&&k<=i;k++)y[i-k]-=A[i*bw+k]*v;}return y;};
 const dot=(a,b)=>{let v=0;for(let i=0;i<N;i++)v+=a[i]*b[i];return v;};
 const m=Math.min(N,nev*2+18),Q=[],MQ=[],al=[],be=[];let q=new Float64Array(N);let sd=7;for(let i=0;i<N;i++){sd=(sd*16807)%2147483647;q[i]=sd/2147483647-.5;}q=sol(mul(q));
 let mq=mul(q),nr=Math.sqrt(dot(q,mq));
 for(let j=0;j<m;j++){for(let i=0;i<N;i++){q[i]/=nr;mq[i]/=nr;}Q.push(q);MQ.push(mq);let w=sol(mq);al.push(dot(w,mq));for(let p=0;p<2;p++)for(let k=0;k<=j;k++){const h=dot(w,MQ[k]);for(let i=0;i<N;i++)w[i]-=h*Q[k][i];}mq=mul(w);nr=Math.sqrt(dot(w,mq));be.push(nr);q=w;if(nr<1e-14)break;}
 const k=Q.length,T=Array.from({length:k},()=>new Float64Array(k)),V=Array.from({length:k},(_,i)=>{const a=new Float64Array(k);a[i]=1;return a;});for(let i=0;i<k;i++){T[i][i]=al[i];if(i+1<k)T[i][i+1]=T[i+1][i]=be[i];}
 for(let it=0;it<30;it++){let off=0;for(let a=0;a<k;a++)for(let b=a+1;b<k;b++){const x=T[a][b];if(Math.abs(x)<1e-300)continue;off+=x*x;const th=(T[b][b]-T[a][a])/2/x,t=Math.sign(th||1)/(Math.abs(th)+Math.hypot(th,1)),co=1/Math.hypot(t,1),si=t*co;for(let i=0;i<k;i++){const u=T[i][a],v=T[i][b];T[i][a]=co*u-si*v;T[i][b]=si*u+co*v;}for(let i=0;i<k;i++){const u=T[a][i],v=T[b][i];T[a][i]=co*u-si*v;T[b][i]=si*u+co*v;}for(let i=0;i<k;i++){const u=V[i][a],v=V[i][b];V[i][a]=co*u-si*v;V[i][b]=si*u+co*v;}}if(off<1e-40)break;}
 const o=[...Array(k).keys()].sort((a,b)=>T[b][b]-T[a][a]),out=[];
 for(const e of o){const lam=1/T[e][e]-s;if(lam<s*1e-3)continue;const x=new Float64Array(N);for(let j=0;j<k;j++)for(let i=0;i<N;i++)x[i]+=V[j][e]*Q[j][i];out.push({n,lam,f:Math.sqrt(lam)/2/Math.PI,x});if(out.length>=nev)break;}
 return out;}
