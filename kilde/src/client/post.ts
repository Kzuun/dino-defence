/** Fargetoning, glød, kantutjevning og myke skygger i kroker og langs bakken. */
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import '@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent';
import '@babylonjs/core/Rendering/depthRendererSceneComponent';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import { Effect } from '@babylonjs/core/Materials/effect';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { Scene } from '@babylonjs/core/scene';
import { QUALITY, type Quality } from './look.ts';

Effect.ShadersStore.krokPixelShader = `precision highp float; varying vec2 vUV; uniform sampler2D textureSampler; uniform sampler2D dybde; uniform vec2 rute; uniform vec4 tall;
float D(vec2 u){ return texture2D(dybde,u).r*tall.x; }
void main(){ vec4 c=texture2D(textureSampler,vUV); float z=D(vUV);
 if(z<85.&&z>.4){ float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,o=0.; float R=min(.09,tall.y/z);
  for(int i=0;i<PAR;i++){ float f=(float(i)+.7)/float(PAR); float b=a+float(i)*2.4; vec2 v=vec2(cos(b)*rute.x,sin(b))*R*f; float p=z-D(vUV+v),q=z-D(vUV-v); float lim=.9; p=p>lim?-.0:p; q=q>lim?-.0:q; o+=smoothstep(.03+z*.003,.2+z*.006,(p+q)*.5); }
  o=clamp(o/float(PAR)*1.7,0.,1.)*(1.-smoothstep(45.,85.,z)); c.rgb*=mix(vec3(1.),vec3(.36,.4,.5),o); }
 gl_FragColor=c; }`;

let pipe: DefaultRenderingPipeline | null = null, corners: PostProcess | null = null;
export function setPost(scene: Scene, camera: Camera, q: Quality) {
  pipe?.dispose(); pipe = null; if (corners) { corners.dispose(camera); corners = null; scene.disableDepthRenderer(camera); }
  const ip = scene.imageProcessingConfiguration, d = QUALITY[q];
  ip.isEnabled = true; ip.toneMappingEnabled = false; ip.contrast = 1.12;
  if (!d.post) return;
  if (d.ao) {
    const depth = scene.enableDepthRenderer(camera, false), map = depth.getDepthMap();
    map.renderListPredicate = m => !['sky', 'gress', 'himmel', 'biter', 'liv', 'flekker', 'rekkevidde', 'omriss', 'fjern'].includes(m.name) && !m.name.startsWith('spor');
    corners = new PostProcess('krok', 'krok', ['rute', 'tall'], ['dybde'], 1, camera, 2, scene.getEngine(), false, `#define PAR ${d.ao}`, 2); corners.samples = d.samples;
    corners.onApply = e => { e.setTexture('dybde', map); e.setFloat2('rute', corners!.height / corners!.width, 0); e.setFloat4('tall', camera.minZ + camera.maxZ, 0.5 / Math.tan(camera.fov / 2), 0, 0); };
  }
  pipe = new DefaultRenderingPipeline('bilde', true, scene, [camera]);
  if (!d.ao) pipe.samples = d.samples; pipe.fxaaEnabled = true;
  pipe.bloomEnabled = true; pipe.bloomThreshold = 0.82; pipe.bloomWeight = 0.42; pipe.bloomKernel = 56; pipe.bloomScale = 0.5;
  pipe.imageProcessing.vignetteEnabled = true; pipe.imageProcessing.vignetteWeight = 1; pipe.imageProcessing.vignetteStretch = 0.4;
}
