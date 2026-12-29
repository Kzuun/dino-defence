/** Fargetoning, glød og kantutjevning. */
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import '@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { Scene } from '@babylonjs/core/scene';
import { QUALITY, type Quality } from './look.ts';

let pipe: DefaultRenderingPipeline | null = null;
export function setPost(scene: Scene, camera: Camera, q: Quality) {
  pipe?.dispose(); pipe = null;
  const ip = scene.imageProcessingConfiguration, d = QUALITY[q];
  ip.isEnabled = true; ip.toneMappingEnabled = false; ip.contrast = 1.12; ip.exposure = 1.62;
  if (!d.post) return;
  pipe = new DefaultRenderingPipeline('bilde', true, scene, [camera]);
  pipe.samples = d.samples; pipe.fxaaEnabled = true;
  pipe.bloomEnabled = true; pipe.bloomThreshold = 0.86; pipe.bloomWeight = 0.35; pipe.bloomKernel = 48; pipe.bloomScale = 0.5;
  pipe.imageProcessing.vignetteEnabled = true; pipe.imageProcessing.vignetteWeight = 1; pipe.imageProcessing.vignetteStretch = 0.4;
}
