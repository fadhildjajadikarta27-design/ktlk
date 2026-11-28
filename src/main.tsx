import { useState } from 'react';
import { validCharacterName, type Character } from '../supabase/functions/_shared/game';
import { createRoot } from 'react-dom/client';
import { LocalBackend, GameSession } from './domain/backend';
import { PersistentBackend, SaveError } from './domain/persistent';
import { loadWorld } from './game/load-world';
import { telegramApp } from './game/telegram';
import { App } from './ui';
import './style.css';

const root = createRoot(document.getElementById('root')!);
const persistent = import.meta.env.VITE_GAME_MODE === 'persistent';
const localDemo = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);

function message(title: string, detail: string, retry = false) {
  root.render(<main className="loading"><img src="./mark.svg" width="51" height="51" alt="" /><h1>{title}</h1><p role="status">{detail}</p>
    {retry && <button onClick={() => location.reload()}>Muat ulang</button>}</main>);
}

function CharacterSetup({ session, onReady }: { session: GameSession; onReady: () => void }) {
  const [name, setName] = useState('');
  const [gender, setGender] = useState<Character['gender']>('male');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <main className="loading"><img src="./mark.svg" width="51" height="51" alt="" /><h1>Buat karaktermu</h1>
    <form className="character-setup" onSubmit={async (event) => {
      event.preventDefault();
      if (busy || !validCharacterName(name.trim())) return;
      setBusy(true); setError('');
      try { await session.send({ type: 'character', name: name.trim(), gender }); onReady(); }
      catch (e) { if (session.get().character) onReady(); else setError((e as Error).message); }
      finally { setBusy(false); }
    }}>
      <fieldset disabled={busy}><legend>Pilih karakter</legend>
        <label><input type="radio" name="gender" checked={gender === 'male'} onChange={() => setGender('male')} /> Laki-laki</label>
        <label><input type="radio" name="gender" checked={gender === 'female'} onChange={() => setGender('female')} /> Perempuan</label>
      </fieldset>
      <label>Nama karakter<input value={name} maxLength={24} onChange={e => setName(e.target.value)} required autoComplete="off" /></label>
      <button disabled={busy || !validCharacterName(name.trim())}>Mulai Petualangan</button>
      {error && <p role="alert">{error}</p>}
    </form></main>;
}

const boot = async () => {
  if (!persistent && !localDemo) {
    message('Demo lokal', 'Demo tersedia melalui alamat localhost.');
    return;
  }
  if (persistent && !window.isSecureContext) {
    message('HTTPS diperlukan', 'Buka tautan HTTPS Kotaloka dari Telegram.');
    return;
  }
  message('KOTALOKA', persistent ? 'Menghubungkan ke simpananmu…' : 'Membuka Kampung Melati…');
  try {
    const bridge = persistent ? telegramApp().then((app) => { app?.ready(); return app; }) : undefined;
    const [world, telegram] = await Promise.all([loadWorld(), bridge]);
    let disconnect = () => {};
    const backend = persistent
      ? await PersistentBackend.connect(telegram?.initData ?? '', () => {
        disconnect();
        message('Sesi berakhir', 'Tutup mini app lalu buka kembali Kotaloka dari Telegram.');
      })
      : new LocalBackend(world, localStorage, navigator.locks);
    const session = new GameSession(backend);
    if (persistent) {
      const reconcile = () => { void session.sync().catch(() => undefined); };
      const visible = () => { if (!document.hidden) reconcile(); };
      window.addEventListener('online', reconcile);
      document.addEventListener('visibilitychange', visible);
      disconnect = () => {
        window.removeEventListener('online', reconcile);
        document.removeEventListener('visibilitychange', visible);
      };
    } else window.addEventListener('storage', session.refresh);
    const enter = () => root.render(<App world={world} session={session} persistent={persistent} />);
    if (session.get().character) enter();
    else root.render(<CharacterSetup session={session} onReady={enter} />);
  } catch (error) {
    if (error instanceof SaveError) message('Kampung belum terbuka', error.message, error.status !== 401);
    else message('Kampung belum terbuka', 'Periksa akses penyimpanan dan muat ulang permainan.', true);
  }
};
void boot();
