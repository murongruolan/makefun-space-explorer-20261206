// Ship-centered Holographic Ecliptic Tactical Rangefinder, Elevation Stalks & Dual Heading/Prograde Vectors [T].
import * as THREE from 'three';

export function createTacticalCompassRig(worldScene) {
  const R_HUB = 2.15, R_INNER = 5.4, R_OUTER = 11.4, MAX_CONTACTS = 12, ARC_STEPS = 24;
  const tmpHead = new THREE.Vector3(), tmpProg = new THREE.Vector3(), tmpOrtho = new THREE.Vector3();
  const tmpStep = new THREE.Vector3(), tmpRel = new THREE.Vector3(), tmpUp = new THREE.Vector3(0, 1, 0);
  const root = new THREE.Group();
  worldScene.add(root);

  // 1. Ecliptic Polar Grid: 150m & 350m concentric rings + 000/090/180/270 azimuth ticks (0.16-0.28 opacity)
  root.add(buildCircleLoop(R_INNER, 112, 0x6fd8e6, 0.22));
  root.add(buildCircleLoop(R_OUTER, 160, 0x6fd8e6, 0.19));

  const hubPts = [], tickPts = [], cardPts = [];
  for (let i = 0; i < 48; i++) {
    if (i % 2 === 0) {
      const a0 = (i / 48) * Math.PI * 2, a1 = ((i + 0.6) / 48) * Math.PI * 2;
      hubPts.push(Math.sin(a0) * R_HUB, 0, -Math.cos(a0) * R_HUB, Math.sin(a1) * R_HUB, 0, -Math.cos(a1) * R_HUB);
    }
  }
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = THREE.MathUtils.degToRad(deg), sx = Math.sin(rad), cz = -Math.cos(rad);
    if (deg % 90 === 0) {
      cardPts.push(sx * (R_OUTER - 0.68), 0, cz * (R_OUTER - 0.68), sx * (R_OUTER + 0.54), 0, cz * (R_OUTER + 0.54));
      cardPts.push(sx * (R_INNER - 0.34), 0, cz * (R_INNER - 0.34), sx * (R_INNER + 0.42), 0, cz * (R_INNER + 0.42));
    } else {
      const len = deg % 45 === 0 ? 0.36 : 0.20;
      tickPts.push(sx * (R_OUTER - len), 0, cz * (R_OUTER - len), sx * (R_OUTER + 0.14), 0, cz * (R_OUTER + 0.14));
      if (deg % 45 === 0) tickPts.push(sx * (R_INNER - 0.18), 0, cz * (R_INNER - 0.18), sx * (R_INNER + 0.18), 0, cz * (R_INNER + 0.18));
    }
  }
  const addSegs = (arr, hex, op) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    const m = new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false });
    root.add(new THREE.LineSegments(g, m));
  };
  addSegs(hubPts, 0x6fd8e6, 0.15);
  addSegs(tickPts, 0x6fd8e6, 0.16);
  addSegs(cardPts, 0x7ef0ff, 0.28);

  const cardinalDefs = [
    ['000°', 0, -(R_OUTER + 1.12)], ['090°', R_OUTER + 1.18, 0],
    ['180°', 0, R_OUTER + 1.12], ['270°', -(R_OUTER + 1.18), 0],
  ];
  for (const [txt, lx, lz] of cardinalDefs) {
    const sp = makeMicroLabelSprite(txt, '#8ae8f8', 1.44, 0.46, 0.44);
    sp.position.set(lx, 0.10, lz);
    root.add(sp);
  }
  const diag = Math.SQRT1_2;
  const lbl150 = makeMicroLabelSprite('150m', '#7cdff2', 1.36, 0.44, 0.44);
  lbl150.position.set(R_INNER * diag + 0.55, 0.08, -R_INNER * diag - 0.35);
  const lbl350 = makeMicroLabelSprite('350m', '#7cdff2', 1.36, 0.44, 0.42);
  lbl350.position.set(R_OUTER * diag + 0.65, 0.08, -R_OUTER * diag - 0.42);
  root.add(lbl150, lbl350);

  // 2. 3D Elevation Stalks for Scanned Contacts within 450m
  const stalkPos = new Float32Array(MAX_CONTACTS * 18), stalkCol = new Float32Array(MAX_CONTACTS * 18);
  const stalkGeo = new THREE.BufferGeometry();
  stalkGeo.setAttribute('position', new THREE.BufferAttribute(stalkPos, 3));
  stalkGeo.setAttribute('color', new THREE.BufferAttribute(stalkCol, 3));
  const stalkLines = new THREE.LineSegments(stalkGeo, new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.44, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  stalkLines.frustumCulled = false;
  root.add(stalkLines);

  const pipGeo = new THREE.OctahedronGeometry(0.15, 0);
  const pipCyanMat = new THREE.MeshBasicMaterial({ color: 0x5eeeff, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const pipGoldMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const pips = [];
  for (let i = 0; i < MAX_CONTACTS; i++) {
    const m = new THREE.Mesh(pipGeo, pipCyanMat);
    m.visible = false;
    root.add(m);
    pips.push(m);
  }

  // 3. Dual Real-Time Vectors: Cyan Heading (#5eeeff) & Amber Prograde Velocity (#ffb347) + Slip Sector Arc
  const vecGroup = new THREE.Group();
  vecGroup.position.y = 0.42;
  root.add(vecGroup);

  const headGeo = new THREE.BufferGeometry();
  headGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, -1], 3));
  const headLine = new THREE.Line(headGeo, new THREE.LineBasicMaterial({ color: 0x5eeeff, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  headLine.frustumCulled = false;

  // Sharp cyan arrowhead chevron
  const headTipGeo = new THREE.BufferGeometry();
  headTipGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, -0.52, -0.28, 0, 0.14, 0, 0, -0.06,
    0, 0, -0.52, 0, 0, -0.06, 0.28, 0, 0.14,
  ], 3));
  const headTip = new THREE.Mesh(headTipGeo, new THREE.MeshBasicMaterial({ color: 0x5eeeff, transparent: true, opacity: 0.84, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));

  // Amber Prograde Velocity Vector line + Prograde Reticle Marker
  const progGeo = new THREE.BufferGeometry();
  progGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, -1], 3));
  const progLine = new THREE.Line(progGeo, new THREE.LineBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  progLine.frustumCulled = false;

  const progTip = new THREE.Group();
  const pRingPts = [];
  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * Math.PI * 2, a1 = ((i + 1) / 24) * Math.PI * 2;
    pRingPts.push(Math.cos(a0) * 0.24, Math.sin(a0) * 0.24, 0, Math.cos(a1) * 0.24, Math.sin(a1) * 0.24, 0);
  }
  pRingPts.push(-0.46, 0, 0, -0.24, 0, 0, 0.24, 0, 0, 0.46, 0, 0, 0, 0.24, 0, 0, 0.44, 0);
  const pRingGeo = new THREE.BufferGeometry();
  pRingGeo.setAttribute('position', new THREE.Float32BufferAttribute(pRingPts, 3));
  const pChevronGeo = new THREE.BufferGeometry();
  pChevronGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, -0.46, -0.24, 0, 0.08, 0, 0, -0.08,
    0, 0, -0.46, 0, 0, -0.08, 0.24, 0, 0.08,
  ], 3));
  const amberTipMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.88, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  progTip.add(
    new THREE.LineSegments(pRingGeo, new THREE.LineBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })),
    new THREE.Mesh(pChevronGeo, amberTipMat)
  );

  // Soft slip-angle annular fan ribbon + outer arc when drift angle > 4 deg
  const fanVerts = new Float32Array(ARC_STEPS * 18), arcVerts = new Float32Array((ARC_STEPS + 1) * 3);
  const fanGeo = new THREE.BufferGeometry(), arcGeo = new THREE.BufferGeometry();
  fanGeo.setAttribute('position', new THREE.BufferAttribute(fanVerts, 3));
  arcGeo.setAttribute('position', new THREE.BufferAttribute(arcVerts, 3));
  const fanMesh = new THREE.Mesh(fanGeo, new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.11, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  const arcLine = new THREE.Line(arcGeo, new THREE.LineBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }));
  fanMesh.frustumCulled = false; arcLine.frustumCulled = false;
  vecGroup.add(fanMesh, arcLine, headLine, headTip, progLine, progTip);

  const orientAlong = (obj, dir) => {
    tmpOrtho.set(0, 0, -1);
    if (tmpOrtho.dot(dir) < -0.999) obj.quaternion.setFromAxisAngle(tmpUp, Math.PI);
    else obj.quaternion.setFromUnitVectors(tmpOrtho, dir);
  };

  const candidates = [];

  return {
    root,
    toggle(force) { return force; },
    update(flight, sectorRuntime, campaign, scanner) {
      const show = Boolean(flight.compassEnabled && !flight.cockpitMode);
      root.visible = show;
      if (!show) return;

      const cScale = (campaign?.shipSpec?.length || 24.0) / 8.8;
      root.scale.setScalar(cScale);
      root.position.set(flight.position.x, flight.position.y - 0.95 * cScale, flight.position.z);

      // Heading Vector (#5eeeff) along vessel -Z forward axis
      const cosP = Math.cos(flight.pitch);
      tmpHead.set(-Math.sin(flight.yaw) * cosP, Math.sin(flight.pitch) * 0.68, -Math.cos(flight.yaw) * cosP).normalize();
      const hAttr = headGeo.attributes.position.array;
      hAttr[0] = tmpHead.x * R_HUB; hAttr[1] = tmpHead.y * R_HUB; hAttr[2] = tmpHead.z * R_HUB;
      hAttr[3] = tmpHead.x * (R_OUTER - 0.15); hAttr[4] = tmpHead.y * (R_OUTER - 0.15); hAttr[5] = tmpHead.z * (R_OUTER - 0.15);
      headGeo.attributes.position.needsUpdate = true;
      headTip.position.copy(tmpHead).multiplyScalar(R_OUTER + 0.08);
      orientAlong(headTip, tmpHead);

      // Prograde Velocity Vector (#ffb347) & Slip-Angle Sector (> 4 deg)
      const spd = flight.speed;
      if (spd > 1.8) {
        progLine.visible = progTip.visible = true;
        tmpProg.copy(flight.velocity).divideScalar(Math.max(0.001, spd));
        tmpProg.y *= 0.68;
        tmpProg.normalize();
        const vLen = THREE.MathUtils.clamp(2.55 + (spd / 140) * 7.6, 2.75, 13.8);
        const pAttr = progGeo.attributes.position.array;
        pAttr[0] = tmpProg.x * R_HUB; pAttr[1] = tmpProg.y * R_HUB; pAttr[2] = tmpProg.z * R_HUB;
        pAttr[3] = tmpProg.x * vLen; pAttr[4] = tmpProg.y * vLen; pAttr[5] = tmpProg.z * vLen;
        progGeo.attributes.position.needsUpdate = true;
        progTip.position.copy(tmpProg).multiplyScalar(vLen + 0.12);
        orientAlong(progTip, tmpProg);

        const slipRad = tmpHead.angleTo(tmpProg);
        if (slipRad > 0.0698) { // > 4.0 degrees
          fanMesh.visible = arcLine.visible = true;
          const arcR = THREE.MathUtils.clamp(Math.min(8.5, vLen * 0.80), 3.3, 8.5);
          const anti = tmpHead.dot(tmpProg) < -0.994;
          if (anti) tmpOrtho.set(-tmpHead.z, 0, tmpHead.x).normalize();
          let prevInX = 0, prevInY = 0, prevInZ = 0, prevOutX = 0, prevOutY = 0, prevOutZ = 0;
          for (let i = 0; i <= ARC_STEPS; i++) {
            const t = i / ARC_STEPS;
            if (anti) {
              const ang = t * Math.PI;
              tmpStep.copy(tmpHead).multiplyScalar(Math.cos(ang)).addScaledVector(tmpOrtho, Math.sin(ang)).normalize();
            } else {
              tmpStep.copy(tmpHead).lerp(tmpProg, t).normalize();
            }
            const ix = tmpStep.x * (R_HUB + 0.12), iy = tmpStep.y * (R_HUB + 0.12), iz = tmpStep.z * (R_HUB + 0.12);
            const ox = tmpStep.x * arcR, oy = tmpStep.y * arcR, oz = tmpStep.z * arcR;
            arcVerts[i * 3] = ox; arcVerts[i * 3 + 1] = oy; arcVerts[i * 3 + 2] = oz;
            if (i > 0) {
              const b = (i - 1) * 18;
              fanVerts[b] = prevInX; fanVerts[b + 1] = prevInY; fanVerts[b + 2] = prevInZ;
              fanVerts[b + 3] = prevOutX; fanVerts[b + 4] = prevOutY; fanVerts[b + 5] = prevOutZ;
              fanVerts[b + 6] = ox; fanVerts[b + 7] = oy; fanVerts[b + 8] = oz;
              fanVerts[b + 9] = prevInX; fanVerts[b + 10] = prevInY; fanVerts[b + 11] = prevInZ;
              fanVerts[b + 12] = ox; fanVerts[b + 13] = oy; fanVerts[b + 14] = oz;
              fanVerts[b + 15] = ix; fanVerts[b + 16] = iy; fanVerts[b + 17] = iz;
            }
            prevInX = ix; prevInY = iy; prevInZ = iz; prevOutX = ox; prevOutY = oy; prevOutZ = oz;
          }
          fanGeo.attributes.position.needsUpdate = true;
          arcGeo.attributes.position.needsUpdate = true;
        } else {
          fanMesh.visible = arcLine.visible = false;
        }
      } else {
        progLine.visible = progTip.visible = fanMesh.visible = arcLine.visible = false;
      }

      // 3D Elevation Stalks for Scanned / Known Contacts within 450m
      candidates.length = 0;
      const scanned = scanner?.scannedIds, disc = campaign?.discoveredSiteIds;
      const tryPush = (pos, isMajor) => {
        const dx = pos.x - flight.position.x, dy = pos.y - flight.position.y, dz = pos.z - flight.position.z;
        const d3 = Math.hypot(dx, dy, dz);
        if (d3 > 5 && d3 <= 450) candidates.push({ dx, dy, dz, d3, isMajor });
      };
      if (sectorRuntime) {
        if (sectorRuntime.station) tryPush(sectorRuntime.station.root.position, false);
        for (const sat of sectorRuntime.satellites) {
          if (sat.data.repaired || scanned?.has(sat.data.id) || disc?.has(sat.data.id)) tryPush(sat.root.position, !sat.data.repaired);
        }
        for (const mega of sectorRuntime.megastructures) {
          if (mega.data.discovered || scanned?.has(mega.data.id) || disc?.has(mega.data.id)) tryPush(mega.root.position, true);
        }
        for (const gate of sectorRuntime.stargates) {
          if (gate.data.active || scanned?.has(gate.data.id) || campaign?.unlockedGates?.has(gate.data.id)) tryPush(gate.root.position, true);
        }
        for (const node of sectorRuntime.resourceNodes) {
          if (node.data.remaining > 0.08 && (scanned?.has(node.data.id) || disc?.has(node.data.id))) tryPush(node.root.position, node.data.kind !== 'plume');
        }
      }
      candidates.sort((a, b) => a.d3 - b.d3);

      for (let i = 0; i < MAX_CONTACTS; i++) {
        const b = i * 18, c = candidates[i], pip = pips[i];
        if (!c) {
          pip.visible = false;
          for (let k = 0; k < 18; k += 3) stalkPos[b + k + 1] = -9999;
          continue;
        }
        const dH = Math.max(0.1, Math.hypot(c.dx, c.dz));
        const rComp = dH <= 150 ? (dH / 150) * R_INNER : dH <= 350 ? R_INNER + ((dH - 150) / 200) * (R_OUTER - R_INNER) : R_OUTER + ((dH - 350) / 100) * 2.6;
        const px = (c.dx / dH) * rComp, pz = (c.dz / dH) * rComp;
        const rawH = (c.dy + 1.05) * 0.036;
        const py = Math.abs(rawH) < 0.16 ? (rawH >= 0 ? 0.16 : -0.16) : THREE.MathUtils.clamp(rawH, -3.5, 3.5);

        stalkPos[b] = px; stalkPos[b + 1] = 0; stalkPos[b + 2] = pz;
        stalkPos[b + 3] = px; stalkPos[b + 4] = py; stalkPos[b + 5] = pz;
        stalkPos[b + 6] = px - 0.20; stalkPos[b + 7] = 0; stalkPos[b + 8] = pz;
        stalkPos[b + 9] = px + 0.20; stalkPos[b + 10] = 0; stalkPos[b + 11] = pz;
        stalkPos[b + 12] = px; stalkPos[b + 13] = 0; stalkPos[b + 14] = pz - 0.20;
        stalkPos[b + 15] = px; stalkPos[b + 16] = 0; stalkPos[b + 17] = pz + 0.20;

        const cr = c.isMajor ? 1.0 : 0.37, cg = c.isMajor ? 0.70 : 0.93, cb = c.isMajor ? 0.28 : 1.0;
        for (let k = 0; k < 18; k += 3) { stalkCol[b + k] = cr; stalkCol[b + k + 1] = cg; stalkCol[b + k + 2] = cb; }
        pip.visible = true;
        pip.material = c.isMajor ? pipGoldMat : pipCyanMat;
        pip.position.set(px, py, pz);
      }
      stalkGeo.attributes.position.needsUpdate = true;
      stalkGeo.attributes.color.needsUpdate = true;
    },
  };
}

function makeMicroLabelSprite(text, colorCss = '#8be8f8', scaleX = 1.48, scaleY = 0.48, opacity = 0.46) {
  const c = document.createElement('canvas'); c.width = 192; c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 192, 64);
  g.font = '700 26px "Segoe UI", Consolas, monospace';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.strokeStyle = 'rgba(2, 8, 16, 0.85)'; g.lineWidth = 5;
  g.strokeText(text, 96, 33);
  g.fillStyle = colorCss;
  g.fillText(text, 96, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity, depthWrite: false, toneMapped: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scaleX, scaleY, 1);
  return sp;
}

function buildCircleLoop(radius, segs, colorHex, opacity) {
  const pts = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(Math.sin(a) * radius, 0, -Math.cos(a) * radius);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  return new THREE.LineLoop(geo, mat);
}
