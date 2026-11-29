import { careers, careerRank, publicJob, publicJobs, careerDefinition } from '../supabase/functions/_shared/careers';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  ArrowDownLeft, ArrowRight, ArrowUp, BedDouble, BookOpen, BriefcaseBusiness, Check,
  ChevronRight, CircleHelp, Coins, Compass, DoorOpen, House, Leaf, LocateFixed, MapPin, Map as MapIcon,
  Package, Play, Settings, ShoppingBag, Smartphone, Sun, Target, UserRound, Utensils, X, Zap,
} from 'lucide-react';
import { type GameSession } from './domain/backend';
import { idr, kc, merchant, products, type Quote } from './domain/catalog';
import { day, rentGraceLeft, rules, shiftStation, shiftLength, shiftDuration, taskData, type Station, timeLabel, type Action, type State } from '../supabase/functions/_shared/game';
import { unlockAudio, sound } from './game/audio';
import { Neighborhood, startGame } from './game/scene';
import { connectTelegram } from './game/telegram';
import { inRange, mapNames, waypoint, type MapId, type World, type WorldObject } from '../supabase/functions/_shared/world';

const districts = [
  { key: 'to-kos', label: 'Kos Melati', type: 'Tempat tinggal', x: 20, y: 21, icon: House, color: '#d5a36b' },
  { key: 'to-job', label: 'Bursa Kerja', type: 'Pusat lowongan', x: 19, y: 29, icon: BriefcaseBusiness, color: '#d9be73' },
  { key: 'to-warung', label: 'Warung Bu Sari', type: 'Kerja & makan', x: 28, y: 20, icon: Utensils, color: '#77a482' },
  { key: 'to-store', label: 'Toko Rona', type: 'Produk fisik', x: 20, y: 34, icon: ShoppingBag, color: '#d78265' },
  { key: 'gardener', label: 'Taman Melati', type: 'Ruang publik', x: 30, y: 28, icon: Leaf, color: '#9faa73' },
] as const;
const phoneTabs = [
  { key: 'Misi', icon: Target }, { key: 'Peta', icon: MapIcon }, { key: 'Kerja', icon: BriefcaseBusiness },
  { key: 'Inventaris', icon: Package }, { key: 'Usaha', icon: House }, { key: 'Pasar', icon: ShoppingBag },
  { key: 'Profil', icon: UserRound }, { key: 'Pengaturan', icon: Settings },
] as const;
type Tab = typeof phoneTabs[number]['key'];
type Product = typeof products[number];
type Modal = { type: 'phone'; tab: Tab } | { type: 'action'; object: WorldObject } | { type: 'product'; product: Product } |
  { type: 'quote' | 'qris'; quote: Quote; product: Product } | { type: 'help' } | null;

const dialogue: Record<string, string> = {
  landlord: 'Selamat datang di Melati! Bursa Kerja ada di ujung jalan. Kalau butuh arah, buka peta di ponselmu. Sewa kos jatuh tempo setiap tujuh hari.',
  gardener: 'Pagi! Taman ini tempat kami bertemu selepas kerja. Silakan mampir kapan saja.',
  recruiter: 'Kamu baru di kampung? Warung Bu Sari sedang mencari penjaga warung junior. Lowongannya ada di meja depan.',
  sari: 'Halo! Kalau mau belajar jaga warung, aku bisa menerima lamaranmu. Catat pesanan, siapkan makanan, lalu cek stok sebelum pulang.',
  merchant: 'Selamat datang di Toko Rona. Ketuk rak untuk melihat koleksi contoh kami. Katalognya memakai Rupiah karena barangnya fisik.',
  customer: 'Aku suka mampir ke warung ini setelah jalan pagi. Coba nasi telurnya kalau belum pernah!',
};

function goal(state: State): { title: string; detail: string; key?: string; stage: string } {
  if (state.shift) {
    const data = taskData(state.shift);
    return { title: data.title, detail: data.clue, key: shiftStation(state.shift), stage: 'SHIFT · ' + (state.shift.ordinal + 1) + ' / ' + shiftLength(state.shift) };
  }
  const t = state.tutorial;
  const stage = 'HARI PERTAMA';
  if (!t.left && !t.skipped) return { title: 'Mulai hidup baru', detail: 'Keluar dari Kos Melati dan kenali lingkungan barumu.', key: 'exit-kos', stage };
  if (!t.met && !t.skipped) return { title: 'Temui Pak Damar', detail: 'Pemilik kos menunggumu di depan. Sapa dia untuk mengenal kampung.', key: 'landlord', stage };
  if (!t.phone && !t.skipped) return { title: 'Buka ponselmu', detail: 'Lihat peta, lowongan, dan catatan misimu.', stage };
  if (state.application !== 'accepted') return { title: 'Cari pekerjaan', detail: 'Kunjungi Bursa Kerja dan lamar sebagai penjaga Warung Bu Sari.', key: 'job-desk', stage };
  if (!t.paid) return { title: 'Jalani shift pertama', detail: 'Datang ke Warung Bu Sari dan selesaikan tugas untuk mendapat Kota Cash.', key: 'work', stage };
  if (!t.ate && !t.skipped) return { title: 'Isi perut', detail: 'Pesan makanan hangat di Warung Bu Sari.', key: 'warung-food', stage };
  if (!t.viewed && !t.skipped) return { title: 'Mampir ke Toko Rona', detail: 'Lihat salah satu produk fisik di rak toko.', key: 'product-tote', stage };
  if ((!t.slept || !t.home) && !t.skipped) return { title: 'Pulang untuk istirahat', detail: 'Kembali ke kos dan tidur untuk memulihkan energi.', key: 'bed', stage };
  return { title: 'Jelajahi Kampung Melati', detail: 'Coba shift lagi, kunjungi toko, atau luangkan waktu di taman.', stage: 'WAKTU BEBAS' };
}

function MiniMap({ state, mode = 'small' }: { state: State; mode?: 'small' | 'large' }) {
  const fallback = state.location.map === 'district' ? state.location : districts.find(({ key }) => key === 'to-' + state.location.map) ?? districts[0];
  const p = (x: number, y: number) => [86 + (x - y) * (81/191), 59 + (x + y - 191) * (56/191)];
  const [x, y] = p(fallback.x, fallback.y);
  return <svg className={'mini-svg ' + mode} viewBox="0 0 172 118" role="img" aria-label="Peta Kampung Melati">
    <defs><pattern id={'dots-' + mode} width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r=".65" fill="#d4ca8b" opacity=".2" /></pattern></defs>
    <path d="M86 3 167 59 86 115 5 59Z" fill="#53694c" stroke="#6e7f51" strokeWidth="1.2" />
    <path d="M86 3 167 59 86 115 5 59Z" fill={'url(#dots-' + mode + ')'} />
    {[23,55,87,119,151,183].map(n=> { const a=p(n,0),b=p(n,191),c=p(0,n),d=p(191,n); return <path key={n} d={`M${a.join(",")}L${b.join(",")} M${c.join(",")}L${d.join(",")}`} stroke="#a99b73" strokeWidth="1.5" />; })}
    
    {publicJobs.map(job=>{const [x,y]=p(job.x,job.y);return <circle key={job.id} cx={x} cy={y} r="2" fill="#e2b775"/>;})}
    {districts.map((location) => {
      const [dx, dy] = p(location.x, location.y);
      return <circle key={location.key} cx={dx} cy={dy} r="4" fill={location.color} stroke="#344a39" strokeWidth="1.4" />;
    })}
    <circle cx={Math.max(11, Math.min(161, x))} cy={Math.max(9, Math.min(109, y))} r="6.4" fill="none" stroke="#f8dd9e" strokeWidth="1.3" />
    <circle cx={Math.max(11, Math.min(161, x))} cy={Math.max(9, Math.min(109, y))} r="3.1" fill="#fff1bb" />
    <text x="153" y="13" fill="#eedbb1" fontSize="8" fontWeight="700">U</text>
    <path d="m156 18 3 7-3-2-3 2z" fill="#eedbb1" />
  </svg>;
}

function ProductArt({ product }: { product: Product }) {
  return <div aria-hidden="true" className="product-art" style={{ backgroundColor: product.tint }}>
    <svg viewBox="0 0 140 100">
      <ellipse cx="73" cy="81" rx="42" ry="9" fill="#504631" opacity=".2" />
      {product.id === 'tote' && <><path d="M50 40c0-35 40-35 40 0" fill="none" stroke="#714e3f" strokeWidth="6" /><path d="m36 35 68 1-5 49H42Z" fill="#f1dcb0" stroke="#825a46" strokeWidth="2" /><path d="M37 40h66M47 77l49 1" stroke="#bc9766" strokeDasharray="2 2" /><path d="M69 70q19-7 12-23M69 70q-13-1-16-10" stroke="#4e7657" strokeWidth="2" fill="none" /><circle cx="71" cy="56" r="9" fill="#b75d47" /><circle cx="71" cy="56" r="3.5" fill="#f4cc79" /></>}
      {product.id === 'coffee' && <><path d="m47 21 45 2 8 61H43Z" fill="#81503f" stroke="#604334" strokeWidth="2" /><path d="m47 21 45 2-3 12H48Z" fill="#c28c57" /><path d="m53 40 35 1 3 28-40-2Z" fill="#edcea0" /><ellipse cx="72" cy="54" rx="6" ry="10" fill="#985946" transform="rotate(32 72 54)" /><path d="m67 61 10-14" stroke="#c78c67" strokeWidth="1.4" /></>}
      {product.id === 'cup' && <><path d="M93 43c29-12 33 28-2 23" fill="none" stroke="#4d6c59" strokeWidth="8" /><path d="M39 38h59l-5 29q-4 16-25 18-22-2-25-18Z" fill="#76927b" stroke="#466354" strokeWidth="2" /><ellipse cx="68.5" cy="38" rx="30" ry="10" fill="#bfd0a3" stroke="#526c58" strokeWidth="2" /><ellipse cx="68.5" cy="39" rx="24" ry="6" fill="#705241" /><path d="M47 65q19 9 48-1" fill="none" stroke="#d8c691" strokeWidth="3" /></>}
    </svg>
  </div>;
}

function Dialog({ title, eyebrow, close, children }: { title: string; eyebrow: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={ref} className="dialog" aria-labelledby="dialog-title" onCancel={(event) => { event.preventDefault(); close(); }}
    onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <header className="dialog-header">
      <div><div className="eyebrow">{eyebrow}</div><h2 id="dialog-title">{title}</h2></div>
      <button className="icon-button close" type="button" aria-label="Tutup" onClick={close}><X size={20} /></button>
    </header>
    <div className="dialog-body">{children}</div>
  </dialog>;
}

function ProductPicker({ product, onQuote }: { product: Product; onQuote: (variant: string, quantity: number) => void }) {
  const [variant, setVariant] = useState<string>(product.variants[0].id);
  const [quantity, setQuantity] = useState(1);
  const item = product.variants.find(({ id }) => id === variant)!;
  return <>
    <ProductArt product={product} />
    <p>{product.detail}</p>
    <div className="choice-grid">
      <label>Varian<select value={variant} onChange={(event) => { setVariant(event.target.value); setQuantity(1); }}>
        {product.variants.map((option) => <option key={option.id} value={option.id}>{option.name} · {idr(option.price)}</option>)}
      </select></label>
      <label>Jumlah<input type="number" min="1" max={Math.max(1, item.stock)} disabled={!item.stock} value={quantity}
        onChange={(event) => setQuantity(Math.min(item.stock, Math.max(1, Math.floor(Number(event.target.value)) || 1)))} /></label>
    </div>
    <div className="price-line"><strong>{idr(item.price)}</strong><span>{item.stock ? item.stock + ' tersedia (contoh)' : 'Stok habis'}</span></div>
    <div className="info"><strong>{merchant.owner} · {merchant.city}</strong><p>{merchant.shipping}</p><p>{merchant.returns}</p></div>
    <button className="primary wide" disabled={!item.stock} onClick={() => onQuote(variant, quantity)}>Lihat estimasi demo <ArrowRight size={17} /></button>
  </>;
}

function DummyQR() {
  return <div className="dummy-qr" aria-label="Ilustrasi QRIS demo yang tidak dapat digunakan untuk pembayaran" role="img">
    <div aria-hidden="true" className="qr-pattern">
      {Array.from({ length: 121 }, (_, index) => ((index * 13 ^ (index % 11) * 7) % 9) < 4 ? <i key={index} /> : <b key={index} />)}
    </div><span aria-hidden="true">DEMO</span>
  </div>;
}

export function App({ world, session, persistent }: { world: World; session: GameSession; persistent: boolean }) {
  const state = useSyncExternalStore(session.subscribe, session.get);
  const [modal, setModal] = useState<Modal>(null);
  const [near, setNear] = useState<WorldObject>();
  const [nav, setNav] = useState<string>();
  const [message, setMessage] = useState('');
  const [issue, setIssue] = useState('');
  const [inactive, setInactive] = useState(false);
  const [offline, setOffline] = useState(persistent && !navigator.onLine);
  const [collapsed, setCollapsed] = useState(false);
  const [streetView,setStreetView]=useState(true);
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLDivElement>(null);
  const scene = useRef<Neighborhood | null>(null);
  const close = () => { setIssue(''); setModal(null); };
  const interaction = useRef<(object: WorldObject) => void>(() => undefined);
  const objective = goal(state);
  const chosen = waypoint(world, state.location.map, nav ?? objective.key ?? '');
  const countdown = state.shift ? Math.max(0, Math.ceil(shiftDuration(state.shift) - (state.active - state.shift.started))) : undefined;
  const completed = state.tutorial.home && state.tutorial.ate && state.tutorial.slept && state.tutorial.paid && state.tutorial.viewed;
  const remainingRest = state.restUntil === null ? null : Math.ceil(state.restUntil - state.active);
  const grace = rentGraceLeft(state);
  const modalOpen = modal !== null;
  const clockPaused = modalOpen && !(modal.type === 'action' && modal.object.kind === 'station');

  useEffect(() => {
    const instance = new Neighborhood(world, session, {
      onNear: setNear, onAction: (object) => interaction.current(object), onMessage: setMessage,
    });
    scene.current = instance;
    const game = startGame(canvas.current!, instance);
    return () => { scene.current = null; game.destroy(true); };
  }, [session, world]);

  useEffect(() => {
    const onVisibility = () => scene.current?.lock(modalOpen || inactive || offline || document.hidden);
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [modalOpen, inactive, offline]);

  useEffect(() => connectTelegram((active) => setInactive(!active)), []);

  useEffect(() => {
    if (!persistent) return;
    const disconnected = () => {
      scene.current?.lock(true);
      setOffline(true);
    };
    const connected = () => setOffline(false);
    window.addEventListener('offline', disconnected);
    window.addEventListener('online', connected);
    return () => {
      window.removeEventListener('offline', disconnected);
      window.removeEventListener('online', connected);
    };
  }, [persistent]);

  useEffect(() => {
    scene.current?.select(chosen?.key);
  }, [chosen?.key]);

  useEffect(() => {
    if (clockPaused || inactive || offline) return;
    let last = performance.now();
    let sending = false;
    const reset = () => { last = performance.now(); };
    const clock = window.setInterval(() => {
      const now = performance.now();
      const seconds = Math.min(1.5, (now - last) / 1000);
      last = now;
      if (document.hidden || seconds <= 0 || sending) return;
      sending = true;
      const before = session.get().shift?.id;
      void session.send({ type: 'tick', seconds }).then(({ state: next, feedback }) => {
        if (feedback) setMessage(feedback);
        if (before && !next.shift && next.lastShift?.status === 'expired') setMessage('Waktu shift habis. Upah tugas selesai: ' + kc(next.lastShift.wage));
      }).catch(() => setMessage(persistent ? 'Simpanan server belum tersambung.' : 'Simpan otomatis gagal. Periksa ruang penyimpanan atau tab lain.'))
        .finally(() => { sending = false; });
    }, 1000);
    document.addEventListener('visibilitychange', reset);
    return () => { window.clearInterval(clock); document.removeEventListener('visibilitychange', reset); };
  }, [clockPaused, inactive, offline, persistent, session]);

  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(''), 4200);
    return () => window.clearTimeout(timeout);
  }, [message]);

  useEffect(() => {
    const onPhone = (event: KeyboardEvent) => {
      if (modalOpen || event.repeat || event.key.toLowerCase() !== 'p') return;
      unlockAudio();
      setModal({ type: 'phone', tab: 'Misi' });
      void session.send({ type: 'phone' }).catch((error: Error) => setIssue(error.message));
    };
    window.addEventListener('keydown', onPhone);
    return () => window.removeEventListener('keydown', onPhone);
  }, [modalOpen, session]);

  async function execute(action: Action, done?: string, dismiss = true) {
    if (busy) return;
    setBusy(true);
    setIssue('');
    unlockAudio();
    try {
      const result = await session.send(action);
      if (result.feedback) { if(modal) setIssue(result.feedback); else setMessage(result.feedback); return; }
      if (done) { setMessage(done); sound('done', result.state.preferences.sound); }
      if (dismiss) close();
      return result.state;
    } catch (error) {
      const text = (error as Error).message;
      if (modal) setIssue(text);
      else setMessage(text);
    } finally {
      setBusy(false);
    }
  }

  function openPhone(tab: Tab) {
    unlockAudio();
    sound('click', state.preferences.sound);
    setModal({ type: 'phone', tab });
    if (!state.tutorial.phone) void session.send({ type: 'phone' }).catch((error: Error) => setIssue(error.message));
  }

  function guide(key: string) {
    const current = session.get();
    const object = waypoint(world, current.location.map, key);
    if (!object || key.startsWith('merchant-plot-')) return;
    setNav(key);
    // Keep the route queued in the scene until the modal/visibility lock is actually released.
    scene.current?.guide(object,modalOpen || inactive || offline || document.hidden);
    close();
  }

  function interact(object: WorldObject) {
    const current = session.get();
    if (object.key.startsWith('merchant-plot-') || !inRange(world[current.location.map], current.location, object)) return;
    unlockAudio();
    sound('click', state.preferences.sound);
    setIssue('');
    if (object.kind === 'portal') {
      if (object.key === nav) setNav(undefined);
      void execute({ type: 'interact', object: object.key, action: 'enter' });
      return;
    }
    if (object.kind === 'product') {
      const product = products.find(({ id }) => id === object.product);
      if (product) {
        setModal({ type: 'product', product });
        void session.send({ type: 'interact', object: object.key, action: 'inspect' }).catch((error: Error) => setIssue(error.message));
      }
    } else {
      setModal({ type: 'action', object });
      if (object.kind === 'npc') void session.send({ type: 'interact', object: object.key, action: 'talk' }).catch((error: Error) => setIssue(error.message));
    }
    if (object.key === nav) setNav(undefined);
  }
  interaction.current = interact;

  function follow() {
    if(busy || inactive || offline || document.hidden) return;
    const current=session.get();
    const key=nav ?? goal(current).key;
    const target=key ? waypoint(world,current.location.map,key) : undefined;
    if (!target || !key) { openPhone('Misi'); return; }
    if (inRange(world[current.location.map], current.location, target)) interact(target);
    else guide(key);
  }

  async function estimate(product: Product, variantId: string, quantity: number) {
    setIssue('');
    try {
      const quote = await session.backend.quote({ productId: product.id, variantId, quantity });
      setModal({ type: 'quote', quote, product });
    } catch (error) { setIssue((error as Error).message); }
  }

  async function finishTask(object: WorldObject, answer: string) {
    const shift = state.shift;
    if (!shift) return;
    const next = await execute({ type: 'task', station: object.key as Station, choice: answer, shift: shift.id, ordinal: shift.ordinal });
    if (!next) return;
    if (answer === taskData(shift).correct) scene.current?.playWork(shift.career ?? 'shopkeeper');
    const outcome = next.lastShift;
    if (outcome) {
      sound('done', next.preferences.sound);
      setMessage('Shift selesai! +' + kc(outcome.wage) + ' · +' + outcome.xp + ' XP');
    } else setMessage('Tugas selesai. Lanjut ke stasiun berikutnya.');
  }

  function jobCard(object?: WorldObject) {
    return <div className="job-card">
      <div className="info-heading"><span className="square"><BriefcaseBusiness size={21} /></span><div><strong>Penjaga Warung Junior</strong><small>Warung Bu Sari · Pemula</small></div></div>
      <div className="job-meta"><span>{kc(rules.shiftWage)} maks.</span><span>4 menit aktif</span><span>−15 energi</span></div>
      <p>Layani pelanggan melalui enam tugas. Upah bergantung pada tugas yang selesai dan ketepatanmu.</p>
      {state.application === 'accepted' ? <div className="accepted"><Check size={18} /> Lamaran diterima oleh Bu Sari</div> :
        <button className="primary wide" disabled={busy} onClick={() => object
          ? void execute({ type: 'interact', object: object.key, action: 'apply' }, 'Lamaran diterima. Temui Bu Sari di warung.', false)
          : guide('job-desk')}>{object ? 'Lamar pekerjaan' : 'Menuju Bursa Kerja'} <ArrowRight size={17} /></button>}
      {state.application === 'accepted' && <button className="secondary wide" onClick={() => guide('work')}>Menuju Warung Bu Sari <ArrowRight size={17} /></button>}
    </div>;
  }

  function shop() {
    return <><div className="info"><strong>{merchant.owner} · {merchant.city}</strong><p>Katalog fiktif barang fisik. Harga ditampilkan dalam IDR.</p></div>
      <div className="product-grid">{products.map((product) => <button key={product.id} className="product-card" onClick={() => guide('product-' + product.id)}>
        <ProductArt product={product} /><strong>{product.name}</strong><small>Dari {idr(product.variants[0].price)}</small>
      </button>)}</div><p className="subtle">Lihat bahan, varian, stok, dan estimasi di rak Toko Rona.</p></>;
  }

  function phoneBody(tab: Tab) {
    switch (tab) {
      case 'Kerja': return <>{jobCard()}<h3>Karier di Kotaloka</h3><div className="list">{careers.map(job => {
        const progress = state.careers?.[job.id] ?? {xp:0,shifts:0};
        const rank = careerRank(progress.xp);
        return <div className="info" key={job.id}><strong>{job.name}</strong><p>{rank.title + ' · Lv. ' + rank.level + ' · ' + progress.xp + ' XP'}</p><small>{kc(Math.floor(job.wage * rank.multiplier))} / shift · {job.duration/60} menit</small><button className="secondary wide" onClick={()=>guide(job.id==='shopkeeper'?'work':'work-'+job.id)}>Menuju lokasi</button></div>;
      })}</div></>
      case 'Peta': return <><div className="map-preview"><MiniMap state={state} mode="large" /></div><div className="list">{districts.map(({ key, label, icon: Icon, type }) =>
        <button className="list-row" key={key} onClick={() => guide(key)}><span className="square"><Icon size={18} /></span><span><strong>{label}</strong><small>{type}</small></span><ChevronRight size={17} /></button>)}</div></>;
      case 'Pasar': return shop();
      case 'Usaha': return <div className="info"><strong>Usaha di Kampung Melati</strong><p>Prototipe ini membuka pekerjaan warung dan kunjungan ke toko. Kepemilikan usaha direncanakan untuk fase berikutnya.</p></div>;
      case 'Inventaris': return <><div className="info"><strong>Dompet Kota Cash</strong><p>{kc(state.balance)}</p></div><h3>Riwayat KC</h3><div className="ledger">{[...state.ledger].reverse().slice(0, 8).map((entry) =>
        <div key={entry.id}><span>{{ grant: 'Modal awal', wage: 'Upah warung', food: 'Makanan', rent: 'Sewa kos' }[entry.reason]}</span><strong>{entry.delta > 0 ? '+' : '−'} {kc(Math.abs(entry.delta))}</strong></div>)}</div></>;
      case 'Profil': return <div className="info"><strong>{state.character?.name ?? 'Warga Melati'}</strong><p>{state.shifts} shift tuntas · {state.xp} XP · Reputasi {state.reputation}</p>
        <p>Kebahagiaan {state.happiness}/100 · Sewa {kc(rules.rentPrice)} pada hari {state.rentDue + 1}.</p>
        {grace !== undefined && <p>{grace > 0 ? 'Masa tenggang sewa tersisa ' + grace + ' hari.' : 'Sewa tertunggak. Kamu tetap dapat tinggal di kos dan bekerja untuk memulihkan saldo.'}</p>}
      </div>;
      case 'Pengaturan': return <div className="list settings">
        <label className="list-row"><span><strong>Kurangi animasi</strong><small>Minimalkan transisi dan gerakan kamera.</small></span><input type="checkbox" checked={state.preferences.reducedMotion} onChange={(event) => void execute({ type: 'preference', key: 'reducedMotion', value: event.target.checked }, undefined, false)} /></label>
        <label className="list-row"><span><strong>Efek suara</strong><small>Langkah, interaksi, dan shift selesai.</small></span><input type="checkbox" checked={state.preferences.sound} onChange={(event) => void execute({ type: 'preference', key: 'sound', value: event.target.checked }, undefined, false)} /></label>
        <p className="subtle">{persistent ? 'Progres terhubung ke akun Telegrammu.' : 'Progres demo disimpan di perangkat dan alamat browser ini.'}</p>
      </div>;
      case 'Misi': return <><div className="info"><strong>{objective.title}</strong><p>{objective.detail}</p></div>
        <div className="mission-checks">{([
          ['Kenali kampung', state.tutorial.met], ['Selesaikan shift dan terima upah', state.tutorial.paid],
          ['Makan di warung', state.tutorial.ate], ['Lihat produk fisik', state.tutorial.viewed], ['Pulang dan tidur', state.tutorial.home && state.tutorial.slept],
        ] as const).map(([name, done]) => <div key={name}><span className={done ? 'checked' : ''}>{done ? <Check size={13} /> : null}</span>{name}</div>)}</div>
        {completed && <div className="accepted"><Check size={18} /> Hari pertama selesai</div>}
        {objective.key && <button className="primary wide" onClick={() => guide(objective.key!)}>Arahkan ke tujuan <ArrowRight size={17} /></button>}
        {state.tutorial.moved && !state.tutorial.skipped && !completed && <button className="quiet wide" onClick={() => void execute({ type: 'skip' }, 'Panduan hari pertama dilewati.', false)}>Lewati panduan</button>}
      </>;
    }
  }

  function actionBody(object: WorldObject) {
    const command = (action: Extract<Action, { type: 'interact' }>['action'], done?: string, dismiss = true) =>
      void execute({ type: 'interact', object: object.key, action }, done, dismiss);
    switch (object.kind) {
      case 'portal':
        return <><p>{object.target === 'district' ? 'Kembali ke jalan Kampung Melati.' : 'Masuk ke ' + mapNames[object.target as MapId] + '.'}</p>
          <button className="primary wide" disabled={busy} onClick={() => command('enter')}>{object.target === 'district' ? 'Keluar ke kampung' : 'Masuk'} <DoorOpen size={18} /></button></>;
      case 'npc': return <><div className="info"><p>“{dialogue[object.key]}”</p></div>{object.key === 'sari' && jobCard(object)}
        {object.key === 'recruiter' && <button className="primary wide" onClick={() => guide('job-desk')}>Lihat meja lowongan <ArrowRight size={17} /></button>}</>;
      case 'jobs': return jobCard(object);
      case 'work': { const job = publicJob(object.key.replace(/^work-/,'')); if (job) return <><p>{job.place} · {careerDefinition(job.id)?.name}</p><div className="job-meta"><span>{kc(careerDefinition(job.id)!.wage)}</span><span>{careerDefinition(job.id)!.duration/60} menit</span></div><button className="primary wide" disabled={busy || !!state.shift || state.cooldown>state.active} onClick={()=>command('start','Shift dimulai.')}>Mulai bekerja</button></>; return <><p>Kerjakan pesanan, siapkan makanan, dan isi kembali stok. Datangi stasiun yang ditunjukkan pada setiap tugas.</p>
        <div className="job-meta"><span>{kc(rules.shiftWage)} maks.</span><span>4 menit aktif</span><span>−15 energi</span></div>
        {state.application === 'accepted' ?
          <button className="primary wide" disabled={busy || state.cooldown > state.active} onClick={() => command('start', 'Shift dimulai. Temui pelanggan di area pesanan.')}>{state.cooldown > state.active ? 'Jeda shift ' + Math.ceil(state.cooldown - state.active) + ' dtk' : 'Mulai bekerja'} <Play size={16} /></button> :
          <button className="primary wide" onClick={() => guide('job-desk')}>Cari lowongan dulu <ArrowRight size={16} /></button>}</>; }
      case 'station': {
        if (!state.shift || shiftStation(state.shift) !== object.key) return <p>Stasiun ini digunakan saat shift aktif.</p>;
        const task = taskData(state.shift);
        return <><div className="job-meta"><span>Tugas {state.shift.ordinal + 1}/{shiftLength(state.shift)}</span><span>{task.title}</span><span>{countdown} dtk tersisa</span></div><p>{task.clue}</p>
          <div className="list">{task.options.map((option) => <button key={option} className="list-row" disabled={busy} onClick={() => void finishTask(object, option)}>{option}<ChevronRight size={16} /></button>)}</div></>;
      }
      case 'food': return <><p>Nasi telur hangat memulihkan hingga 35 poin kenyang.</p><div className="job-meta"><span>Kenyang {state.satiety}/100</span><span>{kc(rules.foodPrice)}</span></div>
        {state.balance >= rules.foodPrice ? <button className="primary wide" disabled={busy} onClick={() => command('buy', 'Makan selesai. Kenyang pulih hingga 35 poin.')}>Beli dan makan <Utensils size={17} /></button> :
          <button className="primary wide" disabled={busy} onClick={() => command('meal', 'Makanan bantuan diterima.')}>Ambil makanan bantuan <Utensils size={17} /></button>}</>;
      case 'bed': return <><p>Duduk santai selama 60 detik aktif untuk memulihkan 35 energi, atau tidur sampai fajar untuk mengisi penuh.</p>
        <div className="job-meta"><span>Energi {state.energy}/100</span><span>Hari {day(state)}</span></div>
        <button className="primary wide" disabled={busy} onClick={() => command('sleep', 'Selamat pagi! Energi kembali penuh.')}>Tidur sampai pagi <BedDouble size={17} /></button>
        <button className="secondary wide" disabled={busy || remainingRest !== null} onClick={() => command('rest', 'Istirahat dimulai. Tetap di dekat tempat tidur.')}>Istirahat 60 detik <Sun size={17} /></button></>;
      case 'catalog': return shop();
      case 'desk': return <><p>Catat pekerjaan dan pengeluaran di ponselmu.</p><button className="primary wide" onClick={() => openPhone('Inventaris')}>Buka catatan Kota Cash <BookOpen size={17} /></button></>;
      case 'locked': return <p>Lokasi ini akan dibuka pada fase pengembangan berikutnya.</p>;
    }
  }

  return <main className={'game-shell' + (state.preferences.reducedMotion ? ' reduce' : '')}>
    <header className="topbar">
      <div className="brand"><img src="./mark.svg" alt="" /><div><h1>KOTALOKA<span>.</span></h1><small>Kota virtual, peluang nyata</small></div></div>
      <div className="vitals">
        <div className="balance"><span className="metric-icon coin"><Coins size={20} /></span><div><small>KOTA CASH</small><strong data-testid="balance">{kc(state.balance)}</strong></div></div>
        <div className="vital"><span className="metric-icon energy"><Zap size={18} /></span><div><small>ENERGI <b>{state.energy}</b></small><progress aria-label="Energi" max="100" value={state.energy} /></div></div>
        <div className="vital"><span className="metric-icon hunger"><Utensils size={17} /></span><div><small>KENYANG <b>{state.satiety}</b></small><progress aria-label="Kenyang" max="100" value={state.satiety} /></div></div>
      </div>
      <div className="build-tag" role={persistent ? 'status' : undefined}><i /> {offline ? 'TERPUTUS' : persistent ? 'SIMPAN SERVER' : 'DEMO LOKAL'}</div>
    </header>
    <section className={"stage"+(state.location.map === "district" && streetView ? " street-view" : "")} aria-label="Dunia Kotaloka" style={{ "--world-light": (() => { const hour = Number(timeLabel(state).split(".")[0]); return hour < 6 || hour >= 19 ? "#31486b42" : hour >= 16 ? "#dba45d29" : "transparent"; })() } as import('react').CSSProperties}>
      <div ref={canvas} className="canvas-mount" data-testid="world" />
      <div className="location">
        <div className="eyebrow"><MapPin size={13} /> DISTRIK MELATI</div>
        <h2 data-testid="location">{mapNames[state.location.map]}</h2>
        <div className="clock"><Sun size={15} /> Hari {day(state)} <i /> {timeLabel(state)}</div>
      </div>
      <aside className={'quest' + (collapsed ? ' collapsed' : '')}>
        <button className="quest-label" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed}><span><Target size={16} /> {objective.stage}</span><ChevronRight size={16} /></button>
        <div className="quest-body">
          <h3>{objective.title}</h3><p>{objective.detail}</p>
          {countdown !== undefined && <div className="shift-progress"><span>{Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, '0')}</span><progress aria-label="Sisa waktu shift" max={state.shift ? shiftDuration(state.shift) : rules.shiftDuration} value={countdown} /></div>}
          <button className="quest-action" disabled={busy || inactive || offline} onClick={follow}><span><LocateFixed size={15} /> {chosen ? inRange(world[state.location.map], state.location, chosen) ? 'Interaksi' : 'Arahkan' : 'Buka misi'}</span><ArrowRight size={16} /></button>
        </div>
      </aside>
      {message && <div className="toast" role="status"><span><Check size={14} /></span>{message}</div>}
      <div className="controls-left">{state.location.map === "district" && <button className="street-camera" aria-label="Ubah sudut pandang kamera" aria-pressed={streetView} onClick={() => { const next=!streetView; setStreetView(next); scene.current?.setStreetView(next); }}>{streetView?"Pandangan luas":"Pandangan dekat"}</button>}<small>Ketuk tujuan untuk bergerak</small></div>
      {remainingRest !== null && <div className="rest-status" role="status">Istirahat · {remainingRest} dtk</div>}
      {near && <button className="near-button" onClick={() => scene.current?.activate()}><span>{near.label}</span><ArrowUp size={16} /></button>}
      <button className="map-card" onClick={() => openPhone('Peta')} aria-label="Buka minimap">
        <div><span><Compass size={14} /> PETA KAMPUNG</span><ArrowUp size={13} /></div>
        <MiniMap state={state} />
      </button>
    </section>
    <footer className="toolbar">
      <div className="desktop-hint">Klik atau ketuk tujuan</div>
      <nav aria-label="Menu permainan">
        <button onClick={() => openPhone('Peta')}><MapIcon size={19} /> <span>Peta</span></button>
        <button className="phone-button" onClick={() => openPhone('Misi')}><Smartphone size={20} /> <span>Ponsel</span><kbd>P</kbd></button>
        <button onClick={() => openPhone('Kerja')}><BriefcaseBusiness size={19} /> <span>Kerja</span></button>
      </nav>
      <button className="help" onClick={() => setModal({ type: 'help' })}><CircleHelp size={19} /> <span>Cara main</span></button>
    </footer>
    {modal && <Dialog
      title={modal.type === 'phone' ? 'Ponsel' : modal.type === 'action' ? modal.object.label : modal.type === 'product' ? modal.product.name : modal.type === 'help' ? 'Cara main' : modal.type === 'quote' ? 'Estimasi demo' : 'QRIS demo'}
      eyebrow={modal.type === 'phone' ? 'Aplikasi warga' : modal.type === 'product' || modal.type === 'quote' || modal.type === 'qris' ? 'Produk fisik · IDR' : mapNames[state.location.map]} close={close}>
      {modal.type === 'help' && <div className="mission-checks"><div><Compass size={18} /> Ketuk lokasi tujuan untuk berjalan.</div><div><DoorOpen size={18} /> Ketuk tanda emas untuk mendekati dan berinteraksi.</div><div><Smartphone size={18} /> Buka ponsel melalui tombol bawah atau tekan P.</div><div><BookOpen size={18} /> {persistent ? 'Progres disimpan otomatis ke akun Telegrammu.' : 'Progres disimpan otomatis di browser ini.'}</div></div>}
      {modal.type === 'phone' && <><div className="phone-tabs" aria-label="Aplikasi ponsel">{phoneTabs.map(({ key, icon: Icon }) =>
        <button key={key} aria-pressed={modal.tab === key} onClick={() => { setIssue(''); setModal({ type: 'phone', tab: key }); }}><Icon size={19} />{key}</button>)}</div>{phoneBody(modal.tab)}</>}
      {modal.type === 'action' && actionBody(modal.object)}
      {modal.type === 'product' && <ProductPicker key={modal.product.id} product={modal.product} onQuote={(variant, quantity) => void estimate(modal.product, variant, quantity)} />}
      {(modal.type === 'quote' || modal.type === 'qris') && <><div className="notice">SIMULASI · TIDAK DAPAT DIBAYAR</div>
        <div className="info"><strong>{modal.quote.merchant}</strong><p>{modal.quote.quantity} × {modal.quote.product} · {modal.quote.variant}</p>
          <div className="ledger"><div><span>Barang</span><strong>{idr(modal.quote.subtotal)}</strong></div><div><span>Pengiriman contoh</span><strong>{idr(modal.quote.shipping)}</strong></div><div><span>Total IDR</span><strong>{idr(modal.quote.total)}</strong></div></div></div>
        {modal.type === 'quote' ? <><p>Tujuan contoh Bandung. Estimasi berlaku 30 menit.</p><button className="primary wide" onClick={() => {
          if (Date.now() >= modal.quote.expiresAt) { setIssue('Estimasi kedaluwarsa. Buat estimasi baru.'); return; }
          setModal({ ...modal, type: 'qris' });
        }}>Lihat QRIS demo <ChevronRight size={17} /></button><button className="quiet wide" onClick={() => setModal({ type: 'product', product: modal.product })}>Kembali ke produk</button></> :
          <><DummyQR /><p className="qr-caption">{modal.quote.id} · Ilustrasi tanpa data pembayaran</p><button className="primary wide" onClick={close}>Kembali ke permainan <ArrowDownLeft size={17} /></button></>}
      </>}
      {issue && <p className="error" role="alert">{issue}</p>}
    </Dialog>}
  </main>;
}
