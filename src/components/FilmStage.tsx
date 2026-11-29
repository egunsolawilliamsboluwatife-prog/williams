"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

type FilmStageProps = {
  video: HTMLVideoElement;
  onLive: () => void;
  onFail: () => void;
};

const FILM_ASPECT = 9 / 16;

function makeLightTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const glow = ctx.createRadialGradient(250, 210, 30, 256, 256, 360);
  glow.addColorStop(0, "rgba(255,255,255,0.14)");
  glow.addColorStop(0.42, "rgba(255,255,255,0)");
  glow.addColorStop(1, "rgba(0,0,0,0.08)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 512, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function Shot({ video, onLive }: { video: HTMLVideoElement; onLive: () => void }) {
  const mesh = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.Mesh>(null);
  const told = useRef(false);
  const born = useRef<number | null>(null);
  const lastTime = useRef(-1);
  const lastShift = useRef("");
  const [ready, setReady] = useState(false);
  const fine = useRef(false);

  const texture = useMemo(() => {
    const map = new THREE.VideoTexture(video);
    map.colorSpace = THREE.SRGBColorSpace;
    map.minFilter = THREE.LinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.generateMipmaps = false;
    return map;
  }, [video]);

  const lightMap = useMemo(() => makeLightTexture(), []);

  useEffect(() => {
    fine.current = window.matchMedia("(pointer: fine)").matches;
    return () => {
      texture.dispose();
      lightMap?.dispose();
      document.documentElement.style.removeProperty("--shot-x");
      document.documentElement.style.removeProperty("--shot-y");
    };
  }, [texture, lightMap]);

  useFrame((state) => {
    if (video.readyState >= 2 && video.currentTime !== lastTime.current) {
      lastTime.current = video.currentTime;
      texture.needsUpdate = true;
    }

    const playing = video.readyState >= 2 && !video.paused;
    if (!told.current && playing) {
      told.current = true;
      born.current = state.clock.elapsedTime;
      setReady(true);
      onLive();
    }
    if (!mesh.current) return;

    const camera = state.camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const fov = (camera.fov * Math.PI) / 180;
    // Cover the view at the rest distance. The camera then moves closer,
    // so the frame stays full-bleed while the shot gets nearer.
    const baseZ = 2.6;
    const t = born.current === null ? 0 : state.clock.elapsedTime - born.current;
    const push = born.current === null ? 0 : 0.5 - 0.5 * Math.cos(t * 0.16);
    const z = baseZ * (1 - push * 0.03);
    camera.position.set(0, 0, z);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();

    const visibleH = 2 * Math.tan(fov / 2) * baseZ;
    const visibleW = visibleH * aspect;
    const overscan = 1.06;
    let planeW: number;
    let planeH: number;
    if (visibleW / visibleH > FILM_ASPECT) {
      planeW = visibleW * overscan;
      planeH = planeW / FILM_ASPECT;
    } else {
      planeH = visibleH * overscan;
      planeW = planeH * FILM_ASPECT;
    }
    mesh.current.scale.set(planeW, planeH, 1);

    const visibleNowH = 2 * Math.tan(fov / 2) * z;
    const visibleNowW = visibleNowH * aspect;
    const marginX = Math.max(0, (planeW - visibleNowW) / 2);
    const marginY = Math.max(0, (planeH - visibleNowH) / 2);
    // Stay inside the cover framing. The 9:16 frame is taller than a laptop
    // screen, and traveling that whole margin crops the person out.
    const maxTravelX = Math.min(marginX * 0.85, visibleNowW * 0.015);
    const maxTravelY = Math.min(marginY * 0.85, visibleNowH * 0.04);
    let worldX = Math.sin(t * 0.07) * maxTravelX;
    let worldY = Math.sin(t * 0.09) * maxTravelY;
    if (fine.current) {
      worldX += state.pointer.x * maxTravelX * 0.35;
      worldY += state.pointer.y * maxTravelY * 0.35;
    }
    worldX = THREE.MathUtils.clamp(worldX, -marginX * 0.92, marginX * 0.92);
    worldY = THREE.MathUtils.clamp(worldY, -marginY * 0.92, marginY * 0.92);
    mesh.current.position.set(worldX, worldY, 0);
    const shiftX = (worldX / visibleNowW) * state.size.width * 0.07;
    const shiftY = (worldY / visibleNowH) * state.size.height * 0.07;

    if (light.current) {
      light.current.scale.set(visibleNowW * 1.4, visibleNowH * 1.4, 1);
      light.current.position.set(Math.sin(t * 0.05) * visibleNowW * 0.06, Math.cos(t * 0.04) * visibleNowH * 0.05, 0.05);
    }

    const key = `${shiftX.toFixed(1)}|${shiftY.toFixed(1)}`;
    if (key !== lastShift.current) {
      lastShift.current = key;
      document.documentElement.style.setProperty("--shot-x", `${shiftX.toFixed(1)}px`);
      document.documentElement.style.setProperty("--shot-y", `${shiftY.toFixed(1)}px`);
    }
  });

  return (
    <group>
      <mesh ref={mesh} visible={ready} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      {lightMap ? (
        <mesh ref={light} position={[0, 0, 0.05]} visible={ready} frustumCulled={false}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={lightMap} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
}

function Watch({ onFail }: { onFail: () => void }) {
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    const canvas = gl.domElement;
    canvas.setAttribute("aria-hidden", "true");
    canvas.tabIndex = -1;
    const onLost = (event: Event) => {
      event.preventDefault();
      onFail();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    return () => canvas.removeEventListener("webglcontextlost", onLost);
  }, [gl, onFail]);
  return null;
}

export function FilmStage({ video, onLive, onFail }: FilmStageProps) {
  return (
    <Canvas
      className="stage"
      flat
      dpr={1}
      frameloop="always"
      style={{ position: "fixed", inset: 0, width: "auto", height: "auto" }}
      gl={{
        alpha: true,
        antialias: false,
        stencil: false,
        powerPreference: "default",
        failIfMajorPerformanceCaveat: false,
      }}
      camera={{ fov: 36, position: [0, 0, 2.6], near: 0.1, far: 12 }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        gl.outputColorSpace = THREE.SRGBColorSpace;
      }}
    >
      <Watch onFail={onFail} />
      <Shot video={video} onLive={onLive} />
    </Canvas>
  );
}
