import type Phaser from 'phaser';
import { project, type WorldObject } from '../../supabase/functions/_shared/world';
import type { CareerId } from '../../supabase/functions/_shared/careers';

type Canvas=CanvasRenderingContext2D;
type P=[number,number];
function shape(c:Canvas,pts:P[],fill:string,stroke?:string){c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1.2;c.stroke();}}
function line(c:Canvas,pts:P[],color:string,w=1){c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.lineCap='round';c.lineJoin='round';c.lineWidth=w;c.strokeStyle=color;c.stroke();}
function oval(c:Canvas,x:number,y:number,rx:number,ry:number,color:string|CanvasGradient){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();}
function crate(c:Canvas,x:number,y:number,color='#bb9869'){shape(c,[[x-13,y-7],[x,y-14],[x+13,y-7],[x,y]],color,'#8f775b');shape(c,[[x-13,y-7],[x,y],[x,y+12],[x-13,y+5]],'#a9845c');shape(c,[[x,y],[x+13,y-7],[x+13,y+5],[x,y+12]],'#927251');line(c,[[x-7,y-10],[x+6,y-3],[x+6,y+9]],'#ebd4aa',2);}
function counter(c:Canvas){shape(c,[[-29,-15],[3,-31],[31,-17],[-1,0]],'#e2c298','#8e7359');shape(c,[[-29,-15],[-1,0],[-1,20],[-29,5]],'#b39069');shape(c,[[-1,0],[31,-17],[31,3],[-1,20]],'#947858');line(c,[[-27,-9],[-2,4]],'#e7caa0',1.6);}
function garden(c:Canvas){for(let r=0;r<3;r++)for(let j=0;j<3;j++){const x=(j-r)*12,y=(j+r)*6-9;oval(c,x,y+3,9,4,'#8d7154');line(c,[[x,y+2],[x,y-9]],'#557a4f',1.5);oval(c,x-4,y-5,5,2.8,'#8daa70');oval(c,x+4,y-9,5,3,'#a5b97f');if((r+j)%3===1)oval(c,x+2,y-3,2,2.4,'#b96d50');}}
function render(c:Canvas,id:CareerId){const s=c.createRadialGradient(5,8,2,5,8,38);s.addColorStop(0,'#3d55433f');s.addColorStop(1,'#3d554300');oval(c,5,8,39,18,s);
 switch(id){
 case 'farming':garden(c);break;
 case 'fishing':oval(c,0,0,33,16,'#b1b89b');oval(c,0,-1,28,13,'#709e9d');oval(c,-5,-3,20,9,'#8db7ae');line(c,[[-20,0],[-12,-2],[-2,0],[8,-2]],'#d4dfc7',1.5);crate(c,23,10);break;
 case 'cleaning':crate(c,-10,-3,'#8ea487');shape(c,[[7,-9],[24,-15],[24,8],[7,15]],'#839779');line(c,[[17,-16],[29,-38]],'#a5845c',3);shape(c,[[23,-39],[29,-42],[35,-36],[28,-34]],'#d1b77d');break;
 case 'security':counter(c);shape(c,[[-17,-36],[15,-52],[33,-42],[0,-25]],'#789382');line(c,[[-17,-36],[-17,-15],[0,0],[0,-25]],'#7c705c',3);line(c,[[30,-41],[30,-18]],'#7c705c',3);break;
 case 'courier':crate(c,-10,-5);crate(c,13,3);crate(c,4,-19);break;
 case 'driver':oval(c,-19,2,10,9,'#4c5149');oval(c,19,-8,10,9,'#4c5149');oval(c,-19,2,5,5,'#a2a899');oval(c,19,-8,5,5,'#a2a899');shape(c,[[-22,-6],[-7,-19],[9,-20],[21,-9],[5,0],[-9,4]],'#789989','#526f65');line(c,[[12,-12],[18,-29],[11,-32],[23,-34]],'#716c60',3);line(c,[[-11,-21],[5,-22]],'#4d5046',5);break;
 case 'barista':case 'chef':case 'cashier':case 'shopkeeper':counter(c);if(id==='chef'){oval(c,1,-15,11,5,'#485a52');oval(c,1,-16,7,3,'#a88255');line(c,[[10,-15],[21,-20]],'#615647',3);}else if(id==='barista'){crate(c,-5,-21,'#9cafa2');oval(c,14,-12,6,3,'#f3dfba');oval(c,14,-15,4,3,'#f3dfba');oval(c,14,-17,3,1.5,'#805e44');}else{crate(c,0,-22,'#9aada0');shape(c,[[-7,-36],[9,-44],[16,-40],[0,-32]],'#536f63');}break;
 }
}
export function careerDressing(scene:Phaser.Scene,object:WorldObject){const job=object.key.slice(5) as CareerId,key='work-dressing-'+job;if(!scene.textures.exists(key)){const tex=scene.textures.createCanvas(key,96,100)!;tex.context.translate(48,72);render(tex.context,job);tex.refresh();}const p=project(object.x,object.y);return scene.add.image(p.x+22,p.y-16,key).setOrigin(.5,.72).setDepth(p.y*10-3).setAlpha(.95);}

export type Sway={sprite:Phaser.GameObjects.Image;phase:number};
export function ambientSway(t:number,phase:number){return Math.sin(t*.0009+phase)*.6+Math.sin(t*.0017+phase)*.25;}
