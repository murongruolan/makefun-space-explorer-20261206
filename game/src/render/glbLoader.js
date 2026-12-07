// Zero-dependency binary glTF 2.0 (.glb) parser: ORM/AO, normalMap, KHR_materials_emissive_strength & Fresnel rim.
import * as THREE from 'three';

export const sharedShipRimUniform = { value: new THREE.Color(0x4698c4) };

export function getRadialGlowTexture() {
  if (!getRadialGlowTexture.tex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 1, 64, 64, 64);
    [[0, 'rgba(255,255,255,1)'], [0.22, 'rgba(205,248,255,0.78)'], [0.54, 'rgba(84,206,255,0.22)'], [1, 'rgba(0,0,0,0)']].forEach(([p, s]) => grad.addColorStop(p, s));
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    getRadialGlowTexture.tex = t;
  }
  return getRadialGlowTexture.tex;
}

export function createRadialGlowSprite(colorHex = 0x5ef8ff, scaleX = 14, scaleY = scaleX, opacity = 0.72) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getRadialGlowTexture(), color: colorHex, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  s.scale.set(scaleX, scaleY, 1);
  return s;
}

export function injectNebulaFresnelRim(mat, tag) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = sharedShipRimUniform;
    shader.fragmentShader = `uniform vec3 uRimColor;\n` + shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      `float fresRim = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 3.8);
       gl_FragColor.rgb += uRimColor * fresRim * 0.58;
       #include <tonemapping_fragment>`
    );
  };
  mat.customProgramCacheKey = () => `ship_fresnel_${tag}`;
  return mat;
}

const COMP_ARRAYS = {
  5120: Int8Array, 5121: Uint8Array, 5122: Int16Array,
  5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array,
};
const TYPE_COUNTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

function readAccessorArray(gltf, binBuffer, accessorIndex) {
  const acc = gltf.accessors[accessorIndex];
  const bv = gltf.bufferViews[acc.bufferView];
  const Arr = COMP_ARRAYS[acc.componentType];
  const comps = TYPE_COUNTS[acc.type] || 1;
  const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = bv.byteStride || 0;
  const bpe = Arr.BYTES_PER_ELEMENT;

  if (!stride || stride === comps * bpe) {
    return { array: new Arr(binBuffer, byteOffset, acc.count * comps), comps };
  }
  const out = new Arr(acc.count * comps);
  const dv = new DataView(binBuffer);
  for (let i = 0; i < acc.count; i++) {
    const rowBase = byteOffset + i * stride;
    for (let c = 0; c < comps; c++) {
      const off = rowBase + c * bpe;
      out[i * comps + c] = acc.componentType === 5126 ? dv.getFloat32(off, true)
        : acc.componentType === 5123 ? dv.getUint16(off, true)
        : acc.componentType === 5125 ? dv.getUint32(off, true) : dv.getUint8(off);
    }
  }
  return { array: out, comps };
}

async function decodeEmbeddedTexture(gltf, binBuffer, texInfo, isSRGB, imgCache) {
  if (!texInfo || !gltf.textures) return null;
  const texDef = gltf.textures[texInfo.index];
  if (!texDef || texDef.source === undefined) return null;
  const cacheKey = `${texDef.source}_${isSRGB ? 1 : 0}`;
  if (imgCache.has(cacheKey)) return imgCache.get(cacheKey);

  const imgDef = gltf.images ? gltf.images[texDef.source] : null;
  if (!imgDef || imgDef.bufferView === undefined) return null;
  const bv = gltf.bufferViews[imgDef.bufferView];
  const slice = new Uint8Array(binBuffer, bv.byteOffset || 0, bv.byteLength);
  const blob = new Blob([slice], { type: imgDef.mimeType || 'image/png' });
  const bitmap = await createImageBitmap(blob);
  const tex = new THREE.Texture(bitmap);
  tex.flipY = false;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  imgCache.set(cacheKey, tex);
  return tex;
}

export async function parseBinaryGlbBuffer(arrayBuffer) {
  const dv = new DataView(arrayBuffer);
  if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(4, true) !== 2) {
    throw new Error('Invalid GLB 2.0 header');
  }
  const totalLen = dv.getUint32(8, true);
  let offset = 12, jsonChunk = null, binBuffer = null;
  while (offset + 8 <= totalLen) {
    const chunkLen = dv.getUint32(offset, true);
    const chunkType = dv.getUint32(offset + 4, true);
    offset += 8;
    if (chunkType === 0x4e4f534a) {
      jsonChunk = JSON.parse(new TextDecoder().decode(new Uint8Array(arrayBuffer, offset, chunkLen)));
    } else if (chunkType === 0x004e4942) {
      binBuffer = arrayBuffer.slice(offset, offset + chunkLen);
    }
    offset += chunkLen;
  }
  if (!jsonChunk) throw new Error('Missing GLB JSON chunk');

  const imgCache = new Map();
  const materials = [];
  for (let mi = 0; mi < (jsonChunk.materials || []).length; mi++) {
    const mDef = jsonChunk.materials[mi];
    const pbr = mDef.pbrMetallicRoughness || {};
    const bc = pbr.baseColorFactor || [1, 1, 1, 1];
    const [map, mrMap, normMap, occMap, emiMap] = await Promise.all([
      decodeEmbeddedTexture(jsonChunk, binBuffer, pbr.baseColorTexture, true, imgCache),
      decodeEmbeddedTexture(jsonChunk, binBuffer, pbr.metallicRoughnessTexture, false, imgCache),
      decodeEmbeddedTexture(jsonChunk, binBuffer, mDef.normalTexture, false, imgCache),
      decodeEmbeddedTexture(jsonChunk, binBuffer, mDef.occlusionTexture, false, imgCache),
      decodeEmbeddedTexture(jsonChunk, binBuffer, mDef.emissiveTexture, true, imgCache),
    ]);

    const ef = mDef.emissiveFactor || (emiMap ? [1, 1, 1] : [0, 0, 0]);
    const emiStrength = mDef.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1.0;
    const normScale = mDef.normalTexture?.scale ?? 1.0;
    const aoTex = occMap || (mDef.occlusionTexture ? mrMap : null);

    const mat = new THREE.MeshStandardMaterial({
      name: mDef.name || `glb_mat_${mi}`,
      color: new THREE.Color(bc[0], bc[1], bc[2]),
      opacity: bc[3] ?? 1,
      transparent: mDef.alphaMode === 'BLEND',
      metalness: pbr.metallicFactor ?? (mrMap ? 1.0 : 0.75),
      roughness: pbr.roughnessFactor ?? (mrMap ? 1.0 : 0.38),
      map,
      metalnessMap: mrMap,
      roughnessMap: mrMap,
      normalMap: normMap,
      normalScale: new THREE.Vector2(normScale, normScale),
      aoMap: aoTex,
      aoMapIntensity: mDef.occlusionTexture?.strength ?? 0.85,
      emissive: new THREE.Color(ef[0], ef[1], ef[2]),
      emissiveMap: emiMap,
      emissiveIntensity: emiStrength,
      side: mDef.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });

    const isPureCore = /engine_core|thruster_core|glow_core/i.test(mDef.name || '');
    if (!isPureCore) injectNebulaFresnelRim(mat, `glb_${mDef.name || mi}`);
    materials.push(mat);
  }
  const fallbackMat = injectNebulaFresnelRim(
    new THREE.MeshStandardMaterial({ color: 0x6b7480, metalness: 0.75, roughness: 0.36 }),
    'glb_fallback'
  );

  function buildMeshNode(meshIdx) {
    const mDef = jsonChunk.meshes[meshIdx];
    const group = new THREE.Group();
    for (const prim of mDef.primitives || []) {
      const geo = new THREE.BufferGeometry();
      const attrs = prim.attributes || {};
      if (attrs.POSITION !== undefined) {
        const p = readAccessorArray(jsonChunk, binBuffer, attrs.POSITION);
        geo.setAttribute('position', new THREE.BufferAttribute(p.array, p.comps));
        const posAcc = jsonChunk.accessors[attrs.POSITION];
        if (posAcc?.min?.length >= 3 && posAcc?.max?.length >= 3) {
          geo.boundingBox = new THREE.Box3(
            new THREE.Vector3(posAcc.min[0], posAcc.min[1], posAcc.min[2]),
            new THREE.Vector3(posAcc.max[0], posAcc.max[1], posAcc.max[2])
          );
        }
      }
      if (attrs.NORMAL !== undefined) {
        const n = readAccessorArray(jsonChunk, binBuffer, attrs.NORMAL);
        geo.setAttribute('normal', new THREE.BufferAttribute(n.array, n.comps));
      }
      if (attrs.TEXCOORD_0 !== undefined) {
        const uv = readAccessorArray(jsonChunk, binBuffer, attrs.TEXCOORD_0);
        const uvAttr = new THREE.BufferAttribute(uv.array, uv.comps);
        geo.setAttribute('uv', uvAttr);
        geo.setAttribute('uv1', uvAttr);
      }
      if (prim.indices !== undefined) {
        const idx = readAccessorArray(jsonChunk, binBuffer, prim.indices);
        geo.setIndex(new THREE.BufferAttribute(idx.array, 1));
      }
      if (attrs.NORMAL === undefined) geo.computeVertexNormals();
      group.add(new THREE.Mesh(geo, materials[prim.material] || fallbackMat));
    }
    return group;
  }

  function buildNode(nodeIdx) {
    const nDef = jsonChunk.nodes[nodeIdx];
    const obj = nDef.mesh !== undefined ? buildMeshNode(nDef.mesh) : new THREE.Object3D();
    obj.name = nDef.name || `node_${nodeIdx}`;
    if (nDef.matrix) {
      obj.matrixAutoUpdate = false;
      obj.matrix.fromArray(nDef.matrix);
      obj.matrix.decompose(obj.position, obj.quaternion, obj.scale);
      obj.matrixAutoUpdate = true;
    } else {
      if (nDef.translation) obj.position.fromArray(nDef.translation);
      if (nDef.rotation) obj.quaternion.fromArray(nDef.rotation);
      if (nDef.scale) obj.scale.fromArray(nDef.scale);
    }
    for (const childIdx of nDef.children || []) obj.add(buildNode(childIdx));
    return obj;
  }

  const sceneRoot = new THREE.Group();
  const scIdx = jsonChunk.scene ?? 0;
  const scDef = (jsonChunk.scenes || [])[scIdx];
  for (const rootNodeIdx of scDef?.nodes || []) sceneRoot.add(buildNode(rootNodeIdx));
  return sceneRoot;
}

export async function loadLocalBinaryGlb(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GLB HTTP ${res.status}`);
  return parseBinaryGlbBuffer(await res.arrayBuffer());
}

// Fast O(meshes) hierarchy bounding-box reader using glTF accessor min/max instead of O(vertices) Box3.setFromObject!
const tmpSubBox = new THREE.Box3();
export function computeFastHierarchyBox(rootObj) {
  rootObj.updateMatrixWorld(true);
  const totalBox = new THREE.Box3();
  let foundMesh = false;
  rootObj.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
    if (node.geometry.boundingBox && !node.geometry.boundingBox.isEmpty()) {
      tmpSubBox.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
      totalBox.union(tmpSubBox);
      foundMesh = true;
    }
  });
  if (!foundMesh) totalBox.setFromObject(rootObj);
  return totalBox;
}
