import { createHandler } from '../lib/app.js';
import { supabaseDb } from '../lib/db.js';

export default createHandler({ db: supabaseDb() });
