const CURSOR_RADIUS = 30;

/** A warm light around the pointer. */
export function drawGlow(ctx: CanvasRenderingContext2D, { x, y }: { x: number; y: number }): void {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, CURSOR_RADIUS);
  glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
  glow.addColorStop(0.75, 'rgba(255, 67, 10, 0.55)');
  glow.addColorStop(1, 'rgba(255, 67, 10, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, CURSOR_RADIUS, 0, Math.PI * 2);
  ctx.fill();
}
