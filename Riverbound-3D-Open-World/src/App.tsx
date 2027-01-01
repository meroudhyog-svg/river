import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Game, hasSave, type Hud, type Settings } from './game/game';
import { WEATHERS, type WeatherName } from './game/sky';
import { fromMap } from './game/map';
import { HudView, panel } from './ui/Hud';

type Screen = 'loading' | 'menu' | 'play' | 'pause' | 'map' | 'settings' | 'journal' | 'help' | 'error';

function Button({ children, onClick, primary, disabled }: { children: ReactNode; onClick: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className={`w-full rounded-xl border px-5 py-2.5 font-serif text-base tracking-wide transition disabled:opacity-35 ${primary ? 'border-amber-200 bg-gradient-to-b from-amber-300 to-amber-500 text-slate-900 hover:brightness-110' : 'border-white/20 bg-white/5 text-white hover:bg-white/15'}`}
    >
      {children}
    </button>
  );
}

function Modal({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/45 p-3">
      <div className={`${panel} max-h-full w-full overflow-y-auto p-5 text-white ${wide ? 'max-w-2xl' : 'max-w-sm'}`}>
        <h2 className="mb-4 text-center font-serif text-2xl text-amber-200">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [screen, setScreen] = useState<Screen>('loading');
  const [load, setLoad] = useState({ p: 0, label: 'Preparing' });
  const [hud, setHud] = useState<Hud | null>(null);
  const [error, setError] = useState('');
  const [started, setStarted] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [, refresh] = useState(0);
  const back = useRef<Screen>('menu');
  const touch = typeof window !== 'undefined' && (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1);

  const go = useCallback((s: Screen) => {
    const g = gameRef.current;
    if (!g) return;
    g.setPaused(s !== 'play');
    g.sound.click();
    setScreen(s);
  }, []);

  useEffect(() => {
    let alive = true;
    const g = new Game(host.current!);
    gameRef.current = g;
    g.onHud = (h) => setHud(h);
    g.onPauseRequest = (w) => go(w);
    g.init((p, label) => alive && setLoad({ p, label }))
      .then(() => {
        if (!alive) return g.dispose();
        setSettings({ ...g.settings });
        setScreen('menu');
        (window as unknown as { __game: Game }).__game = g;
      })
      .catch((e) => {
        console.error(e);
        if (!alive) return;
        setError(e?.message ?? String(e));
        setScreen('error');
      });
    return () => { alive = false; g.dispose(); };
  }, [go]);

  // keyboard shortcuts while a menu is open
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (screen === 'map' && (e.code === 'KeyM' || e.code === 'Escape')) go('play');
      else if (screen === 'pause' && e.code === 'Escape') go('play');
    };
    const hidden = () => { if (document.hidden && screen === 'play') go('pause'); };
    // leaving pointer lock with Esc should pause
    const lock = () => { if (!document.pointerLockElement && screen === 'play' && !touch && !gameRef.current?.paused && !gameRef.current?.ext.acts.menu) go('pause'); };
    window.addEventListener('keydown', key);
    document.addEventListener('visibilitychange', hidden);
    document.addEventListener('pointerlockchange', lock);
    return () => {
      window.removeEventListener('keydown', key);
      document.removeEventListener('visibilitychange', hidden);
      document.removeEventListener('pointerlockchange', lock);
    };
  }, [screen, go, touch]);

  const game = gameRef.current;
  useEffect(() => {
    if (screen !== 'settings' || !game) return;
    const timer = window.setInterval(() => refresh((n) => n + 1), 500);
    return () => window.clearInterval(timer);
  }, [screen, game]);
  const minimapRef = useCallback((c: HTMLCanvasElement | null) => { if (gameRef.current) gameRef.current.minimap = c; }, []);
  const bigRef = useCallback((c: HTMLCanvasElement | null) => {
    if (!gameRef.current) return;
    gameRef.current.bigmap = c;
    if (c) gameRef.current.drawMaps();
  }, []);

  const begin = (kind: 'new' | 'continue' | 'load') => {
    if (!game) return;
    if (kind === 'new') game.newGame();
    else if (!game.load(kind === 'continue')) return;
    setStarted(true);
    go('play');
  };
  const apply = (patch: Partial<Settings>) => {
    game!.applySettings(patch);
    setSettings({ ...game!.settings });
  };
  const open = (s: Screen) => { back.current = screen; go(s); };

  return (
    <div className="fixed inset-0 overflow-hidden bg-slate-950 font-sans">
      <div ref={host} className="absolute inset-0" />

      {hud && game && started && (screen === 'play') && (
        <HudView hud={hud} game={game} touch={touch} minimapRef={minimapRef} onMap={() => go('map')} onPause={() => go('pause')} />
      )}

      {screen === 'loading' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-sky-950 via-slate-900 to-emerald-950 px-6 text-white">
          <h1 className="font-serif text-4xl tracking-[0.25em] text-amber-200 sm:text-6xl">RIVERBOUND</h1>
          <div className="mt-8 h-1.5 w-72 overflow-hidden rounded-full bg-white/15"><div className="h-full bg-amber-300 transition-all" style={{ width: `${load.p * 100}%` }} /></div>
          <div className="mt-3 text-sm capitalize text-slate-300">{load.label}…</div>
        </div>
      )}

      {screen === 'error' && (
        <Modal title="Unable to start">
          <p className="text-sm">This game needs WebGL 2. Try an up-to-date browser with hardware acceleration enabled.</p>
          <p className="mt-2 break-words text-xs text-rose-300">{error}</p>
        </Modal>
      )}

      {screen === 'menu' && (
        <div className="absolute inset-0 flex flex-col items-center justify-end gap-6 overflow-y-auto bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-slate-950/50 p-5 text-white sm:items-start sm:justify-center sm:bg-gradient-to-r sm:to-transparent sm:pl-16 [@media(max-height:500px)]:!flex-row [@media(max-height:500px)]:!items-center [@media(max-height:500px)]:!justify-center [@media(max-height:500px)]:!p-3">
          <div className="text-center sm:text-left">
            <div className="text-xs font-bold uppercase tracking-[0.45em] text-amber-300">An open-world river adventure</div>
            <h1 className="font-serif text-5xl tracking-[0.12em] drop-shadow-2xl sm:text-7xl [@media(max-height:500px)]:!text-4xl">RIVERBOUND</h1>
            <div className="text-slate-300">The Willowmere Valley</div>
          </div>
          <div className="flex w-64 flex-col gap-2">
            <Button primary onClick={() => begin('new')}>New Game</Button>
            <Button disabled={!hasSave()} onClick={() => begin('continue')}>Continue Game</Button>
            <Button disabled={!hasSave()} onClick={() => begin('load')}>Load Saved Game</Button>
            <Button onClick={() => open('settings')}>Settings</Button>
            <Button onClick={() => open('help')}>How to Play</Button>
          </div>
        </div>
      )}

      {screen === 'pause' && game && (
        <Modal title="Paused">
          <div className="flex flex-col gap-2">
            <Button primary onClick={() => go('play')}>Resume</Button>
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={() => { game.save(); refresh((n) => n + 1); go('play'); }}>Save Game</Button>
              <Button disabled={!hasSave()} onClick={() => begin('load')}>Load Game</Button>
              <Button onClick={() => go('map')}>Map</Button>
              <Button onClick={() => open('journal')}>Journal</Button>
              <Button onClick={() => open('settings')}>Settings</Button>
              <Button onClick={() => open('help')}>Controls</Button>
              <Button onClick={() => { if (confirm('Restart the adventure from the beginning?')) { game.restart(); go('play'); } }}>Restart</Button>
              <Button onClick={() => { game.unstuck(); go('play'); }}>Unstuck</Button>
            </div>
            <Button onClick={() => { game.save(true); setStarted(false); go('menu'); }}>Main Menu</Button>
          </div>
        </Modal>
      )}

      {screen === 'map' && game && (
        <Modal title="Willowmere Valley" wide>
          <canvas
            ref={bigRef} width={900} height={900}
            className="mx-auto aspect-square w-full max-w-[min(100%,62vh)] cursor-crosshair rounded-xl"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const [x, z] = fromMap((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
              game.setWaypoint(x, z);
              refresh((n) => n + 1);
            }}
          />
          <div className="mt-2 text-center text-xs text-slate-300">
            Click to set or clear a waypoint. Gold line: mission route · Pink line: your waypoint · White dots: boats you know
          </div>
          {hud && <div className="mt-2 text-center text-sm"><b className="text-amber-200">{hud.mission.title}:</b> {hud.mission.text}</div>}
          <div className="mx-auto mt-3 w-40"><Button primary onClick={() => go('play')}>Close (M)</Button></div>
        </Modal>
      )}

      {screen === 'journal' && hud && (
        <Modal title="Traveller's Journal" wide>
          <div className="grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <h3 className="mb-1 font-serif text-amber-300">Fish log</h3>
              {Object.keys(hud.fishLog).length === 0 && <p className="text-slate-400">No catches yet.</p>}
              {Object.entries(hud.fishLog).map(([k, v]) => <div key={k}>{k} ×{v.n} <span className="text-slate-400">({v.best} cm)</span></div>)}
            </div>
            <div>
              <h3 className="mb-1 font-serif text-amber-300">Boats ({hud.boatsFound.length}/6)</h3>
              {[['row', 'Wooden Rowboat'], ['motor', 'Red Speedboat'], ['fishing', 'Fishing Skiff'], ['sail', 'Harbour Sailboat'], ['viking', 'Viking Longboat'], ['raft', 'River Raft']].map(([id, n]) => (
                <div key={id} className={hud.boatsFound.includes(id) ? '' : 'text-slate-500'}>{hud.boatsFound.includes(id) ? `✓ ${n}` : '? Unknown'}</div>
              ))}
            </div>
            <div>
              <h3 className="mb-1 font-serif text-amber-300">Progress</h3>
              <div>Gold: {hud.coins}</div><div>Crystals: {hud.crystals}/7</div><div>Locations: {hud.discovered.length}/{hud.places}</div>
              <div className="mt-2 text-slate-300">{hud.mission.title}<br /><span className="text-slate-400">{hud.mission.text}</span></div>
            </div>
          </div>
          <div className="mx-auto mt-4 w-40"><Button primary onClick={() => go(back.current)}>Back</Button></div>
        </Modal>
      )}

      {screen === 'settings' && settings && game && (
        <Modal title="Graphics & Performance" wide>
          <div className="space-y-4 text-sm">
            <section>
              <div className="mb-2 text-slate-300">Graphics preset</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(['low', 'balanced', 'high', 'ultra'] as const).map((preset) => (
                  <Button key={preset} primary={settings.preset === preset} onClick={() => apply({ preset })}>
                    {preset[0].toUpperCase() + preset.slice(1)}
                  </Button>
                ))}
              </div>
              <p className="mt-1 text-xs text-slate-400">Presets set starting values; the sliders below are saved as manual overrides. Frame-rate focus caps costly effects and detail even when higher manual values are selected.</p>
            </section>

            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {([
                ['Field of view', 'fov', 45, 85, 1],
                ['Reflection resolution', 'reflections', 0, 0.75, 0.05],
                ['Render resolution scale', 'renderScale', 0.5, 1, 0.05],
                ['Foliage animation density', 'foliageDensity', 0.2, 1, 0.05],
                ['Vegetation & object distance', 'objectDistance', 0.35, 1, 0.05],
                ['Shadow distance', 'shadowDistance', 24, 120, 4],
                ['Water shader quality', 'waterQuality', 0.25, 1, 0.05],
                ['Particle density', 'particles', 0.2, 1, 0.05],
                ['Camera distance', 'cameraDistance', 3, 12, 0.5],
                ['Look sensitivity', 'sensitivity', 0.3, 2.5, 0.1],
                ['Volume', 'volume', 0, 1, 0.05],
                ['Day length (minutes)', 'dayLength', 4, 48, 2],
              ] as const).map(([label, key, min, max, step]) => (
                <label key={key} className="block">
                  <div className="flex justify-between text-slate-300"><span>{label}</span><span>{settings[key].toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}</span></div>
                  <input type="range" min={min} max={max} step={step} value={settings[key]} onChange={(e) => apply({ [key]: Number(e.target.value) })} className="w-full accent-amber-400" />
                </label>
              ))}

              <label className="flex items-center justify-between gap-3">
                <span>Shadow quality</span>
                <select value={settings.shadowQuality} onChange={(e) => apply({ shadowQuality: Number(e.target.value) })} className="rounded-lg bg-slate-800 px-2 py-1">
                  <option value={0}>Off</option><option value={1}>Low</option><option value={2}>High</option><option value={3}>Ultra</option>
                </select>
              </label>
              <label className="flex items-center justify-between gap-3">
                <span>Camera view</span>
                <select value={settings.cameraView} onChange={(e) => apply({ cameraView: e.target.value as Settings['cameraView'] })} className="rounded-lg bg-slate-800 px-2 py-1">
                  <option value="third">Third person</option><option value="close">Close third person</option><option value="first">First person · hands visible</option>
                </select>
              </label>
            </div>

            <section className="space-y-2 border-t border-white/10 pt-3">
              <label className="flex items-center justify-between gap-3"><span>Bloom, light shafts & motion blur</span><input type="checkbox" checked={settings.effects} onChange={(e) => apply({ effects: e.target.checked })} className="h-5 w-5 accent-amber-400" /></label>
              <label className="flex items-center justify-between gap-3"><span>Ambient occlusion</span><input type="checkbox" checked={settings.ambientOcclusion} onChange={(e) => apply({ ambientOcclusion: e.target.checked })} className="h-5 w-5 accent-amber-400" /></label>
              <label className="flex items-center justify-between gap-3"><span>Anti-aliasing (4× render samples)</span><input type="checkbox" checked={settings.antiAliasing} onChange={(e) => apply({ antiAliasing: e.target.checked })} className="h-5 w-5 accent-amber-400" /></label>
              <label className="flex items-center justify-between gap-3"><span>Frame-rate focus (reduces costly effects)</span><input type="checkbox" checked={settings.performanceMode} onChange={(e) => apply({ performanceMode: e.target.checked })} className="h-5 w-5 accent-amber-400" /></label>
              <label className="flex items-center justify-between gap-3"><span>Show live performance monitor in game</span><input type="checkbox" checked={settings.showPerformanceMonitor} onChange={(e) => apply({ showPerformanceMonitor: e.target.checked })} className="h-5 w-5 accent-amber-400" /></label>
              <label className="flex items-center justify-between gap-3"><span>Changing weather</span><input type="checkbox" checked={settings.autoWeather} onChange={(e) => apply({ autoWeather: e.target.checked })} className="h-5 w-5 accent-amber-400" /></label>
            </section>

            <section className={`${panel} p-3`}>
              <div className="font-serif text-amber-200">Last active-play sample</div>
              {(() => {
                const stats = game.getPerformanceStats();
                return (
                  <>
                    <div className="mt-1 text-slate-200">{stats.fps === null ? 'Start playing to collect a stable FPS sample.' : `${stats.fps.toFixed(0)} FPS · ${stats.frameTimeMs!.toFixed(1)} ms/frame`}</div>
                    <div className="text-xs text-slate-400">{stats.renderer} · {stats.resolution} · {stats.preset}{stats.performanceMode ? ' · frame-rate focus' : ''}</div>
                    {stats.fps !== null && stats.fps < 30 && <div className="mt-1 text-xs text-amber-200">Frame rate is low on this configuration. Try Balanced or enable frame-rate focus.</div>}
                  </>
                );
              })()}
            </section>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex items-center justify-between gap-3">
                <span>Weather now</span>
                <select value={game.weatherName} onChange={(e) => { game.setWeather(e.target.value as WeatherName); refresh((n) => n + 1); }} className="rounded-lg bg-slate-800 px-2 py-1 capitalize">
                  {Object.keys(WEATHERS).map((w) => <option key={w}>{w}</option>)}
                </select>
              </label>
              <label className="block">
                <div className="text-slate-300">Time of day: {Math.floor(game.timeOfDay)}:00</div>
                <input type="range" min={0} max={23.5} step={0.5} value={game.timeOfDay} onChange={(e) => { game.setTime(Number(e.target.value)); refresh((n) => n + 1); }} className="w-full accent-amber-400" />
              </label>
            </div>
            <Button primary onClick={() => go(back.current)}>Back</Button>
          </div>
        </Modal>
      )}

      {screen === 'help' && (
        <Modal title="How to Play" wide>
          <div className="grid gap-4 text-sm sm:grid-cols-2">
            <div className="space-y-1">
              <h3 className="font-serif text-amber-300">Keyboard & mouse</h3>
              <div><b>WASD / Arrows</b> — move, steer, throttle</div>
              <div><b>Shift</b> — sprint · swim faster</div>
              <div><b>Space</b> — jump on foot, brake in a boat</div>
              <div><b>E</b> — talk, board, doors, sit, sleep, ride, use</div>
              <div><b>B</b> — your bag · <b>L</b> — lantern (once bought)</div>
              <div><b>1–9</b> — choose in shop and hotel menus</div>
              <div><b>F</b> — cast a fishing line · <b>X</b> cancel</div>
              <div><b>R</b> — repair your boat near a dock</div>
              <div><b>M</b> — map · <b>Esc / P</b> — pause</div>
              <div><b>Mouse</b> — click or drag to look, wheel to zoom</div>
            </div>
            <div className="space-y-1">
              <h3 className="font-serif text-amber-300">Touch</h3>
              <div>Left stick moves or steers (bicycles too). Drag the screen to look. ACTION uses things, 🎒 opens your bag. In boats use GO and BRAKE/REV.</div>
              <h3 className="pt-2 font-serif text-amber-300">Your adventure</h3>
              <div>Follow the gold route for missions, race the River Derby, fish, open chests, collect stars and crystals, and uncover the valley — some places are secret.</div>
              <div className="pt-1 text-slate-300">Or ignore the missions: stay at the Riverview Hotel, eat at the Copper Kettle, play darts at the Driftwood, cycle to Orchard Hollow or picnic in Bluebell Meadow.</div>
              <div className="pt-1 text-slate-300">For Everest, reach Base Camp, buy the in-game climbing permit and gear, hire the required Sherpa guide, and carry supplemental oxygen. Check in at each camp and acclimatize before continuing above Camp II.</div>
            </div>
          </div>
          <div className="mx-auto mt-4 w-40"><Button primary onClick={() => go(back.current)}>Back</Button></div>
        </Modal>
      )}
    </div>
  );
}
