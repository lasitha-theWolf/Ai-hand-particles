type GL = WebGL2RenderingContext;

export interface Program {
  handle: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

export interface Target {
  width: number;
  height: number;
  textures: WebGLTexture[];
  framebuffer: WebGLFramebuffer;
}

export function createProgram(gl: GL, vertex: string, fragment: string): Program {
  const handle = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(`Shader: ${gl.getShaderInfoLog(shader)}`);
    }
    gl.attachShader(handle, shader);
    gl.deleteShader(shader); // freed together with the program
  }
  gl.linkProgram(handle);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
    throw new Error(`Program: ${gl.getProgramInfoLog(handle)}`);
  }
  const uniforms: Program["uniforms"] = {};
  const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const { name } = gl.getActiveUniform(handle, i)!;
    uniforms[name.replace("[0]", "")] = gl.getUniformLocation(handle, name);
  }
  return { handle, uniforms };
}

/** A framebuffer with one texture per `data` entry. Particle data is 32-bit, pictures are 16-bit. */
export function createTarget(
  gl: GL, width: number, height: number, kind: "data" | "picture", data: (Float32Array | null)[] = [null],
): Target {
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  const [format, type, filter] = kind === "data"
    ? [gl.RGBA32F, gl.FLOAT, gl.NEAREST]
    : [gl.RGBA16F, gl.HALF_FLOAT, gl.LINEAR];
  const textures = data.map((pixels, i) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, width, height, 0, gl.RGBA, type, pixels);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0);
    return texture;
  });
  gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  return { width, height, textures, framebuffer };
}

export function deleteTarget(gl: GL, target: Target) {
  target.textures.forEach((texture) => gl.deleteTexture(texture));
  gl.deleteFramebuffer(target.framebuffer);
}

export function bindTexture(gl: GL, uniform: WebGLUniformLocation | null, unit: number, texture: WebGLTexture) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.uniform1i(uniform, unit);
}
