// RUNTUH — configuration: world size, physics tuning and material palette.
// One clear job: every number the engine, the world and the renderer share lives here.
export const WORLD = {
  width: 1280,
  height: 720,
  groundY: 640,
  wallLeft: -40,
  wallRight: 1320,
};

export const PHYSICS = {
  gravityDefault: 1500,
  gravityMin: 0,
  gravityMax: 3000,
  windMax: 900,
  step: 1 / 60,
  contactIterations: 20,
  jointIterations: 20,
  positionSlop: 0.5,
  restitutionThreshold: 120,
  maxBodies: 240,
};

export const MATERIALS = {
  wood: { density: 0.0011, restitution: 0.08, friction: 0.55, fill: '#b07a3f', edge: '#7d5426', grain: '#8a5f2e' },
  stone: { density: 0.0022, restitution: 0.02, friction: 0.8, fill: '#8d939e', edge: '#5f646d', grain: '#a9aeb8' },
  metal: { density: 0.0016, restitution: 0.25, friction: 0.35, fill: '#5f7fa8', edge: '#3c5570', grain: '#7d9cc4' },
  rubber: { density: 0.0012, restitution: 0.45, friction: 0.95, fill: '#2b2f36', edge: '#17191d', grain: '#4a505c' },
  ball: { density: 0.001, restitution: 0.55, friction: 0.4, fill: '#e4572e', edge: '#a83a1c', grain: '#f4835f' },
  glass: { density: 0.0009, restitution: 0.3, friction: 0.2, fill: '#9fd8e8', edge: '#5aa7bd', grain: '#c8ecf5' },
};

export const BALL_COLORS = ['#e4572e', '#f2a541', '#2e86e4', '#37b24d', '#9c6bce', '#e64980'];

export const TOOLS = [
  { id: 'grab', key: '1', label: 'Pegang' },
  { id: 'block', key: '2', label: 'Balok' },
  { id: 'beam', key: '3', label: 'Beam' },
  { id: 'wheel', key: '4', label: 'Roda' },
  { id: 'ball', key: '5', label: 'Bola' },
  { id: 'rope', key: '6', label: 'Tali' },
  { id: 'bomb', key: '7', label: 'Bom' },
  { id: 'erase', key: '8', label: 'Hapus' },
];

export const PRESETS = [
  { id: 'tower', label: 'Menara' },
  { id: 'bridge', label: 'Jembatan' },
  { id: 'catapult', label: 'Katapel' },
  { id: 'vehicle', label: 'Kendaraan' },
];
