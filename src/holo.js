// Holographic foil: hue follows a thin-film term (view angle + fold direction),
// the printed image shifts the hue too, plus fresnel rim, specular and glitter.
export const vertex = /* glsl */ `
varying vec3 vN;
varying vec3 vView;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

export const fragment = /* glsl */ `
uniform float uTime, uMapMix, uIridescence, uFilm, uHueShift, uHueSpeed, uSaturation;
uniform float uFresnel, uSpecular, uSparkle, uSparkleSize, uBands;
uniform vec3 uBase, uLightDir;
uniform sampler2D uMap;
varying vec3 vN;
varying vec3 vView;
varying vec2 vUv;

vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(vView);
  float ndv = clamp(dot(n, v), 0.0, 1.0);

  vec3 img = texture2D(uMap, vUv).rgb;
  float lum = dot(img, vec3(0.299, 0.587, 0.114));

  // thin film: path difference grows toward grazing angles
  float film = uFilm * (1.0 - ndv) + uBands * (n.x * 0.5 + n.y * 0.3) + lum * 0.35;
  float hue = fract(film + uHueShift + uTime * uHueSpeed);
  vec3 rainbow = hsv2rgb(vec3(hue, uSaturation, 1.0));

  vec3 base = mix(uBase, img, uMapMix);
  vec3 col = mix(base, base * 0.35 + rainbow * (0.55 + lum * 0.6), uIridescence);

  vec3 l = normalize(uLightDir);
  float diff = 0.45 + 0.55 * max(dot(n, l), 0.0);
  col *= diff;

  float fres = pow(1.0 - ndv, uFresnel);
  col += rainbow * fres * 0.9;

  vec3 h = normalize(l + v);
  col += vec3(1.0) * pow(max(dot(n, h), 0.0), 60.0) * uSpecular;

  // glitter: random cells that blink and light up when they face the light
  vec2 cell = floor(vUv * uSparkleSize);
  float s = step(0.985, hash(cell + floor(uTime * 6.0 + hash(cell) * 10.0)));
  col += s * uSparkle * (0.4 + fres + pow(max(dot(n, h), 0.0), 8.0)) * hsv2rgb(vec3(hash(cell * 1.7), 0.35, 1.0));

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;
