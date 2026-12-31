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

  const { authType = 'session', apiKey, email = 'lucquixada@gmail.com' } = body;

  try {
    if (authType === 'api-key') {
      if (!apiKey || typeof apiKey !== 'string' || !apiKey.startsWith('sk-ant-')) {
        return res
          .status(400)
          .json({ error: 'Formato chiave Anthropic non valido (deve iniziare con sk-ant-).' });
      }
      return res.status(200).json({
        success: true,
        accountName: String(email).split('@')[0] || 'Anthropic Developer',
        email,
        tier: 'Anthropic Tier 2',
        selectedModel: 'claude-3-7-sonnet-20250219',
        activeMcpServersCount: 5,
        connectedAt: new Date().toISOString(),
      });
    }

    return res.status(200).json({
      success: true,
      accountName: String(email).split('@')[0] || 'Claude User',
      email,
      tier: 'Claude Pro',
      selectedModel: 'claude-3-7-sonnet-20250219',
      activeMcpServersCount: 4,
      connectedAt: new Date().toISOString(),
    });
  } catch {
    return res
      .status(500)
      .json({ error: "Errore durante la connessione all'account Claude." });
  }
}
