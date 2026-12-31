import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { analyzeProjectLocally } from '../src/utils/skillRecommender.js';
import { CLAUDE_SKILLS_DATABASE } from '../src/data/skillsData.js';

const SKILLS_SUMMARY_CONTEXT = CLAUDE_SKILLS_DATABASE.map((s) => ({
  id: s.id,
  name: s.name,
  category: s.category,
  platforms: s.platforms,
  shortDescription: s.shortDescription,
  whatItDoes: s.whatItDoes,
  whyUseIt: s.whyUseIt,
  whenToAvoid: s.whenToAvoid,
  tokenImpact: s.tokenImpact,
  complexity: s.complexity,
  tags: s.tags,
  recommendedFor: s.recommendedFor,
}));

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

  const { projectDescription, targetPlatform, stack = [], mode = 'fast' } = body;

  if (!projectDescription || typeof projectDescription !== 'string') {
    return res.status(400).json({ error: 'La descrizione del progetto è obbligatoria.' });
  }

  if (!process.env.GEMINI_API_KEY) {
    const localResult = analyzeProjectLocally(projectDescription, targetPlatform, stack);
    return res.status(200).json({
      ...localResult,
      notice: 'Modalità euristica locale attiva (nessuna chiave API configurata).',
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const skillsListJson = JSON.stringify(SKILLS_SUMMARY_CONTEXT);

    const systemPrompt = `Sei il massimo esperto e architetto di Claude AI, Claude Code e del Model Context Protocol (MCP).
Il tuo obiettivo è analizzare il progetto dell'utente, consigliare esattamente le skill ideali da attivare, spiegando con precisione:
1. PERCHÉ attivarla (il motivo concreto legato ai bisogni del suo specifico progetto).
2. COSA FA (le funzioni, comandi e strumenti esatti che mette a disposizione di Claude).
3. Consigli architetturali, avvisi su token overhead e configurazione suggerita.

Catalogo delle skill disponibili in archivio:
${skillsListJson}

Rispondi rigorosamente in lingua italiana con un JSON valido strutturato.`;

    const userPrompt = `Progetto utente:
"""${projectDescription}"""
Piattaforma target: ${targetPlatform || 'claude-code (default)'}
Tech stack esplicito: ${Array.isArray(stack) ? stack.join(', ') || 'Non specificato' : 'Non specificato'}
Modalità richiesta: ${mode}`;

    let modelName = 'gemini-3.1-flash-lite';
    let configObj: any = {
      systemInstruction: systemPrompt,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          projectSummary: { type: Type.STRING },
          projectCategory: { type: Type.STRING },
          detectedTechStack: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          recommendedSkills: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                skillId: { type: Type.STRING },
                priority: { type: Type.STRING },
                matchScore: { type: Type.NUMBER },
                whyRecommend: { type: Type.STRING },
                whatItDoesForProject: { type: Type.STRING },
                activationSnippet: { type: Type.STRING },
                practicalTips: { type: Type.STRING },
              },
              required: ['skillId', 'priority', 'whyRecommend', 'whatItDoesForProject'],
            },
          },
          architecturalAdvice: { type: Type.STRING },
          suggestedClaudeConfig: { type: Type.STRING },
          synergyNotes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'projectSummary',
          'projectCategory',
          'detectedTechStack',
          'recommendedSkills',
          'architecturalAdvice',
          'suggestedClaudeConfig',
          'synergyNotes',
        ],
      },
    };

    if (mode === 'deep') {
      modelName = 'gemini-4-argon';
      configObj.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
    } else if (mode === 'search') {
      modelName = 'gemini-3.8-flash';
      configObj = {
        systemInstruction:
          systemPrompt +
          ' Includi anche suggerimenti o pacchetti MCP recenti trovati tramite Google Search.',
        tools: [{ googleSearch: {} }],
      };
    }

    const response = await ai.models.generateContent({
      model: modelName,
      contents: userPrompt,
      config: configObj,
    });

    const rawText = response.text || '';
    let parsedData: any;

    try {
      parsedData = JSON.parse(rawText);
    } catch {
      const match =
        rawText.match(/```(?:json)?\s*([\s\S]*?)\s*```/) ||
        rawText.match(/(\{[\s\S]*\})/);
      if (match) {
        parsedData = JSON.parse(match[1]);
      } else {
        throw new Error('Impossibile effettuare il parsing del JSON da Gemini.');
      }
    }

    if (parsedData.recommendedSkills && Array.isArray(parsedData.recommendedSkills)) {
      for (const rec of parsedData.recommendedSkills) {
        const foundSkill = CLAUDE_SKILLS_DATABASE.find((s) => s.id === rec.skillId);
        if (foundSkill && !rec.activationSnippet) {
          rec.activationSnippet = foundSkill.setupSnippet;
        }
      }
    }

    return res.status(200).json({
      ...parsedData,
      modelUsed: modelName,
      executionMode: mode,
    });
  } catch (error: any) {
    console.error('Errore durante la chiamata Gemini in /api/analyze-project:', error);
    const fallbackResult = analyzeProjectLocally(projectDescription, targetPlatform, stack);
    return res.status(200).json({
      ...fallbackResult,
      notice: `Analisi fallback eseguita con successo: ${error?.message || 'Chiamata AI non riuscita, usato motore locale.'}`,
    });
  }
}
