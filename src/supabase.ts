import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://jdcaduddcppcpusceify.supabase.co';
const supabaseAnonKey = 'sb_publishable_BCtO-MayeLwwpjz7rtMX1Q_b5SGSv2D';

export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey
);
