import * as THREE from "three";

/**
 * Authored shader #1 — aperture-responsive caustic plate.
 * Interference rings pooled on the basalt plate under the instrument; their
 * frequency, core size and brightness follow the iris position.
 */
export function makeCausticsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uAperture: { value: 0.5 },
      uColor: { value: new THREE.Color("#ffb45e") },
      uIntensity: { value: 1.25 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAperture;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float a = atan(p.y, p.x);
        // stopped down: tight bright core, sparse rings. wide open: broad soft interference.
        float freq = mix(9.0, 34.0, uAperture);
        float ring = sin(r * freq - uTime * 0.45 + sin(a * 9.0) * 0.4 * (1.0 - uAperture));
        float rings = pow(max(ring, 0.0), 5.0);
        float falloff = smoothstep(1.0, 0.2, r);
        float core = exp(-r * r * mix(30.0, 6.0, uAperture));
        float v = rings * falloff * 0.75 + core * 1.05;
        v *= 0.30 + 0.70 * uAperture;
        v *= smoothstep(1.0, 0.86, r); // keep the plate edge clean
        gl_FragColor = vec4(uColor * v * uIntensity, v);
      }
    `,
  });
}

/**
 * Authored shader #2 — the light shaft leaving the core.
 * A view-dependent additive shell: edges glow, the shaft fades along its
 * length, and its radius/intensity track the aperture.
 */
export function makeBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uAperture: { value: 0.5 },
      uColor: { value: new THREE.Color("#ffc07a") },
      uIntensity: { value: 0.5 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      varying float vY;
      void main() {
        vY = uv.y;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAperture;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vN;
      varying vec3 vV;
      varying float vY;
      void main() {
        float edge = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.7);
        float fade = pow(1.0 - vY, 1.9) * smoothstep(0.0, 0.10, vY);
        float shimmer = 0.9 + 0.1 * sin(uTime * 2.1 + vY * 14.0);
        float v = edge * fade * uIntensity * shimmer * (0.35 + 0.65 * uAperture);
        gl_FragColor = vec4(uColor * v, v);
      }
    `,
  });
}
