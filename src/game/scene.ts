import Phaser from 'phaser';
import { preloadPaintedArt } from './painted';
import type { WorkPose } from './character';
import { ambientSway, careerDressing, type Sway } from './ambience';
import { makeResidents, animateResidents } from './residents';
import type { GameSession } from '../domain/backend';
import { shiftStation } from '../../supabase/functions/_shared/game';
import { groundTexture, objectSprite, personTexture } from './art';
import { sound, unlockAudio } from './audio';
import { approach, canStep, inRange, pathfind, project, recover, samePoint, unproject, type MapData, type Point, type World, type WorldObject } from '../../supabase/functions/_shared/world';

type Hooks = {
  onNear: (object: WorldObject | undefined) => void;
  onAction: (object: WorldObject) => void;
  onMessage: (text: string) => void;
};
type Pin = { object: WorldObject; visual: Phaser.GameObjects.Container; label: Phaser.GameObjects.Text };
type Step = { from: Point; to: Point; elapsed: number; duration: number };
const WALK_MS = 146;

export class Neighborhood extends Phaser.Scene {
  private map!: MapData;
  private player!: Phaser.GameObjects.Image;
  private base!: Phaser.GameObjects.Graphics;
  private route!: Phaser.GameObjects.Graphics;
  private group!: Phaser.GameObjects.Group;
  private pins: Pin[] = [];
  private position: Point = { x: 0, y: 0 };
  private aim: Point = { x: 0, y: 0 };
  private path: Point[] = [];
  private intent?: WorldObject;
  private deferredGuide?: {map: MapData['id']; object: WorldObject};
  private lastFrameAt?: number;
  private selected?: string;
  private autoInteract = false;
  private next?: Step;
  private direction = 0;
  private near?: WorldObject;
  private locked = false;
  private pending: Point[] = [];
  private movementEpoch = 0;
  private animationTime = 0;
  private workPose?: {job: WorkPose; until: number};
  private stopped = false;
  private hasMap = false;
  private terrainChunks = new Map<string, Phaser.GameObjects.Image>();
  private swaying: Sway[] = [];
  private residents: ReturnType<typeof makeResidents> = [];
  private foregroundObjects: Phaser.GameObjects.Image[] = [];
  private streetView = true;
  private ambientAt = 0;
  private chunkSignature = '';
  private readonly chunkSize = 12;
  private unsubscribe?: () => void;

  constructor(private world: World, private session: GameSession, private hooks: Hooks) {
    super('neighborhood');
  }

  preload() { preloadPaintedArt(this); }

  create() {
    this.stopped = false;
    this.group = this.add.group();
    this.loadMap();
    this.unsubscribe = this.session.subscribe(() => {
      const player = this.session.get().location;
      if (player.map !== this.map.id) this.loadMap();
      else if (!this.pending.length && !samePoint(player, this.position)) this.recoverPosition();
      this.updatePins();
    });
    this.input.on('pointerdown', this.pointer, this);
    this.scale.on('resize', this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.stopped = true;
      this.unsubscribe?.();
      this.clearTerrainChunks();
      this.hasMap = false;
      this.input.off('pointerdown', this.pointer, this);
      this.scale.off('resize', this.fit, this);
    });
  }

  private loadMap() {
    const state = this.session.get();
    const entering = this.hasMap;
    this.hasMap = true;
    this.map = this.world[state.location.map];
    this.clearTerrainChunks();
    this.group.clear(true, true);
    this.position = recover(this.map, state.location);
    this.path = [];
    this.workPose = undefined;
    this.autoInteract = false;
    this.intent = undefined;
    this.deferredGuide = undefined;
    this.lastFrameAt = undefined;
    this.next = undefined;
    this.pending = [];
    this.movementEpoch++;
    this.near = undefined;
    this.hooks.onNear(undefined);
    if (this.map.id !== 'district') this.group.add(groundTexture(this, this.map));
    this.swaying = [];
    this.foregroundObjects = [];
    for (const object of [...this.map.decor, ...this.map.foreground, ...this.map.actions.filter(({ art }) => art)]) {
      const sprite = objectSprite(this, object);
      this.group.add(sprite);
      if (this.map.id === 'district' && (/House$/.test(object.kind) || ['tree','palm','pavilion'].includes(object.kind))) this.foregroundObjects.push(sprite);
      if (['tree','palm','plant','planter','flag'].includes(object.kind)) this.swaying.push({sprite,phase:object.x*.17+object.y*.31});
    }
    if (this.map.id === 'district') for (const object of this.map.actions) {
      if (object.kind === 'work' && object.key.startsWith('work-')) this.group.add(careerDressing(this,object));
    }
    this.residents=makeResidents(this,this.map);
    for (const resident of this.residents) this.group.add(resident.sprite);
    this.route = this.add.graphics().setDepth(-.5);
    this.base = this.add.graphics().setDepth(99999);
    this.group.addMultiple([this.route, this.base]);
    const point = project(this.position.x, this.position.y);
    this.player = this.add.image(point.x, point.y, personTexture(this, state.character?.gender === 'female' ? 'player-female' : 'player')).setOrigin(.5, 102 / 116).setScale(.5);
    this.group.add(this.player);
    this.pins = this.map.actions.filter(object => !object.key.startsWith('merchant-plot-')).map((object) => this.addPin(object));
    this.paintPlayer(this.position, false);
    this.fit();
    this.updateTerrainChunks();
    if (entering && !state.preferences.reducedMotion) this.cameras.main.fadeIn(190, 47, 70, 55);
    this.updatePins();
    this.updateNear();
  }

  private clearTerrainChunks() {
    for (const image of this.terrainChunks.values()) {
      const key = image.texture.key;
      this.group.remove(image, true, true);
      this.textures.remove(key);
    }
    this.terrainChunks.clear();
    this.chunkSignature = '';
  }

  private updateTerrainChunks() {
    if (!this.hasMap || this.map.id !== 'district') return;
    const camera = this.cameras.main;
    const halfW = camera.width / (2 * camera.zoom) + 128;
    const halfH = camera.height / (2 * camera.zoom) + 128;
    const corners = [-1, 1].flatMap(dx => [-1, 1].map(dy =>
      unproject(this.aim.x + dx * halfW, this.aim.y + dy * halfH)));
    const size = this.chunkSize;
    const minX = Math.max(0, Math.floor(Math.min(...corners.map(p => p.x)) / size));
    const minY = Math.max(0, Math.floor(Math.min(...corners.map(p => p.y)) / size));
    const maxX = Math.min(Math.ceil(this.map.width / size) - 1, Math.floor(Math.max(...corners.map(p => p.x)) / size));
    const maxY = Math.min(Math.ceil(this.map.height / size) - 1, Math.floor(Math.max(...corners.map(p => p.y)) / size));
    const signature = [minX,minY,maxX,maxY].join(':');
    if (signature === this.chunkSignature) return;
    this.chunkSignature = signature;
    const needed = new Set<string>();
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) needed.add(x + ':' + y);
    for (const [id, image] of this.terrainChunks) {
      if (needed.has(id)) continue;
      const key = image.texture.key;
      this.group.remove(image, true, true);
      this.textures.remove(key);
      this.terrainChunks.delete(id);
    }
    for (const id of needed) {
      if (this.terrainChunks.has(id)) continue;
      const [x,y] = id.split(':').map(Number).map(n => n * size);
      const image = groundTexture(this, this.map, x,y,Math.min(size,this.map.width-x),Math.min(size,this.map.height-y));
      this.group.add(image);
      this.terrainChunks.set(id,image);
    }
  }

  private fit() {
    const camera = this.cameras.main;
    const overview = Math.max(camera.width < 650 ? .62 : .52, Math.min(1.28, camera.width / (this.map.id === 'district' ? 890 : 750), camera.height / 458));
    const zoom = this.map.id === 'district' && this.streetView ? Math.max(overview,Math.min(2.05, camera.width < 650 ? 1.1 : camera.width / 630, camera.height / 355)) : overview;
    camera.setZoom(zoom);
    this.aim = this.cameraTarget(this.player);
    camera.centerOn(this.aim.x, this.aim.y);
  }

  setStreetView(value:boolean) { this.streetView=value; if(this.hasMap){this.fit();this.updateTerrainChunks();this.updatePins();} }

  private cameraTarget(point: Point) {
    const camera = this.cameras.main;
    const portrait = camera.width < 650;
    if (this.map.id === 'district') {
      const edgeX = Math.max(0, (this.map.width - 1) * 32 - camera.width / (2 * camera.zoom));
      const edgeY = camera.height / (2 * camera.zoom);
      return { x: Phaser.Math.Clamp(point.x + (this.streetView ? 0 : portrait ? 0 : 70), -edgeX, edgeX), y: Phaser.Math.Clamp(point.y - (this.streetView ? 39 : portrait ? 32 : 57), edgeY, (this.map.width + this.map.height - 2) * 16 - edgeY) };
    }
    return { x: point.x * (portrait ? .55 : .27) + (portrait ? 0 : 62), y: 99 + (point.y - 176) * .28 };
  }

  private addPin(object: WorldObject): Pin {
    const pos = project(object.x, object.y);
    const offset = object.art ? -102 : object.kind === 'portal' ? -25 : -19;
    const pin = this.add.container(pos.x, pos.y + offset).setDepth(100000 + pos.y);
    const ornament = this.add.graphics();
    ornament.fillStyle(0x243d32, .95).fillCircle(0, 0, object.kind === 'portal' ? 11 : 9);
    ornament.lineStyle(1.3, 0xe8cf94).strokeCircle(0, 0, object.kind === 'portal' ? 11 : 9);
    ornament.fillStyle(0xf1cb74).fillCircle(0, 0, 2.2);
    const label = this.add.text(0, object.art ? -12 : -17, object.label, {
      fontFamily: 'system-ui, sans-serif', fontSize: '11px', fontStyle: 'bold',
      color: '#fff2d8', backgroundColor: '#253d32', padding: { x: 7, y: 4 },
    }).setOrigin(.5, 1);
    pin.add([ornament, label]);
    this.group.add(pin);
    return { object, visual: pin, label };
  }

  private updatePins() {
    const next = this.session.get().shift;
    for (const pin of this.pins) {
      const { key, kind } = pin.object;
      const focus = key === this.selected || key === this.intent?.key || key === this.near?.key;
      const show = kind === 'station' ? !!next && key === shiftStation(next) : kind === 'work' || kind === 'food' ? !next : true;
      pin.visual.setVisible(show);
      const social = kind === 'portal' && this.map.id === 'district' && (!this.streetView || Math.abs(pin.visual.x-this.player.x)<150 && Math.abs(pin.visual.y-this.player.y)<130);
      pin.label.setVisible(focus || social);
      pin.visual.setAlpha(focus || social ? 1 : .76);
    }
  }

  select(key: string | undefined) {
    this.selected = key;
    if (this.hasMap) this.updatePins();
  }

  lock(value: boolean) {
    const changed = this.locked !== value;
    this.locked = value;
    if (!this.hasMap) return;
    if (!value) {
      const deferred = this.deferredGuide;
      this.deferredGuide = undefined;
      if (deferred?.map === this.map.id) this.guide(deferred.object);
      if (changed) this.lastFrameAt = undefined;
      return;
    }
    if (!changed) return;
    this.lastFrameAt = undefined;
    this.cancelRoute();
    if (this.next) {
      this.next = undefined;
      this.paintPlayer(this.position, false);
    }
  }

  private recoverPosition() {
    this.position = recover(this.map, this.session.get().location);
    this.next = undefined;
    this.cancelRoute();
    this.paintPlayer(this.position, false);
    this.updateNear();
  }

  private pointer(pointer: Phaser.Input.Pointer) {
    if (this.locked || document.hidden || pointer.rightButtonDown()) return;
    unlockAudio();
    this.deferredGuide = undefined;
    const camera = this.cameras.main;
    const pos = camera.getWorldPoint(pointer.x, pointer.y);
    const visible = this.pins.filter(({ visual }) => visual.visible);
    let pin = visible.find(({ label }) => label.visible && label.getBounds().contains(pos.x, pos.y));
    if (!pin) {
      let closest = Math.max(18, 22 / camera.zoom);
      for (const candidate of visible) {
        const distance = Math.hypot(candidate.visual.x - pos.x, candidate.visual.y - pos.y);
        if (distance >= closest) continue;
        closest = distance;
        pin = candidate;
      }
    }
    if (pin) {
      const here = !this.next && !this.pending.length && inRange(this.map, this.position, pin.object);
      if (here) this.hooks.onAction(pin.object);
      else { this.guide(pin.object); this.autoInteract = this.intent?.key === pin.object.key; }
      return;
    }
    const tile = unproject(pos.x, pos.y);
    this.intent = undefined;
    this.autoInteract = false;
    this.path = pathfind(this.map, this.next?.to ?? this.position, { x: Math.round(tile.x), y: Math.round(tile.y) }) ?? [];
    this.drawRoute();
  }

  guide(object: WorldObject, defer = false) {
    if (!this.hasMap) return;
    if (object.key.startsWith('merchant-plot-') || !this.map.actions.some(({ key }) => key === object.key)) return;
    if (defer || this.locked || document.hidden) {
      this.deferredGuide = {map: this.map.id, object};
      return;
    }
    this.deferredGuide = undefined;
    const path = approach(this.map, this.next?.to ?? this.position, object);
    if (!path) {
      this.hooks.onMessage('Jalur menuju lokasi ini terhalang.');
      return;
    }
    this.path = path;
    this.autoInteract = false;
    this.intent = object;
    this.drawRoute();
    this.updateNear();
  }

  activate() {
    if (!this.hasMap || this.locked || this.next || this.pending.length || document.hidden) return;
    if (this.near) this.hooks.onAction(this.near);
  }

  private cancelRoute() {
    if (!this.path.length && !this.intent) return;
    this.path = [];
    this.autoInteract = false;
    this.intent = undefined;
    this.drawRoute();
    this.updateNear();
  }

  private drawRoute() {
    this.route.clear();
    for (const [i, point] of this.path.entries()) {
      const pos = project(point.x, point.y);
      if (i === this.path.length - 1) {
        this.route.lineStyle(2, 0xf5d187, .85).strokeEllipse(pos.x, pos.y, 31, 15);
        this.route.fillStyle(0xf5d187, .21).fillEllipse(pos.x, pos.y, 29, 13);
      } else this.route.fillStyle(0xffdf8e, .63).fillEllipse(pos.x, pos.y, 5, 3);
    }
  }

  private updateNear() {
    const relevant = this.session.get().shift;
    const eligible = (object: WorldObject) => {
      if (object.key.startsWith('merchant-plot-')) return false;
      if (object.kind === 'station') return !!relevant && shiftStation(relevant) === object.key;
      if (relevant && (object.kind === 'work' || object.kind === 'food')) return false;
      return true;
    };
    const choices = [this.intent, this.map.actions.find(({ key }) => key === this.selected), ...this.map.actions];
    const confirmed = this.session.get().location;
    const near = choices.find((object): object is WorldObject => !!object && eligible(object) && inRange(this.map, confirmed, object));
    if (near?.key !== this.near?.key) {
      this.near = near;
      this.hooks.onNear(near);
      this.updatePins();
    }
  }

  playWork(job: WorkPose) {
    if (this.hasMap && !this.session.get().preferences.reducedMotion) this.workPose = {job, until: this.time.now + 1000};
  }

  private paintPlayer(point: Point, walking: boolean) {
    const pos = project(point.x, point.y);
    const moving = walking && !this.session.get().preferences.reducedMotion;
    const frame = moving ? 1 + Math.floor(this.animationTime / 64) % 8 : 0;
    this.player.setPosition(pos.x, pos.y).setTexture(personTexture(this, this.session.get().character?.gender === 'female' ? 'player-female' : 'player', this.direction, frame)).setDepth(pos.y * 10 + 5);
    this.base.clear();
    this.base.lineStyle(1.3, 0xffd795, .9).strokeEllipse(pos.x, pos.y + 2, 23, 8);
  }

  update(_time: number, delta: number) {
    if (!this.hasMap || document.hidden) { this.lastFrameAt = undefined; return; }
    const elapsedFrame = this.lastFrameAt === undefined ? delta : Math.max(0,_time-this.lastFrameAt);
    this.lastFrameAt = _time;
    if (_time - this.ambientAt > 100) {
      this.ambientAt = _time;
      const reduced=this.session.get().preferences.reducedMotion;
      const camera=this.cameras.main;
      animateResidents(this.residents,_time,this.aim,camera.width/camera.zoom,camera.height/camera.zoom,reduced);
      if (this.map.id === 'district' && this.streetView) this.updatePins();
      for(const sprite of this.foregroundObjects) {
        if(Math.abs(sprite.x-this.player.x)>340||Math.abs(sprite.y-this.player.y)>360){if(sprite.alpha!==1)sprite.setAlpha(1);continue;}
        const b=sprite.getBounds();
        const covers=sprite.depth>this.player.depth&&b.contains(this.player.x,this.player.y-46);
        sprite.setAlpha(covers?.36:1);
      }
      for(const {sprite,phase} of this.swaying) {
        if(Math.abs(sprite.x-this.aim.x)>camera.width/camera.zoom*.65+150||Math.abs(sprite.y-this.aim.y)>camera.height/camera.zoom*.65+150)continue;
        sprite.setAngle(reduced?0:ambientSway(_time,phase));
      }
    }
    if (this.workPose && (_time >= this.workPose.until || this.next || this.path.length || this.session.get().preferences.reducedMotion)) {
      this.workPose = undefined;
      if (!this.next) this.paintPlayer(this.position,false);
    }
    if (this.workPose && !this.next) {
      this.player.setTexture(personTexture(this,this.session.get().character?.gender === 'female' ? 'player-female' : 'player',this.direction,11+Math.floor(_time/140)%4,this.workPose.job));
    }
    if (this.locked) return;
    if (!this.next && this.pending.length < 2) {
      const target = this.path.shift();
      if (target && canStep(this.map, this.position, target)) {
        const dx = target.x - this.position.x, dy = target.y - this.position.y;
        const vector = project(dx, dy);
        this.next = { from: this.position, to: target, elapsed: 0, duration: Math.max(110, WALK_MS * Math.hypot(vector.x, vector.y) / Math.hypot(32, 16)) };
        this.direction = dx + dy >= 0 ? (dx - dy >= 0 ? 0 : 1) : (dx - dy >= 0 ? 2 : 3);
        this.drawRoute();
      } else {
        this.updateNear();
        if (!this.pending.length && this.autoInteract && this.intent && inRange(this.map, this.position, this.intent)) {
          const object = this.intent;
          this.autoInteract = false;
          this.intent = undefined;
          this.hooks.onAction(object);
        }
      }
    }
    if (this.next) {
      // Keep travel responsive on slower Telegram WebViews without skipping tile validation.
      // Actual frame time avoids slow-motion travel in throttled WebViews and software-rendered browsers.
      // The next tile still waits for its own validated movement command; never skip a tile.
      const frameTime = Math.min(elapsedFrame, 250);
      this.animationTime += frameTime;
      this.next.elapsed = Math.min(this.next.duration, this.next.elapsed + frameTime);
      const { from, to, elapsed } = this.next;
      const t = elapsed / this.next.duration;
      this.paintPlayer({ x: Phaser.Math.Linear(from.x, to.x, t), y: Phaser.Math.Linear(from.y, to.y, t) }, t < 1);
      if (t === 1) {
        this.pending.push(to);
        this.position = to;
        this.next = undefined;
        const map = this.map.id;
        const epoch = this.movementEpoch;
        void this.session.send({ type: 'step', location: { map, ...to } }, () =>
          !this.stopped && this.movementEpoch === epoch && !this.locked && !document.hidden
        ).then(({ state }) => {
          if (this.stopped || this.movementEpoch !== epoch) return;
          if (state.location.map !== map || !samePoint(state.location, to)) throw new Error('Posisi tidak sinkron.');
          this.pending = this.pending.filter(point => point !== to);
          sound('step', state.preferences.sound);
          if (!this.pending.length) this.updateNear();
        }).catch(() => {
          if (this.stopped || this.movementEpoch !== epoch) return;
          const destination=this.intent;
          this.movementEpoch++;
          const recoveryEpoch=this.movementEpoch;
          this.pending = [];
          this.recoverPosition();
          void this.session.sync().then(() => {
            if(destination && this.movementEpoch===recoveryEpoch && !this.path.length && !this.intent && !this.deferredGuide) this.guide(destination);
          }).catch(() => undefined);
        });
      }
    }
    if (!this.next && !this.workPose && !this.session.get().preferences.reducedMotion) {
      const idleFrame = 9 + Math.floor(_time / 500) % 2;
      this.player.setTexture(personTexture(this, this.session.get().character?.gender === 'female' ? 'player-female' : 'player', this.direction, idleFrame));
    }
    const target = this.cameraTarget({ x: this.player.x, y: this.player.y });
    const lerp = this.session.get().preferences.reducedMotion ? 1 : Math.min(1, delta * .009);
    this.aim.x = Phaser.Math.Linear(this.aim.x, target.x, lerp);
    this.aim.y = Phaser.Math.Linear(this.aim.y, target.y, lerp);
    this.cameras.main.centerOn(this.aim.x, this.aim.y);
    this.updateTerrainChunks();
  }
}

export function startGame(parent: HTMLElement, scene: Neighborhood) {
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent, transparent: true, scene, banner: false,
    width: parent.clientWidth, height: parent.clientHeight,
    render: { antialias: true, powerPreference: 'low-power' },
    scale: { mode: Phaser.Scale.NONE },
    input: { activePointers: 2, keyboard: false, touch: { capture: true } },
    fps: { target: 60 },
  });
  const observer = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = parent;
    if (!game.canvas || !width || !height || (game.canvas.width === width && game.canvas.height === height)) return;
    game.scale.resize(width, height);
  });
  observer.observe(parent);
  game.events.once(Phaser.Core.Events.DESTROY, () => observer.disconnect());
  return game;
}
