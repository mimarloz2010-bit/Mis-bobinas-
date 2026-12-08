/* =========================================================
   MIS BOBINAS — config.js
   Datos de tu proyecto de Supabase, para sincronizar el PC y el móvil.
   Los encuentras en Supabase → tu proyecto → botón "Connect"
   (o Project Settings → API Keys).

   ✅ SUPABASE_KEY tiene que ser la clave PÚBLICA:
      la que empieza por "sb_publishable_..." (o la antigua "anon").
      Es pública a propósito: lo que protege tus datos son las
      reglas RLS de la tabla y tu inicio de sesión.
   ⛔ NUNCA pongas la clave SECRETA ("sb_secret_..." o "service_role").
      Esa da acceso a todo y esta web es pública en GitHub.

   Si los dejas vacíos, la app funciona igual pero sin sincronizar.
   ========================================================= */
const SUPABASE_URL = 'https://gxhohlzzratginrpffyt.supabase.co';   // ejemplo: 'https://abcdefghijkl.supabase.co'
const SUPABASE_KEY = 'sb_publishable_OHZ99jRsTOrqjPDHEO2pYQ_PC26uAD_';   // ejemplo: 'sb_publishable_xxxxxxxxxxxx'
