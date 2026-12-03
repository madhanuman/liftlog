import { useState } from 'react';
import { Icon } from './Icon';
import { PrimaryButton } from './ui';
import { connect, type ConnectResult } from '../data/connect';
import { GitHubError } from '../data/github';
import { C } from '../theme';

interface Props {
  initialRepo: string;
  onConnected: (token: string, repo: string, result: ConnectResult) => void;
  cta?: string;
}

export function TokenForm({ initialRepo, onConnected, cta = 'Verbindung testen' }: Props) {
  const [token, setToken] = useState('');
  const [repo, setRepo] = useState(initialRepo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [help, setHelp] = useState(false);

  const test = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await connect(token.trim(), repo.trim());
      onConnected(token.trim(), repo.trim(), r);
    } catch (e) {
      setError(e instanceof GitHubError || e instanceof Error ? e.message : 'Verbindung fehlgeschlagen');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <label className="field">
        <Icon name="key" size={18} />
        <span className="sr">GitHub-Token</span>
        <input type="password" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="github_pat_…" value={token} onChange={(e) => setToken(e.target.value)} />
      </label>
      <label className="field">
        <Icon name="cloud" size={18} />
        <span className="sr">Repo</span>
        <input type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} value={repo} onChange={(e) => setRepo(e.target.value)} />
      </label>
      {error && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '10px 14px', borderRadius: 18, background: C.downBg, color: C.down, fontSize: 13, fontWeight: 600, lineHeight: 1.4 }}>
          <Icon name="alert" size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          {error}
        </div>
      )}
      <PrimaryButton icon="key" onClick={() => void test()} disabled={busy || token.trim().length < 10 || !repo.includes('/')}>
        {busy ? 'Prüfe …' : cta}
      </PrimaryButton>
      <button className="a" onClick={() => setHelp(!help)} style={{ fontSize: 13, fontWeight: 600, color: C.text2, padding: '6px 4px', textAlign: 'left' }}>
        {help ? 'Anleitung ausblenden' : 'Wie erstelle ich den Token?'}
      </button>
      {help && (
        <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13, fontWeight: 500, color: C.ink2, lineHeight: 1.5, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <li>github.com → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token</li>
          <li>Repository access: «Only select repositories» → liftlog-data</li>
          <li>Permissions → Repository permissions → Contents: Read and write</li>
          <li>Ablauf: 1 Jahr. Token kopieren und hier einfügen.</li>
        </ol>
      )}
    </div>
  );
}
