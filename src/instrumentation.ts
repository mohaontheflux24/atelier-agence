/** Au démarrage du serveur : crée les données de départ si la base est vide,
    et garantit toujours que le compte admin correspond aux variables d'environnement. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { db } = await import("./lib/db");
    const { seedDatabase, ensureAdmin } = await import("./lib/seed");
    const [users, packs] = await Promise.all([db.user.count(), db.pack.count()]);
    if (users === 0 || packs === 0) await seedDatabase(db);
    else await ensureAdmin(db);
  } catch (err) {
    console.error("[initialisation] impossible d'initialiser la base :", err instanceof Error ? err.message : err);
  }
}
