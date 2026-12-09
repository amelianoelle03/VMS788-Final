import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { SparkRenderer, SplatMesh } from "@sparkjsdev/spark";

const mount = document.querySelector("[data-splat-viewer]");
const status = document.querySelector("[data-splat-status]");
const viewerStatus = document.querySelector("#marble-status");
const fullscreenTarget = document.querySelector(".splat-preview");
const fullscreenButton = document.querySelector("[data-toggle-splat-fullscreen]");
if (!mount || !status || !viewerStatus) throw new Error("The local world viewer could not find its page elements.");

let renderer;
let scene;
let camera;
let controls;
let splatMesh;
let activeUrl = "";
let requestedUrl = "";
let activeStage = Number(window.LOOKS_LIKE_PEACE_ACTIVE_STAGE) || 0;
let requestId = 0;
const startPosition = new THREE.Vector3(0, 0, 0.1);
const startTarget = new THREE.Vector3(0, -4, -6.93);

function setStatus(message, state = "loading") {
  status.textContent = message;
  status.dataset.state = state;
  status.hidden = state === "ready";
  viewerStatus.textContent = state === "ready" ? "Ready to explore" : state === "error" ? "World unavailable" : "Loading local world";
}

function resizeRenderer() {
  if (!renderer) return;
  const { width, height } = mount.getBoundingClientRect();
  if (!width || !height) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function createRenderer() {
  if (renderer) return;
  scene = new THREE.Scene();
  scene.background = new THREE.Color("#28231f");
  camera = new THREE.PerspectiveCamera(60, 1, 0.01, 1000);
  camera.position.set(0, 0, 3);
  renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance" });
  renderer.domElement.setAttribute("aria-label", "Interactive 3D world. Drag to look around, scroll to zoom, or focus and use the arrow keys.");
  renderer.domElement.setAttribute("tabindex", "0");
  renderer.domElement.className = "splat-canvas";
  renderer.setClearColor("#28231f", 1);
  mount.replaceChildren(renderer.domElement);

  const spark = new SparkRenderer({ renderer });
  scene.add(spark);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.rotateSpeed = -1;
  controls.dampingFactor = 0.08;
  controls.minDistance = 0.15;
  controls.maxDistance = 40;
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = 2.95;
  controls.listenToKeyEvents(renderer.domElement);
  controls.addEventListener("change", () => {
    if (activeStage === 2) renderer.render(scene, camera);
  });
  resizeRenderer();
  new ResizeObserver(resizeRenderer).observe(mount);
  window.addEventListener("resize", resizeRenderer, { passive: true });
}

function removeCurrentWorld() {
  if (!splatMesh) return;
  scene.remove(splatMesh);
  splatMesh.dispose();
  splatMesh = null;
  activeUrl = "";
}

function resetView() {
  if (!camera || !controls) return;
  controls.enableDamping = false;
  camera.position.copy(startPosition);
  controls.target.copy(startTarget);
  controls.update();
  controls.enableDamping = true;
  controls.saveState();
}

function currentFullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

function updateFullscreenButton() {
  if (!fullscreenButton || !fullscreenTarget) return;
  const isFullscreen = currentFullscreenElement() === fullscreenTarget;
  fullscreenButton.textContent = isFullscreen ? "Exit full screen" : "Full screen";
  fullscreenButton.setAttribute("aria-label", isFullscreen ? "Exit full screen" : "Enter full screen");
  fullscreenButton.setAttribute("aria-pressed", String(isFullscreen));
  requestAnimationFrame(resizeRenderer);
}

async function toggleFullscreen() {
  if (!fullscreenTarget) return;
  try {
    if (currentFullscreenElement()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) await exit.call(document);
      updateFullscreenButton();
      return;
    }
    const request = fullscreenTarget.requestFullscreen || fullscreenTarget.webkitRequestFullscreen;
    if (!request) throw new Error("Full-screen mode is not available in this browser.");
    await request.call(fullscreenTarget);
    updateFullscreenButton();
  } catch (error) {
    status.textContent = error.message || "Could not open the world in full screen.";
    status.dataset.state = "error";
    status.hidden = false;
  }
}

async function loadWorld(url) {
  if (!url || url === activeUrl || url === requestedUrl) return;
  createRenderer();
  const thisRequest = ++requestId;
  requestedUrl = url;
  removeCurrentWorld();
  setStatus("Loading the saved world…");

  try {
    const nextMesh = new SplatMesh({
      url,
      onProgress: (event) => {
        if (thisRequest !== requestId) return;
        if (event.lengthComputable && event.total > 0) {
          setStatus(`Loading the saved world… ${Math.round((event.loaded / event.total) * 100)}%`);
        }
      }
    });
    // Keep the intended forward direction; the rendered canvas applies the
    // 180-degree image-space correction for these exports below.
    nextMesh.quaternion.set(0, 0, 1, 0);
    scene.add(nextMesh);
    splatMesh = nextMesh;
    await nextMesh.initialized;
    if (thisRequest !== requestId) {
      scene.remove(nextMesh);
      nextMesh.dispose();
      return;
    }

    // Marble exports preserve their intended viewing origin. Their bounding
    // boxes can include distant sky/background splats, so fitting the whole
    // box points the camera away from the useful scene.
    nextMesh.position.set(0, 0, 0);
    nextMesh.scale.setScalar(1);
    resetView();
    activeUrl = url;
    requestedUrl = "";
    setStatus("World ready. Drag to explore.", "ready");
    renderer.render(scene, camera);
  } catch (error) {
    if (thisRequest !== requestId) return;
    requestedUrl = "";
    removeCurrentWorld();
    console.error("Could not load the local SPZ world:", error);
    setStatus("The local world could not load. Check that the site is served over HTTP and the SPZ file is present.", "error");
  }
}

function syncViewer() {
  if (activeStage === 2 && window.LOOKS_LIKE_PEACE_ACTIVE_WORLD) {
    createRenderer();
    resizeRenderer();
    if (requestedUrl !== window.LOOKS_LIKE_PEACE_ACTIVE_WORLD && activeUrl !== window.LOOKS_LIKE_PEACE_ACTIVE_WORLD) {
      loadWorld(window.LOOKS_LIKE_PEACE_ACTIVE_WORLD);
    }
    renderer.setAnimationLoop(() => {
      controls.update();
      renderer.render(scene, camera);
    });
  } else if (renderer) {
    renderer.setAnimationLoop(null);
  }
}

window.addEventListener("looks-like-peace:world", (event) => {
  window.LOOKS_LIKE_PEACE_ACTIVE_WORLD = event.detail?.url || "";
  if (activeStage === 2) syncViewer();
});
window.addEventListener("looks-like-peace:stage", (event) => {
  activeStage = Number(event.detail?.stage) || 0;
  if (activeStage !== 2 && currentFullscreenElement() === fullscreenTarget) {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    exit?.call(document);
  }
  syncViewer();
});

document.querySelector("[data-reset-splat-view]")?.addEventListener("click", resetView);
fullscreenButton?.addEventListener("click", toggleFullscreen);
document.addEventListener("fullscreenchange", updateFullscreenButton);
document.addEventListener("webkitfullscreenchange", updateFullscreenButton);

syncViewer();
