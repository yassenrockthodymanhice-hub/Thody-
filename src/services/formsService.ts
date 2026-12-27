import { getAccessToken } from '../utils/workspaceAuth';
import { PlayerProfile } from '../types/game';

export interface FormCreationResult {
  formId: string;
  responderUri: string;
  editUri: string;
  title: string;
  createdAt: string;
}

export interface FormResponseEntry {
  responseId: string;
  submittedTime: string;
  answers: Record<string, string>;
}

export interface DriveFormFile {
  id: string;
  name: string;
  webViewLink?: string;
  createdTime?: string;
}

/**
 * Creates a tactical Google Form for Field Mission Intel & Scout Reporting
 */
export async function createTacticalMissionForm(
  player: PlayerProfile
): Promise<FormCreationResult> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Usuário não autenticado no Google Workspace. Faça login primeiro.');
  }

  const formTitle = `GeoHunter - Relatório de Missão de Campo [${player.name}]`;

  // 1. Create Base Form
  const createRes = await fetch('https://forms.googleapis.com/v1/forms', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      info: {
        title: formTitle,
        documentTitle: `GeoHunter - Missão de Campo (${player.name})`,
      },
    }),
  });

  if (!createRes.ok) {
    const err = await createRes.json().catch(() => ({}));
    throw new Error(err.error?.message || 'Falha ao criar formulário no Google Forms.');
  }

  const newForm = await createRes.json();
  const formId = newForm.formId;
  const responderUri =
    newForm.responderUri || `https://docs.google.com/forms/d/${formId}/viewform`;
  const editUri = `https://docs.google.com/forms/d/${formId}/edit`;

  // 2. Populate Questions via batchUpdate
  const batchRequests = [
    {
      createItem: {
        item: {
          title: 'Codinome do Agente Caçador',
          description: 'Identificador único do operador em campo.',
          questionItem: {
            question: {
              required: true,
              textQuestion: { paragraph: false },
            },
          },
        },
        location: { index: 0 },
      },
    },
    {
      createItem: {
        item: {
          title: 'Coordenadas GPS ou Setor Geográfico',
          description: 'Localização atual da exploração (Latitude, Longitude ou Ponto de Referência).',
          questionItem: {
            question: {
              required: true,
              textQuestion: { paragraph: false },
            },
          },
        },
        location: { index: 1 },
      },
    },
    {
      createItem: {
        item: {
          title: 'Tipo de Anomalia ou Relíquia Descoberta',
          description: 'Classificação de raridade do sinal detectado no sonar.',
          questionItem: {
            question: {
              required: true,
              choiceQuestion: {
                type: 'RADIO',
                options: [
                  { value: 'Relíquia Comum (Sinal Eletromagnético Estável)' },
                  { value: 'Artefato Raro (Frequência Quântica Variável)' },
                  { value: 'Núcleo Épico (Anomalia de Alta Ressonância)' },
                  { value: 'Cápsula Lendária (Tecnologia Extraterrestre / Antiga)' },
                  { value: 'Anomalia Mítica (Distorção Espaço-Temporal Singular)' },
                  { value: 'Apenas Reconhecimento de Terreno (Nenhuma relíquia coletada)' },
                ],
              },
            },
          },
        },
        location: { index: 2 },
      },
    },
    {
      createItem: {
        item: {
          title: 'Atividade de Operativos Rivais no Setor',
          description: 'Registro de encontros hostis e duelos de arena.',
          questionItem: {
            question: {
              required: true,
              choiceQuestion: {
                type: 'RADIO',
                options: [
                  { value: 'Setor Pacífico - Nenhum rival detectado' },
                  { value: 'Drone Rival Avistado em Patrulha (Sem confronto)' },
                  { value: 'Confronto Iniciado e Vitória Conquistada (+XP)' },
                  { value: 'Duelo Difícil - Retirada Tática Executada' },
                ],
              },
            },
          },
        },
        location: { index: 3 },
      },
    },
    {
      createItem: {
        item: {
          title: 'Relatório Tático de Situação de Campo',
          description: 'Descreva observações táticas, pistas do enigma de decifração ou detalhes do terreno.',
          questionItem: {
            question: {
              required: false,
              textQuestion: { paragraph: true },
            },
          },
        },
        location: { index: 4 },
      },
    },
  ];

  const updateRes = await fetch(
    `https://forms.googleapis.com/v1/forms/${encodeURIComponent(formId)}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests: batchRequests }),
    }
  );

  if (!updateRes.ok) {
    console.warn('Alerta ao configurar perguntas no Google Forms:', await updateRes.text());
  }

  return {
    formId,
    responderUri,
    editUri,
    title: formTitle,
    createdAt: new Date().toLocaleTimeString('pt-BR'),
  };
}

/**
 * Fetches responses for a given Form ID
 */
export async function fetchFormResponses(formId: string): Promise<FormResponseEntry[]> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Usuário não autenticado no Google Workspace.');
  }

  const safeFormId = encodeURIComponent(formId.trim());
  const res = await fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}/responses`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || 'Falha ao buscar respostas do formulário.');
  }

  const data = await res.json();
  const responses = data.responses || [];

  return responses.map((r: any) => {
    const answersMap: Record<string, string> = {};
    if (r.answers) {
      Object.keys(r.answers).forEach((qId) => {
        const textAnswers = r.answers[qId]?.textAnswers?.answers || [];
        answersMap[qId] = textAnswers.map((a: any) => a.value).join(', ');
      });
    }

    return {
      responseId: r.responseId,
      submittedTime: r.createTime || r.lastSubmittedTime || new Date().toISOString(),
      answers: answersMap,
    };
  });
}

/**
 * Lists user's recent Google Forms from Google Drive
 */
export async function listUserGoogleForms(): Promise<DriveFormFile[]> {
  const token = await getAccessToken();
  if (!token) {
    return [];
  }

  const query = encodeURIComponent("mimeType='application/vnd.google-apps.form' and trashed=false");
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,webViewLink,createdTime)&orderBy=modifiedTime desc&pageSize=10`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (!res.ok) {
    return [];
  }

  const data = await res.json();
  return data.files || [];
}
