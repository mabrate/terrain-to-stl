'use strict';
const $=id=>document.getElementById(id);
const ctx=$('preview').getContext('2d');
let N=128;
let grid, faces, center;
function coordinates(raw){
  let s=raw.trim();
  if(/^https?:/i.test(s)){
    const url=new URL(s);
    const path=decodeURIComponent(url.pathname);
    const pin=path.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/);
    const camera=path.match(/@(-?[\d.]+),(-?[\d.]+)/);
    const q=url.searchParams;
    s=pin?pin.slice(1).join(','):q.get('query')||q.get('q')||q.get('center')||camera?.slice(1).join(',')||'';
  }
  if(!/^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(s))
    throw Error('Paste decimal coordinates or a full Maps URL containing coordinates.');
  const [lat,lon]=s.split(',').map(Number);
  if(Math.abs(lat)>84||Math.abs(lon)>180)throw Error('Use latitude within ±84° and longitude within ±180°.');
  return [lat,lon];
}
async function heights([lat,lon],span,N){
  const r=lat*Math.PI/180, circumference=40075016.69*Math.cos(r);
  const z=Math.min(15,Math.ceil(Math.log2(circumference*N/(span*256))));
  const world=256*2**z, side=span*world/circumference;
  const x0=(lon/360+.5)*world-side/2-.5;
  const y0=(1-Math.asinh(Math.tan(r))/Math.PI)*world/2-side/2-.5;
  const tx=Math.floor(x0/256), ty=Math.floor(y0/256);
  const canvas=document.createElement('canvas');
  const stride=canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d'), jobs=[];
  for(let y=ty;y<=Math.floor((y0+side+1)/256);y++){
    for(let x=tx;x<=Math.floor((x0+side+1)/256);x++){
      const img=new Image();
      img.crossOrigin='anonymous';
      img.src='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+[z,(x+2**z)%2**z,y].join('/')+'.png';
      jobs.push(img.decode().then(()=>c.drawImage(img,(x-tx)*256,(y-ty)*256)));
    }
  }
  try{await Promise.all(jobs)}catch{throw Error('Elevation tiles unavailable. Check your connection or try a wider area.')}
  const pixels=c.getImageData(0,0,stride,stride).data;
  function value(x,y){
    const k=4*(y*stride+x);
    if(!pixels[k+3])throw Error('Missing terrain samples.');
    return pixels[k]*256+pixels[k+1]+pixels[k+2]/256-32768;
  }
  function sample(i,j){
    const x=x0-tx*256+side*i/N,y=y0-ty*256+side*(1-j/N);
    const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;
    const row=t=>value(a,t)*(1-u)+value(a+1,t)*u;
    return row(b)*(1-v)+row(b+1)*v;
  }
  return Array.from({length:N+1},(_,j)=>Array.from({length:N+1},(_,i)=>sample(i,j)));
}
function normal([a,b,c]){
  const [x,y,z]=b.map((v,i)=>v-a[i]), [u,v,w]=c.map((v,i)=>v-a[i]);
  const n=[y*w-z*v,z*u-x*w,x*v-y*u], len=Math.hypot(...n);
  return n.map(t=>t/len);
}
function render(){
  $('save').disabled=true;
  ctx.clearRect(0,0,900,630);
  $('relief').textContent='';
  if(!grid)return;
  if(!$('width').checkValidity()){$('status').textContent='Choose a whole width from 40 to 200 mm.';return}
  const width=+$('width').value, span=+$('area').value;
  const low=Math.min(...grid.map(row=>Math.min(...row))), high=Math.max(...grid.map(row=>Math.max(...row)));
  const slope=(high-low)/span;
  const factor=$('factor').value==='auto'
    ? (slope>0 ? Math.min(12,Math.max(1,.12/slope)) : 1)
    : parseFloat($('factor').value);
  const scale=width*factor/span, relief=(high-low)*scale, height=3+relief;
  $('relief').textContent=relief.toFixed(2)+' mm relief above base · '+factor.toFixed(2)+'× vertical scale';
  if(relief<2) $('relief').textContent+=' · Very flat. Try a smaller area or more exaggeration.';
  const top=grid.map((row,j)=>row.map((h,i)=>[i*width/N,j*width/N,3+(h-low)*scale]));
  faces=[];
  const zoom=Math.min(410/width,560/(width*.76+height));
  function triangle(a,b,c,wall=false){
    const tri=[a,b,c];
    faces.push(tri);
    const [nx,ny,nz]=normal(tri);
    const light=Math.round(42+30*(-nx*.6+ny*.3+nz*.65));
    ctx.fillStyle=ctx.strokeStyle=wall?'#36574d':'hsl(157 26% '+light+'%)';
    ctx.beginPath();
    for(const [x,y,z] of tri)ctx.lineTo(450+(x+y-width)*zoom,315+((x-y)*.38-z+height/2)*zoom);
    ctx.closePath();ctx.fill();ctx.stroke();
  }
  // Draw from the far corner toward the viewer.
  for(let j=N-1;j>=0;j--)for(let i=0;i<N;i++){
    const a=top[j][i],b=top[j][i+1],c=top[j+1][i+1],d=top[j+1][i];
    triangle(a,c,d);triangle(a,b,c);
  }
  const middle=[width/2,width/2,0];
  function edge(a,b,visible){
    const p=[a[0],a[1],0],q=[b[0],b[1],0];
    faces.push([middle,q,p]);
    if(visible){triangle(p,q,b,true);triangle(p,b,a,true)}
    else faces.push([p,q,b],[p,b,a]);
  }
  for(let i=0;i<N;i++){
    edge(top[0][i],top[0][i+1],true);
    edge(top[i][N],top[i+1][N],true);
    edge(top[N][i+1],top[N][i],false);
    edge(top[i+1][0],top[i][0],false);
  }
  $('status').textContent=modelSource+' · '+center.map(v=>v.toFixed(6)).join(', ')+' · '+(span/N).toFixed(2)+' m/sample · '+Math.round(low)+' to '+Math.round(high)+' m · '+width+' × '+width+' × '+height.toFixed(1)+' mm. North ↗';
  $('save').disabled=false;
}
$('save').onclick=()=>{
  const view=new DataView(new ArrayBuffer(84+faces.length*50));
  view.setUint32(80,faces.length,true);
  let offset=84;
  for(const tri of faces){
    for(const vector of [normal(tri),...tri])for(const v of vector){
      view.setFloat32(offset,v,true);offset+=4;
    }
    offset+=2;
  }
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([view],{type:'model/stl'}));
  a.download='terrain-'+center.map(v=>v.toFixed(6)).join('_')+'-'+$('area').value+'m-'+N+'.stl';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};

const earth=40075016.69;
const project=([lat,lon])=>[lon*earth/360,Math.asinh(Math.tan(lat*Math.PI/180))*earth/(2*Math.PI)];
const unproject=([x,y])=>[Math.atan(Math.sinh(y*2*Math.PI/earth))*180/Math.PI,((x*360/earth+540)%360)-180];
const projectedSpan=(point,span)=>span/Math.cos(point[0]*Math.PI/180);

// Read only the uncompressed, tiled, single-band Float32 TIFF returned by 3DEP.
function decodeDEM(buffer,size){
  const d=new DataView(buffer);
  const u16=i=>d.getUint16(i,true), u32=i=>d.getUint32(i,true);
  if(u16(0)!==0x4949||u16(2)!==42)throw Error('Invalid elevation response');
  const tags={}, start=u32(4);
  for(let i=0;i<u16(start);i++){
    const pos=start+2+12*i;
    const bytes=u16(pos+2)===3?2:4;
    const count=u32(pos+4), offset=count*bytes>4?u32(pos+8):pos+8;
    tags[u16(pos)]=(index=0)=>(bytes===2?u16:u32)(offset+index*bytes);
  }
  if(tags[256]()!==size||tags[257]()!==size||tags[258]()!==32||
     tags[259]()!==1||tags[339]()!==3||tags[277]()!==1)throw Error('Unexpected elevation format');
  const w=tags[322](),h=tags[323]();
  return Array.from({length:size},(_,j)=>Array.from({length:size},(_,x)=>{
    const y=size-1-j;
    const tile=Math.floor(y/h)*Math.ceil(size/w)+Math.floor(x/w);
    const v=d.getFloat32(tags[324](tile)+4*((y%h)*w+x%w),true);
    if(!(v>=-12000&&v<=9000))throw Error('Incomplete elevations');
    return v;
  }));
}
async function elevation(point,span,n,source){
  const [lat,lon]=point;
  const domestic=(lat>=24&&lat<=50&&lon>=-125&&lon<=-66)||
    (lat>=51&&lat<=72&&(lon<=-129||lon>=172))||
    (lat>=18&&lat<=23&&lon>=-161&&lon<=-154)||
    (lat>=17&&lat<=19&&lon>=-68&&lon<=-64);
  if(source==='usgs'||(source==='auto'&&domestic)){
    try{
      const [x,y]=project(point);
      // Export pixel centers coincide with the mesh vertices, including both ends.
      const r=projectedSpan(point,span)*(n+1)/(2*n);
      const params=new URLSearchParams({bbox:[x-r,y-r,x+r,y+r].join(','),bboxSR:3857,imageSR:3857,
        size:[n+1,n+1].join(','),format:'tiff',pixelType:'F32',compression:'NONE',
        renderingRule:JSON.stringify({rasterFunction:'None'}),interpolation:'RSP_BilinearInterpolation',f:'image'});
      const res=await fetch('https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?'+params,
        {signal:AbortSignal.timeout(source==='usgs'?45000:18000)});
      if(!res.ok)throw Error('Service unavailable');
      return {data:decodeDEM(await res.arrayBuffer(),n+1),name:'USGS 3DEP'};
    }catch(error){
      console.warn('USGS elevation request failed',error);
      if(source==='usgs')throw Error('USGS data unavailable or incomplete here. Try Auto or Mapzen.');
    }
  }
  return {data:await heights(point,span,n),name:domestic&&source==='auto'?'Mapzen (USGS unavailable)':'Mapzen'};
}

const map=$('map'), brush=map.getContext('2d');
let modelSource, original, backdrop, move, mapVersion=0, modelVersion=0, timer;
function clearModel(){
  modelVersion++;
  grid=faces=null;
  render();
  $('load').disabled=false;
  $('status').textContent='Load terrain to preview this selection.';
}
function paint(dx=0,dy=0){
  brush.clearRect(0,0,512,512);
  if(backdrop)brush.drawImage(backdrop,dx,dy,512,512);
  brush.fillStyle='rgba(8,35,34,.39)';
  brush.beginPath();brush.rect(0,0,512,512);brush.rect(128,128,256,256);brush.fill('evenodd');
  brush.strokeStyle='white';brush.lineWidth=3;brush.strokeRect(128,128,256,256);
  brush.fillStyle='white';brush.font='bold 20px system-ui';
  brush.fillText('N ↑',22,36);
  brush.fillText($('area').selectedOptions[0].text,128,116);
}
function shade(data){
  const tile=document.createElement('canvas');
  tile.width=tile.height=256;
  const c=tile.getContext('2d'), pixels=c.createImageData(256,256);
  const lo=Math.min(...data.map(r=>Math.min(...r)));
  const range=Math.max(1,Math.max(...data.map(r=>Math.max(...r)))-lo);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const row=data[255-y],next=data[256-y];
    const h=(row[x]-lo)/range;
    const dx=(row[x+1]-row[x])*48/range,dy=(next[x]-row[x])*48/range;
    const light=(dx-dy+1)/Math.hypot(dx,dy,1);
    pixels.data.set([61+119*h+45*light,105+80*h+45*light,95+55*h+36*light,255],4*(256*y+x));
  }
  c.putImageData(pixels,0,0);
  return tile;
}
function invalidateMap(){
  clearTimeout(timer);mapVersion++;move=null;backdrop=null;paint();
  $('info').textContent='Choose Show map to frame this location.';
}
function showMap(delay=0){
  invalidateMap();
  const version=mapVersion;
  let point;
  try{point=coordinates($('place').value)}catch(e){$('info').textContent=e.message;return}
  original??=$('place').value;
  $('info').textContent='Loading shaded terrain…';
  timer=setTimeout(async()=>{
    try{
      const result=await elevation(point,2*+$('area').value,256,$('source').value);
      if(version!==mapVersion)return;
      backdrop=shade(result.data);paint();
      $('info').textContent=result.name+' · '+point.map(v=>v.toFixed(6)).join(', ');
    }catch(e){if(version===mapVersion)$('info').textContent=e.message}
  },delay);
}
function pan(dx,dy){
  const point=coordinates($('place').value), [x,y]=project(point);
  const scale=projectedSpan(point,+$('area').value)/256;
  const next=unproject([x-dx*scale,y+dy*scale]);
  next[0]=Math.max(-84,Math.min(84,next[0]));
  $('place').value=next.map(v=>v.toFixed(8)).join(', ');
  clearModel();showMap(180);
}
map.onpointerdown=e=>{
  if(!backdrop||move||e.button!==0)return;
  map.setPointerCapture(e.pointerId);
  move={id:e.pointerId,x:e.clientX,y:e.clientY};
};
function delta(e){
  const k=512/map.getBoundingClientRect().width;
  return [(e.clientX-move.x)*k,(e.clientY-move.y)*k];
}
map.onpointermove=e=>{if(move?.id===e.pointerId)paint(...delta(e))};
map.onpointerup=e=>{
  if(move?.id!==e.pointerId)return;
  const [x,y]=delta(e);move=null;
  if(Math.hypot(x,y)>2)pan(x,y);else paint();
};
map.onlostpointercapture=e=>{if(move?.id===e.pointerId){move=null;paint()}};
function zoom(step){
  const i=$('area').selectedIndex+step;
  if(i<0||i>=$('area').length)return;
  $('area').selectedIndex=i;clearModel();showMap(200);
}
$('out').onclick=()=>zoom(1);
$('in').onclick=()=>zoom(-1);
map.onkeydown=e=>{
  const direction={ArrowUp:[0,48],ArrowDown:[0,-48],ArrowLeft:[48,0],ArrowRight:[-48,0]}[e.key];
  if(direction&&backdrop){e.preventDefault();pan(...direction)}
  if(e.key==='+'||e.key==='=')zoom(-1);
  if(e.key==='-')zoom(1);
};
$('frame').onclick=()=>showMap();
$('reset').onclick=()=>{if(original)$('place').value=original;clearModel();showMap()};
$('place').oninput=()=>{original=null;clearModel();invalidateMap()};
for(const id of ['area','source'])$(id).oninput=()=>{
  clearModel();if(original)showMap(200);else invalidateMap();
};
$('mesh').oninput=clearModel;
for(const id of ['width','factor'])$(id).oninput=render;
$('settings').onsubmit=async event=>{
  event.preventDefault();clearModel();
  const version=modelVersion;
  $('load').disabled=true;
  $('status').textContent='Loading elevations…';
  try{
    const point=coordinates($('place').value);
    const n=+$('mesh').value;
    const result=await elevation(point,+$('area').value,n,$('source').value);
    if(version!==modelVersion)return;
    N=n;center=point;grid=result.data;modelSource=result.name;
    render();
  }catch(e){if(version===modelVersion)$('status').textContent=e.message}
  finally{if(version===modelVersion)$('load').disabled=false}
};
paint();
