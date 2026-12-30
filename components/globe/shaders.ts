// Day/night Earth: NASA Blue Marble on the lit side, NASA Black Marble city lights on the dark side,
// with a soft terminator (the shadow line) and a warm rim.

export const earthVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vViewW;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewW = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const earthFragment = /* glsl */ `
  uniform sampler2D dayMap;
  uniform sampler2D nightMap;
  uniform vec3 sunDir;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vViewW;

  void main() {
    vec3 n = normalize(vNormalW);
    float d = dot(n, normalize(sunDir));
    float dayMix = smoothstep(-0.16, 0.26, d);

    vec3 day = texture2D(dayMap, vUv).rgb;
    float l = dot(day, vec3(0.299, 0.587, 0.114));
    day = mix(vec3(l), day, 0.85) * vec3(1.05, 1.0, 0.93);        // gentle warm grade
    vec3 lit = day * (0.04 + 1.12 * max(d, 0.0));

    vec3 night = texture2D(nightMap, vUv).rgb;
    night = pow(night, vec3(1.35)) * vec3(1.35, 1.0, 0.68) * 1.7;  // sodium-warm city lights

    vec3 col = mix(night, lit, dayMix);

    float fres = pow(1.0 - max(dot(n, normalize(vViewW)), 0.0), 3.0);
    col += vec3(0.85, 0.70, 0.54) * fres * 0.42 * smoothstep(-0.25, 0.7, d);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const atmosphereVertex = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vNormalV;
  void main() {
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vNormalV = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const atmosphereFragment = /* glsl */ `
  uniform vec3 sunDir;
  varying vec3 vNormalW;
  varying vec3 vNormalV;
  void main() {
    float i = pow(clamp(0.72 + dot(vNormalV, vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 4.0);
    float sun = smoothstep(-0.5, 0.6, dot(normalize(vNormalW), normalize(sunDir)));
    vec3 c = vec3(0.86, 0.72, 0.56) * i * (0.15 + 0.85 * sun);
    gl_FragColor = vec4(c, i * 0.55);
    #include <colorspace_fragment>
  }
`;
