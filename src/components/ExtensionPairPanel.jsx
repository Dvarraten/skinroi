// The extension's status in the account menu: when it last sent something and
// Disconnect, or the button that opens the connect popup (ConnectExtension.jsx).

import React, { useCallback, useState } from 'react';
import { CheckCircle } from 'lucide-react';
import { ConnectExtensionButton } from './ConnectExtension';
import { Spinner, useFeedback } from './feedback';

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || '';

function timeAgo(ts) {
  if (!ts) return 'never';
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

export default function ExtensionPairPanel({ theme = {}, extension = null, onChange, onOpenConnect }) {
  const [disconnecting, setDisconnecting] = useState(false);
  const { confirm, toast } = useFeedback();

  const disconnect = useCallback(async () => {
    const ok = await confirm({
      title: 'Disconnect the extension?',
      text: 'Trade sync stops until you pair it again. Trades you already handled stay in your portfolio.',
      confirmLabel: 'Disconnect',
      danger: true,
    });
    if (!ok) return;
    setDisconnecting(true);
    try {
      const res = await fetch(`${BASE}/api/extension/pair`, { method: 'DELETE' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (onChange) onChange();
    } catch {
      toast({ tone: 'error', message: "Couldn't disconnect the extension" });
    } finally {
      setDisconnecting(false);
    }
  }, [onChange, confirm, toast]);

  const card = theme.card || 'bg-slate-800/60';
  const border = theme.cardBorder || 'border-slate-700/50';
  const sub = theme.subtext || 'text-slate-400';

  if (extension?.connected) {
    return (
      <div className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl ${card} border ${border}`}>
        <div className="flex items-center gap-3">
          <CheckCircle size={18} className="text-emerald-400 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-emerald-300">Extension connected</p>
            <p className={`text-xs mt-0.5 ${sub}`}>
              {extension.extVersion ? `v${extension.extVersion} · ` : ''}
              last push {timeAgo(extension.lastSeen)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={disconnect}
          disabled={disconnecting}
          className={`inline-flex items-center gap-1.5 text-xs ${sub} hover:text-red-400 transition-colors shrink-0 disabled:opacity-60`}
        >
          {disconnecting && <Spinner size={12} />}
          {disconnecting ? 'Disconnecting…' : 'Disconnect'}
        </button>
      </div>
    );
  }

  return <ConnectExtensionButton theme={theme} onOpen={onOpenConnect} className="w-full" />;
}
