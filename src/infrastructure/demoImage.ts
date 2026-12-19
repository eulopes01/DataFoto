export const DEMO_WIDTH = 1280;
export const DEMO_HEIGHT = 854;

type Point = readonly [number, number];

function fillSky(context: CanvasRenderingContext2D): void {
  const sky = context.createLinearGradient(0, 0, 0, DEMO_HEIGHT * 0.65);
  sky.addColorStop(0, "#101622");
  sky.addColorStop(0.55, "#232B3E");
  sky.addColorStop(1, "#3A3649");
  context.fillStyle = sky;
  context.fillRect(0, 0, DEMO_WIDTH, DEMO_HEIGHT);
}

function drawSun(context: CanvasRenderingContext2D): void {
  const [x, y] = [DEMO_WIDTH * 0.68, DEMO_HEIGHT * 0.56];
  const glow = context.createRadialGradient(x, y, 10, x, y, 420);
  glow.addColorStop(0, "rgba(255, 176, 32, 0.35)");
  glow.addColorStop(0.5, "rgba(124, 58, 237, 0.14)");
  glow.addColorStop(1, "rgba(16, 22, 34, 0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, DEMO_WIDTH, DEMO_HEIGHT);
  context.beginPath();
  context.arc(x, y, 44, 0, Math.PI * 2);
  context.fillStyle = "rgba(255, 212, 133, 0.9)";
  context.fill();
}

function fillRange(context: CanvasRenderingContext2D, color: string, ridge: Point[]): void {
  context.fillStyle = color;
  context.beginPath();
  ridge.forEach(([x, y], index) => (index === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
  context.lineTo(DEMO_WIDTH, DEMO_HEIGHT);
  context.lineTo(0, DEMO_HEIGHT);
  context.closePath();
  context.fill();
}

function drawGrid(context: CanvasRenderingContext2D): void {
  context.strokeStyle = "rgba(255,255,255,0.08)";
  context.lineWidth = 2;
  context.beginPath();
  for (const fraction of [1 / 3, 2 / 3]) {
    context.moveTo(DEMO_WIDTH * fraction, 0);
    context.lineTo(DEMO_WIDTH * fraction, DEMO_HEIGHT);
    context.moveTo(0, DEMO_HEIGHT * fraction);
    context.lineTo(DEMO_WIDTH, DEMO_HEIGHT * fraction);
  }
  context.stroke();
}

/** The sample picture shown before the user opens a photo. It is drawn, never downloaded. */
export function createDemoImage(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = DEMO_WIDTH;
  canvas.height = DEMO_HEIGHT;
  const context = canvas.getContext("2d");
  if (context === null) return canvas;
  fillSky(context);
  drawSun(context);
  fillRange(context, "#1B202C", [[0, 560], [180, 470], [390, 520], [620, 430], [860, 515], [1080, 455], [1280, 510]]);
  fillRange(context, "#131720", [[0, 630], [240, 540], [520, 610], [780, 520], [1020, 595], [1280, 545]]);
  context.fillStyle = "#0D1017";
  context.fillRect(0, 690, DEMO_WIDTH, 164);
  drawGrid(context);
  return canvas;
}
