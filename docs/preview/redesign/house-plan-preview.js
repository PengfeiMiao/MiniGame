/* SVG preview helpers for W13 house floor-plan / overview / focus mockups.
   Design preview only; not runtime code. */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const PLAN = {
    w: 11.2,
    d: 8.4,
    rooms: {
      bedroom: {
        name: '奶油卧室', x: 0, y: 0.2, w: 4.6, h: 4.2, fill: '#F8DDE3', stroke: '#D6A9B5',
        size: '4.6 × 4.2 m', area: '约 19.3㎡', anchor: [2.25, 2.15],
      },
      storage: {
        name: '打包间', x: 0, y: 4.4, w: 3.2, h: 4.0, fill: '#F4E6D3', stroke: '#D2B896',
        size: '3.2 × 4.0 m', area: '约 12.8㎡', anchor: [1.55, 6.35],
      },
      study: {
        name: '奶油书房', x: 6.6, y: 0.2, w: 3.2, h: 3.4, fill: '#EFE6FA', stroke: '#C5B2E0',
        size: '3.2 × 3.4 m', area: '约 10.9㎡', anchor: [8.15, 1.75],
      },
      living: {
        name: '奶油客厅', points: [[6.6, 3.6], [9.8, 3.6], [9.8, 0.2], [11.2, 0.2], [11.2, 8.4], [6.6, 8.4]],
        fill: '#FBE3CF', stroke: '#E2B58C', size: 'L 形 4.6 × 4.8 m + 阅读角 1.4 × 3.4 m',
        area: '约 26.8㎡', anchor: [8.75, 6.15],
      },
    },
    hallPolys: [
      { x: 4.6, y: 0.2, w: 2.0, h: 8.2, fill: '#F7F0E5' },
      { x: 3.2, y: 4.4, w: 1.4, h: 4.0, fill: '#F7F0E5' },
    ],
    // Wall boxes for the isometric cutaway: [x0,x1,y0,y1,h,kind] kind: outer/window/low/partition/glass
    isoWalls: [
      // north high wall with three window segments
      [0, 1.2, 0, 0.2, 0.82, 'outer'], [1.2, 3.2, 0, 0.2, 0.82, 'window'],
      [3.2, 5.0, 0, 0.2, 0.82, 'outer'], [5.0, 6.2, 0, 0.2, 0.82, 'window'],
      [6.2, 7.4, 0, 0.2, 0.82, 'outer'], [7.4, 8.8, 0, 0.2, 0.82, 'window'],
      [8.8, 11.2, 0, 0.2, 0.82, 'outer'],
      // west high wall with bedroom window
      [0, 0.2, 0.2, 1.2, 0.82, 'outer'], [0, 0.2, 1.2, 2.8, 0.82, 'window'],
      [0, 0.2, 2.8, 8.4, 0.82, 'outer'],
      // south low cutaway wall: door gap 3.8..5.0, windows 0.6..1.8 and 7.4..9.4
      [0, 0.6, 8.2, 8.4, 0.16, 'low'], [0.6, 1.8, 8.2, 8.4, 0.16, 'lowwin'],
      [1.8, 3.8, 8.2, 8.4, 0.16, 'low'], [5.0, 7.4, 8.2, 8.4, 0.16, 'low'],
      [7.4, 9.4, 8.2, 8.4, 0.16, 'lowwin'], [9.4, 11.2, 8.2, 8.4, 0.16, 'low'],
      // east low cutaway wall: windows 1.0..2.4 and 4.4..6.4
      [11.0, 11.2, 0.2, 1.0, 0.16, 'low'], [11.0, 11.2, 1.0, 2.4, 0.16, 'lowwin'],
      [11.0, 11.2, 2.4, 4.4, 0.16, 'low'], [11.0, 11.2, 4.4, 6.4, 0.16, 'lowwin'],
      [11.0, 11.2, 6.4, 8.2, 0.16, 'low'],
      // interior partitions (low cutaway) with door gaps
      [4.53, 4.67, 0.2, 2.6, 0.24, 'partition'], [4.53, 4.67, 3.6, 4.4, 0.24, 'partition'],
      [0.2, 4.6, 4.33, 4.47, 0.24, 'partition'],
      [3.13, 3.27, 4.4, 5.4, 0.24, 'partition'], [3.13, 3.27, 6.4, 8.2, 0.24, 'partition'],
      [6.53, 6.67, 0.2, 1.4, 0.24, 'partition'], [6.53, 6.67, 2.4, 3.6, 0.24, 'partition'],
      [6.53, 6.67, 3.6, 4.8, 0.24, 'partition'], [6.53, 6.67, 6.2, 8.2, 0.24, 'partition'],
      [6.6, 9.8, 3.53, 3.67, 0.24, 'partition'],
      [9.73, 9.87, 0.2, 3.6, 0.24, 'partition'],
    ],
    isoWindows: [
      { axis: 'n', x0: 1.32, x1: 3.08, y: 0.202, z0: 0.28, z1: 0.72 },
      { axis: 'n', x0: 5.10, x1: 6.10, y: 0.202, z0: 0.28, z1: 0.72 },
      { axis: 'n', x0: 7.52, x1: 8.68, y: 0.202, z0: 0.28, z1: 0.72 },
      { axis: 'w', y0: 1.32, y1: 2.68, x: 0.202, z0: 0.28, z1: 0.72 },
    ],
    // simple furniture blocks for iso cutaway & top-down plan
    furniture: [
      // bedroom
      { room: 'bedroom', x0: 0.8, x1: 3.3, y0: 0.75, y1: 2.55, z0: 0.02, z1: 0.34, top: '#F4B8C8', side: '#D88FA4', stroke: '#BC748A', plan: 'rect', radius: 0.12 },
      { room: 'bedroom', x0: 1.0, x1: 1.9, y0: 0.9, y1: 1.35, z0: 0.34, z1: 0.42, top: '#FFF6F7', side: '#EAD7DB', stroke: '#D9BDC3' },
      { room: 'bedroom', x0: 2.05, x1: 2.95, y0: 0.9, y1: 1.35, z0: 0.34, z1: 0.42, top: '#FFF6F7', side: '#EAD7DB', stroke: '#D9BDC3' },
      { room: 'bedroom', x0: 3.7, x1: 4.4, y0: 0.65, y1: 2.1, z0: 0.02, z1: 0.72, top: '#F2D3C1', side: '#D3A98E', stroke: '#B6876B' },
      { room: 'bedroom', x0: 0.35, x1: 1.95, y0: 3.55, y1: 4.25, z0: 0.02, z1: 0.9, top: '#F5DDD2', side: '#D2A991', stroke: '#B88A70' },
      { room: 'bedroom', x0: 3.25, x1: 3.75, y0: 1.35, y1: 1.85, z0: 0.02, z1: 0.42, top: '#F1D3DC', side: '#CFA5B1', stroke: '#B98596' },
      // storage / packing
      { room: 'storage', x0: 0.45, x1: 1.65, y0: 5.15, y1: 6.35, z0: 0.02, z1: 0.46, top: '#DFC09A', side: '#BA946B', stroke: '#9F7A51' },
      { room: 'storage', x0: 0.58, x1: 1.52, y0: 5.32, y1: 6.18, z0: 0.46, z1: 0.8, top: '#E7CCAA', side: '#C39F76', stroke: '#A8845B' },
      { room: 'storage', x0: 1.85, x1: 2.8, y0: 5.05, y1: 6.05, z0: 0.02, z1: 0.38, top: '#FF9F58', side: '#D97430', stroke: '#B95B1E' },
      { room: 'storage', x0: 1.75, x1: 2.85, y0: 6.55, y1: 7.7, z0: 0.02, z1: 0.5, top: '#E7CCAA', side: '#C39F76', stroke: '#A8845B' },
      { room: 'storage', x0: 0.4, x1: 1.6, y0: 7.15, y1: 8.0, z0: 0.02, z1: 0.36, top: '#C99A70', side: '#A57750', stroke: '#87603C' },
      // study
      { room: 'study', x0: 7.15, x1: 9.45, y0: 0.42, y1: 1.15, z0: 0.02, z1: 0.46, top: '#FFF7FA', side: '#E5D4EA', stroke: '#C7B1D6' },
      { room: 'study', x0: 7.35, x1: 8.1, y0: 0.52, y1: 0.95, z0: 0.46, z1: 0.62, top: '#F2B9CC', side: '#D68FA9', stroke: '#BA7B92' },
      { room: 'study', x0: 6.95, x1: 9.3, y0: 2.95, y1: 3.45, z0: 0.02, z1: 0.66, top: '#F2D3C1', side: '#D3A98E', stroke: '#B6876B' },
      { room: 'study', x0: 7.55, x1: 8.45, y0: 2.28, y1: 2.72, z0: 0.02, z1: 0.42, top: '#EBDDF5', side: '#C9B5DB', stroke: '#AC96C2' },
      { room: 'study', x0: 6.95, x1: 7.55, y0: 0.42, y1: 1.02, z0: 0.02, z1: 0.5, top: '#E8A3AE', side: '#C97784', stroke: '#AE5F6B' },
      // living (L-shape): sofa in main area along south, table, tv console, reading nook in east arm
      { room: 'living', x0: 7.35, x1: 10.15, y0: 7.25, y1: 8.15, z0: 0.02, z1: 0.46, top: '#F6BE9A', side: '#D9916A', stroke: '#BF7B55' },
      { room: 'living', x0: 7.45, x1: 8.65, y0: 7.48, y1: 8.05, z0: 0.46, z1: 0.56, top: '#FFF2E4', side: '#E5CAAD', stroke: '#CCA988' },
      { room: 'living', x0: 8.85, x1: 10.05, y0: 7.48, y1: 8.05, z0: 0.46, z1: 0.56, top: '#FFF2E4', side: '#E5CAAD', stroke: '#CCA988' },
      { room: 'living', x0: 7.95, x1: 9.35, y0: 5.35, y1: 6.5, z0: 0.02, z1: 0.3, top: '#F2D3C1', side: '#D3A98E', stroke: '#B6876B' },
      { room: 'living', x0: 6.78, x1: 7.18, y0: 4.85, y1: 7.0, z0: 0.02, z1: 0.62, top: '#F5DDD2', side: '#D2A991', stroke: '#B88A70' },
      { room: 'living', x0: 10.15, x1: 10.85, y0: 0.55, y1: 1.25, z0: 0.02, z1: 0.7, top: '#F2D3C1', side: '#D3A98E', stroke: '#B6876B' },
      { room: 'living', x0: 10.15, x1: 10.85, y0: 1.52, y1: 2.25, z0: 0.02, z1: 0.42, top: '#C9DDB7', side: '#A1BD8E', stroke: '#85A173' },
      { room: 'living', x0: 10.92, x1: 11.02, y0: 0.6, y1: 1.0, z0: 0.42, z1: 0.78, top: '#9DC69A', side: '#79A477', stroke: '#638B61' },
    ],
  };
  // common rugs/floor patterns (plan coords)
  const PLAN_RUGS = [
    { cx: 2.25, cy: 3.3, rx: 1.0, ry: 0.55, fill: '#F9DCE4', stroke: '#E3B2C1' },
    { cx: 8.55, cy: 6.15, rx: 1.62, ry: 1.05, fill: '#FCE3D0', stroke: '#E3B48F' },
    { cx: 8.15, cy: 1.75, rx: 0.72, ry: 0.52, fill: '#F1E7FA', stroke: '#C9B4DE' },
  ];

  function el(name, attrs) {
    const e = document.createElementNS(NS, name);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function svgText(svg, x, y, text, size, color, weight, anchor, extra) {
    const t = el('text', Object.assign({ x, y, 'font-size': size, 'font-family': '"Microsoft YaHei","PingFang SC",sans-serif', fill: color || '#2B211A', 'font-weight': weight || 700, 'text-anchor': anchor || 'middle' }, extra || {}));
    t.textContent = text;
    svg.appendChild(t);
    return t;
  }
  function roundedRect(svg, x, y, w, h, r, fill, stroke, sw) {
    svg.appendChild(el('rect', { x, y, width: w, height: h, rx: r, ry: r, fill: fill || 'none', stroke: stroke || 'none', 'stroke-width': sw || 1 }));
  }
  function polyPath(points) {
    return points.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join(' ') + ' Z';
  }

  // ---------- top-down floor plan ----------
  function drawFloorPlan(svg, opts) {
    opts = opts || {};
    const pad = 72, scale = 68;
    const ox = pad + 24, oy = pad + 10;
    svg.setAttribute('viewBox', '0 0 900 660');
    const px = (x) => ox + x * scale, py = (y) => oy + y * scale;
    // shadow / paper
    svg.appendChild(el('rect', { x: 8, y: 8, width: 884, height: 644, rx: 26, fill: '#F3E5D2' }));
    roundedRect(svg, 14, 12, 872, 630, 24, '#FFF9EF', '#E6D2B4', 2.5);
    // floor fills
    // hall first
    PLAN.hallPolys.forEach(hp => roundedRect(svg, px(hp.x), py(hp.y), hp.w * scale, hp.h * scale, 0, hp.fill, 'none'));
    // hall tile lines
    for (let gx = 4.6; gx <= 6.6; gx += 0.5) svg.appendChild(el('line', { x1: px(gx), y1: py(0.2), x2: px(gx), y2: py(8.4), stroke: '#EADBC7', 'stroke-width': 1 }));
    for (let gy = 0.2; gy <= 8.4; gy += 0.5) svg.appendChild(el('line', { x1: px(4.6), y1: py(gy), x2: px(6.6), y2: py(gy), stroke: '#EADBC7', 'stroke-width': 1 }));
    for (let gy = 4.4; gy <= 8.4; gy += 0.5) svg.appendChild(el('line', { x1: px(3.2), y1: py(gy), x2: px(4.6), y2: py(gy), stroke: '#EADBC7', 'stroke-width': 1 }));
    for (let gx = 3.2; gx <= 4.6; gx += 0.5) svg.appendChild(el('line', { x1: px(gx), y1: py(4.4), x2: px(gx), y2: py(8.4), stroke: '#EADBC7', 'stroke-width': 1 }));
    // rooms
    for (const id of ['bedroom', 'storage', 'study', 'living']) {
      const r = PLAN.rooms[id];
      if (r.points) svg.appendChild(el('path', { d: polyPath(r.points.map(p => [px(p[0]), py(p[1])])), fill: r.fill, stroke: r.stroke, 'stroke-width': 1.5 }));
      else roundedRect(svg, px(r.x), py(r.y), r.w * scale, r.h * scale, 0, r.fill, r.stroke, 1.5);
    }
    // rugs
    for (const g of PLAN_RUGS) svg.appendChild(el('ellipse', { cx: px(g.cx), cy: py(g.cy), rx: g.rx * scale, ry: g.ry * scale, fill: g.fill, stroke: g.stroke, 'stroke-width': 2 }));
    // furniture top-down
    for (const f of PLAN.furniture) {
      roundedRect(svg, px(f.x0), py(f.y0), (f.x1 - f.x0) * scale, (f.y1 - f.y0) * scale, f.radius ? f.radius * scale : 4, f.top, f.stroke, 1.6);
      if (f.z1 - f.z0 > 0.3 && f.room === 'bedroom' && f.x0 === 0.8) {
        // bed blanket fold + pillows
        roundedRect(svg, px(2.0), py(1.5), (3.15 - 2.0) * scale, (2.45 - 1.5) * scale, 6, '#F7C9D5', 'none');
      }
      if (f.room === 'living' && f.x0 === 7.35) {
        svg.appendChild(el('line', { x1: px(8.75), y1: py(7.35), x2: px(8.75), y2: py(8.05), stroke: '#D9916A', 'stroke-width': 1.5 }));
      }
    }
    // plant in living nook
    svg.appendChild(el('circle', { cx: px(10.96), cy: py(0.8), r: 0.24 * scale, fill: '#A8C99A', stroke: '#7EA374', 'stroke-width': 1.5 }));
    // outer walls
    const wall = (x, y, w, h, color) => roundedRect(svg, px(x), py(y), w * scale, h * scale, 0, color || '#6B4C36', 'none');
    const win = (x, y, w, h) => {
      roundedRect(svg, px(x), py(y), w * scale, h * scale, 0, '#BFE3F5', '#6B8FA6', 1.3);
      if (w > h) {
        svg.appendChild(el('line', { x1: px(x + 0.04), y1: py(y + h * 0.5), x2: px(x + w - 0.04), y2: py(y + h * 0.5), stroke: '#FFFFFF', 'stroke-width': 1.2 }));
      } else {
        svg.appendChild(el('line', { x1: px(x + w * 0.5), y1: py(y + 0.04), x2: px(x + w * 0.5), y2: py(y + h - 0.04), stroke: '#FFFFFF', 'stroke-width': 1.2 }));
      }
    };
    // north outer wall (y 0..0.2)
    [[0, 1.2], [3.2, 5.0], [6.2, 7.4], [8.8, 11.2]].forEach(([a, b]) => wall(a, 0, b - a, 0.2));
    [[1.2, 3.2], [5.0, 6.2], [7.4, 8.8]].forEach(([a, b]) => win(a, 0.03, b - a, 0.14));
    // west outer wall (x 0..0.2)
    [[0, 1.2], [2.8, 8.4]].forEach(([a, b]) => wall(0, a, 0.2, b - a));
    win(0.03, 1.2, 0.14, 1.6);
    // south outer wall (y 8.2..8.4): windows + entry gap 3.8..5.0
    [[0, 0.6], [1.8, 3.8], [5.0, 7.4], [9.4, 11.2]].forEach(([a, b]) => wall(a, 8.2, b - a, 0.2));
    [[0.6, 1.8], [7.4, 9.4]].forEach(([a, b]) => win(a, 8.23, b - a, 0.14));
    // east outer wall (x 11.0..11.2): windows 1.0..2.4 and 4.4..6.4
    [[0, 1.0], [2.4, 4.4], [6.4, 8.4]].forEach(([a, b]) => wall(11.0, a, 0.2, b - a));
    [[1.0, 2.4], [4.4, 6.4]].forEach(([a, b]) => win(11.03, a, 0.14, b - a));
    // interior walls
    const iw = (x, y, w, h) => wall(x, y, w, h, '#8A6B52');
    // x=4.6 boundary: y 0.2..2.6, 3.6..4.4 (door gap 2.6..3.6)
    iw(4.52, 0.2, 0.16, 2.4); iw(4.52, 3.6, 0.16, 0.8);
    // y=4.4 between bedroom and storage/foyer
    iw(0.2, 4.32, 4.4, 0.16);
    // x=3.2 storage/foyer: 4.4..5.4, 6.4..8.2 (door gap 5.4..6.4)
    iw(3.12, 4.4, 0.16, 1.0); iw(3.12, 6.4, 0.16, 1.8);
    // x=6.6 hall/study/living: 0.2..1.4, 2.4..4.8, 6.2..8.2 (study door 1.4..2.4; living arch 4.8..6.2)
    iw(6.52, 0.2, 0.16, 1.2); iw(6.52, 2.4, 0.16, 2.4); iw(6.52, 6.2, 0.16, 2.0);
    // y=3.6 study/living
    iw(6.6, 3.52, 3.2, 0.16);
    // x=9.8 study/living nook
    iw(9.72, 0.2, 0.16, 3.4);
    // windows top arrow / dimension lines
    svg.appendChild(el('line', { x1: px(0), y1: py(-0.35), x2: px(11.2), y2: py(-0.35), stroke: '#B99E82', 'stroke-width': 1.4 }));
    svg.appendChild(el('line', { x1: px(0), y1: py(-0.48), x2: px(0), y2: py(-0.22), stroke: '#B99E82', 'stroke-width': 1.4 }));
    svg.appendChild(el('line', { x1: px(11.2), y1: py(-0.48), x2: px(11.2), y2: py(-0.22), stroke: '#B99E82', 'stroke-width': 1.4 }));
    svgText(svg, px(5.6), py(-0.48), '11.2 m', 15, '#8C7A6B', 800, 'middle');
    svg.appendChild(el('line', { x1: px(-0.5), y1: py(0), x2: px(-0.5), y2: py(8.4), stroke: '#B99E82', 'stroke-width': 1.4 }));
    svg.appendChild(el('line', { x1: px(-0.63), y1: py(0), x2: px(-0.37), y2: py(0), stroke: '#B99E82', 'stroke-width': 1.4 }));
    svg.appendChild(el('line', { x1: px(-0.63), y1: py(8.4), x2: px(-0.37), y2: py(8.4), stroke: '#B99E82', 'stroke-width': 1.4 }));
    svgText(svg, px(-0.72), py(4.2), '8.4 m', 15, '#8C7A6B', 800, 'middle', { transform: `rotate(-90 ${px(-0.72)} ${py(4.2)})` });
    // door arcs/leaves
    function door(hx, hy, r, a1, a2, leafAngle) {
      const sx = px(hx), sy = py(hy), rr = r * scale;
      const p1 = [sx + Math.cos(a1) * rr, sy + Math.sin(a1) * rr];
      const p2 = [sx + Math.cos(a2) * rr, sy + Math.sin(a2) * rr];
      const la = leafAngle === undefined ? a2 : leafAngle;
      svg.appendChild(el('path', { d: `M ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} A ${rr} ${rr} 0 0 1 ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`, fill: 'none', stroke: '#C28A5F', 'stroke-width': 2, 'stroke-dasharray': '5 4' }));
      svg.appendChild(el('line', { x1: sx, y1: sy, x2: sx + Math.cos(la) * rr, y2: sy + Math.sin(la) * rr, stroke: '#8A5A35', 'stroke-width': 3.2, 'stroke-linecap': 'round' }));
    }
    // bedroom door on x=4.6, y 2.6..3.6, hinge (4.6,3.6), swings into bedroom (left/up): angles pi (left) to -pi/2 (up)
    door(4.6, 3.6, 1.0, Math.PI, -Math.PI / 2, Math.PI);
    // storage door on x=3.2 y5.4..6.4 hinge (3.2,6.4), swings left/up into storage: angles pi..-pi/2? leaf left (pi)
    door(3.2, 6.4, 1.0, Math.PI, -Math.PI / 2, Math.PI);
    // study door on x=6.6 y1.4..2.4 hinge (6.6,1.4), swings right/down into study: 0..pi/2 leaf right
    door(6.6, 1.4, 1.0, 0, Math.PI / 2, 0);
    // entrance door on south wall x3.8..5.0, hinge (3.8,8.2), swings inward up/right? angles -pi/2..0 leaf up
    door(3.8, 8.2, 1.2, -Math.PI / 2, 0, -Math.PI / 2);
    // living arch (no leaf): dashed opening label
    svg.appendChild(el('line', { x1: px(6.6), y1: py(4.8), x2: px(6.6), y2: py(6.2), stroke: '#E6D2B4', 'stroke-width': 5, 'stroke-dasharray': '2 5' }));
    // labels (pill)
    const labelPos = {
      bedroom: [2.25, 3.55], storage: [1.55, 6.0], study: [8.15, 1.7], living: [8.8, 6.8], hall: [5.55, 2.5],
    };
    Object.keys(PLAN.rooms).forEach(id => {
      const r = PLAN.rooms[id];
      const [lx, ly] = labelPos[id];
      // place labels to not hide door arc / furniture: use top-left of room for bedroom, study
      const L = id === 'bedroom' ? [2.25, 3.35] : id === 'storage' ? [1.6, 6.6] : id === 'study' ? [8.1, 2.05] : [8.8, 6.3];
      const text = r.name;
      const wpx = text.length * 14 + 20;
      roundedRect(svg, px(L[0]) - wpx / 2, py(L[1]) - 18, wpx, 26, 13, 'rgba(255,252,245,.92)', '#D9B98A', 1.5);
      svgText(svg, px(L[0]), py(L[1]) - 1, text, 14, '#5B3D2A', 800, 'middle');
      svgText(svg, px(L[0]), py(L[1]) + 13, r.size, 11.5, '#8C7058', 700, 'middle');
    });
    // hall label
    roundedRect(svg, px(5.55) - 64, py(2.55) - 18, 128, 26, 13, 'rgba(255,252,245,.92)', '#D9B98A', 1.5);
    svgText(svg, px(5.55), py(2.55) - 1, '玄关走廊', 14, '#5B3D2A', 800, 'middle');
    svgText(svg, px(5.55), py(2.55) + 13, 'L / T 形通道', 11.5, '#8C7058', 700, 'middle');
    // entrance arrow
    svg.appendChild(el('path', { d: `M ${px(4.4)} ${py(9.3)} L ${px(4.4)} ${py(8.62)}`, stroke: '#FF7A2F', 'stroke-width': 5, 'stroke-linecap': 'round', 'marker-end': 'url(#arr)' }));
    svg.appendChild(el('path', { d: `M ${px(4.0)} ${py(8.95)} L ${px(4.4)} ${py(8.55)} L ${px(4.8)} ${py(8.95)}`, fill: 'none', stroke: '#FF7A2F', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    svgText(svg, px(4.4), py(9.55), '入口 · 南向', 14, '#C45512', 800, 'middle');
  }

  // ---------- isometric overview ----------
  function isoProjector(opts) {
    const S = opts.scale || 34.5;
    const ox = opts.ox || 360, oy = opts.oy || 100;
    const zs = S * 0.82;
    return {
      S, ox, oy,
      p(x, y, z) { return [ox + (x - y) * 0.8660254 * S, oy + (x + y) * 0.5 * S - (z || 0) * zs]; },
    };
  }
  function isoBox(svg, proj, x0, x1, y0, y1, z0, z1, top, side, stroke, sw) {
    const P = (x, y, z) => proj.p(x, y, z);
    const t00 = P(x0, y0, z1), t10 = P(x1, y0, z1), t11 = P(x1, y1, z1), t01 = P(x0, y1, z1);
    const b10 = P(x1, y0, z0), b11 = P(x1, y1, z0), b01 = P(x0, y1, z0);
    // visible east face x=x1 and south face y=y1
    svg.appendChild(el('polygon', { points: [t10, t11, b11, b10].map(p => p.join(',')).join(' '), fill: side, stroke: stroke || side, 'stroke-width': sw || 0.8, 'stroke-linejoin': 'round' }));
    svg.appendChild(el('polygon', { points: [t11, t01, b01, b11].map(p => p.join(',')).join(' '), fill: side, stroke: stroke || side, 'stroke-width': sw || 0.8, 'stroke-linejoin': 'round' }));
    svg.appendChild(el('polygon', { points: [t00, t10, t11, t01].map(p => p.join(',')).join(' '), fill: top, stroke: stroke || top, 'stroke-width': sw || 0.8, 'stroke-linejoin': 'round' }));
  }
  function isoFloorPoly(svg, proj, pts, fill, stroke, sw) {
    const P = pts.map(p => proj.p(p[0], p[1], 0));
    svg.appendChild(el('polygon', { points: P.map(p => p.join(',')).join(' '), fill, stroke: stroke || fill, 'stroke-width': sw || 0.8 }));
  }
  function isoEllipse(svg, proj, cx, cy, rx, ry, fill, stroke) {
    const pts = [];
    for (let i = 0; i < 36; i++) {
      const a = Math.PI * 2 * i / 36;
      pts.push(proj.p(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, 0));
    }
    svg.appendChild(el('polygon', { points: pts.map(p => p.join(',')).join(' '), fill, stroke: stroke || fill, 'stroke-width': 1 }));
  }
  function isoRoomPoly(r) {
    if (r.points) return r.points;
    return [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
  }
  function drawIsoHouse(svg, opts) {
    opts = opts || {};
    svg.innerHTML = '';
    svg.setAttribute('viewBox', '0 0 720 560');
    const proj = isoProjector({ scale: opts.scale || 36, ox: opts.ox || 360, oy: opts.oy || 100 });
    // base slab
    isoBox(svg, proj, 0, 11.2, 0, 8.4, -0.14, 0, '#E7CFAE', '#B58F64', '#9C7650', 1.2);
    // floors
    PLAN.hallPolys.forEach(hp => isoFloorPoly(svg, proj, [[hp.x, hp.y], [hp.x + hp.w, hp.y], [hp.x + hp.w, hp.y + hp.h], [hp.x, hp.y + hp.h]], hp.fill, '#E7D7C4', 0.8));
    Object.values(PLAN.rooms).forEach(r => isoFloorPoly(svg, proj, isoRoomPoly(r), r.fill, r.stroke, 0.8));
    // hall tile hint lines
    for (let gy = 1.0; gy < 8.2; gy += 0.8) {
      const a = proj.p(4.6, gy, 0.005), b = proj.p(6.6, gy, 0.005);
      svg.appendChild(el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: '#E6D5BF', 'stroke-width': 0.8 }));
    }
    // rugs
    PLAN_RUGS.forEach(g => isoEllipse(svg, proj, g.cx, g.cy, g.rx, g.ry, g.fill, g.stroke));
    // windows panels on high outer walls (drawn before walls? draw after walls, overlay on face)
    // collect draw objects: walls + furniture, sort by depth cx+cy
    const objs = [];
    for (const w of PLAN.isoWalls) {
      const [x0, x1, y0, y1, h, kind] = w;
      let top = '#F6E1D6', side = '#D9B9A8', stroke = '#B89785';
      if (kind === 'low') { top = '#F1DED0'; side = '#C7A58D'; stroke = '#AD896F'; }
      if (kind === 'partition') { top = '#F8E8DC'; side = '#D2B49E'; stroke = '#B29077'; }
      if (kind === 'window') { top = '#F6E1D6'; side = '#D9B9A8'; stroke = '#B89785'; }
      objs.push({ depth: (x0 + x1 + y0 + y1) / 2 + 0.02, draw: () => isoBox(svg, proj, x0, x1, y0, y1, 0, h, top, side, stroke, 0.7) });
    }
    for (const f of PLAN.furniture) {
      objs.push({
        depth: (f.x0 + f.x1 + f.y0 + f.y1) / 2 + 0.35,
        draw: () => isoBox(svg, proj, f.x0, f.x1, f.y0, f.y1, f.z0, f.z1, f.top, f.side, f.stroke, 0.8),
      });
    }
    objs.sort((a, b) => a.depth - b.depth).forEach(o => o.draw());
    // window panes overlay
    for (const w of PLAN.isoWindows) {
      const pts = w.axis === 'n'
        ? [proj.p(w.x0, w.y, w.z0), proj.p(w.x1, w.y, w.z0), proj.p(w.x1, w.y, w.z1), proj.p(w.x0, w.y, w.z1)]
        : [proj.p(w.x, w.y0, w.z0), proj.p(w.x, w.y1, w.z0), proj.p(w.x, w.y1, w.z1), proj.p(w.x, w.y0, w.z1)];
      svg.appendChild(el('polygon', { points: pts.map(p => p.join(',')).join(' '), fill: '#BFE3F5', stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }));
    }
    // door leaf hints at low gaps (small thresholds)
    // focus highlights? none
    // return anchor positions
    const anchors = {};
    for (const id of Object.keys(PLAN.rooms)) {
      const [ax, ay] = PLAN.rooms[id].anchor;
      const q = proj.p(ax, ay, 0.25);
      anchors[id] = { x: q[0], y: q[1] };
    }
    return anchors;
  }

  // ---------- single-room isometric focus (study) ----------
  function drawIsoStudyFocus(svg) {
    svg.innerHTML = '';
    svg.setAttribute('viewBox', '0 0 720 620');
    // study room bounds x 6.6..9.8, y 0.2..3.6; center at 8.2,1.9
    const proj = isoProjector({ scale: 78, ox: 360 - (8.2 - 1.9) * 0.8660254 * 78, oy: 168 - (8.2 + 1.9) * 0.5 * 78 });
    // base slab
    isoBox(svg, proj, 6.5, 9.95, 0.1, 3.7, -0.14, 0, '#E7CFAE', '#B58F64', '#9C7650', 1.4);
    // floor lavender
    isoFloorPoly(svg, proj, [[6.6, 0.2], [9.8, 0.2], [9.8, 3.6], [6.6, 3.6]], '#EFE6FA', '#C5B2E0', 1.2);
    // rug
    isoEllipse(svg, proj, 8.15, 1.95, 0.92, 0.62, '#F1E7FA', '#C9B4DE');
    // walls: north high with window, west high with door gap, east/south low cutaway
    const objs = [];
    // north y0.2..0.36; window 7.4..8.8
    const parts = [
      [6.6, 7.4, 0.2, 0.36, 0.88, '#F7E4EA', '#D9BBC2'],
      [7.4, 8.8, 0.2, 0.36, 0.88, '#F7E4EA', '#D9BBC2'],
      [8.8, 9.8, 0.2, 0.36, 0.88, '#F7E4EA', '#D9BBC2'],
    ];
    parts.forEach(p => objs.push({ depth: (p[0] + p[1] + p[2] + p[3]) / 2, draw: () => isoBox(svg, proj, p[0], p[1], p[2], p[3], 0, p[4], p[5], p[6], '#B89785', 0.9) }));
    // west wall x6.6..6.76: segments y0.36..1.4, gap 1.4..2.4 (door), y2.4..3.6
    [[0.36, 1.4], [2.4, 3.6]].forEach(([a, b]) => objs.push({ depth: (6.6 + 6.76 + a + b) / 2, draw: () => isoBox(svg, proj, 6.6, 6.76, a, b, 0, 0.88, '#F7E4EA', '#D9BBC2', '#B89785', 0.9) }));
    // east low, south low
    objs.push({ depth: 9.8 + 1.9 + 0.1, draw: () => isoBox(svg, proj, 9.66, 9.8, 0.36, 3.6, 0, 0.16, '#F1DED0', '#C7A58D', '#AD896F', 0.9) });
    objs.push({ depth: 8.2 + 2.75 + 0.1, draw: () => isoBox(svg, proj, 6.76, 9.8, 3.46, 3.6, 0, 0.16, '#F1DED0', '#C7A58D', '#AD896F', 0.9) });
    // study furniture: window bench, pillows, desk, chair, round table, lamp, plant
    objs.push({ depth: 8.3 + 0.8, draw: () => isoBox(svg, proj, 7.15, 9.45, 0.42, 1.15, 0.03, 0.46, '#FFF7FA', '#E5D4EA', '#C7B1D6', 0.9) });
    objs.push({ depth: 7.75 + 0.75 + 0.3, draw: () => isoBox(svg, proj, 7.35, 8.1, 0.52, 0.95, 0.46, 0.63, '#F2B9CC', '#D68FA9', '#BA7B92', 0.9) });
    objs.push({ depth: 8.9 + 0.88, draw: () => isoBox(svg, proj, 7.42, 8.12, 0.92, 0.99, 0.46, 0.54, '#C9B4DE', '#A88FC4', '#8D74A8', 0.7) }); // book on bench
    objs.push({ depth: 8.12 + 3.2, draw: () => isoBox(svg, proj, 6.95, 9.3, 2.95, 3.45, 0.02, 0.66, '#F2D3C1', '#D3A98E', '#B6876B', 0.9) });
    objs.push({ depth: 7.95 + 2.5, draw: () => isoBox(svg, proj, 7.55, 8.45, 2.28, 2.72, 0.02, 0.44, '#EBDDF5', '#C9B5DB', '#AC96C2', 0.9) });
    // round table (approx box + top)
    objs.push({ depth: 8.15 + 2.55, draw: () => isoBox(svg, proj, 7.72, 8.58, 2.28, 2.84, 0.02, 0.26, '#F2D3C1', '#D3A98E', '#B6876B', 0.9) });
    // floor lamp at 9.2,2.7: pole + shade
    objs.push({ depth: 8.95 + 2.6 + 0.4, draw: () => {
      isoBox(svg, proj, 8.98, 9.08, 2.48, 2.58, 0.02, 0.84, '#E7C56D', '#C29E47', '#A78535', 0.8);
      const P = (x, y, z) => proj.p(x, y, z);
      const c = P(9.03, 2.53, 0.94);
      svg.appendChild(el('circle', { cx: c[0], cy: c[1], r: 18, fill: '#F7EFF8', stroke: '#B9A2C9', 'stroke-width': 1.5 }));
      svg.appendChild(el('circle', { cx: c[0], cy: c[1] + 3, r: 8, fill: '#FFE8B0' }));
    }});
    // plant in SW corner 6.95,3.2
    objs.push({ depth: 6.95 + 3.2 + 0.5, draw: () => {
      isoBox(svg, proj, 6.85, 7.12, 3.05, 3.32, 0.02, 0.24, '#D8A3B3', '#B78392', '#9E6C7B', 0.8);
      const c = proj.p(6.985, 3.185, 0.48);
      [[0, 0, 18], [-12, 4, 13], [12, 5, 13], [0, -10, 13]].forEach(o => svg.appendChild(el('circle', { cx: c[0] + o[0], cy: c[1] + o[1], r: o[2], fill: '#8FBF9A', stroke: '#6F9F7B', 'stroke-width': 1.2 })));
    }});
    objs.sort((a, b) => a.depth - b.depth).forEach(o => o.draw());
    // window glass on north wall
    const winPts = [proj.p(7.5, 0.362, 0.3), proj.p(8.7, 0.362, 0.3), proj.p(8.7, 0.362, 0.76), proj.p(7.5, 0.362, 0.76)];
    svg.appendChild(el('polygon', { points: winPts.map(p => p.join(',')).join(' '), fill: '#C9E8F8', stroke: '#FFFFFF', 'stroke-width': 2.2, 'stroke-linejoin': 'round' }));
    // door leaf hint on west opening
    const dh = proj.p(6.76, 1.4, 0.02), de = proj.p(7.55, 1.42, 0.02);
    svg.appendChild(el('line', { x1: dh[0], y1: dh[1], x2: de[0], y2: de[1], stroke: '#8A5A35', 'stroke-width': 5, 'stroke-linecap': 'round' }));
  }

  window.HousePreview = { PLAN, PLAN_RUGS, drawFloorPlan, drawIsoHouse, drawIsoStudyFocus };
})();
