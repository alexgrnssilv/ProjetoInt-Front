import React, { useState, useEffect, useCallback } from 'react';
import api from '../api/api';
import {
    FileText,
    Download,
    MessageSquare,
    UserCircle,
    Award,
    LogOut,
    Bell,
    X,
    Sparkles,
    RefreshCw,
    TrendingUp
} from 'lucide-react';
import RadarPerformance from '../components/RadarPerformance';
import { useAuth } from '../context/AuthContext';
import { generatePDF } from '../utils/pdfGenerator';
import { useNavigate } from 'react-router-dom';

const FRASES_MOTIVACIONAIS = [
    { texto: 'O sucesso é a soma de pequenos esforços repetidos dia após dia.', autor: 'Robert Collier' },
    { texto: 'A excelência não é um ato, mas um hábito construído com consistência.', autor: 'Aristóteles' },
    { texto: 'Feedback contínuo é a ponte entre quem você é hoje e o profissional que deseja ser.', autor: 'SkillTrack 360' },
    { texto: 'Talento vence jogos, mas trabalho em equipe e inteligência vencem campeonatos.', autor: 'Michael Jordan' },
    { texto: 'Grandes resultados nascem quando a disciplina encontra o propósito.', autor: 'SkillTrack 360' },
    { texto: 'Aprender algo novo todos os dias é o caminho mais seguro para evoluir na carreira.', autor: 'SkillTrack 360' }
];

const UserFeedback = () => {
    const { usuario } = useAuth();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [erro, setErro] = useState(null);
    const [pendentes, setPendentes] = useState([]);
    const [autoPendente, setAutoPendente] = useState(false);
    const [notificacoesAbertas, setNotificacoesAbertas] = useState(false);
    const [fraseAtual, setFraseAtual] = useState(() => FRASES_MOTIVACIONAIS[0]);
    const [carregandoFrase, setCarregandoFrase] = useState(false);
    const navigate = useNavigate();

    const buscarFraseMotivacional = useCallback(async () => {
        setCarregandoFrase(true);
        try {
            const resp = await fetch('https://dummyjson.com/quotes/random');
            if (resp.ok) {
                const json = await resp.json();
                if (json?.quote) {
                    setFraseAtual({ texto: json.quote, autor: json.author || 'Inspiração' });
                    return;
                }
            }
            throw new Error('Fallback local');
        } catch {
            setFraseAtual((prev) => {
                const proximas = FRASES_MOTIVACIONAIS.filter((f) => f.texto !== prev.texto);
                return proximas[Math.floor(Math.random() * proximas.length)] || FRASES_MOTIVACIONAIS[0];
            });
        } finally {
            setCarregandoFrase(false);
        }
    }, []);

    useEffect(() => {
        const intervalo = setInterval(() => {
            setFraseAtual((prev) => {
                const idx = FRASES_MOTIVACIONAIS.findIndex((f) => f.texto === prev.texto);
                if (idx >= 0) {
                    return FRASES_MOTIVACIONAIS[(idx + 1) % FRASES_MOTIVACIONAIS.length];
                }
                return FRASES_MOTIVACIONAIS[0];
            });
        }, 12000);
        return () => clearInterval(intervalo);
    }, []);

    useEffect(() => {
        const fetchFeedback = async () => {
            try {
                const [res, resPendentes] = await Promise.all([
                    api.get(`/dashboard/colaborador/${usuario.id}`),
                    api.get('/avaliacoes/pendentes')
                ]);

                setData(res.data);
                setPendentes(resPendentes.data.colegasPendentes || []);
                setAutoPendente(resPendentes.data.autoAvaliacaoPendente || false);
            } catch (e) {
                console.error(e);
                setErro('Não foi possível carregar seu perfil. Verifique sua conexão.');
            } finally {
                setLoading(false);
            }
        };
        if (usuario) fetchFeedback();
    }, [usuario]);

    if (loading) return (
        <div className="min-h-screen pt-20 flex flex-col items-center justify-center gap-4">
            <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-slate-500 font-bold animate-pulse">Carregando Perfil de Performance...</p>
        </div>
    );

    if (erro) return (
        <div className="min-h-screen pt-20 flex flex-col items-center justify-center gap-6 p-10 text-center">
            <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center text-red-500">
                <FileText size={40} />
            </div>
            <h2 className="text-2xl font-black">{erro}</h2>
            <button onClick={() => window.location.reload()} className="px-8 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl font-bold transition-all border border-white/10">
                Tentar Novamente
            </button>
        </div>
    );

    const handleDownload = () => {
        generatePDF('report-content', `performance-${data.colaborador.nome}.pdf`);
    };

    const handleLogout = () => {
        localStorage.removeItem('senai_token');
        localStorage.removeItem('senai_usuario');
        window.location.href = '/login';
    };

    if (!data || !data.colaborador) return (
        <div className="min-h-screen pt-20 flex flex-col items-center justify-center gap-6 p-10 text-center">
            <div className="w-20 h-20 bg-amber-500/10 rounded-full flex items-center justify-center text-amber-500">
                <UserCircle size={40} />
            </div>
            <h2 className="text-2xl font-black">Dados não encontrados</h2>
            <p className="text-slate-500 max-w-md mx-auto">Parece que ainda não há dados de performance registrados para o seu perfil.</p>
            <button onClick={() => navigate('/avaliar')} className="px-8 py-3 bg-blue-500 text-white rounded-xl font-bold transition-all shadow-lg shadow-blue-900/40">
                Começar sua Primeira Avaliação
            </button>
        </div>
    );

    const radarItems = data.radarData || [];
    const notificacoesRecebidas = data.colaborador.notificacoes || [];
    const notificacoesNaoLidas = notificacoesRecebidas.filter(n => !n.lida);
    const reunioesPendentes = notificacoesNaoLidas.filter(notif => notif.reuniaoAgendada).length;
    const totalNotificacoes = notificacoesNaoLidas.length + reunioesPendentes + pendentes.length + (autoPendente ? 1 : 0);

    const marcarNotificacaoComoVista = async (hashOriginal) => {
        try {
            await api.post(`/dashboard/colaborador/${usuario.id}/notificacoes/ler`, { hash: hashOriginal });
            setData(prev => ({
                ...prev,
                colaborador: {
                    ...prev.colaborador,
                    notificacoes: prev.colaborador.notificacoes.map(notif => (
                        notif.hashOriginal === hashOriginal ? { ...notif, lida: true } : notif
                    ))
                }
            }));
        } catch (err) {
            console.error('Erro ao marcar notificação como vista:', err);
        }
    };

    const getBarColor = (nota) => {
        if (nota >= 9) return { bar: 'bg-teal-400', text: 'text-teal-400', label: 'Superou' };
        if (nota >= 7) return { bar: 'bg-emerald-400', text: 'text-emerald-400', label: 'Atingiu' };
        if (nota >= 5) return { bar: 'bg-amber-400', text: 'text-amber-400', label: 'Em Desenv.' };
        return { bar: 'bg-rose-400', text: 'text-rose-400', label: 'Crítico' };
    };

    return (
        <div className="page-shell feedback-page w-full min-h-screen" id="report-content">
            <header className="page-header feedback-header flex flex-col md:flex-row items-center justify-between mb-10 gap-6">
                <div className="flex items-center gap-5">
                    <div className="w-16 h-16 bg-blue-600/20 rounded-2xl flex items-center justify-center text-blue-500 shrink-0">
                        <UserCircle size={40} />
                    </div>
                    <div>
                        <h1 className="text-3xl font-black">{data.colaborador.nome || 'Usuário'}</h1>
                        <p className="text-slate-500 font-bold uppercase text-xs tracking-widest mt-1">{data.colaborador.cargo || 'Colaborador'} • {data.colaborador.equipe?.nome || 'Equipe'}</p>
                    </div>
                </div>
                <div className="flex items-center gap-4">
                    <div className="notification-center">
                        <button
                            type="button"
                            className={`notification-bell ${totalNotificacoes > 0 ? 'has-notifications' : ''}`}
                            onClick={() => setNotificacoesAbertas(!notificacoesAbertas)}
                            aria-expanded={notificacoesAbertas}
                            aria-controls="notification-popover"
                            title="Abrir notificações"
                        >
                            <Bell size={18} />
                            {totalNotificacoes > 0 && <span>{totalNotificacoes > 9 ? '9+' : totalNotificacoes}</span>}
                        </button>

                        {notificacoesAbertas && (
                            <div className="notification-popover" id="notification-popover">
                                <div className="notification-popover-header">
                                    <div>
                                        <span>Central de atividade</span>
                                        <strong>Notificações</strong>
                                    </div>
                                    <button type="button" onClick={() => setNotificacoesAbertas(false)} aria-label="Fechar notificações">
                                        <X size={16} />
                                    </button>
                                </div>

                                <div className="notification-popover-list">
                                    {notificacoesNaoLidas.map((notif, index) => (
                                        <div className="notification-popover-item" key={notif.hashOriginal || index}>
                                            <span className="notification-popover-icon notification-popover-icon-feedback"><MessageSquare size={15} /></span>
                                            <div>
                                                <strong>Novo feedback da liderança</strong>
                                                <p>{notif.planoMelhoria}</p>
                                                <button type="button" className="notification-popover-action" onClick={() => marcarNotificacaoComoVista(notif.hashOriginal)}>
                                                    Marcar como visto
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                    {notificacoesRecebidas.filter(notif => notif.reuniaoAgendada).map((notif, index) => (
                                        <div className={`notification-popover-item is-meeting${notif.lida ? ' is-read' : ''}`} key={`meeting-${notif.hashOriginal || index}`}>
                                            <span className="notification-popover-icon"><Bell size={15} /></span>
                                            <div>
                                                <strong>{notif.lida ? 'Reunião 1:1 registrada' : 'Reunião 1:1 solicitada'}</strong>
                                                <p>{notif.lida ? 'Solicitação já vista. Consulte as informações no feedback recebido.' : 'A liderança sugeriu uma conversa de alinhamento.'}</p>
                                                {!notif.lida && (
                                                    <button type="button" className="notification-popover-action" onClick={() => marcarNotificacaoComoVista(notif.hashOriginal)}>
                                                        Marcar como visto
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                    {autoPendente && (
                                        <div className="notification-popover-item">
                                            <span className="notification-popover-icon notification-popover-icon-blue"><Award size={15} /></span>
                                            <div>
                                                <strong>Autoavaliação pendente</strong>
                                                <p>Sua leitura pessoal ainda aguarda resposta.</p>
                                            </div>
                                        </div>
                                    )}
                                    {pendentes.length > 0 && (
                                        <div className="notification-popover-item">
                                            <span className="notification-popover-icon notification-popover-icon-orange"><Award size={15} /></span>
                                            <div>
                                                <strong>{pendentes.length} avaliação(ões) de pares</strong>
                                                <p>Há colegas aguardando seu feedback.</p>
                                            </div>
                                        </div>
                                    )}
                                    {totalNotificacoes === 0 && (
                                        <div className="notification-popover-empty">
                                            <Bell size={20} />
                                            <span>Tudo em dia por aqui.</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                    <button
                        onClick={handleDownload}
                        className="px-6 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl font-bold transition-all border border-white/10 flex items-center gap-2 text-sm"
                    >
                        <Download size={16} /> PDF
                    </button>
                    <button
                        onClick={handleLogout}
                        className="px-6 py-3 bg-red-500/20 hover:bg-red-500/30 text-red-500 rounded-xl font-bold transition-all border border-red-500/20 flex items-center gap-2 text-sm"
                    >
                        <LogOut size={16} /> Sair
                    </button>
                </div>
            </header>

            <div className="feedback-alerts">
            {autoPendente && (
                <div className="feedback-alert my-5 p-6 bg-blue-500/10 border border-blue-500/20 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 animate-in fade-in slide-in-from-top-4 duration-500">
                    <div className="flex items-center gap-4 text-center sm:text-left">
                        <span className="text-4xl">⭐</span>
                        <div>
                            <h3 className="text-blue-400 font-bold text-lg">Sua autoavaliação está pendente!</h3>
                            <p className="text-blue-400/80 text-sm font-medium">Sua percepção sobre si mesmo é fundamental no processo 360°.</p>
                        </div>
                    </div>
                    <button
                        onClick={() => navigate('/avaliar?tipo=auto')}
                        className="w-full sm:w-auto px-8 py-3 bg-blue-500 text-white font-bold rounded-xl hover:bg-blue-600 transition-colors shadow-lg shadow-blue-900/40"
                    >
                        Iniciar Autoavaliação
                    </button>
                </div>
            )}

            {pendentes.length > 0 && (
                <div className="feedback-alert my-5 p-6 bg-orange-500/10 border border-orange-500/20 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 animate-in fade-in slide-in-from-top-4 duration-500">
                    <div className="flex items-center gap-4 text-center sm:text-left">
                        <span className="text-4xl">🎯</span>
                        <div>
                            <h3 className="text-orange-400 font-bold text-lg">Você tem {pendentes.length} avaliações pendentes!</h3>
                            <p className="text-orange-400/80 text-sm font-medium">Avalie seus colegas para liberar análises completas da equipe.</p>
                        </div>
                    </div>
                    <button onClick={() => navigate('/avaliar')} className="w-full sm:w-auto px-8 py-3 bg-orange-500 text-white font-bold rounded-xl hover:bg-orange-600 transition-colors shadow-lg shadow-orange-900/40">
                        Avaliar Pares
                    </button>
                </div>
            )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* ===== COLUNA ESQUERDA: RADAR + DETALHAMENTO ===== */}
                <div className="lg:col-span-7 space-y-6">
                    <div className="content-panel feedback-panel feedback-performance-panel glass-card p-6 sm:p-8">
                        <div className="flex items-center justify-between gap-3 mb-6">
                            <div className="flex items-center gap-3">
                                <Award className="text-blue-500" />
                                <h2 className="font-bold uppercase tracking-widest text-sm text-slate-300">Radar de Competências</h2>
                            </div>
                            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-teal-500/10 text-teal-400 border border-teal-500/20">
                                Visão 360°
                            </span>
                        </div>
                        <RadarPerformance
                            nomeColaborador="Seu Perfil"
                            dados={radarItems.map(r => ({ competencia: r.competencia, nota: r.nota }))}
                        />
                        <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-4 pt-5 border-t border-slate-800">
                            <div className="feedback-metric">
                                <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">Média Geral (360°)</p>
                                <p className="text-2xl font-black">
                                    {radarItems.length > 0
                                        ? (radarItems.reduce((acc, curr) => acc + (curr.nota || 0), 0) / radarItems.length).toFixed(1)
                                        : '0.0'}
                                </p>
                            </div>
                            <div className="feedback-metric">
                                <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">Autoavaliação</p>
                                <p className="text-2xl font-black text-blue-500">
                                    {radarItems.filter(r => r.auto !== null).length > 0
                                        ? (radarItems.reduce((acc, curr) => acc + (curr.auto || 0), 0) / radarItems.filter(r => r.auto !== null).length).toFixed(1)
                                        : '0.0'}
                                </p>
                            </div>
                            <div className="feedback-metric col-span-2 sm:col-span-1">
                                <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">Competências</p>
                                <p className="text-2xl font-black text-slate-200">{radarItems.length}</p>
                            </div>
                        </div>
                    </div>

                    {/* Detalhamento por Competência */}
                    {radarItems.length > 0 && (
                        <div className="content-panel feedback-panel glass-card p-6 sm:p-8">
                            <div className="flex items-center gap-3 mb-5 pb-4 border-b border-slate-800">
                                <TrendingUp className="text-teal-400" size={20} />
                                <h2 className="font-bold uppercase tracking-widest text-sm text-slate-300">Detalhamento por Competência</h2>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {radarItems.map((item, idx) => {
                                    const nota = Number(item.nota || 0);
                                    const estilo = getBarColor(nota);
                                    return (
                                        <div key={idx} className="bg-slate-900/70 border border-slate-800 rounded-xl p-4">
                                            <div className="flex items-center justify-between gap-2 mb-2">
                                                <span className="text-sm font-bold text-slate-200 truncate">{item.competencia}</span>
                                                <span className={`text-xs font-black ${estilo.text}`}>{nota.toFixed(1)}</span>
                                            </div>
                                            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden mb-1.5">
                                                <div
                                                    className={`h-full rounded-full transition-all duration-500 ${estilo.bar}`}
                                                    style={{ width: `${Math.min(100, Math.max(0, nota * 10))}%` }}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                                                <span>Nível: <strong className={estilo.text}>{estilo.label}</strong></span>
                                                {item.auto !== null && item.auto !== undefined && (
                                                    <span>Auto: {Number(item.auto).toFixed(1)}</span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>

                {/* ===== COLUNA DIREITA: MOTIVAÇÃO (API) + HISTÓRICO DE FEEDBACKS ===== */}
                <div className="lg:col-span-5 space-y-6">
                    {/* Card de Motivação com API */}
                    <div className="content-panel glass-card p-6 border-teal-500/30 bg-gradient-to-br from-slate-900/95 to-teal-950/30">
                        <div className="flex items-center justify-between gap-3 mb-4">
                            <div className="flex items-center gap-2 text-teal-400">
                                <Sparkles size={18} />
                                <span className="text-xs font-extrabold uppercase tracking-widest">Inspiração do Dia</span>
                            </div>
                            <button
                                type="button"
                                onClick={buscarFraseMotivacional}
                                disabled={carregandoFrase}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-teal-300 border border-slate-700 text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                                title="Buscar nova frase motivacional"
                            >
                                <RefreshCw size={12} className={carregandoFrase ? 'animate-spin' : ''} />
                                <span>Nova frase</span>
                            </button>
                        </div>
                        <blockquote className="text-slate-100 text-sm sm:text-base font-medium italic leading-relaxed mb-3">
                            “{fraseAtual.texto}”
                        </blockquote>
                        <p className="text-xs font-bold text-teal-400 text-right">— {fraseAtual.autor}</p>
                    </div>

                    {/* ===== SEÇÃO NOTIFICAÇÕES ===== */}
                    <div className="content-panel feedback-panel feedback-history-panel glass-card p-6 sm:p-8">
                <h2 className="font-bold flex items-center gap-3 mb-8 text-lg">
                    <MessageSquare className="text-blue-400" size={22} /> Histórico de Notificações e Planos de Ação
                </h2>

                {!data.colaborador.notificacoes || data.colaborador.notificacoes.length === 0 ? (
                    <div className="text-center p-8 bg-white/5 rounded-2xl border border-white/5">
                        <p className="text-slate-400 text-sm">Nenhum feedback da liderança registrado ainda.</p>
                    </div>
                ) : (() => {
                    const novas = data.colaborador.notificacoes.filter(n => !n.lida);
                    const lidas = data.colaborador.notificacoes.filter(n => n.lida);

                    const renderNotif = (notif, index, isLida) => {
                        let expColor = 'bg-slate-500/10 border-slate-500/30 text-slate-400';
                        let expText = 'N/A';
                        if (notif.expectativaSelecionada === 'critico') { expColor = 'bg-red-500/10 border-red-500/30 text-red-500'; expText = 'Crítico: Ação Imediata'; }
                        else if (notif.expectativaSelecionada === 'desenvolvimento') { expColor = 'bg-yellow-500/10 border-yellow-500/30 text-yellow-500'; expText = 'Atenção e Foco'; }
                        else if (notif.expectativaSelecionada === 'atingiu') { expColor = 'bg-green-500/10 border-green-500/30 text-green-500'; expText = 'Acelerar Potencial'; }
                        else if (notif.expectativaSelecionada === 'excedeu') { expColor = 'bg-blue-500/10 border-blue-500/30 text-blue-500'; expText = 'Exigência Técnica'; }

                        return (
                            <div key={`${isLida ? 'lida' : 'nova'}-${index}`} className={`${isLida ? 'opacity-50' : ''}`}>
                                <div className={`notification-item ${isLida ? 'is-read' : 'is-new'}`}>
                                    <div className="notification-header">
                                        <span className="notification-status">
                                            {isLida ? '✅ Feedback Lido' : '🔵 Novo Feedback da Liderança'}
                                        </span>
                                        <span className={`notification-expectation ${expColor}`}>
                                            {expText}
                                        </span>
                                    </div>

                                    <div className="notification-message">
                                        <p>
                                            {notif.planoMelhoria}
                                        </p>
                                    </div>

                                    <div className="notification-footer">
                                        {notif.data && (
                                            <span>Enviado em {new Date(notif.data).toLocaleDateString('pt-BR')}</span>
                                        )}
                                        {!isLida && (
                                            <button
                                                onClick={async () => {
                                                    try {
                                                        await api.post(`/dashboard/colaborador/${usuario.id}/notificacoes/ler`, { hash: notif.hashOriginal });
                                                        setData(prev => ({
                                                            ...prev,
                                                            colaborador: {
                                                                ...prev.colaborador,
                                                                notificacoes: prev.colaborador.notificacoes.map((n) =>
                                                                    n.hashOriginal === notif.hashOriginal ? { ...n, lida: true } : n
                                                                )
                                                            }
                                                        }));
                                                    } catch (err) {
                                                        console.error('Erro ao marcar como lida:', err);
                                                    }
                                                }}
                                                className="notification-read-button"
                                            >
                                                ✅ Marcar como Lida
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {notif.reuniaoAgendada && !isLida && (
                                    <div className="meeting-alert p-5 mt-4 bg-indigo-500/10 rounded-xl border border-indigo-500/30 flex items-center gap-4">
                                        <span className="text-2xl shrink-0">🔔</span>
                                        <div>
                                            <div className="text-sm font-bold text-indigo-300">Reunião 1:1 Solicitada</div>
                                            <div className="text-xs text-indigo-400/80 mt-1">A liderança sugeriu uma reunião de alinhamento com você para discutir este plano de ação.</div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    };

                    return (
                        <div className="space-y-6">
                            {novas.length > 0 && novas.map((notif, i) => renderNotif(notif, i, false))}

                            {novas.length === 0 && (
                                <div className="text-center p-5 bg-green-500/5 rounded-xl border border-green-500/10">
                                    <p className="text-green-400 text-sm font-medium">🎉 Todas as notificações foram lidas!</p>
                                </div>
                            )}

                            {lidas.length > 0 && (
                                <details className="group">
                                    <summary className="cursor-pointer text-xs font-bold text-slate-500 uppercase tracking-widest hover:text-slate-300 transition-colors py-4 border-t border-white/5 mt-6 list-none flex items-center gap-2">
                                        <span className="group-open:rotate-90 transition-transform">▶</span>
                                        Histórico de feedbacks lidos ({lidas.length})
                                    </summary>
                                    <div className="space-y-5 mt-4">
                                        {lidas.map((notif, i) => renderNotif(notif, i, true))}
                                    </div>
                                </details>
                            )}
                        </div>
                    );
                })()}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default UserFeedback;
