const avatarGroundRatio = 1506 / 1536;
const avatarNeutralScale = 0.94;

const avatarBodyProfiles = {
  // Head, shoulders, chest, waist, hips, knees, ankles and floor.
  small: {
    lift: [114, 111, 100, 87, 72, 46, 16, 0, 0],
    width: [0.90, 0.90, 0.88, 0.84, 0.86, 0.87, 0.89, 0.90, 0.90],
  },
  medium: null,
  large: {
    lift: [-75, -73, -70, -64, -52, -33, -11, 0, 0],
    width: [0.98, 1.00, 1.10, 1.16, 1.16, 1.09, 1.04, 1.00, 1.00],
    // At a true profile the horizontal axis represents body depth.
    depth: [0.98, 1.01, 1.16, 1.27, 1.24, 1.09, 1.03, 1.00, 1.00],
    // Add most of the extra depth ahead of the hip's existing back edge.
    frontShift: [0, 0, 6, 9, 24, 5, 0, 0, 0],
  },
};

function normalizeAvatarBodySize(size) {
  return Object.hasOwn(avatarBodyProfiles, size) ? size : 'medium';
}

function createAvatarBodyProjector(width, height) {
  const sourceRows = [0, 255, 420, 595, 775, 1060, 1375, 1506, 1536];
  const scale = height / 1536;
  const floor = height * avatarGroundRatio;
  const neutralRow = row => floor + (row - floor) * avatarNeutralScale;

  function prepare(profile, angle) {
    const facing = -Math.sin(angle * Math.PI / 180);
    const profileWeight = Math.abs(facing);
    const widths = profile.width.map((width, row) =>
      width + ((profile.depth?.[row] ?? width) - width) * profileWeight);
    const targetRows = sourceRows.map((row, index) => neutralRow(row * scale) + profile.lift[index] * scale);
    const strips = [];
    for (let index = 1; index < sourceRows.length; index++) {
      const top = Math.round(targetRows[index - 1]);
      const bottom = Math.round(targetRows[index]);
      const sourceTop = sourceRows[index - 1] * scale;
      const sourceHeight = (sourceRows[index] - sourceRows[index - 1]) * scale;
      const startWidth = widths[index - 1];
      const widthChange = widths[index] - startWidth;
      const startShift = profile.frontShift?.[index - 1] || 0;
      const shiftChange = (profile.frontShift?.[index] || 0) - startShift;
      for (let row = top; row < bottom; row += 4) {
        const count = Math.min(4, bottom - row);
        const position = (row - top) / (bottom - top);
        const fraction = count / (bottom - top);
        const middle = position + fraction / 2;
        const blend = middle * middle * (3 - 2 * middle);
        const outputWidth = width * (startWidth + widthChange * blend);
        const shift = facing * (startShift + shiftChange * blend) * scale;
        strips.push([0, sourceTop + sourceHeight * position, width, sourceHeight * fraction,
          (width - outputWidth) / 2 + shift, row, outputWidth, count]);
      }
    }
    return strips;
  }

  const strips = new Map();
  return function paint(context, source, size, angle = 0) {
    context.clearRect(0, 0, width, height);
    const profileName = normalizeAvatarBodySize(size);
    const profile = avatarBodyProfiles[profileName];
    if (!profile) {
      const scaledWidth = width * avatarNeutralScale;
      context.drawImage(source, (width - scaledWidth) / 2, neutralRow(0),
        scaledWidth, height * avatarNeutralScale);
      return;
    }
    const heading = profile.depth ? angle : 0;
    const key = profileName + ':' + heading;
    if (!strips.has(key)) strips.set(key, prepare(profile, heading));
    for (const strip of strips.get(key)) context.drawImage(source, ...strip);
  };
}
