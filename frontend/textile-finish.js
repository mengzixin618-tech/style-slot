// Millimetre-scale yarn relief. Larger folds and stitches come from the GLB
// normal maps. The screen-space filter fades out fibres smaller than a pixel.
const knit = [3.1, 3.6, .105, .32], cotton = [1.5, 1.2, .065, .08];
const twill = [1.3, 2.1, .095, .64], satin = [.76, .53, .037, .24];
const wool = [1.85, 2.15, .075, .2];
const finishes = {
  C003:knit, C004:satin, C010:wool, C011:cotton, C013:cotton, C014:cotton,
  C015:twill, C017:[1.8,1.35,.084,.14], C018:knit, C002:twill, C006:satin, C012:twill, C016:twill
};
const prepared = new WeakSet();

export function finishTextile(material) {
  if (prepared.has(material)) return;
  const id = /^Textile_(C\d{3})/.exec(material.name)?.[1];
  if (id === 'C008' && material.map) {
    prepared.add(material);
    material.customProgramCacheKey = () => 'atelier-sequins';
    material.onBeforeCompile = shader => {
      // The stamped discs in the Blender colour map are in staggered rows.
      // Tilt individual reflectors so the highlights move when the buyer rotates the top.
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        vec2 repeatUV = vMapUv * 8.0;
        float row = floor(repeatUV.y);
        repeatUV.x -= .5 * mod(row, 2.0);
        vec2 disc = fract(repeatUV) - .5;
        vec2 cell = mod(floor(repeatUV), 8.0);
        float facing = fract(dot(cell, vec2(.3591, .7169)));
        float visibleDisc = 1.0 - smoothstep(.20, .54, max(fwidth(vMapUv.x), fwidth(vMapUv.y)) * 8.0);
        float metalFace = visibleDisc * (1.0 - smoothstep(.43, .53, length(disc)))
                           * smoothstep(.04, .12, length(disc));
        roughnessFactor = mix(roughnessFactor, .36 + .13 * facing, metalFace);
      `).replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        float direction = facing * 6.283185;
        vec3 tilt = mat3(viewMatrix) * vec3(.17 * cos(direction), .19 * sin(direction), .10 * sin(2.0 * direction));
        normal = normalize(normal + metalFace * (tilt - normal * dot(normal, tilt)));
      `);
    };
    return;
  }
  if (!finishes[id]) return;
  prepared.add(material);
  const [warp, weft, relief, diagonal] = finishes[id];
  material.customProgramCacheKey = () => 'atelier-textile';
  material.onBeforeCompile = shader => {
    shader.uniforms.yarnDetail = {value:[1000 / warp, 1000 / weft, relief, diagonal]};
    shader.vertexShader = 'varying vec3 fabricPosition;\n' + shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\n fabricPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    );
    shader.fragmentShader = 'varying vec3 fabricPosition;\nuniform vec4 yarnDetail;\n' + shader.fragmentShader.replace(
      '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 warpAxis = normalize(vec3(1.0, yarnDetail.w, 0.47));
        vec3 weftAxis = normalize(vec3(-yarnDetail.w, 1.0, 0.12));
        vec2 yarn = vec2(dot(fabricPosition, warpAxis), dot(fabricPosition, weftAxis)) * yarnDetail.xy;
        vec2 resolved = 1.0 - smoothstep(vec2(0.19), vec2(0.49), fwidth(yarn));
        vec2 phase = yarn * 6.283185;
        vec3 relief = warpAxis * (resolved.x * cos(phase.x + .54 * sin(phase.y) * resolved.y))
                    + weftAxis * (resolved.y * .62 * cos(phase.y));
        vec3 slope = mat3(viewMatrix) * relief;
        normal = normalize(normal - yarnDetail.z * (slope - normal * dot(normal, slope)));
      `
    );
  };
}
