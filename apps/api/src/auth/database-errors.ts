export function isUniqueViolation(error: unknown, constraint: string): boolean {
  const cause = error instanceof Error ? error.cause : undefined;
  return [error, cause].some((candidate) =>
    typeof candidate === 'object' && candidate !== null &&
    'code' in candidate && candidate.code === '23505' &&
    'constraint' in candidate && candidate.constraint === constraint,
  );
}
