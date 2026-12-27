import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Status } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { Wifi, WifiOff } from '@/components/ui/icons';
import { read } from './shared';

const Connection = createContext<ReturnType<typeof useConnection> | null>(null);

export function MarketProvider({ children }: { children: ReactNode }) {
  const connection = useConnection();
  return <Connection.Provider value={connection}>{children}</Connection.Provider>;
}

export function useMarketStatus() {
  const connection = useContext(Connection);
  if (!connection) throw Error('Missing MarketProvider');
  return connection;
}

// One status poll for the entire app, including split panes. Only an explicit
// toolbar action starts external requests on an offline server.
function useConnection() {
  const [status, set] = useState<Status>();
  const [error, fail] = useState('');
  const request = useRef(0);
  const pending = useRef(false);
  const update = useCallback(async (action = '', league = '', type = '') => {
    if (!action && pending.current) return;
    const seq = ++request.current;
    pending.current = true;
    try {
      const next = action
        ? await read<Status>('sync?' + new URLSearchParams({ action, league, type }), {
            method: 'POST',
            headers: { 'X-Market-Control': '1' },
          })
        : await read<Status>('status', {});
      if (seq === request.current) {
        set(next);
        fail('');
      }
    } catch (e) {
      if (seq === request.current) fail((e as Error).message);
    } finally {
      if (seq === request.current) pending.current = false;
    }
  }, []);
  useEffect(() => {
    void update();
  }, [update]);
  useEffect(() => {
    const timer = window.setInterval(() => void update(), status?.online ? 2500 : 15000);
    return () => clearInterval(timer);
  }, [status?.online, update]);
  return { status, error, update };
}

export function OnlineControl() {
  const { status, error, update } = useMarketStatus();
  const online = status?.online && !status.paused;
  const label = online ? 'Go offline' : 'Go online';
  const Icon = online ? Wifi : WifiOff;
  const [attempted, setAttempted] = useState(false);
  const problem = attempted && (error || (!online && status?.message));
  return (
    <div className="utility-online">
      <Button
        size="sm"
        variant="outline"
        aria-label={label}
        data-online={!!online}
        title={
          online
            ? 'Stop automatic updates across the app'
            : 'Start league, price and trade history updates across the app'
        }
        disabled={!status && !error}
        onClick={() => {
          setAttempted(!online);
          void update(online ? 'offline' : 'online');
        }}
      >
        <Icon size={15} aria-hidden="true" />
        <span>{label}</span>
      </Button>
      {problem && (
        <span role="status">
          {problem}{' '}
          <Button size="xs" variant="ghost" onClick={() => setAttempted(false)}>
            Dismiss
          </Button>
        </span>
      )}
    </div>
  );
}
