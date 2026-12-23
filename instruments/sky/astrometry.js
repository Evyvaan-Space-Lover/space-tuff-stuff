const rad=Math.PI/180;
const deg=180/Math.PI;
const masToRad=rad/3600000;
const wrap=a=>((a%360)+360)%360;

function year(date)
{
  const y=date.getUTCFullYear();
  const start=Date.UTC(y,0,1),end=Date.UTC(y+1,0,1);
  return y+(date-start)/(end-start);
}

function multiply(a,b)
{
  return a.map((row,i)=>row.map((_,j)=>row.reduce((sum,v,k)=>sum+v*b[k][j],0)));
}

function R1(a)
{
  const c=Math.cos(a),s=Math.sin(a);
  return [[1,0,0],[0,c,s],[0,-s,c]];
}

function R3(a)
{
  const c=Math.cos(a),s=Math.sin(a);
  return [[c,s,0],[-s,c,0],[0,0,1]];
}

function precess(vector,date)
{
  const jd=date.getTime()/86400000+2440587.5;
  const T=(jd-2451545)/36525;
  const t2=T*T,t3=t2*T,t4=t3*T,t5=t4*T;
  const arcsec=v=>v/3600*rad;

  const gamb=arcsec(-.052928+10.556378*T+.4932044*t2-.00031238*t3-.000002788*t4+.0000000260*t5);
  const phib=arcsec(84381.412819-46.811016*T+.0511268*t2+.00053289*t3-.000000440*t4-.0000000176*t5);
  const psib=arcsec(-.041775+5038.481484*T+1.5584175*t2-.00018522*t3-.000026452*t4-.0000000148*t5);
  const epsa=arcsec(84381.406-46.836769*T-.0001831*t2+.00200340*t3-.000000576*t4-.0000000434*t5);

  const m=multiply(multiply(multiply(R1(-epsa),R3(-psib)),R1(phib)),R3(gamb));
  return m.map(row=>row.reduce((sum,v,i)=>sum+v*vector[i],0));
}

export function propagateFromEpoch(star,date)
{
  const ra=Number(star.ra)*rad;
  const dec=Number(star.dec)*rad;
  const epoch=Number(star.ref_epoch);

  if(!Number.isFinite(epoch)) return {ra:star.ra,dec:star.dec};

  const elapsed=year(date)-epoch;
  const pmra=Number(star.pmra)||0;
  const pmdec=Number(star.pmdec)||0;

  const u=[Math.cos(dec)*Math.cos(ra),Math.cos(dec)*Math.sin(ra),Math.sin(dec)];
  const east=[-Math.sin(ra),Math.cos(ra),0];
  const north=[-Math.sin(dec)*Math.cos(ra),-Math.sin(dec)*Math.sin(ra),Math.cos(dec)];

  const moved=u.map((v,i)=>v+elapsed*masToRad*(pmra*east[i]+pmdec*north[i]));
  const norm=Math.hypot(...moved);
  const mean=precess(moved.map(v=>v/norm),date);

  return {
    ra:wrap(Math.atan2(mean[1],mean[0])*deg),
    dec:Math.asin(Math.max(-1,Math.min(1,mean[2])))*deg
  };
}