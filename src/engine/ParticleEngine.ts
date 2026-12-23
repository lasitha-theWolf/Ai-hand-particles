import { bindTexture, createProgram, createTarget, deleteTarget, type Program, type Target } from "./gl";
import { viewFor, type Hand } from "./hand";
import { HandForces } from "./HandForces";
import * as shaders from "./shaders";
import { PALETTE, type WorldId } from "./worlds";

const STEP = 1 / 60; // the simulation is tuned for 60 steps a second
const MORPH_SECONDS = 1.1;
const BACKGROUND = [0.012, 0.016, 0.05] as const;
/** Particle grids to fall back to, largest first. 512 means 512 x 512 = 262,144 particles. */
const GRIDS = [512, 384, 256, 192];

interface Pictures { scene: Target; near: [Target, Target]; wide: [Target, Target] }

/**
 * Simulates and draws the particles on the GPU. Positions and velocities live in two textures:
 * each frame a shader reads one pair and writes the other, then the pairs swap.
 */
export class ParticleEngine {
  readonly forces = new HandForces();
  /** Called when a fist, not the page, changes the world. */
  onWorldChange?: (world: WorldId) => void;

  private readonly gl: WebGL2RenderingContext;
  private readonly simulate: Program;
  private readonly dots: Program;
  private readonly blur: Program;
  private readonly composite: Program;
  private readonly vao: WebGLVertexArrayObject;
  private read!: Target;
  private write!: Target;
  private pictures?: Pictures;
  private grid = GRIDS[0];
  private world: WorldId = 0;
  private previousWorld: WorldId = 0;
  private morph = 1;
  private time = 0;
  private slowFor = 0;
  private frameRate = 60;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl?.getExtension("EXT_color_buffer_float")) {
      throw new Error("This browser can't run it. Try Chrome or Edge on a computer with a graphics card.");
    }
    this.gl = gl;
    this.simulate = createProgram(gl, shaders.fullscreenVert, shaders.simulateFrag);
    this.dots = createProgram(gl, shaders.particleVert, shaders.particleFrag);
    this.blur = createProgram(gl, shaders.fullscreenVert, shaders.blurFrag);
    this.composite = createProgram(gl, shaders.fullscreenVert, shaders.compositeFrag);
    this.vao = gl.createVertexArray();
    this.scatter();
  }

  get particles() { return this.grid * this.grid; }
  get fps() { return Math.round(this.frameRate); }

  setWorld(world: WorldId) {
    if (world === this.world) return;
    this.previousWorld = this.world;
    this.world = world;
    this.morph = 0;
  }

  /** Advances by `dt` seconds and draws. `adapt` lets slow computers drop to fewer particles. */
  frame(dt: number, hands: readonly Hand[], adapt: boolean) {
    this.frameRate += (1 / dt - this.frameRate) * 0.05;
    this.resize();
    if (this.forces.update(hands, dt)) {
      const next = ((this.world + 1) % 4) as WorldId;
      this.setWorld(next);
      this.onWorldChange?.(next);
    }
    this.gl.bindVertexArray(this.vao);
    const steps = Math.max(1, Math.round(dt / STEP));
    for (let i = 0; i < steps; i++) this.step(dt / steps);
    this.draw();
    if (adapt) this.adaptQuality(dt);
  }

  dispose() {
    const { gl } = this;
    deleteTarget(gl, this.read);
    deleteTarget(gl, this.write);
    this.deletePictures();
    for (const program of [this.simulate, this.dots, this.blur, this.composite]) gl.deleteProgram(program.handle);
    gl.deleteVertexArray(this.vao);
  }

  /** Starts every particle in a loose cloud. Seeded, so it looks the same each time. */
  private scatter() {
    const { gl, grid } = this;
    const position = new Float32Array(grid * grid * 4);
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < position.length; i += 4) {
      const angle = random() * Math.PI * 2;
      const z = random() * 2 - 1;
      const radius = Math.sqrt(1 - z * z) * (1 + random());
      position.set([Math.cos(angle) * radius, Math.sin(angle) * radius, z, 1], i);
    }
    this.read = createTarget(gl, grid, grid, "data", [position, new Float32Array(position.length)]);
    this.write = createTarget(gl, grid, grid, "data", [null, null]);
  }

  private resize() {
    const { canvas, gl } = this;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(16, Math.round(canvas.clientWidth * scale));
    const height = Math.max(16, Math.round(canvas.clientHeight * scale));
    if (this.pictures && canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    this.deletePictures();
    const small = (divide: number) =>
      createTarget(gl, Math.max(1, Math.floor(width / divide)), Math.max(1, Math.floor(height / divide)), "picture");
    this.pictures = { scene: small(1), near: [small(4), small(4)], wide: [small(16), small(16)] };
  }

  private deletePictures() {
    if (!this.pictures) return;
    const { scene, near, wide } = this.pictures;
    [scene, ...near, ...wide].forEach((target) => deleteTarget(this.gl, target));
    this.pictures = undefined;
  }

  private step(dt: number) {
    const { gl, forces, read, write, grid } = this;
    const { handle, uniforms: u } = this.simulate;
    this.time += dt;
    this.morph = Math.min(1, this.morph + dt / MORPH_SECONDS);
    gl.useProgram(handle);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, grid, grid);
    gl.uniform1f(u.t, this.time);
    gl.uniform1f(u.dt, dt);
    gl.uniform1f(u.blend, this.morph);
    gl.uniform1f(u.N, grid * grid);
    gl.uniform1i(u.world, this.world);
    gl.uniform1i(u.prevWorld, this.previousWorld);
    gl.uniform4fv(u.H, forces.points);
    gl.uniform4fv(u.HV, forces.velocity);
    gl.uniform4fv(u.pinch, forces.pinch);
    gl.uniform4fv(u.stretch, forces.stretch);
    gl.uniform3fv(u.mid, forces.middle);
    bindTexture(gl, u.tP, 0, read.textures[0]);
    bindTexture(gl, u.tV, 1, read.textures[1]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, write.framebuffer);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    [this.read, this.write] = [write, read];
  }

  private draw() {
    const { gl, canvas, grid } = this;
    const { width, height } = canvas;
    const zoom = 1 / viewFor(width / height).y;
    const { scene, near, wide } = this.pictures!;

    // particles, added on top of each other like light
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.framebuffer);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const { handle, uniforms: u } = this.dots;
    gl.useProgram(handle);
    gl.uniform2f(u.res, width, height);
    gl.uniform4f(u.view, 0, 0, zoom, 0);
    gl.uniform1f(u.px, Math.max(1.3, (height / 620) * Math.sqrt(zoom)));
    gl.uniform1f(u.gain, 0.3 * (512 / grid) ** 1.2 * (height > 1000 ? 1 : 1.25)); // fewer dots, brighter dots
    gl.uniform1f(u.blend, this.morph);
    gl.uniform1i(u.world, this.world);
    gl.uniform1i(u.prevWorld, this.previousWorld);
    gl.uniform3fv(u.pal, PALETTE);
    bindTexture(gl, u.tP, 0, this.read.textures[0]);
    bindTexture(gl, u.tV, 1, this.read.textures[1]);
    gl.drawArrays(gl.POINTS, 0, grid * grid);
    gl.disable(gl.BLEND);

    // two sizes of glow
    this.blurPass(scene, near[0], 1, 0);
    this.blurPass(near[0], near[1], 0, 1);
    this.blurPass(near[1], near[0], 1.6, 0);
    this.blurPass(near[0], near[1], 0, 1.6);
    this.blurPass(near[1], wide[0], 1, 0);
    this.blurPass(wide[0], wide[1], 0, 1);
    this.blurPass(wide[1], wide[0], 2, 0);
    this.blurPass(wide[0], wide[1], 0, 2);

    const { handle: last, uniforms: c } = this.composite;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(last);
    bindTexture(gl, c.a, 0, scene.textures[0]);
    bindTexture(gl, c.b, 1, near[1].textures[0]);
    bindTexture(gl, c.c, 2, wide[1].textures[0]);
    gl.uniform3f(c.bg, ...BACKGROUND);
    gl.uniform1f(c.t, this.time % 10);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private blurPass(from: Target, to: Target, x: number, y: number) {
    const { gl } = this;
    const { handle, uniforms: u } = this.blur;
    gl.useProgram(handle);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.framebuffer);
    gl.viewport(0, 0, to.width, to.height);
    bindTexture(gl, u.a, 0, from.textures[0]);
    gl.uniform2f(u.d, x / to.width, y / to.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private adaptQuality(dt: number) {
    this.slowFor = this.frameRate < 32 ? this.slowFor + dt : 0;
    const smaller = GRIDS[GRIDS.indexOf(this.grid) + 1];
    if (this.slowFor < 3 || !smaller) return;
    deleteTarget(this.gl, this.read);
    deleteTarget(this.gl, this.write);
    this.grid = smaller;
    this.slowFor = 0;
    this.frameRate = 60;
    this.scatter();
  }
}
