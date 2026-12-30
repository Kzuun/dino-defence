// Gjør kildemodellene små: slår sammen deler, baker farger i hjørnene og fjerner ubrukte animasjoner.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, joinPrimitives, resample, textureCompress } from '@gltf-transform/functions';
import { mkdirSync } from 'node:fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
mkdirSync('assets/models', { recursive: true });
const HUMAN = ['Idle', 'Running_A', 'Walking_Backwards', 'Running_Strafe_Left', 'Running_Strafe_Right', '2H_Ranged_Aiming', '2H_Ranged_Shooting', '2H_Ranged_Reload', 'Death_A', 'Interact', 'Jump_Idle', 'Dodge_Forward', '2H_Melee_Attack_Slice', 'Throw'];
const jobs = [
  ['TRex', ['Attack', 'Death', 'Idle', 'Run', 'Walk']], ['Triceratops', ['Attack', 'Death', 'Idle', 'Run', 'Walk']], ['Velociraptor', ['Attack', 'Death', 'Idle', 'Run', 'Walk']],
  ...['Stegosaurus', 'Apatosaurus', 'Parasaurolophus'].map(n => [n, ['Attack', 'Death', 'Idle', 'Run', 'Walk']]),
  ['Rogue', HUMAN, ['Rogue_']], ['Knight', HUMAN, ['Knight_']], ['Mage', HUMAN, ['Mage_']], ['Barbarian', HUMAN, ['Barbarian_Arm', 'Barbarian_Body', 'Barbarian_Head', 'Barbarian_Leg', 'Barbarian_Hat']],
];
for (const [name, anims, keep] of jobs) {
  const doc = await io.read(`assets/source/${name}.glb`), root = doc.getRoot(), buffer = root.listBuffers()[0];
  for (const a of root.listAnimations()) {
    const short = a.getName().replace(name + '_', '');
    if (anims.includes(short)) a.setName(short); else { a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(s => s.dispose()); a.dispose(); }
  }
  if (keep) for (const n of root.listNodes()) if (n.getMesh() && !keep.some(k => n.getName().startsWith(k))) n.dispose();
  const human = !!keep, mat = doc.createMaterial('body').setRoughnessFactor(1).setMetallicFactor(0);
  if (human) mat.setBaseColorTexture(root.listMaterials()[0].getBaseColorTexture());
  const skinned = root.listNodes().filter(n => n.getMesh()), prims = [];
  for (const n of skinned) for (const p of n.getMesh().listPrimitives()) {
    if (!human) {
      const c = p.getMaterial().getBaseColorFactor(), count = p.getAttribute('POSITION').getCount(), arr = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) arr.set([c[0], c[1], c[2], 1], i * 4);
      p.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(arr).setBuffer(buffer));
    }
    for (const s of p.listSemantics()) if (!['POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0', human ? 'TEXCOORD_0' : 'COLOR_0'].includes(s)) p.setAttribute(s, null);
    p.setMaterial(mat); prims.push(p);
  }
  if (human) { // hodet og hatten henger på bein, resten er skinnet
    console.log(name, skinned.map(n => `${n.getName()}:${n.getSkin() ? 'skin' : n.getParentNode()?.getName()}`).join(' '));
  }
  const bySkin = skinned.filter(n => n.getSkin()), first = bySkin[0];
  const joined = joinPrimitives(bySkin.flatMap(n => n.getMesh().listPrimitives()));
  first.setMesh(doc.createMesh('body').addPrimitive(joined));
  bySkin.slice(1).forEach(n => n.dispose());
  await doc.transform(resample(), dedup(), prune());
  await io.write(`assets/models/${name}.glb`, doc);
  console.log(name, (await io.writeBinary(doc)).length, root.listAnimations().map(a => a.getName()).join(','), 'prims', root.listMeshes().flatMap(m => m.listPrimitives()).length, 'tex', root.listTextures().map(t => t.getSize() + ':' + t.getImage().length));
}
