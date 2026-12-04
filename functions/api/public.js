import { json } from '../../lib/auth.js';
import { loadState, publicView } from '../../lib/state.js';

export const onRequestGet = async ({ env }) => json(publicView(await loadState(env)));
