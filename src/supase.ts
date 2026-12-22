import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://asiiyakjrleijwmiymsi.supabase.co';
const supabaseAnonKey = 'sb_publishable_wU8ewiVRC95qPGiuzHzaWw_jEVOLbtV';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);