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
    root.render(<App world={world} session={session} persistent={persistent} />);
  } catch (error) {
    if (error instanceof SaveError) message('Kampung belum terbuka', error.message, error.status !== 401);
    else message('Kampung belum terbuka', 'Periksa akses penyimpanan dan muat ulang permainan.', true);
  }
};
void boot();
