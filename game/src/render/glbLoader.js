// Lightweight zero-dependency binary glTF 2.0 (.glb) parser supporting hierarchy, PBR materials & embedded textures.
import * as THREE from 'three';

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

async function decodeEmbeddedTexture(gltf, binBuffer, texInfo, isSRGB = false) {
  if (!texInfo || !gltf.textures) return null;
  const texDef = gltf.textures[texInfo.index];
  const imgDef = texDef && gltf.images ? gltf.images[texDef.source] : null;
  if (!imgDef || imgDef.bufferView === undefined) return null;
  const bv = gltf.bufferViews[imgDef.bufferView];
  const slice = new Uint8Array(binBuffer, bv.byteOffset || 0, bv.byteLength);
  const blob = new Blob([slice], { type: imgDef.mimeType || 'image/png' });
  const bitmap = await createImageBitmap(blob);
  const tex = new THREE.Texture(bitmap);
  tex.flipY = false;
  if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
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

  const materials = [];
  for (const mDef of jsonChunk.materials || []) {
    const pbr = mDef.pbrMetallicRoughness || {};
    const bc = pbr.baseColorFactor || [0.75, 0.78, 0.82, 1];
    const ef = mDef.emissiveFactor || [0, 0, 0];
    const [map, mrMap, emiMap] = await Promise.all([
      decodeEmbeddedTexture(jsonChunk, binBuffer, pbr.baseColorTexture, true),
      decodeEmbeddedTexture(jsonChunk, binBuffer, pbr.metallicRoughnessTexture, false),
      decodeEmbeddedTexture(jsonChunk, binBuffer, mDef.emissiveTexture, true),
    ]);
    materials.push(new THREE.MeshStandardMaterial({
      name: mDef.name || '',
      color: new THREE.Color(bc[0], bc[1], bc[2]),
      opacity: bc[3] ?? 1,
      transparent: mDef.alphaMode === 'BLEND',
      metalness: pbr.metallicFactor ?? 0.75,
      roughness: pbr.roughnessFactor ?? 0.36,
      map, metalnessMap: mrMap, roughnessMap: mrMap,
      emissive: new THREE.Color(ef[0], ef[1], ef[2]),
      emissiveMap: emiMap,
      side: mDef.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    }));
  }
  const fallbackMat = new THREE.MeshStandardMaterial({ color: 0x6b7480, metalness: 0.75, roughness: 0.36 });

  function buildMeshNode(meshIdx) {
    const mDef = jsonChunk.meshes[meshIdx];
    const group = new THREE.Group();
    for (const prim of mDef.primitives || []) {
      const geo = new THREE.BufferGeometry();
      const attrs = prim.attributes || {};
      if (attrs.POSITION !== undefined) {
        const p = readAccessorArray(jsonChunk, binBuffer, attrs.POSITION);
        geo.setAttribute('position', new THREE.BufferAttribute(p.array, p.comps));
      }
      if (attrs.NORMAL !== undefined) {
        const n = readAccessorArray(jsonChunk, binBuffer, attrs.NORMAL);
        geo.setAttribute('normal', new THREE.BufferAttribute(n.array, n.comps));
      }
      if (attrs.TEXCOORD_0 !== undefined) {
        const uv = readAccessorArray(jsonChunk, binBuffer, attrs.TEXCOORD_0);
        geo.setAttribute('uv', new THREE.BufferAttribute(uv.array, uv.comps));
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
