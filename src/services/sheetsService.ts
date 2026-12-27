import { PlayerProfile, Challenge, Achievement, RARITY_CONFIGS } from '../types/game';
import { getAccessToken } from '../utils/workspaceAuth';

export interface SheetExportResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
  updatedAt: string;
}

/**
 * Creates a brand new Google Spreadsheet with structured tactical telemetry tabs
 */
export async function createTacticalSpreadsheet(
  player: PlayerProfile,
  challenges: Challenge[],
  achievements: Achievement[]
): Promise<SheetExportResult> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Usuário não autenticado no Google Workspace. Faça login primeiro.');
  }

  const title = `GeoHunter - Registro Tático (${player.name}) - ${new Date().toLocaleDateString('pt-BR')}`;

  // 1. Create spreadsheet with 3 sheets
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        { properties: { title: 'Perfil do Agente' } },
        { properties: { title: 'Catálogo de Relíquias' } },
        { properties: { title: 'Desafios e Conquistas' } },
      ],
    }),
  });

  if (!createRes.ok) {
    const err = await createRes.json().catch(() => ({}));
    throw new Error(err.error?.message || 'Falha ao criar planilha no Google Sheets.');
  }

  const createData = await createRes.json();
  const spreadsheetId = createData.spreadsheetId;
  const spreadsheetUrl = createData.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  // 2. Populate values
  await populateSheetData(spreadsheetId, token, player, challenges, achievements);

  return {
    spreadsheetId,
    spreadsheetUrl,
    updatedAt: new Date().toLocaleTimeString('pt-BR'),
  };
}

/**
 * Updates an existing Google Spreadsheet with fresh field telemetry
 */
export async function updateTacticalSpreadsheet(
  spreadsheetId: string,
  player: PlayerProfile,
  challenges: Challenge[],
  achievements: Achievement[]
): Promise<SheetExportResult> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Usuário não autenticado no Google Workspace.');
  }

  const cleanId = encodeURIComponent(spreadsheetId.trim());
  await populateSheetData(cleanId, token, player, challenges, achievements);

  return {
    spreadsheetId: cleanId,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${cleanId}/edit`,
    updatedAt: new Date().toLocaleTimeString('pt-BR'),
  };
}

/**
 * Populates data rows in Google Sheets via batchUpdate
 */
async function populateSheetData(
  spreadsheetId: string,
  token: string,
  player: PlayerProfile,
  challenges: Challenge[],
  achievements: Achievement[]
) {
  const rarityCfg = RARITY_CONFIGS[player.rarityTier];
  const nowStr = new Date().toLocaleString('pt-BR');

  // Sheet 1: Perfil do Agente
  const profileRows = [
    ['MÉTRICAS TÁTICAS GEOHUNTER', 'VALOR ATUAL', 'OBSERVAÇÃO'],
    ['Codinome do Agente', player.name, 'Identificador Operativo'],
    ['Patente / Rarity Tier', rarityCfg.namePt.toUpperCase(), `Rank: ${player.rarityTier}`],
    ['Nível Atual', player.level.toString(), 'Progressão Contínua'],
    ['XP Atual / Próximo Nível', `${player.currentXp} / ${player.nextLevelXp} XP`, `${Math.round((player.currentXp / player.nextLevelXp) * 100)}%`],
    ['Distância Total Explorada', `${Math.round(player.totalMetersExplored)} metros`, 'Exploração Real/Virtual'],
    ['Duelos PvP Vencidos', player.duelsWon.toString(), 'Confrontos Territoriais'],
    ['Relíquias no Inventário', player.inventory.length.toString(), 'Artefatos Decifrados'],
    ['Modo de Coordenadas', player.isRealGps ? 'GPS Geográfico Real' : 'Simulação Urbana', 'Precisão Satelital'],
    ['Última Coordenada Registrada', `${player.currentCoords.lat.toFixed(6)}, ${player.currentCoords.lng.toFixed(6)}`, 'Latitude, Longitude'],
    ['Última Sincronização Tática', nowStr, 'Google Sheets Auto-Sync'],
  ];

  // Sheet 2: Catálogo de Relíquias
  const inventoryRows = [
    ['ID', 'NOME DA RELÍQUIA', 'RARIDADE', 'COORDENADAS GPS', 'TIPO VISUAL', 'ENIGMA TÁTICO', 'DESCRIÇÃO'],
    ...player.inventory.map((item, idx) => [
      `REL-${idx + 1}`,
      item.name,
      RARITY_CONFIGS[item.rarity].namePt,
      `${item.geoCoords.lat.toFixed(6)}, ${item.geoCoords.lng.toFixed(6)}`,
      item.modelType.toUpperCase(),
      item.puzzleType,
      item.description,
    ]),
  ];

  if (player.inventory.length === 0) {
    inventoryRows.push(['N/A', 'Nenhuma relíquia coletada ainda', '-', '-', '-', '-', 'Explore os setores no radar para decifrar anomalias.']);
  }

  // Sheet 3: Desafios e Conquistas
  const missionRows = [
    ['TIPO', 'TÍTULO DA MISSÃO', 'CATEGORIA', 'PROGRESSO', 'STATUS', 'RECOMPENSA XP'],
    ...challenges.map((c) => [
      'Desafio de Setor',
      c.title,
      c.category,
      `${c.progress}/${c.maxProgress}`,
      c.isCompleted ? 'CONCLUÍDO' : 'EM ANDAMENTO',
      `+${c.xpReward} XP`,
    ]),
    ...achievements.map((a) => [
      'Conquista Geográfica',
      a.title,
      a.category,
      a.unlocked ? 'DESBLOQUEADO' : 'BLOQUEADO',
      a.unlocked ? (a.unlockedAt || 'CONCLUÍDO') : 'PENDENTE',
      a.description,
    ]),
  ];

  const updateBody = {
    valueInputOption: 'USER_ENTERED',
    data: [
      {
        range: "'Perfil do Agente'!A1:C" + profileRows.length,
        values: profileRows,
      },
      {
        range: "'Catálogo de Relíquias'!A1:G" + inventoryRows.length,
        values: inventoryRows,
      },
      {
        range: "'Desafios e Conquistas'!A1:F" + missionRows.length,
        values: missionRows,
      },
    ],
  };

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(updateBody),
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || 'Falha ao atualizar células da planilha.');
  }
}
