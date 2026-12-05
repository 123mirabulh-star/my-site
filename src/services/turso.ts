// Compatibility wrapper: re-exports Supabase client (Turso replaced by Supabase)
import { supabase } from './supabase';

export { supabase };
export const turso = supabase;

export async function initDatabase() {
  return { success: true, provider: 'supabase' };
}
