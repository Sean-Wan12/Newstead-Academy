/* Where the app is running, decided once from environment variables.
   hosted: on Vercel, NODE_ENV=production, or using the Supabase database. A hosted app needs
   SESSION_SECRET, never runs seed.js, and never accepts the demo passwords published in the
   README (the repository is public). */
'use strict';

const onVercel = () => process.env.VERCEL === '1' || !!process.env.VERCEL_ENV;
const supabaseConfigured = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
const isProduction = () => process.env.NODE_ENV === 'production' || onVercel();
const isHosted = () => isProduction() || supabaseConfigured();

module.exports = { onVercel, supabaseConfigured, isProduction, isHosted };
