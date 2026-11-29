import type Phaser from 'phaser';
import { project, walkable, canStep, type MapData, type Point } from '../../supabase/functions/_shared/world';
import { personTexture } from './art';

type Resident={sprite:Phaser.GameObjects.Image;name:string;route:Point[];phase:number;pace:number};
const anchors:Point[]=[{x:20,y:24},{x:23,y:19},{x:26,y:23},{x:23,y:30},{x:20,y:30},{x:27,y:24},{x:23,y:35},{x:17,y:23},{x:30,y:23},{x:23,y:15},{x:23,y:40},{x:34,y:23}];
// Ambient citizens are decorative, not players, and never change saved state or pathfinding.
export function makeResidents(scene:Phaser.Scene,map:MapData):Resident[]{
  if(map.id!=='district')return [];
  const result:Resident[]=[];
  for(const [i,anchor] of anchors.entries()){
    const candidates:Point[]=[];
    for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
      const q={x:anchor.x+dx,y:anchor.y+dy};
      if(walkable(map,q)&&[3,4].includes(map.ground[q.y*map.width+q.x])&&!map.actions.some(a=>a.x===q.x&&a.y===q.y))candidates.push(q);
    }
    candidates.sort((a,b)=>Math.abs(a.x-anchor.x)+Math.abs(a.y-anchor.y)-Math.abs(b.x-anchor.x)-Math.abs(b.y-anchor.y));
    const start=candidates[0];if(!start)continue;
    const route=[start];let prev=start;
    for(let j=0;j<5;j++){
      const next=candidates.find(q=>canStep(map,prev,q)&&!route.some(p=>p.x===q.x&&p.y===q.y));
      if(!next)break;route.push(next);prev=next;
    }
    if(route.length>1)route.push(...route.slice(1,-1).reverse());
    const name='resident-'+(1+i%4),p=project(start.x,start.y);
    const sprite=scene.add.image(p.x,p.y,personTexture(scene,name)).setOrigin(.5,102/116).setScale(.47).setDepth(p.y*10+1);
    result.push({sprite,name,route,phase:i*.67,pace:850+i%4*160});
  }
  return result;
}
export function animateResidents(residents:Resident[],time:number,center:Point,viewWidth:number,viewHeight:number,reduced:boolean){
  for(const r of residents){
    const n=r.route.length;
    const progress=reduced?0:time/r.pace+r.phase;
    const index=Math.floor(progress)%n,frac=progress-Math.floor(progress);
    const a=r.route[index],b=r.route[(index+1)%n],dx=b.x-a.x,dy=b.y-a.y;
    const pos=project(a.x+dx*frac,a.y+dy*frac);
    const visible=Math.abs(pos.x-center.x)<viewWidth*.65+110&&Math.abs(pos.y-center.y)<viewHeight*.65+130;
    r.sprite.setVisible(visible);if(!visible)continue;
    const direction=dx+dy>=0?(dx-dy>=0?0:1):(dx-dy>=0?2:3);
    const frame=reduced||n===1?0:1+Math.floor(time/105)%8;
    r.sprite.setPosition(pos.x,pos.y).setDepth(pos.y*10+1);
    const texture=personTexture(r.sprite.scene,r.name,direction,frame);
    if(r.sprite.texture.key!==texture)r.sprite.setTexture(texture);
  }
}
