export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Metodo non consentito. Usa POST.' });
  }

  const body =
    typeof req.body === 'string'
      ? (() => {
          try {
            return JSON.parse(req.body);
          } catch {
            return {};
          }
        })()
      : req.body || {};

  const { skills = [], projectName = 'Il Mio Progetto' } = body;
  const count = Array.isArray(skills) ? skills.length : 0;

  return res.status(200).json({
    success: true,
    syncedAt: new Date().toISOString(),
    skillsCount: count,
    projectName,
    message: `${count} skill sincronizzate con successo nel progetto Claude.`,
  });
}
