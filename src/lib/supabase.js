import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://legzulqdbomnjybftjfk.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxlZ3p1bHFkYm9tbmp5YmZ0amZrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzMjc3NTEsImV4cCI6MjExMTkwMzc1MX0.VEPHYMYLfoR_mWTJq-XmXY131cOfRxE5m9vbj9C-3fo';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
