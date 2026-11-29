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

const blurVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const blurFragment = /* glsl */ `
  uniform sampler2D map;
  uniform vec2 coverScale;
  uniform vec2 coverOffset;
  uniform float light;
  varying vec2 vUv;

  vec3 eotf(vec3 c) {
    return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
  }

  vec3 tap(vec2 uv) {
    return eotf(texture2D(map, clamp(uv, 0.001, 0.999)).rgb);
  }

  void main() {
    vec2 uv = vUv * coverScale + coverOffset;
    vec2 r = vec2(0.028, 0.016);
    vec3 color = tap(uv) * 3.0;
    color += tap(uv + r * vec2(0.45, 0.0));
    color += tap(uv + r * vec2(-0.45, 0.0));
    color += tap(uv + r * vec2(0.0, 0.45));
    color += tap(uv + r * vec2(0.0, -0.45));
    color += tap(uv + r * vec2(0.32, 0.32));
    color += tap(uv + r * vec2(-0.32, 0.32));
    color += tap(uv + r * vec2(0.32, -0.32));
    color += tap(uv + r * vec2(-0.32, -0.32));
    color += tap(uv + r * vec2(1.0, 0.15));
    color += tap(uv + r * vec2(-1.0, 0.15));
    color += tap(uv + r * vec2(1.0, -0.15));
    color += tap(uv + r * vec2(-1.0, -0.15));
    color += tap(uv + r * vec2(0.15, 1.0));
    color += tap(uv + r * vec2(-0.15, 1.0));
    color += tap(uv + r * vec2(0.55, 0.85));
    color += tap(uv + r * vec2(-0.55, -0.85));
    color += tap(uv + r * vec2(1.55, 0.35));
    color += tap(uv + r * vec2(-1.55, -0.35));
    color += tap(uv + r * vec2(0.35, 1.55));
    color += tap(uv + r * vec2(-0.85, 1.2));
    color /= 23.0;
    color *= 0.8 * light;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

function writeCover(planeAspect: number, scale: THREE.Vector2, offset: THREE.Vector2) {
  if (planeAspect > FILM_ASPECT) {
    const scaleY = FILM_ASPECT / planeAspect;
    scale.set(1, scaleY);
    offset.set(0, (1 - scaleY) / 2);
    return;
  }
  const scaleX = planeAspect / FILM_ASPECT;
  scale.set(scaleX, 1);
  offset.set((1 - scaleX) / 2, 0);
}

function Shot({ video, onLive }: { video: HTMLVideoElement; onLive: () => void }) {
  const sharp = useRef<THREE.Mesh>(null);
  const wash = useRef<THREE.Mesh>(null);
  const told = useRef(false);
  const born = useRef<number | null>(null);
  const lastTime = useRef(-1);
  const lastShift = useRef("");
  const coverScale = useRef(new THREE.Vector2(1, 1));
  const coverOffset = useRef(new THREE.Vector2(0, 0));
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

  const washMaterial = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: texture },
        coverScale: { value: new THREE.Vector2(1, 1) },
        coverOffset: { value: new THREE.Vector2(0, 0) },
        light: { value: 1 },
      },
      vertexShader: blurVertex,
      fragmentShader: blurFragment,
      toneMapped: false,
      depthWrite: false,
    });
    return material;
  }, [texture]);

  useEffect(() => {
    fine.current = window.matchMedia("(pointer: fine)").matches;
    return () => {
      texture.dispose();
      washMaterial.dispose();
      document.documentElement.style.removeProperty("--shot-x");
      document.documentElement.style.removeProperty("--shot-y");
    };
  }, [texture, washMaterial]);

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
    if (!sharp.current || !wash.current) return;

    const camera = state.camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const fov = (camera.fov * Math.PI) / 180;
    const baseZ = 2.6;
    const t = born.current === null ? 0 : state.clock.elapsedTime - born.current;
    const breathe = born.current === null ? 0 : 0.5 - 0.5 * Math.cos(t * 0.18);
    const z = baseZ * (1 + breathe * 0.012);
    camera.position.set(0, 0, z);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();

    const visibleH = 2 * Math.tan(fov / 2) * baseZ;
    const visibleW = visibleH * aspect;
    let sharpW: number;
    let sharpH: number;
    if (visibleW / visibleH > FILM_ASPECT) {
      sharpH = visibleH;
      sharpW = sharpH * FILM_ASPECT;
    } else {
      sharpW = visibleW;
      sharpH = sharpW / FILM_ASPECT;
    }
    sharpW *= 0.995;
    sharpH *= 0.995;

    const visibleNowH = 2 * Math.tan(fov / 2) * z;
    const visibleNowW = visibleNowH * aspect;
    const slackX = Math.max(0, (visibleNowW - sharpW) / 2);
    const slackY = Math.max(0, (visibleNowH - sharpH) / 2);
    const maxX = Math.min(slackX * 0.85, visibleNowW * 0.006);
    const maxY = Math.min(slackY * 0.85, visibleNowH * 0.006);
    let worldX = Math.sin(t * 0.08) * maxX;
    let worldY = Math.sin(t * 0.06) * maxY;
    if (fine.current) {
      worldX += state.pointer.x * maxX * 0.35;
      worldY += state.pointer.y * maxY * 0.35;
    }
    worldX = THREE.MathUtils.clamp(worldX, -slackX * 0.9, slackX * 0.9);
    worldY = THREE.MathUtils.clamp(worldY, -slackY * 0.9, slackY * 0.9);
    sharp.current.scale.set(sharpW, sharpH, 1);
    sharp.current.position.set(worldX, worldY, 0.02);

    const washW = visibleNowW * 1.12;
    const washH = visibleNowH * 1.12;
    wash.current.scale.set(washW, washH, 1);
    writeCover(washW / washH, coverScale.current, coverOffset.current);
    washMaterial.uniforms.coverScale.value.copy(coverScale.current);
    washMaterial.uniforms.coverOffset.value.copy(coverOffset.current);
    washMaterial.uniforms.light.value = 0.96 + 0.04 * Math.sin(t * 0.25);

    const shiftX = (worldX / visibleNowW) * state.size.width;
    const shiftY = (worldY / visibleNowH) * state.size.height;
    const key = `${shiftX.toFixed(1)}|${shiftY.toFixed(1)}`;
    if (key !== lastShift.current) {
      lastShift.current = key;
      document.documentElement.style.setProperty("--shot-x", `${(shiftX * 0.35).toFixed(1)}px`);
      document.documentElement.style.setProperty("--shot-y", `${(shiftY * 0.35).toFixed(1)}px`);
    }
  });

  return (
    <group>
      <mesh ref={wash} visible={ready} frustumCulled={false} material={washMaterial}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={sharp} visible={ready} frustumCulled={false} position={[0, 0, 0.02]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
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
