import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { pickLocale, type AthleteCatalog, type AthleteVenue, type Exhibit, type Locale, type ZoneManifest } from "@nba-memorial/contracts";
import { ManifestRepository, ResourceDiagnostics, type ResourceSnapshot } from "@nba-memorial/world-engine";
import { AudioDirector } from "./world/AudioDirector";
import { setMovement, type MovementDirection } from "./world/controls";

const WorldExperience = lazy(() =>
  import("./world/WorldExperience").then((module) => ({ default: module.WorldExperience })),
);

const CHECKPOINT_KEY = "nba-legends-park-checkpoint";
const COMPLETED_EXHIBITS_KEY = "kobe-hall-completed-exhibits";
const MEMORIAL_LIGHTS_KEY = "kobe-memorial-lights";
const MEMORIAL_FLOWERS_KEY = "kobe-memorial-flowers";
const MEMORIAL_MESSAGES_KEY = "kobe-memorial-pending-messages";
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

function readCompletedExhibits(): Set<string> {
  try {
    const value = JSON.parse(window.localStorage.getItem(COMPLETED_EXHIBITS_KEY) ?? "[]");
    return new Set(Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
  } catch {
    return new Set();
  }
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
        <div className="story-kicker">科比主题展品 · KOBE LEGACY</div>
        <h2 id="story-heading">{pickLocale(exhibit.story.heading, locale)}</h2>
        <p className="story-description">{pickLocale(exhibit.story.description, locale)}</p>

        <div className="caption-stage" aria-live="polite">
          <span>{startedAt === undefined ? "准备好后开启科比篇章" : pickLocale(currentCue.text, locale)}</span>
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

function MemorialPanel({ exhibit, locale, onClose }: { exhibit: Exhibit; locale: Locale; onClose: () => void }) {
  const [lights, setLights] = useState(() => Number(window.localStorage.getItem(MEMORIAL_LIGHTS_KEY) ?? 0));
  const [flowers, setFlowers] = useState(() => Number(window.localStorage.getItem(MEMORIAL_FLOWERS_KEY) ?? 0));
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const leaveLight = () => {
    const next = lights + 1;
    setLights(next);
    window.localStorage.setItem(MEMORIAL_LIGHTS_KEY, String(next));
  };
  const leaveFlowers = () => {
    const next = flowers + 1;
    setFlowers(next);
    window.localStorage.setItem(MEMORIAL_FLOWERS_KEY, String(next));
  };
  const submitMessage = (event: FormEvent) => {
    event.preventDefault();
    const text = message.trim();
    if (!text) return;
    const existing = JSON.parse(window.localStorage.getItem(MEMORIAL_MESSAGES_KEY) ?? "[]") as unknown[];
    existing.push({ id: crypto.randomUUID(), text: text.slice(0, 240), status: "pending", submittedAt: new Date().toISOString() });
    window.localStorage.setItem(MEMORIAL_MESSAGES_KEY, JSON.stringify(existing));
    setMessage("");
    setSubmitted(true);
  };

  return (
    <div className="modal-backdrop memorial-backdrop" role="dialog" aria-modal="true" aria-labelledby="memorial-heading">
      <article className="story-panel memorial-panel">
        <div className="story-kicker">QUIET REMEMBRANCE · 无自动音乐</div>
        <h2 id="memorial-heading">{pickLocale(exhibit.story.heading, locale)}</h2>
        <p className="story-description">{pickLocale(exhibit.story.description, locale)}</p>
        <div className="memorial-actions">
          <button className="memorial-offering" onClick={leaveLight}><span aria-hidden="true">◉</span><b>点亮一盏灯</b><small>{lights} 盏本地纪念灯</small></button>
          <button className="memorial-offering" onClick={leaveFlowers}><span aria-hidden="true">✦</span><b>献上一束花</b><small>{flowers} 束本地纪念花</small></button>
        </div>
        <form className="memorial-message" onSubmit={submitMessage}>
          <label htmlFor="memorial-message">留下一句话 <small>提交后进入待审核队列</small></label>
          <textarea id="memorial-message" maxLength={240} value={message} onChange={(event) => { setMessage(event.target.value); setSubmitted(false); }} placeholder="写下你的记忆或感谢…" />
          <div><span>{message.length}/240</span><button className="secondary-button" type="submit">提交审核</button></div>
          {submitted && <p className="moderation-note" role="status">✓ 已加入本地待审核队列；接入后端审核服务后才会公开展示。</p>}
        </form>
        <button className="text-button" onClick={onClose}>安静离开</button>
      </article>
    </div>
  );
}

function AthleteDirectory({ catalog, locale, onSelect }: {
  catalog: AthleteCatalog;
  locale: Locale;
  onSelect: (athlete: AthleteVenue) => void;
}) {
  const statusText: Record<AthleteVenue["status"], string> = {
    open: "已开放",
    building: "制作中",
    planned: "已规划",
  };
  return (
    <aside className="athlete-directory" aria-label="NBA 巨星展馆目录">
      <div className="directory-heading">
        <span><b>巨星展馆</b><small>{catalog.athletes.length} LEGENDS</small></span>
        <em>科比馆首发</em>
      </div>
      <div className="athlete-grid">
        {catalog.athletes.map((athlete) => (
          <button
            key={athlete.id}
            className={`athlete-card athlete-card--${athlete.status}`}
            style={{ "--athlete-accent": athlete.accent } as CSSProperties}
            onClick={() => onSelect(athlete)}
          >
            <span className="athlete-number">{athlete.number ?? "·"}</span>
            <span className="athlete-copy">
              <b>{pickLocale(athlete.displayName, locale)}</b>
              <small>{pickLocale(athlete.legacy, locale)}</small>
            </span>
            <span className="athlete-status">{statusText[athlete.status]}</span>
          </button>
        ))}
      </div>
    </aside>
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

function TwoDimensionalGuide({ manifest, locale, completed, onNavigate, onExhibit }: {
  manifest: ZoneManifest;
  locale: Locale;
  completed: Set<string>;
  onNavigate: (zoneId: string) => void;
  onExhibit: (exhibitId: string) => void;
}) {
  const exit = manifest.zone.exits[0];
  const sections = ["timeline", "championships", "spirit", "memorial"] as const;
  const sectionLabels = { timeline: "生涯时间长廊", championships: "五冠荣誉", spirit: "精神与故事", memorial: "纪念空间" };
  return (
    <section className="two-d-guide" aria-label="二维内容导览">
      <div className="two-d-visual" aria-hidden="true"><span>24</span></div>
      <div>
        <div className="eyebrow">2D ACCESSIBLE GUIDE</div>
        <h2>{pickLocale(manifest.zone.title, locale)}</h2>
        <p>当前设备或用户设置使用二维导览。内容、字幕和恢复点与三维体验共用同一份 manifest。</p>
        <div className="two-d-chapters">
          {sections.map((section) => {
            const exhibits = manifest.zone.exhibits.filter((exhibit) => exhibit.section === section);
            if (exhibits.length === 0) return null;
            return <section key={section}><h3>{sectionLabels[section]}</h3><div>{exhibits.map((exhibit) => {
              const locked = Boolean(exhibit.unlockAfter && !completed.has(exhibit.unlockAfter));
              return <button key={exhibit.id} disabled={locked} onClick={() => onExhibit(exhibit.id)}><span>{completed.has(exhibit.id) ? "✓" : locked ? "锁" : exhibit.order}</span>{pickLocale(exhibit.title, locale)}</button>;
            })}</div></section>;
          })}
        </div>
        <div className="two-d-actions">
          {exit && <button className="secondary-button" onClick={() => onNavigate(exit.to)}>返回中央公园</button>}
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
  const [athleteCatalog, setAthleteCatalog] = useState<AthleteCatalog>();
  const [status, setStatus] = useState<"booting" | "ready" | "transitioning" | "error">("booting");
  const [error, setError] = useState("");
  const [runtimeMessage, setRuntimeMessage] = useState("正在建立渲染基线…");
  const [resources, setResources] = useState(initialResources);
  const [nearExit, setNearExit] = useState(false);
  const [nearExhibitId, setNearExhibitId] = useState<string>();
  const [tourActive, setTourActive] = useState(false);
  const [activeExhibitId, setActiveExhibitId] = useState<string>();
  const [completedExhibits, setCompletedExhibits] = useState(readCompletedExhibits);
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
        const [world, catalog] = await Promise.all([
          repository.loadWorld(controller.signal),
          repository.loadAthleteCatalog(controller.signal),
        ]);
        const saved = window.localStorage.getItem(CHECKPOINT_KEY);
        const resumeZone = saved && world.zones.some((zone) => zone.id === saved) ? saved : world.entryZoneId;
        const initialManifest = await repository.loadZone(resumeZone, controller.signal);
        setManifest(initialManifest);
        setAthleteCatalog(catalog);
        setStatus("ready");
        setRuntimeMessage(saved ? "已从最近恢复点继续。" : `球星目录已校验 · ${catalog.athletes.length} 位传奇`);
      } catch (reason) {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "无法加载世界 manifest");
        setStatus("error");
      }
    };
    void boot();
    return () => controller.abort();
  }, [repository]);

  const openExhibit = useCallback((exhibitId: string) => {
    const exhibit = manifest?.zone.exhibits.find((item) => item.id === exhibitId);
    if (!exhibit) return;
    if (exhibit.unlockAfter && !completedExhibits.has(exhibit.unlockAfter)) {
      const prerequisite = manifest?.zone.exhibits.find((item) => item.id === exhibit.unlockAfter);
      setRuntimeMessage(`本章尚未解锁 · 请先完成「${prerequisite ? pickLocale(prerequisite.title, locale) : "前一章节"}」`);
      return;
    }
    if (document.pointerLockElement) document.exitPointerLock();
    setActiveExhibitId(exhibitId);
  }, [completedExhibits, locale, manifest]);

  const enterZone = useCallback(async (zoneId: string) => {
    if (status === "transitioning") return;
    setStatus("transitioning");
    setNearExit(false);
    setNearExhibitId(undefined);
    setActiveExhibitId(undefined);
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

  const completeStory = useCallback((exhibitId: string) => {
    setCompletedExhibits((current) => {
      const next = new Set(current).add(exhibitId);
      window.localStorage.setItem(COMPLETED_EXHIBITS_KEY, JSON.stringify([...next]));
      return next;
    });
    setStoryCompleted(true);
    window.localStorage.setItem(CHECKPOINT_KEY, "memorial-gallery");
  }, []);

  const toggleAudio = async () => {
    await audio.enable();
    setAudioEnabled(true);
  };

  const selectAthlete = useCallback((athlete: AthleteVenue) => {
    if (athlete.status === "open" && athlete.zoneId) {
      void enterZone(athlete.zoneId);
      return;
    }
    setRuntimeMessage(`${pickLocale(athlete.displayName, locale)}个人展馆${athlete.status === "building" ? "正在制作" : "已列入后续规划"}，当前优先开放科比馆。`);
  }, [enterZone, locale]);

  const handleAction = useCallback(() => {
    if (!manifest) return;
    if (nearExhibitId) {
      openExhibit(nearExhibitId);
      return;
    }
    const exit = manifest.zone.exits[0];
    if (nearExit && exit) void enterZone(exit.to);
  }, [enterZone, manifest, nearExhibitId, nearExit, openExhibit]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "KeyE" && !activeExhibitId) handleAction();
      if (event.code === "Escape" && activeExhibitId) setActiveExhibitId(undefined);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeExhibitId, handleAction]);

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
  const activeExhibit = manifest.zone.exhibits.find((exhibit) => exhibit.id === activeExhibitId);
  const nearExhibit = manifest.zone.exhibits.find((exhibit) => exhibit.id === nearExhibitId);
  const firstIncomplete = manifest.zone.exhibits.find((exhibit) => !completedExhibits.has(exhibit.id));
  const championshipExhibits = manifest.zone.exhibits.filter((exhibit) => exhibit.section === "championships");
  const championshipsComplete = championshipExhibits.length > 0 && championshipExhibits.every((exhibit) => completedExhibits.has(exhibit.id));
  const autoTarget = tourActive
    ? manifest.zone.id === "park-entry"
      ? exit?.position
      : firstIncomplete?.position
    : undefined;

  const onTourReached = () => {
    if (manifest.zone.id === "park-entry" && exit) {
      void enterZone(exit.to);
    } else {
      setTourActive(false);
      if (firstIncomplete) openExhibit(firstIncomplete.id);
    }
  };

  return (
    <main className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <span className="brand-mark">24</span>
          <span><b>NBA 巨星纪念公园</b><small>LEGENDS PARK / KOBE 001</small></span>
        </div>
        <nav aria-label="体验设置">
          <button className="chip" onClick={() => setLocale(locale === "zh-CN" ? "en-US" : "zh-CN")}>{locale === "zh-CN" ? "EN" : "中文"}</button>
          <button className="chip" aria-pressed={reducedMotion} onClick={() => setReducedMotion((value) => !value)}>减少运动</button>
          <button className="chip" aria-pressed={twoDimensional} onClick={() => setTwoDimensional((value) => !value)}>{twoDimensional ? "进入 3D" : "2D 导览"}</button>
        </nav>
      </header>

      {manifest.zone.id === "park-entry" && athleteCatalog && (
        <AthleteDirectory catalog={athleteCatalog} locale={locale} onSelect={selectAthlete} />
      )}

      <section className="world-stage" aria-label={pickLocale(manifest.zone.title, locale)}>
        {twoDimensional ? (
          <TwoDimensionalGuide manifest={manifest} locale={locale} completed={completedExhibits} onNavigate={(zoneId) => void enterZone(zoneId)} onExhibit={openExhibit} />
        ) : (
          <Suspense fallback={<div className="canvas-loading">正在加载 3D 运行时…</div>}>
            <WorldExperience
              manifest={manifest}
              diagnostics={diagnostics}
              autoTarget={autoTarget}
              reducedMotion={reducedMotion}
              completedExhibitIds={[...completedExhibits]}
              activeExhibitId={activeExhibitId}
              championshipsComplete={championshipsComplete}
              onNearExit={setNearExit}
              onNearExhibit={setNearExhibitId}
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
        <p>{manifest.zone.id === "park-entry" ? "从科比馆启程；乔丹、詹姆斯、库里等巨星个人展馆已进入制作序列。" : "依次穿过生涯长廊与五冠荣誉空间，完成五束光后进入精神故事和静谧纪念室。"}</p>
        {manifest.zone.id === "memorial-gallery" && <div className="hall-progress"><span style={{ width: `${Math.round((completedExhibits.size / manifest.zone.exhibits.length) * 100)}%` }} /><small>{completedExhibits.size}/{manifest.zone.exhibits.length} 章节 · 五冠门禁{championshipsComplete ? "已开启" : "未开启"}</small></div>}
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
          <span>E</span>{nearExhibit ? pickLocale(nearExhibit.prompt, locale) : "返回中央公园"}
        </button>
      )}

      {storyCompleted && !activeExhibit && <div className="saved-toast">✓ 章节已完成，展馆进度已保存</div>}

      {status === "transitioning" && (
        <div className="transition-screen" role="status">
          <div className="transition-line" />
          <span>正在穿过纪念门廊</span>
          <small>校验 release 与 Zone 资源…</small>
        </div>
      )}

      {activeExhibit && activeExhibit.type !== "memorial" && (
        <StoryPanel exhibit={activeExhibit} locale={locale} audio={audio} onClose={() => setActiveExhibitId(undefined)} onComplete={() => completeStory(activeExhibit.id)} />
      )}
      {activeExhibit?.type === "memorial" && (
        <MemorialPanel exhibit={activeExhibit} locale={locale} onClose={() => { completeStory(activeExhibit.id); setActiveExhibitId(undefined); }} />
      )}
    </main>
  );
}
