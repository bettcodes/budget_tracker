import { config } from './config.js';

/**
 * The visitor's internet address, for limiting repeated tries. Everything on Render
 * arrives through Cloudflare, which sets this header itself, so it cannot be faked
 * there. Anywhere else the header is ignored, because anybody could send it.
 */
export function visitorAddress(req) {
  return (config.isOnRender && req.get('CF-Connecting-IP')) || req.ip;
}
