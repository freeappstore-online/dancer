import { useEffect, useState, useSyncExternalStore } from 'react';
import { initApp } from '@freeappstore/sdk';
import { type NavItem, Shell, useToast } from '@freeappstore/sdk/ui';
import { Dances } from './components/Dances';
import { Studio } from './components/Studio';
import { Icon } from './components/ui';
import { Stage } from './engine/stage';
import { handOver } from './lib/share';
import { openDance, saveDance } from './lib/store';

export const fas = initApp({ appId: 'dancer' });
const NAV: NavItem[] = [
  { label: 'Dance', href: '/', title: 'Dancer', icon: <Icon name="dance" /> },
  { label: 'My dances', href: '/dances', title: 'My dances — Dancer', icon: <Icon name="list" /> },
];

export default function App() {
  const [path, setPath] = useState(location.pathname);
  const [stage] = useState(() => new Stage(openDance()));
  useEffect(() => {
    const sync = () => setPath(location.pathname);
    addEventListener('popstate', sync);
    return () => removeEventListener('popstate', sync);
  }, []);
  const go = (href: string) => { history.pushState(null, '', href); setPath(href); };
  return (
    <Shell app={fas} appName="Dancer" nav={NAV} onNavigate={go} headerActions={path === '/' ? <Actions stage={stage} /> : undefined}
      about={<p>Make a dance with your fingers while the dancers keep moving. Free, on <a href="https://freeappstore.online" className="underline">freeappstore.online</a>.</p>}>
      {path === '/dances' ? <Dances stage={stage} onOpen={() => go('/')} /> : <Studio stage={stage} />}
    </Shell>
  );
}

const ICON = 'inline-flex size-11 items-center justify-center rounded-xl text-ink disabled:opacity-40';
function Actions({ stage }: { stage: Stage }) {
  useSyncExternalStore(stage.watch, stage.look);
  const toast = useToast();
  useEffect(() => {
    let told = false;
    stage.onSave = (d) => { const ok = saveDance(d); if (!ok && !told) toast.show('This device has no room left, so the last change was not kept.', { variant: 'error' }); told = !ok; };
  }, [stage, toast]);
  const film = async () => {
    try {
      const file = await stage.film();
      if (file && (await handOver(file)) === 'saved') toast.show('Video saved', { variant: 'success' });
    } catch { toast.show("The video didn't work on this device.", { variant: 'error' }); }
  };
  return <>
    {stage.canFilm && <button type="button" className={ICON} aria-label="Make a video" disabled={stage.filming > 0} onClick={() => void film()}><Icon name="film" /></button>}
    <button type="button" className={ICON} aria-label={stage.sound ? 'Turn sound off' : 'Turn sound on'} disabled={stage.filming > 0} onClick={() => stage.setSound(!stage.sound)}><Icon name={stage.sound ? 'sound' : 'mute'} /></button>
  </>;
}
