import { normalMatrix } from "./matrix.js";

// Cartoon light: every part shows three flat tones (shade, middle, lit), so the toy keeps the
// flat look of the other toys while still reading as solid.
const VERTEX = `
attribute vec3 position;
attribute vec3 normal;
uniform mat4 view;
uniform mat4 model;
uniform mat3 turn;
varying vec3 facing;
void main() {
    facing = turn * normal;
    gl_Position = view * model * vec4(position, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
uniform vec3 colour;
uniform vec3 shade;
uniform vec3 light;
uniform float plain;
varying vec3 facing;
void main() {
    if (plain > 0.5) {
        gl_FragColor = vec4(colour, 1.0);
        return;
    }
    vec3 n = normalize(facing);
    float d = dot(n, light);
    float lit = smoothstep(-0.16, -0.04, d) * 0.5 + smoothstep(0.42, 0.52, d) * 0.5;
    vec3 c = mix(shade, colour, lit);
    c = mix(c, vec3(1.0), 0.08 * smoothstep(0.86, 0.94, n.y));
    gl_FragColor = vec4(c, 1.0);
}`;

const DUSK = [0.23, 0.18, 0.29]; // what shadowed sides lean towards
const SHADE = 0.34;

// Colours as "#rrggbb" become 0..1 triples, worked out once.
const tones = new Map();
function tone(hex) {
    let t = tones.get(hex);
    if (!t) {
        const n = parseInt(hex.slice(1), 16);
        const c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
        t = { colour: c, shade: c.map((v, i) => v + (DUSK[i] - v) * SHADE) };
        tones.set(hex, t);
    }
    return t;
}

export class Renderer {
    #gl;
    #where = {};
    #at = {};

    constructor(canvas) {
        const gl = canvas.getContext("webgl", { antialias: true, alpha: false, preserveDrawingBuffer: false });
        if (!gl) throw new Error("no webgl");
        this.#gl = gl;
        const program = gl.createProgram();
        for (const [type, source] of [
            [gl.VERTEX_SHADER, VERTEX],
            [gl.FRAGMENT_SHADER, FRAGMENT],
        ]) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
            gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
        gl.useProgram(program);
        for (const name of ["view", "model", "turn", "colour", "shade", "light", "plain"]) {
            this.#where[name] = gl.getUniformLocation(program, name);
        }
        this.#at.position = gl.getAttribLocation(program, "position");
        this.#at.normal = gl.getAttribLocation(program, "normal");
        gl.enableVertexAttribArray(this.#at.position);
        gl.enableVertexAttribArray(this.#at.normal);
        gl.enable(gl.DEPTH_TEST);
    }

    // Sends a shape to the graphics card. `changing` shapes get new corners every frame.
    shape({ positions, normals, indices }, changing = false) {
        const gl = this.#gl;
        const usage = changing ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW;
        const make = (target, data) => {
            const buffer = gl.createBuffer();
            gl.bindBuffer(target, buffer);
            gl.bufferData(target, data, usage);
            return buffer;
        };
        return {
            positions: make(
                gl.ARRAY_BUFFER,
                positions instanceof Float32Array ? positions : new Float32Array(positions),
            ),
            normals: make(gl.ARRAY_BUFFER, normals instanceof Float32Array ? normals : new Float32Array(normals)),
            indices: make(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices)),
            count: indices.length,
        };
    }

    update(shape, positions, normals) {
        const gl = this.#gl;
        gl.bindBuffer(gl.ARRAY_BUFFER, shape.positions);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, positions);
        gl.bindBuffer(gl.ARRAY_BUFFER, shape.normals);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, normals);
    }

    begin(width, height, background, view, light) {
        const gl = this.#gl;
        gl.viewport(0, 0, width, height);
        const { colour } = tone(background);
        gl.clearColor(colour[0], colour[1], colour[2], 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniformMatrix4fv(this.#where.view, false, view);
        gl.uniform3f(this.#where.light, light.x, light.y, light.z);
    }

    // Flat shapes ignore the light and don't hide what's drawn after them: used for shadows.
    flat(on) {
        const gl = this.#gl;
        gl.uniform1f(this.#where.plain, on ? 1 : 0);
        gl.depthMask(!on);
        if (on) gl.disable(gl.DEPTH_TEST);
        else gl.enable(gl.DEPTH_TEST);
    }

    draw(shape, model, hex) {
        const gl = this.#gl;
        const t = tone(hex);
        gl.uniformMatrix4fv(this.#where.model, false, model);
        gl.uniformMatrix3fv(this.#where.turn, false, normalMatrix(model));
        gl.uniform3fv(this.#where.colour, t.colour);
        gl.uniform3fv(this.#where.shade, t.shade);
        gl.bindBuffer(gl.ARRAY_BUFFER, shape.positions);
        gl.vertexAttribPointer(this.#at.position, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, shape.normals);
        gl.vertexAttribPointer(this.#at.normal, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shape.indices);
        gl.drawElements(gl.TRIANGLES, shape.count, gl.UNSIGNED_SHORT, 0);
    }
}
