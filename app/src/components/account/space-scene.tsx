"use client";

import { useEffect, useRef } from "react";
import { UsersThree } from "@phosphor-icons/react/dist/ssr";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";

const points = [
  { name: "★ Go", users: 2384, type: "preset", position: [-4.8, 2.2, -1.2] },
  { name: "★ Java", users: 2018, type: "preset", position: [4.5, -1.8, -2.5] },
  { name: "★ JavaScript", users: 3126, type: "preset", position: [2.1, 2.8, 0.8] },
  { name: "★ Python", users: 2890, type: "preset", position: [-1.2, -2.5, 2.2] },
  { name: "★ Gin", users: 986, type: "preset", position: [-6.2, -1.5, -4.2] },
  { name: "★ React", users: 2254, type: "preset", position: [5.8, 2.1, -4.6] },
  { name: "★ Next.js", users: 1468, type: "preset", position: [0.6, 4.5, -3.8] },
  { name: "★ PostgreSQL", users: 1732, type: "preset", position: [-3.4, -3.8, -3.3] },
  { name: "★ Redis", users: 1386, type: "preset", position: [3.2, -4.1, -1.1] },
  { name: "■ 数学", users: 1920, type: "official", position: [-7.2, 3.8, -7.5] },
  { name: "■ 物理", users: 1124, type: "official", position: [7.4, 3.5, -8.2] },
  { name: "● 推荐系统", users: 742, type: "user", position: [-1.6, 0.8, -5.8] },
  { name: "● Rapper", users: 538, type: "user", position: [6.8, -3.8, -7.2] },
  { name: "▲ 内容创作", users: 1268, type: "community", position: [-6.8, -3.2, -8.4] },
  { name: "▲ 开源", users: 864, type: "community", position: [1.8, -0.4, -7.6] },
] as const;

const totalBindings = points.reduce((sum, point) => sum + point.users, 0);

const colors = {
  preset: 0xa99cff,
  official: 0x69d9ca,
  user: 0xf2b866,
  community: 0x72a7ff,
};

export function pointDiameter(users: number) {
  return 10 + Math.max(0, Math.floor(users / 1000)) * 2;
}

export function SpaceScene() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof WebGLRenderingContext === "undefined") return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.FogExp2(0x000000, 0.018);

    const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 80);
    camera.position.set(0, 3.4, 15);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.className = "space-canvas";
    renderer.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(renderer.domElement);

    const labelRenderer = new CSS2DRenderer();
    labelRenderer.domElement.className = "space-label-layer";
    labelRenderer.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(labelRenderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 7;
    controls.maxDistance = 28;
    controls.rotateSpeed = 0.45;
    controls.zoomSpeed = 0.7;
    controls.autoRotate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    controls.autoRotateSpeed = 0.18;

    const galaxy = createGalaxy();
    scene.add(galaxy);
    const glow = createGlowTexture();
    const maxUsers = Math.max(...points.map((point) => point.users));
    const pointNodes: Array<{
      diameter: number;
      distance: number;
      halo: THREE.Sprite;
      label: HTMLDivElement;
      labelObject: CSS2DObject;
      mesh: THREE.Mesh;
      strength: number;
    }> = [];

    for (const point of points) {
      const strength = Math.sqrt(point.users / maxUsers);
      const group = new THREE.Group();
      group.position.set(point.position[0], point.position[1], point.position[2]);

      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(1, 24, 24),
        new THREE.MeshBasicMaterial({ color: colors[point.type] }),
      );
      group.add(sphere);

      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glow,
        color: colors[point.type],
        transparent: true,
        opacity: 0.25 + strength * 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      group.add(halo);

      const label = document.createElement("div");
      label.className = "space-point-label";
      const [symbol, ...name] = point.name.split(" ");
      label.innerHTML = `<strong>${name.join(" ")}</strong><span>${symbol} ${point.users.toLocaleString("zh-CN")}</span>`;
      const labelObject = new CSS2DObject(label);
      group.add(labelObject);
      scene.add(group);
      pointNodes.push({
        diameter: pointDiameter(point.users),
        distance: camera.position.distanceTo(group.position),
        halo,
        label,
        labelObject,
        mesh: sphere,
        strength,
      });
    }

    const center = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    center.name = "寰域";
    center.position.set(0, 0, 0);
    center.visible = false;
    scene.add(center);

    const pointer = new THREE.Vector2(2, 2);
    const raycaster = new THREE.Raycaster();
    let pointerActive = false;
    const pointMeshes = pointNodes.map((point) => point.mesh);

    function onPointerMove(event: PointerEvent) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      pointerActive = true;
    }

    function onPointerLeave() {
      pointerActive = false;
    }

    function resize() {
      const width = host!.clientWidth;
      const height = host!.clientHeight;
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      labelRenderer.setSize(width, height);
      for (const point of pointNodes) {
        const radius = radiusForPixels(point.diameter, point.distance, height, camera.fov);
        point.mesh.scale.setScalar(radius);
        point.halo.scale.setScalar(radius * (4.2 + point.strength * 1.8));
        point.labelObject.position.set(0, radius + 0.42, 0);
      }
    }
    resize();
    window.addEventListener("resize", resize);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerleave", onPointerLeave);

    let frame = 0;
    function animate() {
      galaxy.rotation.y += controls.autoRotate ? 0.00015 : 0;
      controls.update();
      const distance = camera.position.distanceTo(controls.target);
      const labelsCollapsed = distance >= controls.maxDistance - 3;
      let hovered: THREE.Object3D | undefined;
      if (labelsCollapsed && pointerActive) {
        raycaster.setFromCamera(pointer, camera);
        hovered = raycaster.intersectObjects(pointMeshes, false)[0]?.object;
      }
      for (const point of pointNodes) {
        point.label.toggleAttribute("hidden", labelsCollapsed && point.mesh !== hovered);
      }
      center.visible = distance <= controls.minDistance + 0.5;
      center.scale.setScalar(radiusForPixels(10, distance, host!.clientHeight, camera.fov));
      renderer.render(scene, camera);
      labelRenderer.render(scene, camera);
      frame = window.requestAnimationFrame(animate);
    }
    animate();

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      controls.dispose();
      galaxy.geometry.dispose();
      (galaxy.material as THREE.Material).dispose();
      glow.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          (object.material as THREE.Material).dispose();
        } else if (object instanceof THREE.Sprite) {
          (object.material as THREE.Material).dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
      labelRenderer.domElement.remove();
    };
  }, []);

  return (
    <div
      aria-label={`交互式寰点星图，中心原点为寰域球体，展示 ${points.length} 个寰点和 ${totalBindings.toLocaleString("zh-CN")} 次用户绑定`}
      className="space-scene"
      ref={hostRef}
      role="img"
    >
      <div className="space-stats">
        <strong aria-label={`${points.length} 个寰点`}>★ ■ ▲ ● {points.length}</strong>
        <span aria-label={`${totalBindings.toLocaleString("zh-CN")} 次用户绑定`}>
          <UsersThree aria-hidden size={14} />
          {totalBindings.toLocaleString("zh-CN")}
        </span>
      </div>
    </div>
  );
}

function radiusForPixels(diameter: number, distance: number, height: number, fov: number) {
  return diameter * distance * Math.tan(THREE.MathUtils.degToRad(fov / 2)) / Math.max(height, 1);
}

function createGalaxy() {
  const count = 1600;
  const positions = new Float32Array(count * 3);
  let seed = 31;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let index = 0; index < count; index++) {
    const radius = 3 + random() * 25;
    const angle = random() * Math.PI * 2 + radius * 0.32;
    positions[index * 3] = Math.cos(angle) * radius;
    positions[index * 3 + 1] = (random() - 0.5) * (2 + radius * 0.16);
    positions[index * 3 + 2] = Math.sin(angle) * radius;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xc9c4ff,
    opacity: 0.72,
    size: 0.055,
    sizeAttenuation: true,
    transparent: true,
  });
  return new THREE.Points(geometry, material);
}

function createGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.2, "rgba(255,255,255,.65)");
  gradient.addColorStop(0.55, "rgba(255,255,255,.16)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}
