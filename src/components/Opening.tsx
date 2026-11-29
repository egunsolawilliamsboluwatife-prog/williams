"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { film, person } from "@/data/opening";

const FilmStage = dynamic(() => import("@/components/FilmStage").then((mod) => mod.FilmStage), {
  ssr: false,
  loading: () => null,
});

class StageBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFail();
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

function webglAvailable() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    return Boolean(gl);
  } catch {
    return false;
  }
}

export function Opening() {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [checked, setChecked] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [glFailed, setGlFailed] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [picture, setPicture] = useState(false);
  const [live, setLive] = useState(false);
  const [visible, setVisible] = useState(true);

  useLayoutEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(motion.matches);
    apply();
    setChecked(true);
    motion.addEventListener("change", apply);
    return () => motion.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    const onVis = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const showCanvas = checked && !reduced && !glFailed && video !== null && visible;
  const showDomPicture = picture && !showCanvas;

  useEffect(() => {
    if (!video || !checked) return;
    const wantsPicture = !reduced || soundOn || picture;
    if (!visible || !wantsPicture) {
      video.pause();
      if (!soundOn) video.muted = true;
      return;
    }
    video.muted = !soundOn;
    const start = () => {
      video.play().then(() => setPicture(true)).catch(() => undefined);
    };
    if (video.readyState >= 2) start();
    else video.addEventListener("canplay", start, { once: true });
    return () => video.removeEventListener("canplay", start);
  }, [video, checked, reduced, soundOn, picture, visible]);

  async function onPlay() {
    if (!video) return;
    if (soundOn) {
      video.muted = true;
      setSoundOn(false);
      return;
    }
    video.muted = false;
    try {
      await video.play();
      setPicture(true);
      setSoundOn(true);
    } catch {
      video.muted = true;
      setSoundOn(false);
    }
  }

  return (
    <main className={reduced ? "opening is-reduced" : live ? "opening is-live" : "opening"}>
      <img className="wash" src={film.poster} alt="" width={film.width} height={film.height} aria-hidden="true" />
      <img
        className={live && (showCanvas || showDomPicture) ? "plate is-hidden" : "plate"}
        src={film.poster}
        width={film.width}
        height={film.height}
        alt="A woman stands at a lake-house pool. Still from a 57-second realtor Reel."
        fetchPriority="high"
        decoding="async"
        aria-hidden={live ? true : undefined}
      />
      <video
        ref={setVideo}
        className={showDomPicture ? "film is-picture" : "film"}
        src={film.src}
        poster={film.poster}
        width={film.width}
        height={film.height}
        muted
        playsInline
        loop
        preload="metadata"
        aria-hidden={showCanvas ? true : undefined}
        aria-label="05, a 57-second realtor Reel"
        onPlaying={() => {
          setPicture(true);
          if (!showCanvas) setLive(true);
        }}
      />
      {showCanvas && video ? (
        <StageBoundary onFail={() => setGlFailed(true)}>
          <FilmStage video={video} onLive={() => setLive(true)} onFail={() => setGlFailed(true)} />
        </StageBoundary>
      ) : null}
      <div className="ui">
        <div className="toprow">
          <p className="slate">
            <span className="slate-id">{film.id}</span>
            {film.label}
          </p>
          <button
            type="button"
            className={soundOn ? "play is-on" : "play"}
            aria-pressed={soundOn}
            aria-label={soundOn ? "Mute" : "Play sound"}
            onClick={onPlay}
          >
            {soundOn ? "Mute" : "Play"}
          </button>
        </div>
        <div className="lower">
          <h1>
            <span className="line">
              <span>WILLIAMS</span>
            </span>
            <span className="line">
              <span>EGUNSOLA</span>
            </span>
          </h1>
          <p className="role">{person.role}</p>
          <a className="email" href={`mailto:${person.email}`}>
            {person.email}
          </a>
        </div>
      </div>
      <noscript>
        <p className="noscript">
          <a href={film.src}>Play 05</a>
        </p>
      </noscript>
    </main>
  );
}
