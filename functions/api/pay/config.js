import { json } from '../../../lib/auth.js';
import { publicConfig } from '../../../lib/paypal.js';

export const onRequestGet = ({ env }) => json(publicConfig(env), 200, { 'cache-control': 'no-store' });
