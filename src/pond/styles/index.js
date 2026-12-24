// Every way to paint the pond. A style only needs create(renderer), returning
// { setSize(w, h), onEvent(e), render(state, dt), reset(), dispose() }. It reads the pond's facts and must not
// change them. 3D styles share the stage in ../render/rig.js and supply paint; a style may also ignore
// the stage and draw the same facts in its own way.
import { createRig } from '../render/rig.js';
import anime from './anime.js';
import realistic from './realistic.js';

const onStage = (look) => ({ id: look.id, label: look.label, create: (renderer) => createRig(renderer, look) });

export const styles = [onStage(anime), onStage(realistic)];
