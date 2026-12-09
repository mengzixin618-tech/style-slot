/* The same Blender mesh and morph deltas feed the online and portable bag renderers. */
window.loadPackModel = async function loadPackModel(embedded) {
  let model = embedded;
  if (!model) {
    const response = await fetch('./assets/pack-models/atelier-bag.gltf.json?v=sheen1');
    if (!response.ok) throw new Error('Could not load the gift bag model (' + response.status + ')');
    model = await response.json();
  }
  const bytes = await (await fetch(model.buffers[0].uri)).arrayBuffer();
  const types = {5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array};
  const components = {SCALAR: 1, VEC2: 2, VEC3: 3};
  function attribute(index) {
    const a = model.accessors[index], view = model.bufferViews[a.bufferView];
    // The checked-in Blender export uses dense, tightly packed mesh attributes.
    if (!view || view.byteStride || a.sparse) throw new Error('Unsupported gift bag mesh layout');
    return new types[a.componentType](bytes, (view.byteOffset || 0) + (a.byteOffset || 0), a.count * components[a.type]);
  }
  function node(name) {
    const found = model.nodes.find(n => n.name === name);
    if (!found) throw new Error('Missing gift bag part ' + name);
    return found;
  }
  function marker(name) {
    const [x, y, z] = node(name).translation;
    return [x, -y, z];
  }
  const parts = {};
  for (const name of ['PaperFront', 'PaperBack', 'SidePleats', 'EyeletsFront', 'EyeletsBack', 'RibbonLoopL', 'RibbonLoopR']) {
    const mesh = model.meshes[node(name).mesh], p = mesh.primitives[0];
    const position = attribute(p.attributes.POSITION);
    const targets = Object.fromEntries(p.targets.map((t, i) => [mesh.extras.targetNames[i], {
      position: attribute(t.POSITION), normal: attribute(t.NORMAL),
    }]));
    parts[name] = {position, normal: attribute(p.attributes.NORMAL), uv: attribute(p.attributes.TEXCOORD_0),
      indices: attribute(p.indices), targets, vertices: new Array(position.length / 3)};
  }
  return {parts, left: marker('EyeletL'), right: marker('EyeletR'), knot: marker('KnotSeat')};
};
