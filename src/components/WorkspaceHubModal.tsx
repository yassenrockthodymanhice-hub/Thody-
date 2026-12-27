import React, { useState, useEffect } from 'react';
import { PlayerProfile, Challenge, Achievement } from '../types/game';
import {
  initAuth,
  googleSignIn,
  logout,
  getAccessToken,
} from '../utils/workspaceAuth';
import {
  createTacticalSpreadsheet,
  updateTacticalSpreadsheet,
  SheetExportResult,
} from '../services/sheetsService';
import {
  createTacticalMissionForm,
  fetchFormResponses,
  listUserGoogleForms,
  FormCreationResult,
  FormResponseEntry,
  DriveFormFile,
} from '../services/formsService';
import { sound } from '../utils/audio';
import { User } from 'firebase/auth';
import {
  X,
  FileSpreadsheet,
  FileText,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  UploadCloud,
  LogOut,
  Send,
  Database,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';

interface WorkspaceHubModalProps {
  player: PlayerProfile;
  challenges: Challenge[];
  achievements: Achievement[];
  onAwardIntelXp?: (xp: number) => void;
  onClose: () => void;
}

export const WorkspaceHubModal: React.FC<WorkspaceHubModalProps> = ({
  player,
  challenges,
  achievements,
  onAwardIntelXp,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'sheets' | 'forms'>('sheets');

  // Auth State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [hasToken, setHasToken] = useState<boolean>(false);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Sheets State
  const [lastSheet, setLastSheet] = useState<SheetExportResult | null>(null);
  const [customSheetId, setCustomSheetId] = useState<string>('');
  const [isSheetProcessing, setIsSheetProcessing] = useState<boolean>(false);

  // Forms State
  const [lastForm, setLastForm] = useState<FormCreationResult | null>(null);
  const [isFormProcessing, setIsFormProcessing] = useState<boolean>(false);
  const [formResponses, setFormResponses] = useState<FormResponseEntry[]>([]);
  const [isFetchingResponses, setIsFetchingResponses] = useState<boolean>(false);
  const [recentDriveForms, setRecentDriveForms] = useState<DriveFormFile[]>([]);
  const [selectedFormId, setSelectedFormId] = useState<string>('');

  // Confirmation Modal State
  const [pendingAction, setPendingAction] = useState<{
    type: 'create_sheet' | 'update_sheet' | 'create_form';
    title: string;
    description: string;
    execute: () => Promise<void>;
  } | null>(null);

  // Status message
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Initialize auth listener on mount
  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setCurrentUser(user);
        setHasToken(!!token);
        setIsAuthLoading(false);
      },
      () => {
        setCurrentUser(null);
        setHasToken(false);
        setIsAuthLoading(false);
      }
    );

    // Initial token check
    getAccessToken().then((t) => {
      setHasToken(!!t);
      setIsAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // When authenticated, load recent forms if forms tab is active
  useEffect(() => {
    if (hasToken && activeTab === 'forms') {
      listUserGoogleForms().then((forms) => setRecentDriveForms(forms));
    }
  }, [hasToken, activeTab]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setFeedback(null);
    try {
      const res = await googleSignIn();
      if (res) {
        setCurrentUser(res.user);
        setHasToken(true);
        sound.playCollectSuccess();
        setFeedback({
          type: 'success',
          text: `Conectado com sucesso como ${res.user.email || 'Operativo Google'}!`,
        });
      }
    } catch (err: any) {
      sound.playHitImpact();
      setFeedback({
        type: 'error',
        text: err.message || 'Falha ao autenticar com a conta Google.',
      });
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setCurrentUser(null);
    setHasToken(false);
    sound.playClick();
    setFeedback({
      type: 'success',
      text: 'Desconectado do Google Workspace.',
    });
  };

  // Trigger Sheet Creation with Confirmation
  const promptCreateSheet = () => {
    setPendingAction({
      type: 'create_sheet',
      title: 'Criar Nova Planilha no Google Sheets?',
      description: `Esta ação criará uma planilha intitulada "GeoHunter - Registro Tático (${player.name})" na sua conta Google Drive com 3 abas estruturadas (Perfil do Agente, Catálogo de ${player.inventory.length} Relíquias e Desafios de Exploração).`,
      execute: async () => {
        setIsSheetProcessing(true);
        setFeedback(null);
        try {
          const res = await createTacticalSpreadsheet(player, challenges, achievements);
          setLastSheet(res);
          setCustomSheetId(res.spreadsheetId);
          sound.playLevelUp();
          setFeedback({
            type: 'success',
            text: 'Planilha tática criada e sincronizada com sucesso!',
          });
        } catch (err: any) {
          sound.playHitImpact();
          setFeedback({
            type: 'error',
            text: err.message || 'Erro ao criar planilha no Google Sheets.',
          });
        } finally {
          setIsSheetProcessing(false);
        }
      },
    });
  };

  // Trigger Sheet Update with Confirmation
  const promptUpdateSheet = () => {
    const idToUpdate = customSheetId.trim() || lastSheet?.spreadsheetId;
    if (!idToUpdate) {
      setFeedback({
        type: 'error',
        text: 'Insira o ID da planilha para atualizar.',
      });
      return;
    }

    setPendingAction({
      type: 'update_sheet',
      title: 'Sobrescrever Dados na Planilha Existente?',
      description: `Esta ação atualizará as abas da planilha ID "${idToUpdate}" com as métricas mais recentes do GeoHunter: nível ${player.level}, ${Math.round(player.totalMetersExplored)}m percorridos e inventário atual.`,
      execute: async () => {
        setIsSheetProcessing(true);
        setFeedback(null);
        try {
          const res = await updateTacticalSpreadsheet(idToUpdate, player, challenges, achievements);
          setLastSheet(res);
          sound.playCollectSuccess();
          setFeedback({
            type: 'success',
            text: 'Planilha atualizada com telemetria recente!',
          });
        } catch (err: any) {
          sound.playHitImpact();
          setFeedback({
            type: 'error',
            text: err.message || 'Erro ao atualizar dados na planilha.',
          });
        } finally {
          setIsSheetProcessing(false);
        }
      },
    });
  };

  // Trigger Form Creation with Confirmation
  const promptCreateForm = () => {
    setPendingAction({
      type: 'create_form',
      title: 'Gerar Novo Formulário no Google Forms?',
      description: `Esta ação criará um questionário de missão de campo no seu Google Forms contendo 5 campos de inteligência tática: Codinome, Coordenadas GPS, Raridade de Relíquias Encontradas, Encontros com Rivais e Relatório de Terreno.`,
      execute: async () => {
        setIsFormProcessing(true);
        setFeedback(null);
        try {
          const res = await createTacticalMissionForm(player);
          setLastForm(res);
          setSelectedFormId(res.formId);
          sound.playLevelUp();
          setFeedback({
            type: 'success',
            text: 'Formulário de missão gerado com sucesso no Google Forms!',
          });
          // Refresh drive list
          listUserGoogleForms().then((f) => setRecentDriveForms(f));
        } catch (err: any) {
          sound.playHitImpact();
          setFeedback({
            type: 'error',
            text: err.message || 'Erro ao criar formulário no Google Forms.',
          });
        } finally {
          setIsFormProcessing(false);
        }
      },
    });
  };

  // Fetch responses for selected form
  const handleCheckFormResponses = async () => {
    const id = selectedFormId.trim() || lastForm?.formId;
    if (!id) {
      setFeedback({
        type: 'error',
        text: 'Selecione ou insira o ID de um formulário para ler respostas.',
      });
      return;
    }

    setIsFetchingResponses(true);
    setFeedback(null);
    try {
      const responses = await fetchFormResponses(id);
      setFormResponses(responses);
      sound.playSonarPing();

      if (responses.length > 0) {
        const xpEarned = responses.length * 150;
        if (onAwardIntelXp) {
          onAwardIntelXp(xpEarned);
        }
        setFeedback({
          type: 'success',
          text: `${responses.length} resposta(s) de campo carregadas! +${xpEarned} XP Tático concedido.`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: 'Nenhuma resposta submetida ainda para este formulário.',
        });
      }
    } catch (err: any) {
      sound.playHitImpact();
      setFeedback({
        type: 'error',
        text: err.message || 'Erro ao buscar respostas do formulário.',
      });
    } finally {
      setIsFetchingResponses(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-100">
                  Central Google Workspace
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  SHEETS & FORMS
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Sincronização de relatórios geográficos e questionários de campo
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Offline Notice Banner */}
        {!isOnline && (
          <div className="px-4 py-2.5 text-xs font-mono flex items-center gap-2 bg-amber-950/60 border-b border-amber-800/80 text-amber-200">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
            <span>
              Sem ligação à Internet. A sincronização com Google Sheets/Forms requer rede, mas toda a exploração local e o teu progresso guardado continuam ativos offline.
            </span>
          </div>
        )}

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`px-4 py-2.5 text-xs font-mono flex items-center justify-between border-b ${
              feedback.type === 'success'
                ? 'bg-emerald-950/60 border-emerald-800 text-emerald-200'
                : 'bg-rose-950/60 border-rose-800 text-rose-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              onClick={() => setFeedback(null)}
              className="hover:underline text-[11px] opacity-80"
            >
              Fechar
            </button>
          </div>
        )}

        {/* Account Status / Sign In Bar */}
        <div className="px-4 sm:px-6 py-3 bg-slate-950/80 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          {hasToken && currentUser ? (
            <div className="flex items-center gap-3">
              {currentUser.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt={currentUser.displayName || 'Avatar'}
                  className="w-8 h-8 rounded-full border border-emerald-400/50"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-emerald-600/30 text-emerald-300 flex items-center justify-center font-bold text-xs">
                  {currentUser.email?.charAt(0).toUpperCase() || 'G'}
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-200">
                    {currentUser.displayName || 'Operativo Conectado'}
                  </span>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                </div>
                <span className="text-[11px] font-mono text-slate-400 block truncate max-w-xs">
                  {currentUser.email}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-amber-300 font-mono">
              <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
              <span>Conexão necessária com permissão para acessar Google Sheets & Forms.</span>
            </div>
          )}

          <div>
            {hasToken ? (
              <button
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Desconectar</span>
              </button>
            ) : (
              /* Official Google Sign-In Button as required by workspace-integration skill */
              <button
                onClick={handleSignIn}
                disabled={isSigningIn || isAuthLoading || !isOnline}
                className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-medium text-xs shadow-md transition-all active:scale-95 disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 48 48">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                <span>{isSigningIn ? 'Conectando...' : 'Sign in with Google'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 bg-slate-950/40 px-4 sm:px-6">
          <button
            onClick={() => {
              setActiveTab('sheets');
              sound.playClick();
            }}
            className={`py-3 px-4 font-mono text-xs font-bold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'sheets'
                ? 'border-emerald-400 text-emerald-400 bg-emerald-500/10'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span>Google Sheets (Planilha Tática)</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('forms');
              sound.playClick();
            }}
            className={`py-3 px-4 font-mono text-xs font-bold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'forms'
                ? 'border-purple-400 text-purple-400 bg-purple-500/10'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="w-4 h-4 text-purple-400" />
            <span>Google Forms (Missões de Campo)</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* TAB 1: GOOGLE SHEETS */}
          {activeTab === 'sheets' && (
            <div className="space-y-5">
              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4">
                <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2 mb-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                  <span>Sincronização de Dados com Google Sheets</span>
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Exporte seu progresso de exploração, catálogo de relíquias coletadas e histórico de
                  duelos territoriais diretamente para uma planilha no Google Sheets. Você pode criar
                  um novo documento ou atualizar um existente.
                </p>

                {/* Live Data Summary Pills */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4 text-xs font-mono">
                  <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] text-slate-500 block">OPERATIVO</span>
                    <span className="font-bold text-slate-200">{player.name}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] text-slate-500 block">NÍVEL / RANK</span>
                    <span className="font-bold text-emerald-400">
                      Nív {player.level} ({player.rarityTier})
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] text-slate-500 block">RELÍQUIAS</span>
                    <span className="font-bold text-cyan-400">{player.inventory.length} itens</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] text-slate-500 block">EXPLORAÇÃO</span>
                    <span className="font-bold text-amber-400">
                      {Math.round(player.totalMetersExplored)}m
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  onClick={promptCreateSheet}
                  disabled={!hasToken || isSheetProcessing || !isOnline}
                  className="p-4 rounded-2xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 font-mono text-xs font-bold flex flex-col items-start gap-1 transition-all active:scale-[0.99] disabled:opacity-40 disabled:pointer-events-none text-left"
                >
                  <div className="flex items-center gap-2">
                    <UploadCloud className="w-4 h-4 text-emerald-400" />
                    <span>Criar Nova Planilha no Google Sheets</span>
                  </div>
                  <span className="text-[11px] font-normal text-slate-400">
                    Gera planilha estruturada com abas de perfil, inventário e missões.
                  </span>
                </button>

                <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 flex flex-col justify-between gap-2">
                  <div>
                    <label className="text-xs font-mono font-bold text-slate-300 block mb-1">
                      Atualizar Planilha Existente
                    </label>
                    <input
                      type="text"
                      placeholder="Cole o ID da planilha (ex: 1BxiMVs0X...)"
                      value={customSheetId}
                      onChange={(e) => setCustomSheetId(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 placeholder-slate-500 font-mono focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                  <button
                    onClick={promptUpdateSheet}
                    disabled={!hasToken || isSheetProcessing || !customSheetId.trim() || !isOnline}
                    className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-mono text-xs font-bold transition-colors disabled:opacity-40"
                  >
                    {isSheetProcessing ? 'Atualizando...' : 'Atualizar Dados da Planilha'}
                  </button>
                </div>
              </div>

              {/* Active / Last Sheet Card */}
              {lastSheet && (
                <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                        SINCRONIZADO
                      </span>
                      <span className="text-xs text-slate-400 font-mono">
                        Última sincronização: {lastSheet.updatedAt}
                      </span>
                    </div>
                    <span className="text-xs font-mono text-slate-300 block mt-1 truncate max-w-md">
                      ID: {lastSheet.spreadsheetId}
                    </span>
                  </div>

                  <a
                    href={lastSheet.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs font-bold transition-colors shadow-lg shadow-emerald-900/40 self-start sm:self-center"
                  >
                    <span>Abrir no Google Sheets</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: GOOGLE FORMS */}
          {activeTab === 'forms' && (
            <div className="space-y-5">
              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4">
                <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2 mb-2">
                  <FileText className="w-4 h-4 text-purple-400" />
                  <span>Google Forms para Missões & Reconhecimento de Campo</span>
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Crie questionários de inteligência geográfica para seus companheiros de esquadrão
                  submeterem relatórios táticos de campo (coordenadas GPS, anomalias encontradas,
                  nível de ameaça de rivais). Cada resposta consultada rende XP de inteligência para
                  o seu operador!
                </p>

                {/* Form Generator Button */}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    onClick={promptCreateForm}
                    disabled={!hasToken || isFormProcessing || !isOnline}
                    className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-mono text-xs font-bold flex items-center gap-2 shadow-lg shadow-purple-900/40 transition-colors disabled:opacity-40"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{isFormProcessing ? 'Gerando Formulário...' : 'Gerar Formulário de Missão'}</span>
                  </button>

                  <span className="text-xs text-slate-400 font-mono">
                    Gera formulário pronto com 5 perguntas táticas.
                  </span>
                </div>
              </div>

              {/* Created Form Card */}
              {lastForm && (
                <div className="p-4 rounded-2xl bg-purple-950/40 border border-purple-800/60 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40">
                        FORMULÁRIO CRIADO
                      </span>
                      <h4 className="text-sm font-bold text-slate-100 mt-1">{lastForm.title}</h4>
                    </div>

                    <div className="flex items-center gap-2">
                      <a
                        href={lastForm.responderUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-mono text-xs font-bold transition-colors"
                      >
                        <span>Responder Formulário</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <a
                        href={lastForm.editUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono text-xs transition-colors"
                      >
                        <span>Editar</span>
                      </a>
                    </div>
                  </div>
                </div>
              )}

              {/* Form Responses Reader */}
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-mono font-bold text-slate-200">
                      Coletar Respostas de Campo (Intel Feed)
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Consulte envios de outros agentes de campo e ganhe XP de reconhecimento tático.
                    </p>
                  </div>

                  <button
                    onClick={handleCheckFormResponses}
                    disabled={!hasToken || isFetchingResponses || !isOnline}
                    className="px-3.5 py-1.5 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/40 border border-cyan-500/50 text-cyan-300 font-mono text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-40 self-start sm:self-center"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isFetchingResponses ? 'animate-spin' : ''}`} />
                    <span>{isFetchingResponses ? 'Consultando...' : 'Consultar Respostas'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="ID do Formulário Google (ex: 1FAIpQLSc...)"
                    value={selectedFormId}
                    onChange={(e) => setSelectedFormId(e.target.value)}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 placeholder-slate-500 font-mono focus:outline-none focus:border-purple-400"
                  />
                </div>

                {/* Recent Drive Forms Selector */}
                {recentDriveForms.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block">
                      Formulários Recentes no Google Drive:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {recentDriveForms.map((df) => (
                        <button
                          key={df.id}
                          onClick={() => {
                            setSelectedFormId(df.id);
                            sound.playClick();
                          }}
                          className={`px-2.5 py-1 rounded text-xs font-mono truncate max-w-xs transition-colors border ${
                            selectedFormId === df.id
                              ? 'bg-purple-600/30 border-purple-400 text-purple-200'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {df.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Responses List */}
                {formResponses.length > 0 && (
                  <div className="space-y-2 mt-3 pt-3 border-t border-slate-800">
                    <span className="text-xs font-mono font-bold text-slate-300 block">
                      Relatórios de Campo Recebidos ({formResponses.length}):
                    </span>
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {formResponses.map((resp, i) => (
                        <div
                          key={resp.responseId}
                          className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-xs font-mono space-y-1"
                        >
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className="font-bold text-cyan-400">RELATÓRIO #{i + 1}</span>
                            <span>{new Date(resp.submittedTime).toLocaleString('pt-BR')}</span>
                          </div>
                          {Object.entries(resp.answers).map(([key, val]) => (
                            <div key={key} className="text-slate-300">
                              <span className="text-slate-500 font-normal">» </span>
                              <span className="text-slate-200">{val}</span>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between text-xs text-slate-500 font-mono">
          <span>Integração Segura Google OAuth 2.0 (Client-Side)</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
          >
            Fechar Central
          </button>
        </div>
      </div>

      {/* Mandatory User Confirmation Dialog for Destructive / Mutating Actions */}
      {pendingAction && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-amber-400">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
                <HelpCircle className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100">{pendingAction.title}</h3>
                <span className="text-[10px] font-mono text-amber-400 uppercase">
                  Confirmação Explícita de Operação
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/80 p-3 rounded-xl border border-slate-800">
              {pendingAction.description}
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  sound.playClick();
                  setPendingAction(null);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono text-xs transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={async () => {
                  const act = pendingAction;
                  setPendingAction(null);
                  await act.execute();
                }}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs font-bold shadow-md transition-colors"
              >
                Confirmar e Executar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
