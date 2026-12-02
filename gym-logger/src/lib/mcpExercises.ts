// Innholdet i supabase/functions/mcp/exercises.ts, laget fra øvelsesbiblioteket (se scripts/make-mcp-exercises.ts).
// The contents of the MCP server's built-in exercise list, generated from the exercise library.
import { BUILTIN_EXERCISES, englishName } from '../db/library';

export function mcpExerciseFile(): string {
  const rows = BUILTIN_EXERCISES.map(
    (e) => `  ${JSON.stringify(e.id)}: ${JSON.stringify([englishName(e.id) ?? e.name, e.name, e.muscle_group, e.kind ?? 'weight'])},`,
  );
  return [
    '// Generert av scripts/make-mcp-exercises.ts fra øvelsesbiblioteket. Ikke rediger for hånd.',
    '// Generated from the exercise library. Do not edit by hand.',
    '// id → [engelsk navn, norsk navn, muskelgruppe, type]. id → [English name, Norwegian name, muscle group, kind].',
    'export const BUILTIN: Record<string, [en: string, nb: string, group: string, kind: string]> = {',
    ...rows,
    '};',
    '',
  ].join('\n');
}
