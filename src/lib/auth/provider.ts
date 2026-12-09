// AUTH_MODE selects the identity provider. Only "mock" exists today: demo residents and
// demo staff profiles from the database, no passwords. A real provider plugs in here.

export function isDemoAuthMode(): boolean {
  const mode = process.env.AUTH_MODE;
  return !mode || mode === "mock";
}
