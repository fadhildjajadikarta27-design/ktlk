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
// Anime-inspired, longer-limbed adult proportions. A fixed foot origin keeps collisions unchanged.
export function paintCharacter(c:Canvas,p:CharacterPalette,direction:number,frame:number,longHair:boolean,job?:WorkPose){
  const rear=direction>=2,mirror=direction===1||direction===2;
  const walking=frame>=1&&frame<=8,phase=walking?(frame-1)*Math.PI/4:0;
  const stride=walking?Math.sin(phase)*8:0;
  const swing=job?Math.sin(frame*Math.PI/2)*3:stride*.75;
  const bounce=walking?Math.abs(Math.sin(phase))*1.7:frame===10?.8:0;
  const ink='#4e4139',skinShadow='#a86d52';
  if(mirror)c.scale(-1,1);
  const shadow=c.createRadialGradient(3,1,1,3,1,19);
  shadow.addColorStop(0,'#34453970');shadow.addColorStop(1,'#34453900');
  ellipse(c,3,1,19,6,shadow);
  c.translate(0,-bounce);
  const limb=(points:number[][],width:number,color:string)=>{stroke(c,ink,width+1.5,points);stroke(c,color,width,points);};
  const leg=(x:number,s:number,far:boolean)=>{
    const lift=walking?Math.max(0,far?Math.cos(phase):-Math.cos(phase))*4:0;
    const knee=x+s*.45,foot=x+s;
    limb([[x,-39],[knee,-21-lift*.4],[foot,-5-lift+bounce]],8,far?'#485b60':p.trousers);
    stroke(c,'#c5c1a64a',1.2,[[x-2,-36],[knee-2,-22],[foot-2,-8-lift+bounce]]);
    shape(c,ink,()=>{c.moveTo(foot-4,-6-lift+bounce);c.quadraticCurveTo(foot+3,-8-lift+bounce,foot+5,-4-lift+bounce);c.quadraticCurveTo(foot+10,-2-lift+bounce,foot+8,0-lift+bounce);c.lineTo(foot-4,0-lift+bounce);});
    stroke(c,'#dfd2b9',1.2,[[foot-3,-1-lift+bounce],[foot+7,-1-lift+bounce]]);
  };
  leg(-5,-stride,true);leg(5,stride,false);
  if(longHair){shape(c,p.hair,()=>{c.moveTo(-10,-82);c.quadraticCurveTo(-15,-73,-12,-58);c.quadraticCurveTo(-3,-53,11,-59);c.quadraticCurveTo(13,-74,8,-83);});}
  // Rear arm is drawn behind the torso.
  limb([[-10,-62],[-14,-49],[-12-swing,-39]],5.7,skinShadow);
  const cloth=shade(c,-12,-72,14,-37,p.shirt,p.shade);
  shape(c,ink,()=>{c.moveTo(-5,-73);c.quadraticCurveTo(-15,-71,-17,-61);c.lineTo(-11,-55);c.lineTo(-10,-40);c.quadraticCurveTo(0,-36,11,-39);c.lineTo(13,-55);c.lineTo(18,-61);c.quadraticCurveTo(15,-70,6,-73);});
  shape(c,cloth,()=>{c.moveTo(-4,-72);c.quadraticCurveTo(-14,-69,-15.5,-62);c.lineTo(-10,-56);c.lineTo(-8.5,-41);c.quadraticCurveTo(0,-38,9.5,-40);c.lineTo(11.5,-56);c.lineTo(16.4,-62);c.quadraticCurveTo(13,-69,5,-72);});
  stroke(c,'#f8e8ce70',1.2,[[-10,-66],[-8,-57],[-7,-47]]);
  stroke(c,p.shade,1.1,[[5,-55],[8,-49],[6,-42]]);
  if(!rear){stroke(c,ink,1.3,[[-5,-72],[0,-67],[5,-72]]);stroke(c,'#e5d2b288',1.0,[[-4,-71],[0,-67.7],[4,-71]]);}
  else{shape(c,'#927f64',()=>{c.moveTo(-6,-68);c.quadraticCurveTo(1,-71,7,-66);c.lineTo(7,-49);c.quadraticCurveTo(0,-45,-6,-49);});stroke(c,'#d3b994',1.2,[[-4,-57],[5,-57]]);}
  const handX=12+swing,handY=-39-(job?4:Math.abs(swing)*.25);
  limb([[13,-58],[16,-49],[handX,handY]],5.8,p.skin);
  ellipse(c,handX,handY+1,3.3,3.6,p.skin);
  stroke(c,skinShadow,.75,[[handX+1,handY],[handX+1,handY+2]]);
  limb([[0,-72],[0,-76]],6,p.skin);
  const hair=shade(c,-9,-94,11,-72,'#655044',p.hair);
  shape(c,ink,()=>{c.moveTo(-10,-86);c.quadraticCurveTo(-10,-95,0,-96);c.quadraticCurveTo(11,-95,12,-86);c.quadraticCurveTo(12,-76,4,-73);c.quadraticCurveTo(-7,-73,-10,-86);});
  ellipse(c,.4,-85.5,10.5,10.2,hair);
  if(!rear){
    const face=c.createRadialGradient(-2,-88,1,4,-81,12);
    face.addColorStop(0,'#f0c7a3');face.addColorStop(1,p.skin);
    shape(c,face,()=>{c.moveTo(-7,-87);c.quadraticCurveTo(-5,-92,5,-90);c.quadraticCurveTo(11,-86,10,-81);c.lineTo(12,-79);c.lineTo(9,-78);c.quadraticCurveTo(7,-74,2,-74);c.quadraticCurveTo(-5,-75,-7,-82);});
    ellipse(c,-7,-82,2.5,3.1,p.skin);
    shape(c,hair,()=>{c.moveTo(-10,-84);c.quadraticCurveTo(-12,-94,0,-96);c.quadraticCurveTo(12,-96,12,-86);c.quadraticCurveTo(8,-89,5,-90);c.quadraticCurveTo(1,-85,-4,-85);c.lineTo(-3,-89);c.quadraticCurveTo(-7,-86,-8,-80);});
    stroke(c,'#b98f694f',1.25,[[-7,-91],[-2,-94],[3,-94]]);
    const blink=frame===10&&!job;
    stroke(c,'#4d3b34',1.15,[[2,-85],[5,-85.5]]);
    if(blink)stroke(c,'#4d3b34',.9,[[3,-82],[5.8,-82]]);else ellipse(c,4.2,-82,1.05,1.5,'#4d3b34');
    ellipse(c,5.8,-79.5,2.1,.9,'#c9827050');
    stroke(c,'#985d4c',.8,[[6.3,-77],[8,-77.2]]);
  }else{stroke(c,'#b68a6455',1.15,[[-7,-91],[-2,-94],[5,-93],[9,-89]]);ellipse(c,9,-82,2.1,2.9,p.skin);}
  if(job){c.save();c.translate(0,-14);tool(c,job,swing);c.restore();}
}
