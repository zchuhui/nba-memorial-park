import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { pickLocale, type Exhibit, type Locale, type ZoneManifest } from "@nba-memorial/contracts";
import { ManifestRepository, ResourceDiagnostics, type ResourceSnapshot } from "@nba-memorial/world-engine";
import { AudioDirector } from "./world/AudioDirector";
import { setMovement, type MovementDirection } from "./world/controls";

const WorldExperience = lazy(() =>
  import("./world/WorldExperience").then((module) => ({ default: module.WorldExperience })),
);

const CHECKPOINT_KEY = "memorial-park-graybox-checkpoint";
const initialResources: ResourceSnapshot = { active: 0, acquired: 0, disposed: 0, scopes: 0 };

function supportsWebGL2(): boolean {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

interface StoryPanelProps {
  exhibit: Exhibit;
  locale: Locale;
  audio: AudioDirector;
  onClose: () => void;
  onComplete: () => void;
}

function StoryPanel({ exhibit, locale, audio, onClose, onComplete }: StoryPanelProps) {
  const [startedAt, setStartedAt] = useState<number>();
  const [elapsed, setElapsed] = useState(0);
  const [completed, setCompleted] = useState(false);
  const cues = exhibit.story.cues;
  const currentCue = [...cues].reverse().find((cue) => cue.at <= elapsed) ?? cues[0]!;

  useEffect(() => {
    if (startedAt === undefined || completed) return;
    const timer = window.setInterval(() => {
      const nextElapsed = (performance.now() - startedAt) / 1000;
      setElapsed(nextElapsed);
      if (nextElapsed >= exhibit.story.durationSeconds) {
        setCompleted(true);
        onComplete();
        audio.stopNarration();
      }
    }, 120);
    return () => window.clearInterval(timer);
  }, [audio, completed, exhibit.story.durationSeconds, onComplete, startedAt]);

  useEffect(() => () => audio.stopNarration(), [audio]);

  const start = async () => {
    await audio.enable();
    setStartedAt(performance.now());
    setElapsed(0);
    audio.speak(cues.map((cue) => pickLocale(cue.text, locale)).join(" "), locale);
  };

  const finishNow = () => {
    setCompleted(true);
    onComplete();
    audio.stopNarration();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="story-heading">
      <article className="story-panel">
        <div className="story-kicker">灰盒展品 · PLACEHOLDER</div>
        <h2 id="story-heading">{pickLocale(exhibit.story.heading, locale)}</h2>
        <p className="story-description">
          这是用于验证叙事节奏、字幕同步和用户手势音频解锁的占位内容，不代表任何球星或联盟的正式资料。
        </p>

        <div className="caption-stage" aria-live="polite">
          <span>{startedAt === undefined ? "准备好后开启占位旁白" : pickLocale(currentCue.text, locale)}</span>
        </div>

        <div className="story-progress" aria-label="叙事进度">
          <span style={{ width: `${Math.min(100, (elapsed / exhibit.story.durationSeconds) * 100)}%` }} />
        </div>

        <div className="story-actions">
          {startedAt === undefined && <button className="primary-button" onClick={() => void start()}>开启声音并播放</button>}
          {startedAt !== undefined && !completed && <button className="secondary-button" onClick={finishNow}>完成本段</button>}
          {completed && <span className="completion-badge">✓ 恢复点已保存</span>}
          <button className="text-button" onClick={onClose}>返回展厅</button>
        </div>
      </article>
    </div>
  );
}

function TouchControls() {
  const bind = (direction: MovementDirection) => ({
    onPointerDown: () => setMovement(direction, true),
    onPointerUp: () => setMovement(direction, false),
    onPointerCancel: () => setMovement(direction, false),
    onPointerLeave: () => setMovement(direction, false),
  });

  return (
    <div className="touch-controls" aria-label="触屏移动控制">
      <button className="touch-forward" aria-label="向前" {...bind("forward")}>↑</button>
      <button className="touch-left" aria-label="向左" {...bind("left")}>←</button>
      <button className="touch-back" aria-label="向后" {...bind("backward")}>↓</button>
      <button className="touch-right" aria-label="向右" {...bind("right")}>→</button>
    </div>
  );
}

function TwoDimensionalGuide({ manifest, locale, onNavigate, onExhibit }: {
  manifest: ZoneManifest;
  locale: Locale;
  onNavigate: (zoneId: string) => void;
  onExhibit: () => void;
}) {
  const exit = manifest.zone.exits[0];
  const exhibit = manifest.zone.exhibits[0];
  return (
    <section className="two-d-guide" aria-label="二维内容导览">
      <div className="two-d-visual" aria-hidden="true"><span>24</span></div>
      <div>
        <div className="eyebrow">2D ACCESSIBLE GUIDE</div>
        <h2>{pickLocale(manifest.zone.title, locale)}</h2>
        <p>当前设备或用户设置使用二维导览。内容、字幕和恢复点与三维体验共用同一份 manifest。</p>
        <div className="two-d-actions">
          {exhibit && <button className="primary-button" onClick={onExhibit}>{pickLocale(exhibit.prompt, locale)}</button>}
          {exit && <button className="secondary-button" onClick={() => onNavigate(exit.to)}>前往下一空间</button>}
        </div>
      </div>
    </section>
  );
}

export default function App() {
  const repository = useMemo(() => new ManifestRepository(), []);
  const diagnostics = useMemo(() => new ResourceDiagnostics(), []);
  const audio = useMemo(() => new AudioDirector(), []);
  const [manifest, setManifest] = useState<ZoneManifest>();
  const [status, setStatus] = useState<"booting" | "ready" | "transitioning" | "error">("booting");
  const [error, setError] = useState("");
  const [runtimeMessage, setRuntimeMessage] = useState("正在建立渲染基线…");
  const [resources, setResources] = useState(initialResources);
  const [nearExit, setNearExit] = useState(false);
  const [nearExhibit, setNearExhibit] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [storyCompleted, setStoryCompleted] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [locale, setLocale] = useState<Locale>("zh-CN");
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [twoDimensional, setTwoDimensional] = useState(() => !supportsWebGL2());

  useEffect(() => diagnostics.subscribe(setResources), [diagnostics]);
  useEffect(() => () => audio.dispose(), [audio]);

  useEffect(() => {
    const controller = new AbortController();
    const boot = async () => {
      try {
        const world = await repository.loadWorld(controller.signal);
        const saved = window.localStorage.getItem(CHECKPOINT_KEY);
        const resumeZone = saved && world.zones.some((zone) => zone.id === saved) ? saved : world.entryZoneId;
        const initialManifest = await repository.loadZone(resumeZone, controller.signal);
        setManifest(initialManifest);
        setStatus("ready");
        setRuntimeMessage(saved ? "已从最近恢复点继续。" : "世界 manifest 已校验，灰盒体验就绪。");
      } catch (reason) {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "无法加载世界 manifest");
        setStatus("error");
      }
    };
    void boot();
    return () => controller.abort();
  }, [repository]);

  const openExhibit = useCallback(() => {
    if (!manifest?.zone.exhibits[0]) return;
    if (document.pointerLockElement) document.exitPointerLock();
    setStoryOpen(true);
  }, [manifest]);

  const enterZone = useCallback(async (zoneId: string) => {
    if (status === "transitioning") return;
    setStatus("transitioning");
    setNearExit(false);
    setNearExhibit(false);
    setTourActive(false);
    const startedAt = performance.now();
    try {
      const nextManifest = await repository.loadZone(zoneId);
      await delay(Math.max(0, 520 - (performance.now() - startedAt)));
      setManifest(nextManifest);
      window.localStorage.setItem(CHECKPOINT_KEY, zoneId);
      setRuntimeMessage(`${nextManifest.zone.id} 已加载 · release ${nextManifest.releaseId}`);
      setStatus("ready");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Zone 加载失败");
      setStatus("error");
    }
  }, [repository, status]);

  const prefetch = useCallback((zoneId: string) => {
    if (repository.hasZone(zoneId)) return;
    setRuntimeMessage(`正在预加载 ${zoneId}…`);
    void repository.loadZone(zoneId)
      .then(() => setRuntimeMessage(`${zoneId} critical manifest 已预加载。`))
      .catch((reason: unknown) => setRuntimeMessage(`预加载失败：${reason instanceof Error ? reason.message : "未知错误"}`));
  }, [repository]);

  const completeStory = useCallback(() => {
    setStoryCompleted(true);
    window.localStorage.setItem(CHECKPOINT_KEY, "memorial-gallery");
  }, []);

  const toggleAudio = async () => {
    await audio.enable();
    setAudioEnabled(true);
  };

  const handleAction = useCallback(() => {
    if (!manifest) return;
    if (nearExhibit && manifest.zone.exhibits[0]) {
      openExhibit();
      return;
    }
    const exit = manifest.zone.exits[0];
    if (nearExit && exit) void enterZone(exit.to);
  }, [enterZone, manifest, nearExhibit, nearExit, openExhibit]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "KeyE" && !storyOpen) handleAction();
      if (event.code === "Escape" && storyOpen) setStoryOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleAction, storyOpen]);

  if (status === "booting" || !manifest) {
    return <main className="loading-screen"><div className="loading-mark">24</div><p>正在校验世界清单…</p></main>;
  }

  if (status === "error") {
    return (
      <main className="loading-screen error-screen">
        <div className="eyebrow">LOAD FAILURE</div>
        <h1>灰盒体验未能启动</h1>
        <p>{error}</p>
        <button className="primary-button" onClick={() => window.location.reload()}>重新加载</button>
      </main>
    );
  }

  const exit = manifest.zone.exits[0];
  const exhibit = manifest.zone.exhibits[0];
  const autoTarget = tourActive
    ? manifest.zone.id === "park-entry"
      ? exit?.position
      : ([0, 1, -0.8] as [number, number, number])
    : undefined;

  const onTourReached = () => {
    if (manifest.zone.id === "park-entry" && exit) {
      void enterZone(exit.to);
    } else {
      setTourActive(false);
      openExhibit();
    }
  };

  return (
    <main className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <span className="brand-mark">24</span>
          <span><b>传奇纪念公园</b><small>GRAYBOX / RELEASE 001</small></span>
        </div>
        <nav aria-label="体验设置">
          <button className="chip" onClick={() => setLocale(locale === "zh-CN" ? "en-US" : "zh-CN")}>{locale === "zh-CN" ? "EN" : "中文"}</button>
          <button className="chip" aria-pressed={reducedMotion} onClick={() => setReducedMotion((value) => !value)}>减少运动</button>
          <button className="chip" aria-pressed={twoDimensional} onClick={() => setTwoDimensional((value) => !value)}>{twoDimensional ? "进入 3D" : "2D 导览"}</button>
        </nav>
      </header>

      <section className="world-stage" aria-label={pickLocale(manifest.zone.title, locale)}>
        {twoDimensional ? (
          <TwoDimensionalGuide manifest={manifest} locale={locale} onNavigate={(zoneId) => void enterZone(zoneId)} onExhibit={openExhibit} />
        ) : (
          <Suspense fallback={<div className="canvas-loading">正在加载 3D 运行时…</div>}>
            <WorldExperience
              manifest={manifest}
              diagnostics={diagnostics}
              autoTarget={autoTarget}
              reducedMotion={reducedMotion}
              onNearExit={setNearExit}
              onNearExhibit={setNearExhibit}
              onPrefetch={prefetch}
              onTourReached={onTourReached}
              onExhibitOpen={openExhibit}
              onRuntimeMessage={setRuntimeMessage}
            />
          </Suspense>
        )}
      </section>

      <aside className="zone-card">
        <div className="eyebrow">CURRENT ZONE</div>
        <h1>{pickLocale(manifest.zone.title, locale)}</h1>
        <p>{manifest.zone.id === "park-entry" ? "穿过发光门廊，进入第一座占位纪念展厅。" : "靠近中央雕塑，验证叙事、字幕和声音链路。"}</p>
        <div className="zone-actions">
          <button className="primary-button" aria-pressed={tourActive} onClick={() => setTourActive((value) => !value)}>{tourActive ? "暂停导览" : "开始自动导览"}</button>
          {!audioEnabled && <button className="secondary-button" onClick={() => void toggleAudio()}>开启环境声</button>}
        </div>
        <div className="controls-hint"><kbd>WASD</kbd> 移动 · 拖动/鼠标观察 · <kbd>E</kbd> 交互</div>
      </aside>

      <aside className="runtime-card" aria-live="polite">
        <div><span className="status-dot" />{runtimeMessage}</div>
        <dl>
          <div><dt>资源</dt><dd>{resources.active} active</dd></div>
          <div><dt>释放</dt><dd>{resources.disposed}</dd></div>
          <div><dt>版本</dt><dd>{manifest.worldVersion}</dd></div>
        </dl>
      </aside>

      {!twoDimensional && <TouchControls />}

      {(nearExit || nearExhibit) && (
        <button className="interaction-prompt" onClick={handleAction}>
          <span>E</span>{nearExhibit && exhibit ? pickLocale(exhibit.prompt, locale) : "进入下一空间"}
        </button>
      )}

      {storyCompleted && !storyOpen && <div className="saved-toast">✓ 本段已完成，恢复点已保存</div>}

      {status === "transitioning" && (
        <div className="transition-screen" role="status">
          <div className="transition-line" />
          <span>正在穿过纪念门廊</span>
          <small>校验 release 与 Zone 资源…</small>
        </div>
      )}

      {storyOpen && exhibit && (
        <StoryPanel exhibit={exhibit} locale={locale} audio={audio} onClose={() => setStoryOpen(false)} onComplete={completeStory} />
      )}
    </main>
  );
}
