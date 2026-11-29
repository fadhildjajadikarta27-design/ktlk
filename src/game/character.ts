import type { CareerId } from '../../supabase/functions/_shared/careers';
type Canvas = CanvasRenderingContext2D;
export type WorkPose = CareerId;
export type CharacterPalette = {shirt:string;shade:string;hair:string;skin:string;trousers:string};
function ellipse(c:Canvas,x:number,y:number,rx:number,ry:number,fill:string|CanvasGradient){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=fill;c.fill();}
function stroke(c:Canvas,color:string,width:number,points:number[][]){c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();}
function shape(c:Canvas,fill:string|CanvasGradient,draw:()=>void){c.beginPath();draw();c.closePath();c.fillStyle=fill;c.fill();}
function shade(c:Canvas,x0:number,y0:number,x1:number,y1:number,a:string,b:string){const g=c.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,a);g.addColorStop(1,b);return g;}
function tool(c:Canvas,job:WorkPose,phase:number){
  c.save();c.translate(10,-26);c.rotate(phase*.14);
  const handle='#805d45', cream='#f0d9ac', green='#698575';
  switch(job){
    case 'cleaning':stroke(c,handle,2.5,[[0,-6],[12,18]]);shape(c,'#bd9a59',()=>{c.moveTo(9,13);c.lineTo(17,13);c.lineTo(23,23);c.lineTo(13,26);});for(let i=0;i<4;i++)stroke(c,'#8d7449',.8,[[12+i*1.5,15],[14+i*2,23]]);break;
    case 'farming':shape(c,green,()=>{c.moveTo(-1,-5);c.quadraticCurveTo(12,-9,13,1);c.lineTo(10,9);c.lineTo(-1,8);});stroke(c,green,3,[[10,0],[18,-5],[21,-9]]);c.strokeStyle=handle;c.lineWidth=1.8;c.beginPath();c.arc(1,-3,5,Math.PI,Math.PI*2);c.stroke();break;
    case 'fishing':stroke(c,handle,2,[[0,1],[14,-16],[25,-24]]);stroke(c,'#f1e7cc',.75,[[25,-24],[25,13]]);ellipse(c,25,13,2,2.6,'#c17c60');break;
    case 'courier':shape(c,'#b99062',()=>{c.moveTo(-6,-7);c.lineTo(6,-11);c.lineTo(18,-4);c.lineTo(18,8);c.lineTo(6,13);c.lineTo(-6,6);});shape(c,cream,()=>{c.moveTo(-6,-7);c.lineTo(6,-11);c.lineTo(18,-4);c.lineTo(6,1);});stroke(c,'#8c6848',1,[[6,1],[6,13]]);stroke(c,'#e9d7aa',2,[[0,-9],[12,-2],[12,8]]);break;
    case 'barista':case 'shopkeeper':ellipse(c,6,7,12,3.5,'#ab9877');shape(c,cream,()=>{c.moveTo(0,-6);c.lineTo(12,-6);c.quadraticCurveTo(12,7,6,7);c.quadraticCurveTo(0,7,0,-6);});ellipse(c,6,-6,6,2.7,'#876044');c.strokeStyle=cream;c.lineWidth=2;c.beginPath();c.arc(12,0,4,-1.5,1.5);c.stroke();break;
    case 'chef':ellipse(c,7,4,11,4.5,'#536562');ellipse(c,7,3,8,2.9,'#c39b67');stroke(c,handle,3,[[14,4],[23,0]]);stroke(c,'#d1c3a4',2,[[0,-8],[5,2]]);break;
    case 'driver':shape(c,'#62877a',()=>{c.moveTo(-3,3);c.quadraticCurveTo(-4,-13,10,-12);c.quadraticCurveTo(22,-11,20,4);c.lineTo(13,8);c.lineTo(-3,8);});shape(c,'#b9d2ca',()=>{c.moveTo(8,-9);c.quadraticCurveTo(20,-9,20,1);c.lineTo(8,1);});break;
    case 'security':case 'cashier':shape(c,job==='security'?'#536d61':'#bc9163',()=>{c.moveTo(-2,-8);c.lineTo(12,-11);c.lineTo(17,6);c.lineTo(2,10);});shape(c,cream,()=>{c.moveTo(0,-6);c.lineTo(11,-8);c.lineTo(14,4);c.lineTo(3,7);});for(let i=0;i<3;i++)stroke(c,'#a28e6b',.8,[[3,i*3-3],[11,i*3-5]]);break;
  }
  c.restore();
}
// Four directional views with a stable foot anchor; all motion is cosmetic.
export function paintCharacter(c:Canvas,p:CharacterPalette,direction:number,frame:number,longHair:boolean,job?:WorkPose){
  const rear=direction>=2, mirror=direction===1||direction===2;
  const walk=frame>=1&&frame<=8, angle=walk?(frame-1)*Math.PI/4:0;
  const stride=walk?Math.sin(angle)*5.2:0, swing=job?Math.sin(frame*Math.PI/2)*2.5:stride;
  const bounce=walk?Math.abs(Math.sin(angle))*1.6:frame===10?1:0;
  if(mirror)c.scale(-1,1);
  const shadow=c.createRadialGradient(0,1,0,0,1,18);shadow.addColorStop(0,'#30483970');shadow.addColorStop(1,'#30483900');ellipse(c,0,1,18,7,shadow);
  c.translate(0,-bounce);
  if(longHair){shape(c,p.hair,()=>{c.moveTo(-10,-55);c.quadraticCurveTo(-16,-42,-12,-29);c.quadraticCurveTo(1,-24,11,-31);c.quadraticCurveTo(15,-45,8,-54);});}
  for(const [x,s] of [[-4,-stride],[5,stride]]){
    stroke(c,'#3c534e',7.2,[[x,-22],[x+s*.55,-12],[x+s,-3+bounce]]);
    stroke(c,p.trousers,5.2,[[x-1,-21],[x+s*.55-1,-13],[x+s-1,-5+bounce]]);
    ellipse(c,x+s+1,-2+bounce,5.8,3.4,'#564942');stroke(c,'#ac9273',.7,[[x+s-2,-1+bounce],[x+s+4,-1+bounce]]);
  }
  const shirt=shade(c,-12,-39,12,-20,p.shirt,p.shade);
  shape(c,shirt,()=>{c.moveTo(-5,-43);c.quadraticCurveTo(-12,-42,-14,-33);c.lineTo(-10,-26);c.lineTo(-8,-19);c.quadraticCurveTo(0,-17,9,-20);c.lineTo(10,-28);c.lineTo(14,-33);c.quadraticCurveTo(10,-41,5,-42);});
  stroke(c,'#fff0cb66',1.1,[[-9,-35],[-8,-28],[-6,-24]]);
  stroke(c,p.shade,1.25,[[2,-29],[5,-26],[5,-21]]);
  if(!rear){shape(c,'#ebd8b5',()=>{c.moveTo(-5,-42);c.lineTo(0,-38);c.lineTo(5,-42);c.lineTo(3,-35);c.lineTo(-3,-35);});stroke(c,p.shade,.8,[[0,-35],[1,-22]]);ellipse(c,6,-32,2.5,1.4,'#e5ca8d');}
  else {shape(c,'#7d8061',()=>{c.moveTo(-6,-37);c.quadraticCurveTo(1,-39,7,-34);c.lineTo(7,-23);c.quadraticCurveTo(0,-20,-6,-23);});stroke(c,'#c8b88b',1.2,[[-4,-30],[5,-30]]);}
  stroke(c,p.shade,5.6,[[-11,-35],[-14,-28],[-11-swing*.65,-23]]);
  ellipse(c,-11-swing*.65,-22,2.9,3.2,p.skin);
  stroke(c,p.shirt,5.8,[[11,-35],[14,-29],[11+swing*.65,-24]]);
  ellipse(c,11+swing*.65,-23,2.9,3.3,p.skin);
  ellipse(c,0,-42,4.5,5.5,p.skin);
  const hair=shade(c,-10,-62,12,-44,'#715342',p.hair);
  ellipse(c,0,-51,12.5,12.5,hair);
  if(!rear){
    const face=c.createRadialGradient(-2,-53,1,4,-47,15);face.addColorStop(0,'#f1c7a3');face.addColorStop(1,p.skin);
    ellipse(c,2,-48.5,10.6,11.1,face);ellipse(c,-8,-48,2.7,3.4,p.skin);
    shape(c,hair,()=>{c.moveTo(-12,-50);c.quadraticCurveTo(-13,-64,0,-65);c.quadraticCurveTo(12,-64,13,-52);c.quadraticCurveTo(7,-56,5,-57);c.quadraticCurveTo(2,-51,-4,-50);c.lineTo(-4,-55);c.quadraticCurveTo(-8,-52,-9,-44);});
    stroke(c,'#ad826750',1.25,[[-8,-59],[-3,-62],[2,-62]]);
    const blink=frame===10&&!job;
    for(const x of [0,7.8]){if(blink)stroke(c,'#514238',1,[[x-1,-47],[x+1,-47]]);else ellipse(c,x,-47,1.25,1.65,'#514238');}
    ellipse(c,-2,-43.5,2.4,1.25,'#c9827066');ellipse(c,10,-44,1.6,1,'#c9827060');stroke(c,'#985d4c',.95,[[4,-42],[6,-41.7],[7,-42]]);
  }else{stroke(c,'#b58a6460',1.4,[[-8,-55],[-4,-61],[3,-62],[8,-59]]);ellipse(c,10,-47,2.5,3,p.skin);}
  if(job)tool(c,job,swing);
}
