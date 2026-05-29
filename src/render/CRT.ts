/**
 * CRT post-processor (WebGL2).
 *
 * The whole demo is composited onto a flat 2D scene-canvas at a fixed internal
 * resolution; this pass uploads that canvas as a texture and renders it through
 * a single fragment shader that simulates a phosphor CRT: barrel curvature,
 * scanlines + aperture-grille mask, chromatic aberration, cheap bloom, vignette,
 * brightness flicker, a slow rolling VHS band and fine noise/dither.
 *
 * One pass, a handful of texture taps - cheap enough for a locked 60 FPS while
 * still looking like hardware rather than a CSS filter. `setEnabled` blends the
 * effect amount so the C key toggle is a smooth dissolve, not a hard cut.
 */

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2  uRes;       // output resolution (px)
uniform float uTime;
uniform float uEnergy;    // 0..1 music energy
uniform float uAmount;    // 0..1 CRT blend (0 = clean)

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Barrel / pincushion screen curvature.
vec2 curve(vec2 uv, float amt) {
  uv = uv * 2.0 - 1.0;
  vec2 offset = abs(uv.yx) / vec2(6.0, 5.0);
  uv += uv * offset * offset * amt;
  return uv * 0.5 + 0.5;
}

void main() {
  float amt = uAmount;
  vec2 uvFlat = vUv;
  vec2 uv = mix(uvFlat, curve(uvFlat, 1.0), amt);

  // Outside the curved screen -> black bezel.
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);

  // Rolling VHS band: a faint horizontal disturbance creeping down-screen.
  float band = sin((uv.y * 3.0 - uTime * 0.35) * 6.2831);
  float bandMask = smoothstep(0.96, 1.0, band) * amt;
  uv.x += bandMask * 0.004;

  // Chromatic aberration grows toward the edges.
  float dist = distance(uv, vec2(0.5));
  vec2 dir = (uv - 0.5);
  float ca = (0.0012 + 0.004 * dist) * amt;
  float r = texture(uTex, uv + dir * ca).r;
  float g = texture(uTex, uv).g;
  float b = texture(uTex, uv - dir * ca).b;
  vec3 col = vec3(r, g, b);

  // Cheap bloom: a few diagonal taps of the bright areas.
  vec3 bloom = vec3(0.0);
  vec2 px = 1.5 / uRes;
  bloom += texture(uTex, uv + vec2(px.x, px.y)).rgb;
  bloom += texture(uTex, uv + vec2(-px.x, px.y)).rgb;
  bloom += texture(uTex, uv + vec2(px.x, -px.y)).rgb;
  bloom += texture(uTex, uv + vec2(-px.x, -px.y)).rgb;
  bloom *= 0.25;
  bloom = max(bloom - 0.45, 0.0); // only bright phosphor blooms
  col += bloom * (0.55 + 0.25 * uEnergy) * amt;

  // Scanlines (vertical) + aperture grille (horizontal RGB triads).
  float scan = 0.5 + 0.5 * sin(uv.y * uRes.y * 1.05);
  scan = mix(1.0, 0.78 + 0.22 * scan, amt);
  float grille = 0.85 + 0.15 * sin(uv.x * uRes.x * 1.5);
  grille = mix(1.0, grille, amt);
  col *= scan * grille;

  // Vignette (gentle - keeps the corners readable, e.g. the now-playing HUD).
  float vig = smoothstep(0.98, 0.45, dist);
  col *= mix(1.0, vig, amt * 0.6);

  // Mains-hum brightness flicker + music throb.
  float flicker = 1.0 + (sin(uTime * 8.0) * 0.012 + uEnergy * 0.05) * amt;
  col *= flicker;

  // Fine animated noise / dither.
  float n = hash(uv * uRes + uTime * 60.0);
  col += (n - 0.5) * 0.05 * amt;

  col *= inside;
  fragColor = vec4(col, 1.0);
}`;

export class CRT {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private tex: WebGLTexture;
  private vao: WebGLVertexArrayObject;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  private amount = 1; // current blend
  private targetAmount = 1; // 1 = CRT on, 0 = clean

  constructor(
    private outputCanvas: HTMLCanvasElement,
    private source: HTMLCanvasElement,
  ) {
    const gl = outputCanvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("WebGL2 is required for the CRT pipeline.");
    this.gl = gl;

    this.program = this.buildProgram(VERT, FRAG);
    gl.useProgram(this.program);

    // Fullscreen triangle-pair quad.
    const buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    const loc = gl.getAttribLocation(this.program, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    for (const name of ["uTex", "uRes", "uTime", "uEnergy", "uAmount"]) {
      this.uniforms[name] = gl.getUniformLocation(this.program, name);
    }

    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  }

  setEnabled(on: boolean): void {
    this.targetAmount = on ? 1 : 0;
  }

  toggle(): boolean {
    this.targetAmount = this.targetAmount > 0.5 ? 0 : 1;
    return this.targetAmount > 0.5;
  }

  resize(w: number, h: number): void {
    this.outputCanvas.width = w;
    this.outputCanvas.height = h;
  }

  render(time: number, energy: number, dt: number): void {
    const gl = this.gl;

    // Smoothly approach the toggle target.
    this.amount += (this.targetAmount - this.amount) * Math.min(1, dt * 6);

    gl.viewport(0, 0, this.outputCanvas.width, this.outputCanvas.height);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    // Upload current scene frame.
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.source,
    );

    gl.uniform1i(this.uniforms.uTex, 0);
    gl.uniform2f(
      this.uniforms.uRes,
      this.outputCanvas.width,
      this.outputCanvas.height,
    );
    gl.uniform1f(this.uniforms.uTime, time);
    gl.uniform1f(this.uniforms.uEnergy, energy);
    gl.uniform1f(this.uniforms.uAmount, this.amount);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private buildProgram(vs: string, fs: string): WebGLProgram {
    const gl = this.gl;
    const compile = (type: number, src: string): WebGLShader => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(sh);
        throw new Error(`Shader compile failed: ${log}`);
      }
      return sh;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`Program link failed: ${gl.getProgramInfoLog(prog)}`);
    }
    return prog;
  }
}
