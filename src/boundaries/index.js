// Every boundary lives in its own file. To add one, create a file shaped like
// ringGap.js and add it to this list.
import ringGap from './ringGap.js';
import nestedRings from './nestedRings.js';
import polygon from './polygon.js';
import box from './box.js';

export const boundaries = Object.fromEntries([ringGap, nestedRings, polygon, box].map((b) => [b.id, b]));
