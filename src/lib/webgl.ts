/** Without a graphics chip, browsers imitate one, which draws only a few frames a second. */
export function isDrawnInSoftware(gl: WebGL2RenderingContext): boolean {
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer: unknown = gl.getParameter(names?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  return /swiftshader|llvmpipe|software|basic render/i.test(String(renderer));
}

/**
 * A graphics chip that can add up light, which every world needs. Null where there is none, or
 * where it is only imitated.
 */
export function openWebGL(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl) return null;
  const canAddLight =
    gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
  if (canAddLight && !isDrawnInSoftware(gl)) return gl;
  closeWebGL(gl);
  return null;
}

/** Browsers allow only a few of these at a time, so an unused one is given back. */
export function closeWebGL(gl: WebGL2RenderingContext): void {
  gl.getExtension('WEBGL_lose_context')?.loseContext();
}

let answer: boolean | undefined;

/**
 * Whether this browser can draw the worlds. Where it can't, the words are shown as plain text, so
 * you only need this to leave out things around them, such as a list of looks. False on a server.
 */
export function isSupported(): boolean {
  if (typeof document === 'undefined') return false;
  if (answer !== undefined) return answer;
  const gl = openWebGL(document.createElement('canvas'));
  if (gl) closeWebGL(gl);
  answer = gl !== null;
  return answer;
}
