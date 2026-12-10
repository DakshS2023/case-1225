import { Download, RotateCcw, Upload } from 'lucide-react';
import { useState } from 'react';
import { AsyncButton, Card, PageHeader, SectionTitle } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { IS_DEV_MODE } from '../../lib/backend';
import { timeSec } from '../../lib/format';
import { useAV } from './ctx';

export default function AuditPage() {
  const { view, backend, refresh } = useAV();
  const toast = useToast();
  const [q, setQ] = useState('');
  const log = view.state.audit.filter((a) => !q || `${a.action} ${a.detail}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-6">
      <PageHeader kicker="Audit & system" title="Audit Log" sub={`${view.state.audit.length} administrative actions recorded${IS_DEV_MODE ? '' : ' (also stored in admin_audit_logs)'}.`} />

      <Card className="p-5">
        <SectionTitle kicker="System" title="Backup & reset" />
        <div className="flex flex-wrap gap-2">
          <AsyncButton
            variant="secondary"
            icon={<Download className="h-4 w-4" />}
            onRun={async () => {
              const doc = await backend.exportCase();
              const a = document.createElement('a');
              a.href = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }));
              a.download = `case1225-backup-${new Date().toISOString().slice(0, 16)}.json`;
              a.click();
            }}
          >
            Export backup
          </AsyncButton>
          <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-line bg-navy2 px-4 text-sm hover:border-signal/60">
            <Upload className="h-4 w-4" /> Import backup
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f || !confirm('Replace the entire case with this backup?')) return;
                try {
                  await backend.importCase(JSON.parse(await f.text()));
                  toast.show('Backup restored', 'ok');
                  void refresh();
                } catch (x) {
                  toast.show((x as Error).message, 'error');
                }
              }}
            />
          </label>
          <AsyncButton
            variant="danger"
            icon={<RotateCcw className="h-4 w-4" />}
            onRun={async () => {
              if (!confirm('RESET THE ENTIRE CASE to the original seed? All scores, messages and progress are erased.')) return;
              if (prompt('Type RESET to confirm') !== 'RESET') return;
              await backend.resetCase();
              toast.show('Case reset', 'ok');
              void refresh();
            }}
          >
            Reset case to seed
          </AsyncButton>
        </div>
        <p className="mt-3 text-xs text-steel">Export a backup before the event and after each stage. Reset is for rehearsals only.</p>
      </Card>

      <Card>
        <div className="border-b border-line p-3">
          <input className="input !py-2 text-sm" placeholder="Filter actions" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="max-h-[640px] divide-y divide-line/60 overflow-y-auto">
          {log.map((a) => (
            <div key={a.id} className="flex gap-3 px-4 py-2 text-sm">
              <span className="w-20 shrink-0 font-mono text-[11px] text-steel">{timeSec(a.at)}</span>
              <span className="w-36 shrink-0 truncate font-mono text-[11px] text-steel">{a.actor}</span>
              <span className="font-medium">{a.action}</span>
              <span className="truncate text-steel">{a.detail}</span>
            </div>
          ))}
          {!log.length && <p className="px-4 py-6 text-sm text-steel">Nothing logged yet.</p>}
        </div>
      </Card>
    </div>
  );
}
