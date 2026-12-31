import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Box, ChevronDown, ChevronUp, RotateCcw, Tag, Upload, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatNumber } from '../lib/format';
import { isWebglAvailable } from '../lib/webgl';
import type { DeviceRecord } from '../types/domain';

interface PartInfo {
  id: string;
  name: string;
  shortLabel: string;
  labelColor: string;
  functionDesc: string;
  sensorNote: (dev?: DeviceRecord) => string;
  explodeOffset: [number, number, number];
  labelAnchor: [number, number, number];
  showLabel?: boolean;
}

const PARTS: PartInfo[] = [
  {
    id: 'solar_collector',
    name: 'Kolektor Surya Termal',
    shortLabel: 'Kolektor Surya',
    labelColor: '#F2B417',
    functionDesc:
      'Mengumpulkan radiasi panas matahari untuk memanaskan udara bersih sebelum masuk ke ruang pengering (bukan panel PV listrik).',
    sensorNote: (d) =>
      d?.sensors.lightLux !== null && d?.sensors.lightLux !== undefined
        ? `Penyinaran: ${formatNumber(d.sensors.lightLux, 0)} lux · Mode: ${d.status.mode}`
        : 'Sensor cahaya opsional tidak tersedia',
    explodeOffset: [-1.7, 0.75, 0],
    labelAnchor: [-2.45, 2.05, 0],
    showLabel: true,
  },
  {
    id: 'drying_chamber',
    name: 'Ruang Pengering & Baki Gabah',
    shortLabel: 'Ruang Pengering',
    labelColor: '#2F7D4A',
    functionDesc:
      'Tempat meletakkan lapisan gabah agar dialiri udara panas bersih secara merata dan mengeluarkan uap lembap melalui ventilasi atas.',
    sensorNote: (d) =>
      d
        ? `Udara masuk: ${d.sensors.tempInlet !== null ? `${formatNumber(d.sensors.tempInlet, 1)}°C` : 'Tidak tersedia'} · RH: ${d.sensors.humidity !== null ? `${formatNumber(d.sensors.humidity, 1)}%` : 'Tidak tersedia'}`
        : '-',
    explodeOffset: [0, 1.05, 0],
    labelAnchor: [0, 2.6, 0],
    showLabel: true,
  },
  {
    id: 'biomass_furnace',
    name: 'Tungku Biomassa',
    shortLabel: 'Tungku Biomassa',
    labelColor: '#8B2635',
    functionDesc:
      'Ruang pembakaran biomassa pertanian (sekam/tongkol jagung) terpisah sebagai sumber panas cadangan saat cuaca mendung/hujan.',
    sensorNote: (d) =>
      d ? `Status pemanas: ${d.actuators.biomassHeater ? 'AKTIF' : 'NONAKTIF'}` : '-',
    explodeOffset: [1.65, -0.15, -0.85],
    labelAnchor: [2.15, 1.25, -0.78],
    showLabel: true,
  },
  {
    id: 'heat_exchanger',
    name: 'Heat Exchanger (Indirect)',
    shortLabel: 'Heat Exchanger',
    labelColor: '#2E86AB',
    functionDesc:
      'Memindahkan panas pembakaran ke aliran udara bersih tanpa mencampurkan asap dengan gabah.',
    sensorNote: (d) =>
      d
        ? `Pemisahan jalur asap (merah tua) & udara bersih (biru/kuning) · Damper: ${d.actuators.damper}`
        : '-',
    explodeOffset: [1.35, 0.35, 0.45],
    labelAnchor: [1.72, 1.48, 0.22],
    showLabel: true,
  },
  {
    id: 'chimney',
    name: 'Cerobong Gas Pembakaran',
    shortLabel: 'Cerobong Asap',
    labelColor: '#8B2635',
    functionDesc:
      'Membuang gas sisa pembakaran biomassa ke udara luar secara terpisah dari ruang pengering.',
    sensorNote: () => 'Jalur gas buang terisolasi dari gabah',
    explodeOffset: [2.15, 1.15, -0.45],
    labelAnchor: [2.72, 3.45, -0.35],
    showLabel: true,
  },
  {
    id: 'air_duct',
    name: 'Saluran Udara Bersih',
    shortLabel: 'Saluran Udara',
    labelColor: '#2E86AB',
    functionDesc:
      'Menghubungkan kolektor surya dan keluaran udara bersih heat exchanger secara kontinu menuju ruang pengering.',
    sensorNote: (d) =>
      d?.sensors.airSpeed !== null && d?.sensors.airSpeed !== undefined
        ? `Kecepatan aliran: ${formatNumber(d.sensors.airSpeed, 2)} m/s`
        : 'Anemometer tidak terpasang',
    explodeOffset: [-0.25, 0.45, 0.7],
    labelAnchor: [-1.18, 1.78, 0.05],
    showLabel: false,
  },
  {
    id: 'blower',
    name: 'Blower / Kipas DC',
    shortLabel: 'Blower DC',
    labelColor: '#2E86AB',
    functionDesc:
      'Menarik udara panas dari kolektor surya dan mengalirkannya melintasi lapisan gabah menuju exhaust lembap.',
    sensorNote: (d) =>
      d ? `Kipas: ${d.actuators.fan ? `ON (PWM ${d.actuators.fanPwm})` : 'OFF'}` : '-',
    explodeOffset: [-0.95, 0, 0.9],
    labelAnchor: [-1.2, 0.42, 0.35],
    showLabel: true,
  },
  {
    id: 'damper',
    name: 'Damper Pengatur Aliran',
    shortLabel: 'Damper',
    labelColor: '#F2B417',
    functionDesc:
      'Mengatur proporsi udara panas dari heat exchanger menuju ruang pengering sesuai mode operasi.',
    sensorNote: (d) => (d ? `Posisi damper: ${d.actuators.damper}` : '-'),
    explodeOffset: [0.65, 0.15, 0.75],
    labelAnchor: [1.06, 0.55, 0.18],
    showLabel: false,
  },
  {
    id: 'sensors',
    name: 'Sensor SHT31 & DS18B20',
    shortLabel: 'Sensor',
    labelColor: '#143D2A',
    functionDesc:
      'SHT31 membaca suhu dan RH udara; DS18B20 membaca suhu gabah. Kadar air gabah tetap diukur manual dengan grain moisture meter.',
    sensorNote: (d) =>
      d
        ? `Gabah: ${d.sensors.tempGrain !== null ? `${formatNumber(d.sensors.tempGrain, 1)}°C` : 'Tidak tersedia'} · Keluar: ${d.sensors.tempOutlet !== null ? `${formatNumber(d.sensors.tempOutlet, 1)}°C` : 'Tidak tersedia'}`
        : '-',
    explodeOffset: [0, 1.9, 0],
    labelAnchor: [0, 1.75, 0],
    showLabel: false,
  },
  {
    id: 'esp32',
    name: 'Unit Kontrol ESP32',
    shortLabel: 'ESP32',
    labelColor: '#1E6F50',
    functionDesc:
      'Membaca sensor, menjalankan proteksi fail-safe lokal, mengatur aktuator, dan mengirim data ke server.',
    sensorNote: (d) =>
      d ? `Firmware: ${d.metadata.versiFirmware} · Online: ${d.status.online ? 'Ya' : 'Tidak'}` : '-',
    explodeOffset: [-0.65, -0.15, 1.35],
    labelAnchor: [-0.44, 0.62, 0.9],
    showLabel: false,
  },
  {
    id: 'control_panel',
    name: 'Panel Kontrol & E-Stop',
    shortLabel: 'Panel Kontrol',
    labelColor: '#DC2626',
    functionDesc:
      'Berisi layar OLED lokal, sakelar proteksi termal independen, tombol reset SAFETY fisik, dan Emergency Stop.',
    sensorNote: () => 'Proteksi fisik tetap bekerja meski internet terputus',
    explodeOffset: [0.15, -0.15, 1.5],
    labelAnchor: [0.22, 0.28, 0.92],
    showLabel: true,
  },
];

const LABELED_PARTS = PARTS.filter((p) => p.showLabel);

const CAMERA_PRESETS: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
  isometrik: { pos: [5.4, 3.65, 5.85], target: [-0.15, 1.08, -0.05] },
  depan: { pos: [-0.15, 1.65, 7.1], target: [-0.15, 1.08, 0] },
  samping: { pos: [7.1, 2.0, -0.1], target: [0.05, 1.08, -0.1] },
  atas: { pos: [-0.15, 8.6, 0.95], target: [-0.15, 0.9, -0.05] },
};

interface ParticleStream {
  mesh: THREE.InstancedMesh;
  curve: THREE.CatmullRomCurve3;
  count: number;
  speed: number;
  phaseOffset: number;
  kind: 'solar' | 'hx_clean' | 'moist' | 'exhaust';
}

const _targetVec = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _dummy = new THREE.Object3D();

/** Pengganti model 3D pada perangkat tanpa WebGL: daftar komponen dan data sensornya tetap terbaca. */
function PartsFallback({ device }: { device?: DeviceRecord }) {
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-xl border border-[#F2B417]/60 bg-[#FEF6DC] p-4 text-sm text-[#6E4D00]">
        <Box className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div>
          <h2 className="font-semibold">Model 3D tidak bisa ditampilkan di perangkat ini</h2>
          <p className="mt-0.5 text-xs">
            Browser ini tidak mendukung WebGL atau akselerasi grafisnya dimatikan. Coba Chrome, Edge, atau
            Firefox terbaru. Daftar komponennya tetap bisa dibaca di bawah.
          </p>
        </div>
      </div>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {PARTS.map((p) => (
          <li key={p.id} className="rounded-xl border border-[#D9E2DC] bg-white p-4">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                style={{ backgroundColor: p.labelColor }}
                aria-hidden="true"
              />
              <h3 className="font-display text-sm font-semibold text-[#143D2A]">{p.name}</h3>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4B6356]">{p.functionDesc}</p>
            <p className="mt-2 border-t border-[#E9EFEA] pt-2 font-mono text-[11px] text-[#143D2A]">
              {p.sensorNote(device)}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Device3DPage() {
  const { snapshot, selectedDeviceId } = useApp();
  const device = snapshot.devices.find((d) => d.id === selectedDeviceId) ?? snapshot.devices[0];

  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelsLayerRef = useRef<HTMLDivElement | null>(null);
  const labelNodesRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const explodeTargetRef = useRef(0);
  const showLabelsRef = useRef(true);
  const camGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const loadGlbRef = useRef<((url: string) => void) | null>(null);
  const deviceRef = useRef<DeviceRecord | undefined>(device);
  deviceRef.current = device;

  const [webglReady, setWebglReady] = useState(true);
  const [explodeValue, setExplodeValue] = useState(0);
  const [showLabels, setShowLabels] = useState(true);
  const [selectedPart, setSelectedPart] = useState<PartInfo | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [glbError, setGlbError] = useState<string | null>(null);
  const [glbLoadedName, setGlbLoadedName] = useState<string | null>(null);

  useEffect(() => {
    explodeTargetRef.current = explodeValue;
  }, [explodeValue]);

  useEffect(() => {
    showLabelsRef.current = showLabels;
    if (labelsLayerRef.current) {
      labelsLayerRef.current.style.display = showLabels ? 'block' : 'none';
    }
  }, [showLabels]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    if (!isWebglAvailable()) {
      setWebglReady(false);
      return;
    }

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EDF2EE');
    scene.fog = new THREE.Fog('#EDF2EE', 16, 38);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(...CAMERA_PRESETS.isometrik.pos);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-point studio lighting
    const hemi = new THREE.HemisphereLight('#E3F1FF', '#7A8C77', 0.92);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF3DC', 1.65);
    keyLight.position.set(6, 9, 5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -7;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#BFDFFF', 0.65);
    rimLight.position.set(-7, 5, -6);
    scene.add(rimLight);

    // Ground platform & reference grid
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(15, 48),
      new THREE.MeshStandardMaterial({ color: '#E2E9E3', roughness: 0.92, metalness: 0 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(14, 14, '#B5C5B9', '#D2DCD5');
    grid.position.y = 0.008;
    scene.add(grid);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.isometrik.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 2.6;
    controls.maxDistance = 16;
    controls.addEventListener('start', () => {
      camGoalRef.current = null;
    });

    const assembly = new THREE.Group();
    scene.add(assembly);

    const customGlbGroup = new THREE.Group();
    scene.add(customGlbGroup);

    const partGroups = new Map<string, { group: THREE.Group; basePos: THREE.Vector3; offset: THREE.Vector3 }>();
    const clickableMeshes: THREE.Object3D[] = [];

    const makeGroup = (id: string, x = 0, y = 0, z = 0) => {
      const info = PARTS.find((p) => p.id === id)!;
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.userData.partId = id;
      assembly.add(g);
      partGroups.set(id, {
        group: g,
        basePos: new THREE.Vector3(x, y, z),
        offset: new THREE.Vector3(...info.explodeOffset),
      });
      return g;
    };

    const addClickable = (mesh: THREE.Mesh, partId: string) => {
      mesh.userData.partId = partId;
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;
      clickableMeshes.push(mesh);
    };

    // Shared PBR materials
    const matFrame = new THREE.MeshStandardMaterial({ color: '#1B4B34', roughness: 0.46, metalness: 0.25 });
    const matSteel = new THREE.MeshStandardMaterial({ color: '#A3AEB6', roughness: 0.28, metalness: 0.85 });
    const matDarkIron = new THREE.MeshStandardMaterial({ color: '#393D40', roughness: 0.65, metalness: 0.65 });
    const matCleanAirDuct = new THREE.MeshStandardMaterial({ color: '#2E86AB', roughness: 0.34, metalness: 0.48 });
    const matWarmAirDuct = new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.36, metalness: 0.38 });
    const matExhaustDuct = new THREE.MeshStandardMaterial({ color: '#8B2635', roughness: 0.5, metalness: 0.55 });
    const matGrain = new THREE.MeshStandardMaterial({ color: '#E4B12F', roughness: 0.88, metalness: 0 });
    const matGlass = new THREE.MeshPhysicalMaterial({
      color: '#DDF2FA',
      roughness: 0.08,
      metalness: 0.0,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    const matPcb = new THREE.MeshStandardMaterial({ color: '#1E6F50', roughness: 0.42, metalness: 0.15 });
    const matSolarAbsorber = new THREE.MeshStandardMaterial({ color: '#16202A', roughness: 0.35, metalness: 0.62 });
    const matCopperFin = new THREE.MeshStandardMaterial({ color: '#B45309', roughness: 0.32, metalness: 0.72 });
    const matAmber = new THREE.MeshStandardMaterial({ color: '#F2B417', roughness: 0.35, metalness: 0.2 });

    const addFlange = (parent: THREE.Group, pos: THREE.Vector3, radius: number, rotZ = 0, rotX = 0, mat = matSteel) => {
      const fl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.055, 18), mat);
      fl.position.copy(pos);
      fl.rotation.z = rotZ;
      fl.rotation.x = rotX;
      fl.castShadow = !isSoftwareGl;
      parent.add(fl);
    };

    // 1. Enlarged & tilted solar thermal collector (2.72m x 1.76m, ~31 deg)
    const solar = makeGroup('solar_collector', -2.48, 0, 0);
    const tilt = 0.54;
    const solarPivotY = 1.24;
    const solarHead = new THREE.Group();
    solarHead.position.set(0, solarPivotY, 0);
    solarHead.rotation.z = tilt;

    const scBox = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.18, 1.76), matFrame);
    addClickable(scBox, 'solar_collector');
    solarHead.add(scBox);

    const scRim = new THREE.Mesh(new THREE.BoxGeometry(2.76, 0.045, 1.8), matSteel);
    scRim.position.y = 0.085;
    addClickable(scRim, 'solar_collector');
    solarHead.add(scRim);

    const scAbs = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.04, 1.56), matSolarAbsorber);
    scAbs.position.y = 0.08;
    addClickable(scAbs, 'solar_collector');
    solarHead.add(scAbs);

    for (let i = -3; i <= 3; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.032, 0.038), matCopperFin);
      rib.position.set(0, 0.105, i * 0.21);
      addClickable(rib, 'solar_collector');
      solarHead.add(rib);
    }

    const scGlass = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.025, 1.62), matGlass);
    scGlass.position.y = 0.135;
    scGlass.renderOrder = 2;
    solarHead.add(scGlass);

    const intakeHood = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.85), matCleanAirDuct);
    intakeHood.position.set(-1.38, 0.02, 0);
    addClickable(intakeHood, 'solar_collector');
    solarHead.add(intakeHood);

    const outManifold = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.56), matCleanAirDuct);
    outManifold.position.set(1.18, -0.15, 0);
    addClickable(outManifold, 'solar_collector');
    solarHead.add(outManifold);

    solar.add(solarHead);

    const sinT = Math.sin(tilt);
    const cosT = Math.cos(tilt);
    const legSpecs = [
      { lx: -0.98, z: -0.68 },
      { lx: 0.96, z: -0.68 },
      { lx: -0.98, z: 0.68 },
      { lx: 0.96, z: 0.68 },
    ];
    legSpecs.forEach(({ lx, z }) => {
      const wx = lx * cosT;
      const topY = solarPivotY + lx * sinT - 0.06;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, topY, 12), matSteel);
      leg.position.set(wx, topY / 2, z);
      addClickable(leg, 'solar_collector');
      solar.add(leg);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 12), matDarkIron);
      foot.position.set(wx, 0.015, z);
      solar.add(foot);
    });
    [-0.98, 0.96].forEach((lx) => {
      const wx = lx * cosT;
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 1.38), matDarkIron);
      brace.position.set(wx, 0.26, 0);
      solar.add(brace);
    });

    const solarOutletLocal = new THREE.Vector3(1.18, -0.25, 0)
      .applyAxisAngle(new THREE.Vector3(0, 0, 1), tilt)
      .add(new THREE.Vector3(-2.48, solarPivotY, 0));

    // 2. Drying chamber & golden grain tray
    const chamber = makeGroup('drying_chamber', 0, 0, 0);
    [[-0.84, -0.6], [0.84, -0.6], [-0.84, 0.6], [0.84, 0.6]].forEach(([x, z]) => {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.72, 0.085), matDarkIron);
      l.position.set(x, 0.36, z);
      addClickable(l, 'drying_chamber');
      chamber.add(l);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.14), matSteel);
      foot.position.set(x, 0.015, z);
      chamber.add(foot);
    });
    const chBase = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.5, 1.38), matFrame);
    chBase.position.y = 0.93;
    addClickable(chBase, 'drying_chamber');
    chamber.add(chBase);

    addFlange(chamber, new THREE.Vector3(-0.94, 0.93, 0), 0.175, Math.PI / 2, 0, matSteel);
    addFlange(chamber, new THREE.Vector3(0.94, 0.93, 0), 0.165, Math.PI / 2, 0, matSteel);

    const grainBed = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.18, 1.18), matGrain);
    grainBed.position.y = 1.27;
    addClickable(grainBed, 'drying_chamber');
    chamber.add(grainBed);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.66, 1.34), matGlass);
    hood.position.y = 1.66;
    hood.renderOrder = 3;
    chamber.add(hood);
    [[-0.9, -0.66], [0.9, -0.66], [-0.9, 0.66], [0.9, 0.66]].forEach(([x, z]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.05), matSteel);
      post.position.set(x, 1.64, z);
      chamber.add(post);
    });
    const hoodCap = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 1.44), matFrame);
    hoodCap.position.y = 2.02;
    addClickable(hoodCap, 'drying_chamber');
    chamber.add(hoodCap);

    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.42, 18), matCleanAirDuct);
    vent.position.set(0, 2.27, 0);
    addClickable(vent, 'drying_chamber');
    chamber.add(vent);
    const ventCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.12, 18), matSteel);
    ventCap.position.set(0, 2.58, 0);
    addClickable(ventCap, 'drying_chamber');
    chamber.add(ventCap);

    // 3. Biomass furnace
    const furnace = makeGroup('biomass_furnace', 2.15, 0, -0.78);
    const fBase = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.56, 0.06, 20), matDarkIron);
    fBase.position.y = 0.03;
    furnace.add(fBase);
    const fBody = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.49, 1.04, 20), matDarkIron);
    fBody.position.y = 0.56;
    addClickable(fBody, 'biomass_furnace');
    furnace.add(fBody);
    const fTop = new THREE.Mesh(new THREE.ConeGeometry(0.47, 0.18, 20), matExhaustDuct);
    fTop.position.y = 1.17;
    addClickable(fTop, 'biomass_furnace');
    furnace.add(fTop);
    const fDoor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.08), matExhaustDuct);
    fDoor.position.set(0, 0.42, 0.47);
    addClickable(fDoor, 'biomass_furnace');
    furnace.add(fDoor);
    const fGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.09, 0.025),
      new THREE.MeshStandardMaterial({ color: '#FF7B00', emissive: '#FF5500', emissiveIntensity: 0.9 }),
    );
    fGlow.position.set(0, 0.42, 0.515);
    furnace.add(fGlow);

    // 4. Heat exchanger (indirect cylinder with fins + floor stand)
    const hx = makeGroup('heat_exchanger', 1.72, 0, 0.22);
    const hxDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.92, 22), matSteel);
    hxDrum.rotation.z = Math.PI / 2;
    hxDrum.position.y = 0.93;
    addClickable(hxDrum, 'heat_exchanger');
    hx.add(hxDrum);
    for (let i = -3; i <= 3; i++) {
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.032, 22), matFrame);
      fin.rotation.z = Math.PI / 2;
      fin.position.set(i * 0.115, 0.93, 0);
      addClickable(fin, 'heat_exchanger');
      hx.add(fin);
    }
    [[-0.32, -0.2], [0.32, -0.2], [-0.32, 0.2], [0.32, 0.2]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.66, 0.055), matDarkIron);
      leg.position.set(lx, 0.33, lz);
      hx.add(leg);
    });
    const hxIntakeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.46, 0.93, 0),
      new THREE.Vector3(0.66, 0.93, 0.12),
      new THREE.Vector3(0.76, 0.93, 0.24),
    ]);
    const hxIntake = new THREE.Mesh(new THREE.TubeGeometry(hxIntakeCurve, 10, 0.115, 14, false), matCleanAirDuct);
    addClickable(hxIntake, 'heat_exchanger');
    hx.add(hxIntake);
    addFlange(hx, new THREE.Vector3(0.46, 0.93, 0), 0.155, Math.PI / 2);
    addFlange(hx, new THREE.Vector3(-0.46, 0.93, 0), 0.155, Math.PI / 2);

    // 5. Separate exhaust chimney
    const chimney = makeGroup('chimney', 2.72, 0, -0.35);
    const chimneyBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.14, 18), matDarkIron);
    chimneyBase.position.y = 0.07;
    chimney.add(chimneyBase);
    const chPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 3.08, 18), matExhaustDuct);
    chPipe.position.y = 1.68;
    addClickable(chPipe, 'chimney');
    chimney.add(chPipe);
    const chCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.08, 18), matSteel);
    chCollar.position.y = 1.56;
    chimney.add(chCollar);
    const rainCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.15, 18), matDarkIron);
    rainCap.position.y = 3.31;
    addClickable(rainCap, 'chimney');
    chimney.add(rainCap);

    // 6. Continuous duct network (clean air & separate exhaust flue)
    const duct = makeGroup('air_duct', 0, 0, 0);

    const solarToBlowerCurve = new THREE.CatmullRomCurve3([
      solarOutletLocal.clone(),
      new THREE.Vector3(-1.32, 1.52, 0),
      new THREE.Vector3(-1.24, 1.30, 0),
      new THREE.Vector3(-1.22, 1.12, 0),
    ]);
    const solarToBlowerMesh = new THREE.Mesh(
      new THREE.TubeGeometry(solarToBlowerCurve, 18, 0.13, 14, false),
      matCleanAirDuct,
    );
    addClickable(solarToBlowerMesh, 'air_duct');
    duct.add(solarToBlowerMesh);
    addFlange(duct, solarOutletLocal.clone().add(new THREE.Vector3(0, -0.02, 0)), 0.165, 0);

    const blowerToChamberCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.12, 0.93, 0),
      new THREE.Vector3(-1.02, 0.93, 0),
      new THREE.Vector3(-0.925, 0.93, 0),
    ]);
    const blowerToChamberMesh = new THREE.Mesh(
      new THREE.TubeGeometry(blowerToChamberCurve, 8, 0.135, 14, false),
      matCleanAirDuct,
    );
    addClickable(blowerToChamberMesh, 'air_duct');
    duct.add(blowerToChamberMesh);

    const hxToChamberCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.26, 0.93, 0.22),
      new THREE.Vector3(1.12, 0.93, 0.14),
      new THREE.Vector3(1.02, 0.93, 0.04),
      new THREE.Vector3(0.925, 0.93, 0),
    ]);
    const hxToChamberMesh = new THREE.Mesh(
      new THREE.TubeGeometry(hxToChamberCurve, 14, 0.125, 14, false),
      matWarmAirDuct,
    );
    addClickable(hxToChamberMesh, 'air_duct');
    duct.add(hxToChamberMesh);

    const furnaceToHxCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.15, 1.24, -0.78),
      new THREE.Vector3(2.10, 1.38, -0.45),
      new THREE.Vector3(1.98, 1.22, -0.10),
      new THREE.Vector3(1.92, 1.00, 0.02),
    ]);
    const furnaceToHxMesh = new THREE.Mesh(
      new THREE.TubeGeometry(furnaceToHxCurve, 18, 0.105, 14, false),
      matExhaustDuct,
    );
    addClickable(furnaceToHxMesh, 'heat_exchanger');
    duct.add(furnaceToHxMesh);
    addFlange(duct, new THREE.Vector3(2.15, 1.22, -0.78), 0.135, 0);

    const hxToChimneyCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.66, 1.22, 0.14),
      new THREE.Vector3(1.88, 1.54, 0.02),
      new THREE.Vector3(2.34, 1.58, -0.22),
      new THREE.Vector3(2.72, 1.56, -0.35),
    ]);
    const hxToChimneyMesh = new THREE.Mesh(
      new THREE.TubeGeometry(hxToChimneyCurve, 18, 0.105, 14, false),
      matExhaustDuct,
    );
    addClickable(hxToChimneyMesh, 'chimney');
    duct.add(hxToChimneyMesh);
    addFlange(duct, new THREE.Vector3(1.66, 1.23, 0.14), 0.14, 0);

    // 7. DC Blower
    const blower = makeGroup('blower', -1.22, 0, 0);
    const blStand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.24), matDarkIron);
    blStand.position.set(0, 0.36, 0);
    blower.add(blStand);
    const blFoot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.36), matSteel);
    blFoot.position.set(0, 0.015, 0);
    blower.add(blFoot);
    const blShell = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.24, 22), matDarkIron);
    blShell.rotation.x = Math.PI / 2;
    blShell.position.set(0, 0.93, 0);
    addClickable(blShell, 'blower');
    blower.add(blShell);
    const blHub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 14), matAmber);
    blHub.rotation.x = Math.PI / 2;
    blHub.position.set(0, 0.93, 0);
    addClickable(blHub, 'blower');
    blower.add(blHub);
    addFlange(blower, new THREE.Vector3(0, 1.15, 0), 0.16, 0);

    // 8. Damper
    const damper = makeGroup('damper', 1.07, 0.93, 0.09);
    const dpHousing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.34), matSteel);
    addClickable(dpHousing, 'damper');
    damper.add(dpHousing);
    const dpLever = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.30, 0.05), matAmber);
    dpLever.position.set(0, 0.18, 0.19);
    dpLever.rotation.z = 0.5;
    addClickable(dpLever, 'damper');
    damper.add(dpLever);

    // 9. Sensors
    const sensors = makeGroup('sensors', 0, 1.54, 0);
    const sht = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.09, 0.1),
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.4 }),
    );
    sht.position.set(-0.44, 0.14, 0);
    addClickable(sht, 'sensors');
    sensors.add(sht);
    const probe = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 10), matSteel);
    probe.position.set(0.32, -0.1, 0);
    addClickable(probe, 'sensors');
    sensors.add(probe);

    // 10. ESP32 controller box
    const esp = makeGroup('esp32', -0.44, 0.84, 0.78);
    const espCase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.14), matPcb);
    addClickable(espCase, 'esp32');
    esp.add(espCase);
    const espMount = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.1), matDarkIron);
    espMount.position.set(0, 0, -0.09);
    esp.add(espMount);

    // 11. Control panel & E-Stop
    const panel = makeGroup('control_panel', 0.20, 0.84, 0.78);
    const pnBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.16), matSteel);
    addClickable(pnBox, 'control_panel');
    panel.add(pnBox);
    const pnMount = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.1), matDarkIron);
    pnMount.position.set(0, 0, -0.1);
    panel.add(pnMount);
    const oled = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.14, 0.02),
      new THREE.MeshStandardMaterial({ color: '#0B1D26', emissive: '#113A4D', emissiveIntensity: 0.55 }),
    );
    oled.position.set(-0.07, 0.04, 0.085);
    addClickable(oled, 'control_panel');
    panel.add(oled);
    const estop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.05, 16),
      new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.3 }),
    );
    estop.rotation.x = Math.PI / 2;
    estop.position.set(0.14, -0.02, 0.095);
    addClickable(estop, 'control_panel');
    panel.add(estop);

    // Animated airflow & exhaust particles
    const particleGeo = new THREE.SphereGeometry(0.048, 8, 8);
    const makeStream = (
      points: THREE.Vector3[],
      color: string,
      count: number,
      speed: number,
      kind: ParticleStream['kind'],
      phaseOffset = 0,
    ): ParticleStream => {
      const curve = new THREE.CatmullRomCurve3(points);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: kind === 'exhaust' ? 0.78 : 0.88,
      });
      const mesh = new THREE.InstancedMesh(particleGeo, mat, count);
      mesh.renderOrder = 5;
      assembly.add(mesh);
      return { mesh, curve, count, speed, phaseOffset, kind };
    };

    const streams: ParticleStream[] = [
      makeStream(
        [
          new THREE.Vector3(-3.85, 0.42, 0),
          new THREE.Vector3(-2.55, 1.32, 0),
          solarOutletLocal.clone().add(new THREE.Vector3(0, 0.05, 0)),
          new THREE.Vector3(-1.22, 1.15, 0),
          new THREE.Vector3(-1.12, 0.93, 0),
          new THREE.Vector3(-0.72, 0.93, 0),
          new THREE.Vector3(-0.25, 1.35, 0),
        ],
        '#38BDF8',
        10,
        0.34,
        'solar',
      ),
      makeStream(
        [
          new THREE.Vector3(2.48, 0.93, 0.46),
          new THREE.Vector3(1.88, 0.93, 0.22),
          new THREE.Vector3(1.26, 0.93, 0.22),
          new THREE.Vector3(1.06, 0.93, 0.08),
          new THREE.Vector3(0.75, 0.93, 0),
          new THREE.Vector3(0.28, 1.35, 0),
        ],
        '#F59E0B',
        8,
        0.32,
        'hx_clean',
        0.1,
      ),
      makeStream(
        [
          new THREE.Vector3(0, 1.95, 0),
          new THREE.Vector3(0, 2.58, 0),
          new THREE.Vector3(0.06, 3.15, 0.04),
          new THREE.Vector3(-0.04, 3.65, 0.08),
        ],
        '#60A5FA',
        5,
        0.42,
        'moist',
        0.2,
      ),
      makeStream(
        [
          new THREE.Vector3(2.15, 1.24, -0.78),
          new THREE.Vector3(2.10, 1.38, -0.45),
          new THREE.Vector3(1.94, 1.08, 0.0),
          new THREE.Vector3(1.66, 1.26, 0.14),
          new THREE.Vector3(2.15, 1.56, -0.14),
          new THREE.Vector3(2.72, 1.66, -0.35),
          new THREE.Vector3(2.72, 3.35, -0.35),
          new THREE.Vector3(2.85, 4.05, -0.38),
        ],
        '#B91C1C',
        12,
        0.28,
        'exhaust',
        0.05,
      ),
    ];

    const loader = new GLTFLoader();
    loadGlbRef.current = (url: string) => {
      setGlbError(null);
      loader.load(
        url,
        (gltf) => {
          while (customGlbGroup.children.length > 0) {
            customGlbGroup.remove(customGlbGroup.children[0]);
          }
          customGlbGroup.add(gltf.scene);
          assembly.visible = false;
          if (labelsLayerRef.current) labelsLayerRef.current.style.display = 'none';
          requestRender();
        },
        undefined,
        () => {
          setGlbError('File .glb gagal dimuat. Pastikan format GLB valid.');
        },
      );
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      if (!assembly.visible) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const pid = hits[0].object.userData.partId as string;
        const found = PARTS.find((p) => p.id === pid) ?? null;
        setSelectedPart(found);
      } else {
        setSelectedPart(null);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const updateLabels = (explodeAmount: number) => {
      if (!showLabelsRef.current || !assembly.visible) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;

      LABELED_PARTS.forEach((p) => {
        const el = labelNodesRef.current.get(p.id);
        if (!el) return;
        _projVec
          .set(p.labelAnchor[0], p.labelAnchor[1], p.labelAnchor[2])
          .addScaledVector(new THREE.Vector3(...p.explodeOffset), explodeAmount);
        _projVec.project(camera);

        if (_projVec.z > 1 || _projVec.z < -1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }
        const x = (_projVec.x * 0.5 + 0.5) * w;
        const y = (-_projVec.y * 0.5 + 0.5) * h;
        const inView = x > 20 && x < w - 20 && y > 20 && y < h - 20;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = inView ? '1' : '0';
        el.style.pointerEvents = inView ? 'auto' : 'none';
      });
    };

    const updateParticles = (elapsedSec: number, explodeAmount: number) => {
      const dev = deviceRef.current;
      const mode = dev?.status.mode ?? 'IDLE';
      const fanOn = Boolean(dev?.actuators.fan);
      const bioOn = Boolean(dev?.actuators.biomassHeater);
      const solarActive = fanOn && (mode === 'SOLAR' || mode === 'HYBRID' || mode === 'IDLE');
      const hxActive = bioOn || mode === 'BIOMASS' || mode === 'HYBRID';
      const showParticles = explodeAmount < 0.15;

      streams.forEach((s) => {
        let active = showParticles;
        if (s.kind === 'solar') active = active && solarActive;
        if (s.kind === 'hx_clean') active = active && hxActive;
        if (s.kind === 'moist') active = active && (fanOn || bioOn);
        if (s.kind === 'exhaust') active = active && (bioOn || mode === 'BIOMASS' || mode === 'HYBRID');

        s.mesh.visible = active;
        if (!active) return;

        for (let i = 0; i < s.count; i++) {
          const u = (((i / s.count + elapsedSec * s.speed + s.phaseOffset) % 1) + 1) % 1;
          s.curve.getPointAt(u, _targetVec);
          _dummy.position.copy(_targetVec);
          const scale =
            s.kind === 'exhaust' && u > 0.86
              ? 1.0 + (u - 0.86) * 6.5
              : s.kind === 'moist' && u > 0.65
                ? 0.9 + (u - 0.65) * 3.0
                : 0.78 + Math.sin(u * Math.PI) * 0.35;
          _dummy.scale.setScalar(scale);
          _dummy.updateMatrix();
          s.mesh.setMatrixAt(i, _dummy.matrix);
        }
        s.mesh.instanceMatrix.needsUpdate = true;
      });
    };

    let frameId = 0;
    let disposed = false;
    let currentExplode = 0;
    let lastTime = performance.now();
    let elapsedSec = 0;
    let renderBusy = false;
    let renderDirty = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 160);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
        lastTime = now;

        let needsMore = false;

        if (!prefersReducedMotion && !document.hidden) {
          elapsedSec += dt;
        }

        const nextExplode = THREE.MathUtils.damp(currentExplode, explodeTargetRef.current, 6, dt);
        if (Math.abs(nextExplode - currentExplode) > 0.001) {
          currentExplode = nextExplode;
          partGroups.forEach(({ group, basePos, offset }) => {
            _targetVec.copy(basePos).addScaledVector(offset, currentExplode);
            group.position.copy(_targetVec);
          });
          if (Math.abs(explodeTargetRef.current - currentExplode) > 0.002) needsMore = true;
        }

        if (camGoalRef.current) {
          camera.position.lerp(camGoalRef.current.pos, 1 - Math.exp(-6 * dt));
          controls.target.lerp(camGoalRef.current.target, 1 - Math.exp(-6 * dt));
          if (
            camera.position.distanceTo(camGoalRef.current.pos) < 0.02 &&
            controls.target.distanceTo(camGoalRef.current.target) < 0.02
          ) {
            camGoalRef.current = null;
          } else {
            needsMore = true;
          }
        }

        fGlow.visible = Boolean(deviceRef.current?.actuators.biomassHeater);
        updateParticles(elapsedSec, currentExplode);

        controls.update();
        renderer.render(scene, camera);
        updateLabels(currentExplode);

        const done = () => {
          renderBusy = false;
          if (needsMore || renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    controls.addEventListener('change', requestRender);

    const animInterval = window.setInterval(
      () => {
        if (document.hidden) return;
        const movingUi = Math.abs(explodeTargetRef.current - currentExplode) > 0.002 || Boolean(camGoalRef.current);
        if (movingUi || !prefersReducedMotion) {
          requestRender();
        }
      },
      isSoftwareGl ? 320 : 40,
    );

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) renderer.compile(scene, camera);
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.clearInterval(animInterval);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      particleGeo.dispose();
      streams.forEach((s) => (s.mesh.material as THREE.Material).dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const applyPreset = (name: keyof typeof CAMERA_PRESETS) => {
    const p = CAMERA_PRESETS[name];
    camGoalRef.current = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
    };
  };

  const handleGlbUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setGlbLoadedName(file.name);
    loadGlbRef.current?.(url);
  };

  if (!webglReady) {
    return <PartsFallback device={device} />;
  }

  return (
    <div className="relative flex h-[calc(100vh-145px)] min-h-[520px] flex-col overflow-hidden rounded-xl border border-[#D9E2DC] bg-[#EDF2EE]">
      {/* Isolated WebGL Canvas Mount */}
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Toggleable Projected 2D HTML Component Labels */}
      <div ref={labelsLayerRef} className="pointer-events-none absolute inset-0 overflow-hidden">
        {LABELED_PARTS.map((p) => (
          <button
            key={p.id}
            type="button"
            ref={(el) => {
              if (el) labelNodesRef.current.set(p.id, el);
              else labelNodesRef.current.delete(p.id);
            }}
            onClick={() => setSelectedPart(p)}
            className={`absolute left-0 top-0 inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-semibold shadow-sm transition-colors whitespace-nowrap ${
              selectedPart?.id === p.id
                ? 'border-[#143D2A] bg-[#143D2A] text-white'
                : 'border-[#C4D1C8] bg-white/95 text-[#143D2A] hover:border-[#2F7D4A]'
            }`}
            style={{ opacity: 0, willChange: 'transform' }}
          >
            <span
              className="inline-block h-2 w-2 rounded-[2px] shrink-0"
              style={{ backgroundColor: p.labelColor }}
              aria-hidden="true"
            />
            <span>{p.shortLabel}</span>
          </button>
        ))}
      </div>

      {/* Minimal Top-Left Legend */}
      <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-[#D9E2DC] bg-white/95 px-3 py-2 text-xs text-[#143D2A] shadow-sm sm:left-4 sm:top-4 sm:px-3.5">
        <div className="font-display font-semibold">PADI-DRY Model 3D Interaktif</div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#4B6356]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#2E86AB]" />
            Udara surya bersih
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#D97706]" />
            Udara bersih HX
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#8B2635]" />
            Gas asap (terpisah)
          </span>
        </div>
        {glbLoadedName && (
          <div className="mt-1 text-[11px] text-[#2F7D4A]">Model GLB dimuat: {glbLoadedName}</div>
        )}
        {glbError && <div className="mt-1 text-[11px] text-[#B91C1C]">{glbError}</div>}
      </div>

      {/* Selected Component Card */}
      {selectedPart && (
        <div className="absolute right-3 top-3 z-20 w-72 max-w-[calc(100vw-2.5rem)] rounded-xl border border-[#D9E2DC] bg-white p-4 shadow-md sm:right-4 sm:top-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#143D2A]">{selectedPart.name}</h3>
            <button
              type="button"
              onClick={() => setSelectedPart(null)}
              className="rounded p-0.5 text-[#4B6356] hover:bg-[#F6F8F6]"
              aria-label="Tutup detail komponen"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#4B6356]">{selectedPart.functionDesc}</p>
          <div className="mt-3 border-t border-[#E9EFEA] pt-2 font-mono text-[11px] text-[#143D2A]">
            {selectedPart.sensorNote(device)}
          </div>
        </div>
      )}

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-3 left-1/2 z-10 flex w-[min(96%,920px)] -translate-x-1/2 flex-col items-center sm:bottom-4">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="mb-1 inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-[#D9E2DC] bg-white px-3 py-1 text-[11px] font-semibold text-[#143D2A] shadow-sm hover:bg-[#F6F8F6]"
        >
          {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span>{dockOpen ? 'Sembunyikan Kontrol' : 'Tampilkan Kontrol'}</span>
        </button>

        {dockOpen && (
          <div className="flex w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#D9E2DC] bg-white px-3.5 py-2.5 shadow-lg sm:gap-3 sm:px-4 sm:py-3">
            {/* Exploded View Slider */}
            <div className="flex min-w-[160px] flex-1 items-center gap-2.5">
              <label htmlFor="explode-slider" className="text-xs font-semibold text-[#143D2A] whitespace-nowrap">
                Exploded
              </label>
              <input
                id="explode-slider"
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={explodeValue}
                onChange={(e) => setExplodeValue(Number(e.target.value))}
                className="flex-1 accent-[#2F7D4A]"
              />
              <span className="w-8 text-right font-mono text-xs tabular-nums text-[#4B6356]">
                {Math.round(explodeValue * 100)}%
              </span>
            </div>

            {/* Camera Presets */}
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F6F8F6] p-1">
              {Object.keys(CAMERA_PRESETS).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => applyPreset(k)}
                  className="rounded-md px-2 py-1 text-xs font-medium capitalize text-[#4B6356] transition-colors hover:bg-white hover:text-[#143D2A]"
                >
                  {k}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setExplodeValue(0);
                  applyPreset('isometrik');
                }}
                className="rounded-md p-1 text-[#4B6356] hover:bg-white hover:text-[#143D2A]"
                title="Reset tampilan"
                aria-label="Reset tampilan 3D"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Labels Toggle & Optional Blender GLB Loader */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                aria-pressed={showLabels}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  showLabels
                    ? 'border-[#2F7D4A] bg-[#E9F3EC] text-[#143D2A]'
                    : 'border-[#C4D1C8] bg-white text-[#4B6356] hover:bg-[#F6F8F6]'
                }`}
              >
                <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Label</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".glb,.gltf"
                onChange={handleGlbUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C4D1C8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#143D2A] hover:bg-[#F6F8F6] whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5 text-[#2F7D4A]" aria-hidden="true" />
                <span>Muat .GLB</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
