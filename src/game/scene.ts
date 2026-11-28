import Phaser from 'phaser';
import type { GameSession } from '../domain/backend';
import { stations } from '../../supabase/functions/_shared/game';
import { groundTexture, objectSprite, personTexture } from './art';
import { sound, unlockAudio } from './audio';
import { approach, directions, inRange, pathfind, project, recover, samePoint, unproject, walkable, type MapData, type Point, type World, type WorldObject } from '../../supabase/functions/_shared/world';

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
  private selected?: string;
  private autoInteract = false;
  private next?: Step;
  private direction = 0;
  private near?: WorldObject;
  private keys = new Set<string>();
  private locked = false;
  private pending?: Point;
  private stopped = false;
  private hasMap = false;
  private clearKey = () => this.keys.clear();
  private pressKey = (event: KeyboardEvent) => {
    if (this.locked || document.hidden || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
    const key = event.key.toLowerCase();
    if (['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)) {
      event.preventDefault();
      this.keys.add(key);
      this.cancelRoute();
      if (!event.repeat) unlockAudio();
    }
    if (key === 'e' && !event.repeat) this.activate();
  };
  private liftKey = (event: KeyboardEvent) => this.keys.delete(event.key.toLowerCase());
  private unsubscribe?: () => void;

  constructor(private world: World, private session: GameSession, private hooks: Hooks) {
    super('neighborhood');
  }

  create() {
    this.stopped = false;
    this.group = this.add.group();
    this.loadMap();
    this.unsubscribe = this.session.subscribe(() => {
      const player = this.session.get().location;
      if (player.map !== this.map.id) this.loadMap();
      else if (!this.pending && !samePoint(player, this.position)) this.recoverPosition();
      this.updatePins();
    });
    window.addEventListener('keydown', this.pressKey);
    window.addEventListener('keyup', this.liftKey);
    window.addEventListener('blur', this.clearKey);
    this.input.on('pointerdown', this.pointer, this);
    this.scale.on('resize', this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.stopped = true;
      this.unsubscribe?.();
      this.hasMap = false;
      window.removeEventListener('keydown', this.pressKey);
      window.removeEventListener('keyup', this.liftKey);
      window.removeEventListener('blur', this.clearKey);
      this.input.off('pointerdown', this.pointer, this);
      this.scale.off('resize', this.fit, this);
    });
  }

  private loadMap() {
    const state = this.session.get();
    const entering = this.hasMap;
    this.hasMap = true;
    this.map = this.world[state.location.map];
    this.group.clear(true, true);
    this.position = recover(this.map, state.location);
    this.path = [];
    this.autoInteract = false;
    this.intent = undefined;
    this.next = undefined;
    this.pending = undefined;
    this.near = undefined;
    this.hooks.onNear(undefined);
    this.group.add(groundTexture(this, this.map));
    for (const object of [...this.map.decor, ...this.map.foreground, ...this.map.actions.filter(({ art }) => art)]) {
      this.group.add(objectSprite(this, object));
    }
    this.route = this.add.graphics().setDepth(-.5);
    this.base = this.add.graphics().setDepth(99999);
    this.group.addMultiple([this.route, this.base]);
    const point = project(this.position.x, this.position.y);
    this.player = this.add.image(point.x, point.y, personTexture(this, state.character?.gender === 'female' ? 'player-female' : 'player')).setOrigin(.5, 68 / 76);
    this.group.add(this.player);
    this.pins = this.map.actions.map((object) => this.addPin(object));
    this.paintPlayer(this.position, false);
    this.fit();
    if (entering && !state.preferences.reducedMotion) this.cameras.main.fadeIn(190, 47, 70, 55);
    this.updatePins();
    this.updateNear();
  }

  private fit() {
    const camera = this.cameras.main;
    const zoom = Math.max(camera.width < 650 ? .62 : .52, Math.min(1.28, camera.width / (this.map.id === 'district' ? 890 : 750), camera.height / 458));
    camera.setZoom(zoom);
    this.aim = this.cameraTarget(this.player);
    camera.centerOn(this.aim.x, this.aim.y);
  }

  private cameraTarget(point: Point) {
    const camera = this.cameras.main;
    const portrait = camera.width < 650;
    if (this.map.id === 'district') {
      const edgeX = 47 * 32 - camera.width / (2 * camera.zoom);
      const edgeY = camera.height / (2 * camera.zoom);
      return { x: Phaser.Math.Clamp(point.x + (portrait ? 0 : 70), -edgeX, edgeX), y: Phaser.Math.Clamp(point.y - (portrait ? 32 : 57), edgeY, 47 * 32 - edgeY) };
    }
    return { x: point.x * (portrait ? .55 : .27) + (portrait ? 0 : 62), y: 99 + (point.y - 176) * .28 };
  }

  private addPin(object: WorldObject): Pin {
    const pos = project(object.x, object.y);
    const offset = object.art ? -66 : object.kind === 'portal' ? -25 : -19;
    const pin = this.add.container(pos.x, pos.y + offset).setDepth(100000 + pos.y);
    const ornament = this.add.graphics();
    ornament.fillStyle(0x243d32, .95).fillCircle(0, 0, object.kind === 'portal' ? 11 : 9);
    ornament.lineStyle(1.3, 0xe8cf94).strokeCircle(0, 0, object.kind === 'portal' ? 11 : 9);
    ornament.fillStyle(0xf1cb74).fillCircle(0, 0, 2.2);
    const label = this.add.text(0, offset === -66 ? -15 : -17, object.label, {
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
      const show = kind === 'station' ? !!next && key === stations[next.ordinal] : kind === 'work' || kind === 'food' ? !next : true;
      pin.visual.setVisible(show);
      const social = kind === 'portal' && this.map.id === 'district';
      pin.label.setVisible(focus || social);
      pin.visual.setAlpha(focus || social ? 1 : .76);
    }
  }

  select(key: string | undefined) {
    this.selected = key;
    if (this.hasMap) this.updatePins();
  }

  lock(value: boolean) {
    this.locked = value;
    this.keys.clear();
    if (!value || !this.hasMap) return;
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
      const here = !this.next && !this.pending && inRange(this.map, this.position, pin.object);
      if (here) this.hooks.onAction(pin.object);
      else { this.guide(pin.object); this.autoInteract = this.intent?.key === pin.object.key; }
      return;
    }
    const tile = unproject(pos.x, pos.y);
    this.intent = undefined;
    this.autoInteract = false;
    this.path = pathfind(this.map, this.next?.to ?? this.pending ?? this.position, { x: Math.round(tile.x), y: Math.round(tile.y) }) ?? [];
    this.drawRoute();
  }

  guide(object: WorldObject) {
    if (!this.hasMap || this.locked) return;
    if (!this.map.actions.some(({ key }) => key === object.key)) return;
    const path = approach(this.map, this.next?.to ?? this.pending ?? this.position, object);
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
    if (!this.hasMap || this.locked || this.next || this.pending || document.hidden) return;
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
      if (object.kind === 'station') return !!relevant && stations[relevant.ordinal] === object.key;
      if (relevant && (object.kind === 'work' || object.kind === 'food')) return false;
      return true;
    };
    const choices = [this.intent, this.map.actions.find(({ key }) => key === this.selected), ...this.map.actions];
    const near = choices.find((object): object is WorldObject => !!object && eligible(object) && inRange(this.map, this.position, object));
    if (near?.key !== this.near?.key) {
      this.near = near;
      this.hooks.onNear(near);
      this.updatePins();
    }
  }

  private manual(): Point | undefined {
    const has = (...keys: string[]) => keys.some((key) => this.keys.has(key));
    const x = Number(has('d', 'arrowright')) - Number(has('a', 'arrowleft'));
    const y = Number(has('s', 'arrowdown')) - Number(has('w', 'arrowup'));
    if (Math.hypot(x, y) < .23) return;
    const candidates = directions.map((direction, index) => {
      const screen = project(direction.x, direction.y);
      return { direction, score: screen.x * x + screen.y * y, order: (index + ((this.position.x + this.position.y) % 2) * 2) % 4 };
    }).sort((a, b) => b.score - a.score || a.order - b.order);
    for (const { direction, score } of candidates) {
      const point = { x: this.position.x + direction.x, y: this.position.y + direction.y };
      if (score > 0 && walkable(this.map, point)) return point;
    }
  }

  private paintPlayer(point: Point, walking: boolean) {
    const pos = project(point.x, point.y);
    const moving = walking && !this.session.get().preferences.reducedMotion;
    const frame = moving ? 1 + Math.floor(this.next!.elapsed / 48) % 4 : 0;
    this.player.setPosition(pos.x, pos.y).setTexture(personTexture(this, this.session.get().character?.gender === 'female' ? 'player-female' : 'player', this.direction, frame)).setDepth(pos.y * 10 + 5);
    this.base.clear();
    this.base.lineStyle(1.3, 0xffd795, .9).strokeEllipse(pos.x, pos.y + 2, 23, 8);
  }

  update(_time: number, delta: number) {
    if (!this.hasMap || this.locked || document.hidden) return;
    if (!this.next && !this.pending) {
      const target = this.manual() ?? this.path.shift();
      if (target && walkable(this.map, target)) {
        const dx = target.x - this.position.x, dy = target.y - this.position.y;
        const vector = project(dx, dy);
        this.next = { from: this.position, to: target, elapsed: 0, duration: Math.max(110, WALK_MS * Math.hypot(vector.x, vector.y) / Math.hypot(32, 16)) };
        this.direction = dx + dy >= 0 ? (dx - dy >= 0 ? 0 : 1) : (dx - dy >= 0 ? 2 : 3);
        this.drawRoute();
      } else {
        this.updateNear();
        if (this.autoInteract && this.intent && inRange(this.map, this.position, this.intent)) {
          const object = this.intent;
          this.autoInteract = false;
          this.intent = undefined;
          this.hooks.onAction(object);
        }
      }
    }
    if (this.next) {
      this.next.elapsed = Math.min(this.next.duration, this.next.elapsed + Math.min(delta, 40));
      const { from, to, elapsed } = this.next;
      const t = elapsed / this.next.duration;
      this.paintPlayer({ x: Phaser.Math.Linear(from.x, to.x, t), y: Phaser.Math.Linear(from.y, to.y, t) }, t < 1);
      if (t === 1) {
        this.pending = to;
        this.next = undefined;
        const map = this.map.id;
        void this.session.send({ type: 'step', location: { map, ...to } }).then(({ state }) => {
          if (this.stopped || this.pending !== to) return;
          if (!samePoint(state.location, to)) {
            this.recoverPosition();
            return;
          }
          this.position = to;
          sound('step', this.session.get().preferences.sound);
          this.updateNear();
        }).catch(() => { if (!this.stopped && this.pending === to) this.recoverPosition(); }).finally(() => {
          if (this.pending === to) this.pending = undefined;
        });
      }
    }
    const target = this.cameraTarget({ x: this.player.x, y: this.player.y });
    const lerp = this.session.get().preferences.reducedMotion ? 1 : Math.min(1, delta * .009);
    this.aim.x = Phaser.Math.Linear(this.aim.x, target.x, lerp);
    this.aim.y = Phaser.Math.Linear(this.aim.y, target.y, lerp);
    this.cameras.main.centerOn(this.aim.x, this.aim.y);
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
