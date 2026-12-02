// Lager supabase/functions/mcp/exercises.ts: navnene på de innebygde øvelsene, som RepGrade-koblingen
// (MCP-serveren) trenger fordi innebygde øvelser ikke synkes til skyen. Kjør etter endringer i øvelsesbiblioteket:
//   npx tsx scripts/make-mcp-exercises.ts
// src/lib/mcp.test.ts sjekker at fila er oppdatert.
// Writes the built-in exercise names for the MCP server (built-in exercises are never synced to the cloud).
import { writeFileSync } from 'node:fs';
import { mcpExerciseFile } from '../src/lib/mcpExercises';

const out = new URL('../supabase/functions/mcp/exercises.ts', import.meta.url);
writeFileSync(out, mcpExerciseFile());
console.log('Skrev', out.pathname);
