import { useEffect, useRef, useState, type PointerEvent as RPE } from 'react';
import type { Game, Hud } from '../game/game';

export const panel = 'rounded-2xl border border-white/15 bg-slate-950/55 backdrop-blur-md shadow-xl';

const ordinal = (n: number) => ['1st', '2nd', '3rd', '4th'][n - 1] ?? `${n}th`;

export function HudView({ hud, game, touch, minimapRef, onMap, onPause }: {
  hud: Hud; game: Game; touch: boolean; minimapRef: (c: HTMLCanvasElement | null) => void; onMap: () => void; onPause: () => void;
}) {
  const f = hud.fishing;
  return (
    <div className="pointer-events-none absolute inset-0 select-none text-white">
      {/* mission + status */}
      <div className="absolute left-2 top-2 flex max-w-[54vw] flex-col gap-2 sm:left-4 sm:top-4 sm:max-w-sm">
        <div className={`${panel} px-3 py-2 sm:px-4 sm:py-3`}>
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">Mission</div>
          <div className="font-serif text-sm leading-tight sm:text-lg">{hud.mission.title}</div>
          <div className="mt-0.5 hidden text-xs text-slate-300 sm:block">{hud.mission.text}</div>
          {hud.mission.dist !== null && <div className="mt-1 text-xs text-amber-200">◈ {hud.mission.dist} m</div>}
        </div>
        <div className={`${panel} flex gap-3 px-3 py-1.5 text-xs sm:text-sm`}>
          <span title="Gold">🪙 {hud.coins}</span>
          <span title="Crystals">💎 {hud.crystals}/7</span>
          <span title="Locations">🧭 {hud.found}/{hud.places}</span>
          <span title="Fish caught">🐟 {hud.fishCount}</span>
        </div>
      </div>

      {hud.boost && <div className={`${panel} absolute left-2 top-36 px-3 py-1 text-xs text-emerald-200 sm:left-4 sm:top-44`}>⚡ {hud.boost.name} · {hud.boost.t}s</div>}
      {hud.climbing && (
        <div className={`${panel} absolute bottom-28 left-1/2 w-64 -translate-x-1/2 px-4 py-2 text-center`}>
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-sky-100">
            <span>Everest ascent</span><span>{hud.altitude.toLocaleString()} m</span>
          </div>
          <div className="mt-1 text-[10px] text-slate-300">{hud.guide ? 'Nima · Sherpa guide' : 'Guide required'}</div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/15">
            <div className={`h-full ${hud.stamina > 0.35 ? 'bg-sky-300' : 'bg-rose-400'}`} style={{ width: `${hud.stamina * 100}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-slate-300"><span>Supplemental oxygen</span><span>{Math.round(hud.oxygen * 100)}%</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
            <div className={`h-full ${hud.oxygen > 0.35 ? 'bg-cyan-300' : 'bg-rose-400'}`} style={{ width: `${hud.oxygen * 100}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-slate-300"><span>Altitude illness</span><span>{Math.round(hud.altitudeSickness * 100)}%</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
            <div className={`h-full ${hud.altitudeSickness < 0.65 ? 'bg-emerald-300' : 'bg-rose-400'}`} style={{ width: `${hud.altitudeSickness * 100}%` }} />
          </div>
          <div className="mt-1 text-[10px] text-slate-300">
            {hud.stamina < 0.2 ? 'Exhausted — rest at camp' : hud.altitudeSickness >= 0.65 ? 'Severe symptoms — Nima requires descent' : hud.oxygen <= 0 && hud.altitude > 7000 ? 'Oxygen exhausted — return to Camp IV' : `Acclimatization ${Math.round(hud.acclimatization * 100)}% · follow the fixed lines`}
          </div>
        </div>
      )}

      {/* minimap */}
      <div className="absolute right-2 top-2 flex flex-col items-end gap-1.5 sm:right-4 sm:top-4">
        <button onClick={onMap} className="pointer-events-auto rounded-full border-2 border-amber-200/70 shadow-2xl" aria-label="Open map">
          <canvas ref={minimapRef} width={360} height={360} className="h-28 w-28 rounded-full sm:h-44 sm:w-44 [@media(max-height:500px)]:!h-24 [@media(max-height:500px)]:!w-24" />
        </button>
        <div className={`${panel} px-3 py-1 text-right text-[11px] sm:text-xs`}>
          <div className="font-serif text-sm text-amber-100">{hud.place}</div>
          <div className="text-slate-300">{hud.time} · <span className="capitalize">{hud.weather}</span></div>
          <div className="text-slate-400 [@media(max-height:500px)]:hidden">X {hud.pos[0]} · Y {hud.pos[1]} · Z {hud.pos[2]}</div>
          {game.settings.showPerformanceMonitor && (
            <div className={`[@media(max-height:500px)]:hidden ${!hud.fpsStable ? 'text-slate-400' : hud.fps > 45 ? 'text-emerald-300' : hud.fps > 27 ? 'text-amber-300' : 'text-rose-400'}`}>
              {hud.fpsStable ? `${hud.fps} FPS · ${hud.frameTimeMs.toFixed(1)} ms · ${hud.preset} · ${hud.calls} calls` : 'Measuring active gameplay…'}
            </div>
          )}
        </div>
        <button onClick={onPause} className={`${panel} pointer-events-auto px-3 py-1.5 text-xs [@media(max-height:500px)]:fixed [@media(max-height:500px)]:right-32 [@media(max-height:500px)]:top-2`}>❚❚ Menu</button>
      </div>

      {/* race */}
      {hud.race && (
        <div className="absolute left-1/2 top-24 -translate-x-1/2 text-center sm:top-4">
          <div className={`${panel} flex gap-4 px-5 py-2`}>
            <div><div className="text-[10px] uppercase text-slate-400">Place</div><div className="font-serif text-2xl text-amber-300">{ordinal(hud.race.place)}</div></div>
            <div><div className="text-[10px] uppercase text-slate-400">Gate</div><div className="font-serif text-2xl">{hud.race.checkpoint}/{hud.race.total}</div></div>
            <div><div className="text-[10px] uppercase text-slate-400">Time</div><div className="font-serif text-2xl tabular-nums">{hud.race.time.toFixed(1)}</div></div>
          </div>
          {hud.race.countdown > 0 && <div className="mt-6 font-serif text-7xl font-bold drop-shadow-lg">{Math.ceil(hud.race.countdown)}</div>}
        </div>
      )}

      {hud.toast && (
        <div key={hud.toast.id} className="toast absolute left-1/2 top-[20%] w-max max-w-[90vw] -translate-x-1/2 text-center">
          <div className="font-serif text-2xl font-semibold text-amber-200 drop-shadow-[0_2px_8px_rgba(0,0,0,.9)] sm:text-3xl">{hud.toast.title}</div>
          <div className="text-sm text-white drop-shadow-[0_1px_4px_rgba(0,0,0,.9)]">{hud.toast.sub}</div>
        </div>
      )}

      {/* boat gauge */}
      {hud.boat && (
        <div className={`${panel} absolute bottom-48 right-2 w-44 px-4 py-3 sm:bottom-4 sm:right-4 ${touch ? 'scale-90 sm:!bottom-44 [@media(max-height:500px)]:!bottom-2 [@media(max-height:500px)]:!right-40' : ''}`}>
          <div className="truncate text-[11px] uppercase tracking-wider text-slate-300">{hud.boat.name}</div>
          <div className="font-serif text-4xl tabular-nums">{hud.boat.speed.toFixed(0)}<span className="ml-1 text-sm text-slate-400">km/h</span></div>
          <div className="mt-1 flex items-center justify-between text-[10px] uppercase text-slate-400"><span>Hull</span><span>{hud.boat.condition.toFixed(0)}%</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-white/15">
            <div className={`h-full ${hud.boat.condition > 60 ? 'bg-emerald-400' : hud.boat.condition > 30 ? 'bg-amber-400' : 'bg-rose-500'}`} style={{ width: `${hud.boat.condition}%` }} />
          </div>
        </div>
      )}

      {hud.dialog && (
        <div className={`${panel} absolute bottom-52 left-1/2 w-[min(92vw,34rem)] -translate-x-1/2 px-5 py-3 sm:bottom-28`}>
          <div className="font-serif text-amber-300">{hud.dialog.name}</div>
          <div className="text-sm leading-relaxed sm:text-base">{hud.dialog.text}</div>
        </div>
      )}

      {f && (
        <div className={`${panel} absolute bottom-52 left-1/2 w-72 -translate-x-1/2 px-4 py-3 text-center sm:bottom-24`}>
          {f.state === 'cast' && <div>Casting…</div>}
          {f.state === 'wait' && <div>Waiting for a bite… <span className="block text-xs text-slate-400">{touch ? 'Tap Action' : 'Press E'} to reel in</span></div>}
          {f.state === 'bite' && <div className="animate-pulse font-serif text-2xl text-amber-300">BITE! {touch ? 'Tap Action!' : 'Press E!'}</div>}
          {f.state === 'reel' && (
            <>
              <div className="mb-1 text-xs">Hold {touch ? 'Action' : 'E / Space'} to raise tension — keep it in the green</div>
              <div className="relative h-4 overflow-hidden rounded-full bg-white/15">
                <div className="absolute inset-y-0 bg-emerald-400/60" style={{ left: `${(f.zone - 0.17) * 100}%`, width: '34%' }} />
                <div className="absolute inset-y-0 w-1.5 bg-white" style={{ left: `calc(${f.tension * 100}% - 3px)` }} />
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full bg-sky-400" style={{ width: `${f.progress * 100}%` }} /></div>
            </>
          )}
        </div>
      )}

      {hud.note && !hud.dialog && !hud.menu && (
        <div className={`${panel} absolute bottom-52 left-1/2 w-[min(92vw,34rem)] -translate-x-1/2 px-5 py-3 sm:bottom-28`}>
          {hud.note.name && <div className="font-serif text-amber-300">{hud.note.name}</div>}
          <div className="text-sm leading-relaxed sm:text-base">{hud.note.text}</div>
        </div>
      )}

      {hud.darts && (
        <div className={`${panel} absolute bottom-56 left-1/2 w-72 -translate-x-1/2 px-4 py-3 text-center sm:bottom-28`}>
          <div className="flex justify-between text-xs"><span>Darts left: {hud.darts.throws}</span><span className="text-amber-200">{hud.darts.last}</span><span>Score: {hud.darts.score}</span></div>
          <div className="relative mt-2 h-4 overflow-hidden rounded-full bg-white/15">
            <div className="absolute inset-y-0 left-[42%] w-[16%] bg-emerald-400/50" />
            <div className="absolute inset-y-0 left-[47%] w-[6%] bg-rose-500" />
            <div className="absolute inset-y-0 w-1.5 bg-white" style={{ left: `calc(${50 + hud.darts.needle * 48}% - 3px)` }} />
          </div>
          <div className="mt-1 text-[11px] text-slate-300">{hud.darts.throws ? 'Throw when the marker is in the centre' : hud.darts.score >= 60 ? 'Great round! +10 gold' : 'Score 60 to win 10 gold'}</div>
        </div>
      )}

      {hud.prompt && !f && !hud.menu && (
        <div className={`${panel} absolute bottom-40 left-1/2 w-max max-w-[92vw] -translate-x-1/2 px-4 py-2 text-sm sm:bottom-12`}>
          {!touch && <kbd className="mr-2 rounded bg-amber-300 px-2 py-0.5 font-bold text-slate-900">E</kbd>}
          {hud.prompt}
        </div>
      )}

      {!touch && (
        <div className="absolute bottom-3 left-4 hidden text-[11px] text-white/70 drop-shadow md:block">
          WASD move · Shift sprint · Space {hud.mode === 'boat' || hud.riding ? 'brake' : 'jump'} · E interact · F fish · B bag · L lantern · M map · Esc pause · Drag / click for mouse look · Wheel zoom
        </div>
      )}
      {!hud.menu && <button onClick={() => game.input.press('KeyB')} className={`${panel} pointer-events-auto absolute left-2 top-28 px-3 py-1.5 text-xs sm:left-auto sm:right-4 sm:top-[22rem] [@media(max-height:500px)]:!left-auto [@media(max-height:500px)]:!right-52 [@media(max-height:500px)]:!top-2`}>🎒 Bag</button>}
      {touch && !hud.menu && <TouchControls game={game} mode={hud.mode} />}

      {hud.menu && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-slate-950/25 p-3">
          <div className={`${panel} max-h-full w-full max-w-md overflow-y-auto !bg-slate-950/80 p-4`}>
            <div className="text-center font-serif text-xl text-amber-200">{hud.menu.title}</div>
            <div className="mb-3 mt-1 text-center text-xs text-slate-300">{hud.menu.text}</div>
            <div className="flex flex-col gap-1.5">
              {hud.menu.options.map((o, i) => (
                <button key={o.label} disabled={o.disabled} onClick={() => game.chooseMenu(i)} className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-left text-sm hover:bg-white/15 disabled:opacity-40">
                  {!touch && i < 9 && <kbd className="mr-2 text-amber-300">{i + 1}</kbd>}{o.label}
                  {o.detail && <span className="block text-[11px] text-slate-400">{o.detail}</span>}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {hud.fade > 0 && <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: hud.fade }} />}
    </div>
  );
}

function TouchControls({ game, mode }: { game: Game; mode: Hud['mode'] }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const id = useRef<number | null>(null);
  const boat = mode === 'boat';
  // buttons swap between walking and boating: release anything still held
  useEffect(() => {
    game.input.stickY = 0;
    game.input.held.sprint = game.input.held.jump = false;
  }, [boat, game]);
  const move = (e: RPE<HTMLDivElement>) => {
    if (id.current !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width * 0.36);
    let y = (e.clientY - r.top - r.height / 2) / (r.height * 0.36);
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    setKnob({ x, y });
    game.input.stickX = x;
    if (!boat) game.input.stickY = y;
  };
  const end = () => {
    id.current = null;
    setKnob({ x: 0, y: 0 });
    game.input.stickX = 0;
    if (!boat) game.input.stickY = 0;
  };
  const hold = (on: () => void, off?: () => void) => ({
    onPointerDown: (e: RPE) => { e.currentTarget.setPointerCapture(e.pointerId); on(); },
    onPointerUp: off, onPointerCancel: off, onLostPointerCapture: off,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  const btn = 'pointer-events-auto flex touch-none items-center justify-center rounded-full border border-white/30 bg-slate-950/55 [@media(max-height:500px)]:!h-14 [@media(max-height:500px)]:!w-14 text-xs font-bold backdrop-blur active:bg-amber-400/80 active:text-slate-900';
  return (
    <>
      <div
        className="pointer-events-auto absolute bottom-6 left-5 h-32 w-32 [@media(max-height:500px)]:!bottom-3 touch-none rounded-full border border-white/25 bg-slate-950/35"
        onPointerDown={(e) => { id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
        onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      >
        <div className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full bg-white/70" style={{ transform: `translate(calc(-50% + ${knob.x * 40}px), calc(-50% + ${knob.y * 40}px))` }} />
      </div>
      <div className="absolute bottom-6 right-4 grid grid-cols-2 gap-2">
        <button className={`${btn} h-16 w-16`} {...hold(() => game.input.press('KeyF'))}>FISH</button>
        <button className={`${btn} h-16 w-16 !bg-amber-500/70`} {...hold(() => { game.input.press('KeyE'); game.input.keys.add('KeyE'); }, () => game.input.keys.delete('KeyE'))}>ACTION</button>
        {boat ? (
          <>
            <button className={`${btn} h-16 w-16`} {...hold(() => { game.input.stickY = 1; }, () => { game.input.stickY = 0; })}>BRAKE<br />REV</button>
            <button className={`${btn} h-16 w-16 !bg-emerald-600/70`} {...hold(() => { game.input.stickY = -1; }, () => { game.input.stickY = 0; })}>GO ▲</button>
          </>
        ) : (
          <>
            <button className={`${btn} h-16 w-16`} {...hold(() => { game.input.held.sprint = true; }, () => { game.input.held.sprint = false; })}>RUN</button>
            <button className={`${btn} h-16 w-16`} {...hold(() => { game.input.press('Space'); game.input.held.jump = true; }, () => { game.input.held.jump = false; })}>JUMP</button>
          </>
        )}
      </div>
    </>
  );
}
