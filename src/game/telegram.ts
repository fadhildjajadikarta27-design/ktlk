type TelegramApp = {
  initData: string;
  ready(): void;
  expand(): void;
  isActive?: boolean;
  contentSafeAreaInset?: Partial<Record<'top' | 'right' | 'bottom' | 'left', number>>;
  safeAreaInset?: Partial<Record<'top' | 'right' | 'bottom' | 'left', number>>;
  onEvent?(name: string, handler: () => void): void;
  offEvent?(name: string, handler: () => void): void;
};
type TelegramWindow = Window & { Telegram?: { WebApp?: TelegramApp } };

const getTelegram = () => (window as TelegramWindow).Telegram?.WebApp;
let loading: Promise<TelegramApp | undefined> | undefined;

export function telegramApp(): Promise<TelegramApp | undefined> {
  const existing = getTelegram();
  if (existing || import.meta.env.VITE_TELEGRAM_BRIDGE !== 'true') return Promise.resolve(existing);
  loading ??= new Promise((resolve) => {
    const script = document.createElement('script');
    const timer = window.setTimeout(() => complete(), 8000);
    function complete() {
      window.clearTimeout(timer);
      script.onload = script.onerror = null;
      resolve(getTelegram());
    }
    script.src = 'https://telegram.org/js/telegram-web-app.js';
    script.async = true;
    script.onload = script.onerror = complete;
    document.head.append(script);
  });
  return loading;
}

export function connectTelegram(activity: (active: boolean) => void) {
  let cleanup = () => {};
  let disposed = false;
  void telegramApp().then((app) => {
    if (!app || disposed) return;
    const safe = () => {
      for (const side of ['top', 'right', 'bottom', 'left'] as const) {
        const amount = (app.safeAreaInset?.[side] ?? 0) + (app.contentSafeAreaInset?.[side] ?? 0);
        document.documentElement.style.setProperty('--telegram-' + side, amount + 'px');
      }
    };
    const active = () => activity(true);
    const inactive = () => activity(false);
    const events = [['safeAreaChanged', safe], ['contentSafeAreaChanged', safe], ['activated', active], ['deactivated', inactive]] as const;
    for (const [event, handler] of events) app.onEvent?.(event, handler);
    cleanup = () => { for (const [event, handler] of events) app.offEvent?.(event, handler); };
    app.ready();
    app.expand();
    safe();
    if (app.isActive === false) inactive();
  });
  return () => { disposed = true; cleanup(); };
}
