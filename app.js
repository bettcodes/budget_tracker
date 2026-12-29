// Vercel starts the app from this file. It looks here for Express by name.
// On a computer, "npm run dev" starts server/index.js instead.
import 'express';

export { app as default } from './server/app.js';
