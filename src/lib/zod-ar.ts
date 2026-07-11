import * as z from "zod";

// Default zod error messages are English; the whole UI is Arabic. zod v4 ships an
// Arabic locale — configure it once per bundle (this module is imported for its side
// effect from lib/tests/types.ts, lib/supabase/server.ts and lib/reports/blocks.ts so
// both server actions and client calculators are covered). Schemas may still override
// per-field with more specific Arabic messages.
z.config(z.locales.ar());
