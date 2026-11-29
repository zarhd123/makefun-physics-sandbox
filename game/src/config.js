// Every tuning number, colour and part definition in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. The toolbar is a DOM panel on the left; the canvas world starts at x=216.
export const FIELD = { width: 1280, height: 720, groundY: 664 };
export const WORLD = { x: 216, y: 0, width: 1064, height: 720, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;
export const SUBSTEPS = 2;
export const ITERATIONS = 24;

export const GRAVITY = 1500;
export const AIR_DAMPING = 0.999;
export const GROUND_FRICTION = 0.998;
export const RESTITUTION = 0.25;
export const GRID = 20;

export const PARTS = {
  block: { label: 'Wood Block', w: 64, h: 64, cost: 30, density: 1.0, color: '#b07a3e' },
  plank: { label: 'Plank', w: 150, h: 18, cost: 25, density: 0.8, color: '#c98f4a' },
  ball: { label: 'Steel Ball', r: 22, cost: 20, density: 2.2, color: '#8d99ae' },
  wheel: { label: 'Wheel', r: 27, cost: 35, density: 1.4, color: '#2b2d42' },
  spring: { label: 'Spring', cost: 20, color: '#e63946' },
  rope: { label: 'Rope', cost: 15, color: '#d9c27a' },
  pin: { label: 'Pin / Nail', cost: 0, color: '#ef476f' },
  erase: { label: 'Eraser', cost: 0, color: '#adb5bd' },
  move: { label: 'Grab / Move', cost: 0, color: '#80ed99' },
};

export const PALETTE = {
  backdrop: '#20242e',
  skyTop: '#2b3242',
  skyBottom: '#3d4a63',
  ground: '#4a3b2c',
  groundTop: '#6b543a',
  platform: '#5a4a35',
  panel: '#232833',
  panelEdge: '#39415a',
  text: '#f2f0e9',
  muted: '#9aa3b2',
  accent: '#ffb703',
  accent2: '#2ec4b6',
  danger: '#ef476f',
  goal: '#57cc99',
  goalEdge: '#2a9d8f',
  wood: '#b07a3e',
  woodDark: '#7d5527',
  woodLight: '#d9a05b',
  steel: '#8d99ae',
  steelDark: '#5c6675',
  rubber: '#2b2d42',
  rope: '#d9c27a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best challenge stars are kept between visits (this browser only). */
export const BEST_KEY = 'tumbleworks.best';
