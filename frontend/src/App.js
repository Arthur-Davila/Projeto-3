import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';

const API = process.env.REACT_APP_API_URL || '/api';
const INTERVALO_ATUALIZACAO = 15000;

const ROTULO_STATUS = {
  EM_ATENDIMENTO_BOT: 'Com o chatbot',
  AGUARDANDO_HUMANO: 'Aguardando humano',
  EM_ATENDIMENTO_HUMANO: 'Em atendimento humano',
  ENCERRADA: 'Encerrada',
};

const ROTULO_ORIGEM = {
  CLIENTE: 'Cliente',
  BOT: 'Chatbot',
  ATENDENTE: 'Atendente',
};

async function chamarApi(caminho, opcoes = {}) {
  const { headers, ...resto } = opcoes;
  let resposta;

  try {
    resposta = await fetch(`${API}${caminho}`, {
      ...resto,
      headers: { 'Content-Type': 'application/json', ...headers },
    });
  } catch (erro) {
    throw new Error(
      'Não foi possível conectar ao backend. Verifique se ele está em execução na porta 8080.'
    );
  }

  const texto = await resposta.text();
  let dados = null;
  if (texto) {
    try {
      dados = JSON.parse(texto);
    } catch (erro) {
      dados = null;
    }
  }

  if (!resposta.ok) {
    if (resposta.status >= 500 && texto.includes('Proxy error')) {
      throw new Error('Backend indisponível na porta 8080. Inicie o backend e tente novamente.');
    }
    throw new Error(
      dados?.mensagem || dados?.detail || `A requisição falhou (HTTP ${resposta.status}).`
    );
  }
  return dados;
}

function formatarEspera(segundos) {
  const total = Number(segundos);
  if (!Number.isFinite(total) || total < 60) return 'agora';

  const minutos = Math.floor(total / 60);
  if (minutos < 60) return `${minutos} min`;

  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto ? `${horas}h ${String(resto).padStart(2, '0')}` : `${horas}h`;
}

function formatarHorario(valor) {
  if (!valor) return '—';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return '—';
  return data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function iniciais(nome = '') {
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte[0])
    .join('')
    .toUpperCase() || '?';
}

function Avatar({ nome }) {
  const tom = [...nome].reduce((soma, letra) => soma + letra.charCodeAt(0), 0) % 4;
  return <span className={`avatar avatar--${tom}`}>{iniciais(nome)}</span>;
}

function Status({ status }) {
  return <span className={`status status--${(status || '').toLowerCase()}`}>{ROTULO_STATUS[status] || status}</span>;
}

function Vazio({ titulo, texto }) {
  return (
    <div className="vazio">
      <span className="vazio__icone" aria-hidden="true">✓</span>
      <h3>{titulo}</h3>
      <p>{texto}</p>
    </div>
  );
}

function ModalDetalhe({ conversa, atendenteId, onFechar, onEnviar, enviando }) {
  const [texto, setTexto] = useState('');
  const podeResponder = conversa.status === 'EM_ATENDIMENTO_HUMANO' && conversa.atendenteId === atendenteId;

  useEffect(() => {
    const aoPressionar = (evento) => {
      if (evento.key === 'Escape') onFechar();
    };
    document.addEventListener('keydown', aoPressionar);
    return () => document.removeEventListener('keydown', aoPressionar);
  }, [onFechar]);

  return (
    <div
      className="modal-fundo"
      onMouseDown={(evento) => evento.target === evento.currentTarget && onFechar()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-detalhe">
        <div className="modal__cabecalho">
          <div className="pessoa">
            <Avatar nome={conversa.nomeCliente} />
            <div>
              <h2 id="titulo-detalhe">{conversa.nomeCliente}</h2>
              <p>{conversa.telefoneCliente}</p>
            </div>
          </div>
          <button type="button" className="botao-fechar" onClick={onFechar} aria-label="Fechar detalhes">
            ×
          </button>
        </div>

        <div className="modal__meta">
          <Status status={conversa.status} />
          <span className="tag">{conversa.equipe || 'Sem equipe'}</span>
          <span className="tag tag--suave">{conversa.assunto || 'Sem assunto'}</span>
        </div>

        <div className="modal__historico" aria-live="polite">
          {conversa.mensagens.length === 0 ? (
            <p className="modal__sem-mensagens">Ainda não há mensagens nesta conversa.</p>
          ) : (
            conversa.mensagens.map((mensagem) => (
              <div className={`mensagem mensagem--${mensagem.origem.toLowerCase()}`} key={mensagem.id}>
                <div className="mensagem__meta">
                  <strong>{ROTULO_ORIGEM[mensagem.origem] || mensagem.origem}</strong>
                  <span>{formatarHorario(mensagem.enviadaEm)}</span>
                </div>
                <p>{mensagem.conteudo}</p>
              </div>
            ))
          )}
        </div>

        {podeResponder ? (
          <form
            className="composer"
            onSubmit={async (evento) => {
              evento.preventDefault();
              const conteudo = texto.trim();
              if (!conteudo || enviando) return;
              if (await onEnviar(conteudo)) setTexto('');
            }}
          >
            <label className="sr-only" htmlFor="resposta-conversa">Escreva uma resposta</label>
            <textarea
              id="resposta-conversa"
              value={texto}
              onChange={(evento) => setTexto(evento.target.value)}
              placeholder="Escreva uma mensagem para o cliente..."
              rows={2}
              maxLength={2000}
              disabled={enviando}
            />
            <div className="composer__rodape">
              <span>Resposta enviada como {conversa.nomeAtendente || 'atendente'}</span>
              <button className="botao botao--primario" type="submit" disabled={!texto.trim() || enviando}>
                {enviando ? <><span className="spinner" aria-hidden="true" /> Enviando...</> : <>Enviar mensagem <span aria-hidden="true">↗</span></>}
              </button>
            </div>
          </form>
        ) : (
          <div className="modal__rodape">
            <span>{conversa.nomeAtendente ? `Atendente: ${conversa.nomeAtendente}` : 'Assuma a conversa para responder ao cliente'}</span>
            <span>Na fila desde {formatarHorario(conversa.entrouNaFilaEm)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function App() {
  const [visao, setVisao] = useState('chatbot');
  const [fila, setFila] = useState([]);
  const [atendentes, setAtendentes] = useState([]);
  const [atendimentos, setAtendimentos] = useState([]);
  const [atendenteId, setAtendenteId] = useState('');
  const [equipeFiltro, setEquipeFiltro] = useState('Todas');
  const [carregandoInicial, setCarregandoInicial] = useState(true);
  const [sincronizando, setSincronizando] = useState(false);
  const [assumindoId, setAssumindoId] = useState(null);
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false);
  const [enviandoMensagem, setEnviandoMensagem] = useState(false);
  const [detalhe, setDetalhe] = useState(null);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [conexaoOk, setConexaoOk] = useState(true);
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState(null);
  const [integracoes, setIntegracoes] = useState({
    whatsappConfigurado: false,
    groqConfigurado: false,
    simulacaoHabilitada: false,
  });
  const [telefoneSimulado, setTelefoneSimulado] = useState('5581999991234');
  const [textoSimulado, setTextoSimulado] = useState('');
  const [conversaSimulada, setConversaSimulada] = useState(null);
  const [enviandoSimulacao, setEnviandoSimulacao] = useState(false);
  const historicoSimuladoRef = useRef(null);

  const atendenteSelecionado = atendentes.find((item) => String(item.id) === atendenteId) || null;
  const conversaIdAberta = detalhe?.conversaId;

  useEffect(() => {
    let montado = true;

    async function iniciar() {
      try {
        const [dadosFila, dadosAtendentes, dadosIntegracoes] = await Promise.all([
          chamarApi('/fila'),
          chamarApi('/atendentes'),
          chamarApi('/integracoes'),
        ]);
        if (!montado) return;

        setFila(dadosFila);
        setAtendentes(dadosAtendentes);
        setIntegracoes(dadosIntegracoes);
        const salvo = window.localStorage.getItem('wxn:atendente');
        const preferido =
          dadosAtendentes.find((item) => String(item.id) === salvo && item.disponivel) ||
          dadosAtendentes.find((item) => item.disponivel) ||
          dadosAtendentes[0];
        if (preferido) setAtendenteId(String(preferido.id));
        setUltimaAtualizacao(new Date());
        setConexaoOk(true);
      } catch (falha) {
        if (montado) {
          setErro(falha.message);
          setConexaoOk(false);
        }
      } finally {
        if (montado) setCarregandoInicial(false);
      }
    }

    iniciar();
    return () => {
      montado = false;
    };
  }, []);

  useEffect(() => {
    if (!atendenteId) {
      setAtendimentos([]);
      return undefined;
    }

    window.localStorage.setItem('wxn:atendente', atendenteId);
    let ativo = true;
    chamarApi(`/atendimentos?atendenteId=${encodeURIComponent(atendenteId)}`)
      .then((dados) => ativo && setAtendimentos(dados))
      .catch((falha) => ativo && setErro(falha.message));
    return () => {
      ativo = false;
    };
  }, [atendenteId]);

  const sincronizar = useCallback(
    async (silencioso = false) => {
      if (!silencioso) setSincronizando(true);
      try {
        const [dadosFila, dadosAtendentes, dadosIntegracoes] = await Promise.all([
          chamarApi('/fila'),
          chamarApi('/atendentes'),
          chamarApi('/integracoes'),
        ]);
        setFila(dadosFila);
        setAtendentes(dadosAtendentes);
        setIntegracoes(dadosIntegracoes);
        if (atendenteId) {
          const dadosAtendimentos = await chamarApi(
            `/atendimentos?atendenteId=${encodeURIComponent(atendenteId)}`
          );
          setAtendimentos(dadosAtendimentos);
        }
        setUltimaAtualizacao(new Date());
        setConexaoOk(true);
        setErro('');
      } catch (falha) {
        setConexaoOk(false);
        if (!silencioso) setErro(falha.message);
      } finally {
        if (!silencioso) setSincronizando(false);
      }
    },
    [atendenteId]
  );

  useEffect(() => {
    if (carregandoInicial) return undefined;
    const intervalo = setInterval(() => sincronizar(true), INTERVALO_ATUALIZACAO);
    return () => clearInterval(intervalo);
  }, [carregandoInicial, sincronizar]);

  useEffect(() => {
    if (!conversaIdAberta) return undefined;
    let ativa = true;
    const atualizarDetalhe = async () => {
      try {
        const atualizado = await chamarApi(`/conversas/${conversaIdAberta}`);
        if (!ativa) return;
        setDetalhe(atualizado);
        setConversaSimulada((atual) =>
          atual?.conversaId === atualizado.conversaId ? atualizado : atual
        );
      } catch {
        // A atualização silenciosa mantém o histórico aberto quando a API oscila.
      }
    };
    const intervalo = setInterval(atualizarDetalhe, INTERVALO_ATUALIZACAO);
    return () => {
      ativa = false;
      clearInterval(intervalo);
    };
  }, [conversaIdAberta]);

  useEffect(() => {
    const historico = historicoSimuladoRef.current;
    if (historico) historico.scrollTop = historico.scrollHeight;
  }, [conversaSimulada?.conversaId, conversaSimulada?.mensagens?.length, enviandoSimulacao]);

  useEffect(() => {
    if (!aviso) return undefined;
    const timer = setTimeout(() => setAviso(''), 5000);
    return () => clearTimeout(timer);
  }, [aviso]);

  const equipes = useMemo(
    () => ['Todas', ...new Set(fila.map((item) => item.equipe).filter(Boolean))],
    [fila]
  );

  useEffect(() => {
    if (equipeFiltro !== 'Todas' && !equipes.includes(equipeFiltro)) {
      setEquipeFiltro('Todas');
    }
  }, [equipes, equipeFiltro]);

  const filaVisivel = useMemo(
    () => (equipeFiltro === 'Todas' ? fila : fila.filter((item) => item.equipe === equipeFiltro)),
    [fila, equipeFiltro]
  );

  const maiorEspera = fila.reduce((maior, item) => Math.max(maior, item.esperaEmSegundos || 0), 0);

  async function assumirConversa(item) {
    if (!atendenteSelecionado) {
      setErro('Selecione um atendente antes de assumir uma conversa.');
      return;
    }
    if (!atendenteSelecionado.disponivel) {
      setErro('O atendente selecionado está indisponível.');
      return;
    }

    setAssumindoId(item.conversaId);
    setErro('');
    try {
      await chamarApi(`/fila/${item.conversaId}/assumir`, {
        method: 'POST',
        body: JSON.stringify({ atendenteId: atendenteSelecionado.id }),
      });
      setAviso(`Conversa de ${item.nomeCliente} assumida por ${atendenteSelecionado.nome}.`);
      await sincronizar(true);
    } catch (falha) {
      setErro(falha.message);
      await sincronizar(true);
    } finally {
      setAssumindoId(null);
    }
  }

  async function abrirDetalhe(conversaId) {
    setCarregandoDetalhe(true);
    try {
      setDetalhe(await chamarApi(`/conversas/${conversaId}`));
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setCarregandoDetalhe(false);
    }
  }

  async function enviarMensagem(conteudo) {
    if (!detalhe || !atendenteSelecionado || detalhe.atendenteId !== atendenteSelecionado.id) {
      setErro('Selecione o atendente responsável por esta conversa para responder.');
      return false;
    }
    setEnviandoMensagem(true);
    setErro('');
    try {
      const atualizado = await chamarApi(`/conversas/${detalhe.conversaId}/mensagens`, {
        method: 'POST',
        body: JSON.stringify({ atendenteId: atendenteSelecionado.id, conteudo }),
      });
      setDetalhe(atualizado);
      if (conversaSimulada?.conversaId === atualizado.conversaId) {
        setConversaSimulada(atualizado);
      }
      await sincronizar(true);
      return true;
    } catch (falha) {
      setErro(falha.message);
      return false;
    } finally {
      setEnviandoMensagem(false);
    }
  }

  async function enviarTextoSimulado(textoRecebido = textoSimulado) {
    const texto = textoRecebido.trim();
    if (!texto || enviandoSimulacao) return;

    setEnviandoSimulacao(true);
    setErro('');
    try {
      const conversa = await chamarApi('/simulacao/whatsapp', {
        method: 'POST',
        body: JSON.stringify({
          telefone: telefoneSimulado,
          nome: 'Cliente simulado',
          texto,
        }),
      });
      setConversaSimulada(conversa);
      setTextoSimulado('');
      await sincronizar(true);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setEnviandoSimulacao(false);
    }
  }

  function iniciarNovaConversa() {
    setTelefoneSimulado(`55819${Date.now().toString().slice(-8)}`);
    setConversaSimulada(null);
    setTextoSimulado('');
    setErro('');
  }

  function enviarSimulacao(evento) {
    evento.preventDefault();
    enviarTextoSimulado();
  }

  if (carregandoInicial) {
    return (
      <div className="tela-carregando">
        <span className="marca__simbolo">W</span>
        <span className="spinner spinner--grande" aria-hidden="true" />
        <p>Preparando o atendimento inteligente...</p>
      </div>
    );
  }

  return (
    <div className="painel">
      <header className="topo">
        <div className="marca">
          <span className="marca__simbolo">W</span>
          <div>
            <strong className="marca__nome">WXN</strong>
            <span className="marca__subtitulo">{visao === 'chatbot' ? 'Assistente digital' : 'Central de atendimento'}</span>
          </div>
        </div>
        <div className="topo__acoes">
          <span className={`conexao ${conexaoOk ? '' : 'conexao--off'}`}>
            <span className="conexao__ponto" />
            {conexaoOk ? 'Conectado' : 'Sem conexão'}
          </span>
          <div className="topo__integracoes" aria-label="Status das integrações externas">
            <span className={`integracao-status ${integracoes.whatsappConfigurado || integracoes.simulacaoHabilitada ? 'integracao-status--ok' : ''}`}>
              <span /> {integracoes.whatsappConfigurado ? 'WhatsApp conectado' : integracoes.simulacaoHabilitada ? 'WhatsApp simulado' : 'WhatsApp pendente'}
            </span>
            <span className={`integracao-status ${integracoes.groqConfigurado ? 'integracao-status--ok' : ''}`}>
              <span /> Groq
            </span>
          </div>
          <span className="topo__atualizacao">
            {ultimaAtualizacao ? `Atualizado às ${formatarHorario(ultimaAtualizacao)}` : 'Aguardando atualização'}
          </span>
          <button
            type="button"
            className="botao-icone"
            onClick={() => sincronizar()}
            disabled={sincronizando}
            title="Atualizar agora"
            aria-label="Atualizar agora"
          >
            <span className={sincronizando ? 'girando' : ''}>↻</span>
          </button>
        </div>
      </header>

      <nav className="navegacao" aria-label="Visões do atendimento">
        <button
          type="button"
          className={`navegacao__botao ${visao === 'chatbot' ? 'navegacao__botao--ativo' : ''}`}
          aria-current={visao === 'chatbot' ? 'page' : undefined}
          onClick={() => setVisao('chatbot')}
        >
          Demonstração do chatbot
        </button>
        <button
          type="button"
          className={`navegacao__botao ${visao === 'operacao' ? 'navegacao__botao--ativo' : ''}`}
          aria-current={visao === 'operacao' ? 'page' : undefined}
          onClick={() => setVisao('operacao')}
        >
          Central de atendimento <span className="navegacao__contador">{fila.length}</span>
        </button>
      </nav>

      <main className="conteudo">
        {visao === 'chatbot' && (
          <section className="chatbot-capa">
            <div className="chatbot-capa__texto">
              <span className="etiqueta">Desafio WXN · Chatbot inteligente · Atendimento 24/7</span>
              <h1>Uma resposta rápida. Uma conversa que sabe quando encaminhar.</h1>
              <p>
                Um assistente digital inteligente automatiza o atendimento e orienta clientes 24/7.
                Ele melhora a experiência conversacional e encaminha casos complexos à equipe humana
                certa, com o histórico preservado.
              </p>
              <a
                className="botao botao--primario chatbot-capa__cta"
                href={integracoes.simulacaoHabilitada ? '#simulador' : '#simulador-indisponivel'}
              >
                Experimentar atendimento <span aria-hidden="true">↓</span>
              </a>
            </div>
            <div className="chatbot-capa__fluxo" aria-label="Etapas do atendimento">
              <div className="chatbot-capa__etapa">
                <span>01</span><div><strong>Entende</strong><p>Identifica o que a pessoa precisa.</p></div>
              </div>
              <div className="chatbot-capa__etapa">
                <span>02</span><div><strong>Orienta</strong><p>Responde dúvidas e guia o próximo passo.</p></div>
              </div>
              <div className="chatbot-capa__etapa">
                <span>03</span><div><strong>Encaminha</strong><p>Aciona a equipe quando é preciso.</p></div>
              </div>
            </div>
          </section>
        )}

        {erro && (
          <div className="alerta alerta--erro" role="alert">
            <span className="alerta__icone">!</span>
            <p>{erro}</p>
            <button type="button" onClick={() => setErro('')} aria-label="Fechar aviso">×</button>
          </div>
        )}

        {aviso && (
          <div className="alerta alerta--sucesso" role="status">
            <span className="alerta__icone">✓</span>
            <p>{aviso}</p>
          </div>
        )}

        {visao === 'operacao' && <>
        <section className="abertura">
          <div>
            <span className="etiqueta">Operação humana</span>
            <h1>Atenda o que o chatbot encaminhou</h1>
            <p>
              Acompanhe a fila por equipe, veja o histórico e assuma uma conversa para continuar o
              atendimento com contexto.
            </p>
          </div>

          <div className="cartao-atendente">
            <label htmlFor="seletor-atendente">Atendente logado</label>
            <select
              id="seletor-atendente"
              value={atendenteId}
              onChange={(evento) => setAtendenteId(evento.target.value)}
            >
              {!atendenteSelecionado && <option value="">Selecione um atendente</option>}
              {atendentes.map((atendente) => (
                <option
                  key={atendente.id}
                  value={atendente.id}
                  disabled={!atendente.disponivel && String(atendente.id) !== atendenteId}
                >
                  {atendente.nome} — {atendente.equipe}
                  {atendente.disponivel ? '' : ' (indisponível)'}
                </option>
              ))}
            </select>
            <div className="cartao-atendente__rodape">
              <span className={`ponto ${atendenteSelecionado?.disponivel ? 'ponto--on' : 'ponto--off'}`} />
              {atendenteSelecionado
                ? atendenteSelecionado.disponivel
                  ? `Disponível · ${atendenteSelecionado.equipe}`
                  : 'Indisponível para novas conversas'
                : 'Nenhum atendente cadastrado'}
            </div>
          </div>
        </section>

        <section className="indicadores" aria-label="Resumo do atendimento">
          <article className="indicador">
            <span className="indicador__rotulo">Na fila</span>
            <strong className="indicador__valor">{fila.length}</strong>
            <span className="indicador__detalhe">aguardando humano</span>
          </article>
          <article className="indicador">
            <span className="indicador__rotulo">Comigo</span>
            <strong className="indicador__valor">{atendimentos.length}</strong>
            <span className="indicador__detalhe">em atendimento</span>
          </article>
          <article className="indicador">
            <span className="indicador__rotulo">Disponíveis</span>
            <strong className="indicador__valor">
              {atendentes.filter((atendente) => atendente.disponivel).length}
            </strong>
            <span className="indicador__detalhe">atendentes online</span>
          </article>
          <article className="indicador indicador--destaque">
            <span className="indicador__rotulo">Maior espera</span>
            <strong className="indicador__valor">{formatarEspera(maiorEspera)}</strong>
            <span className="indicador__detalhe">na fila agora</span>
          </article>
        </section>
        </>}

        {visao === 'chatbot' && integracoes.simulacaoHabilitada && (
          <section id="simulador" className="simulador" aria-labelledby="titulo-simulador">
            <div className="simulador__introducao">
              <span className="etiqueta">Experiência interativa</span>
              <h2 id="titulo-simulador">Converse pelo WhatsApp</h2>
              <p>
                As mensagens digitadas aqui chegam ao chatbot. Ele responde no histórico e encaminha
                solicitações que precisam de um atendente.
              </p>
              <div className="simulador__integracoes">
                <span className={`integracao-status ${integracoes.groqConfigurado ? 'integracao-status--ok' : ''}`}>
                  <span /> {integracoes.groqConfigurado ? 'IA generativa ativa' : 'Fluxos automatizados ativos'}
                </span>
                <span className="integracao-status integracao-status--ok"><span /> WhatsApp simulado</span>
              </div>
              {!integracoes.groqConfigurado && (
                <p className="simulador__nota">As respostas de saudação, boleto, fatura, acesso e cancelamento já podem ser demonstradas.</p>
              )}
            </div>

            <div className="simulador__chat">
              <div className="simulador__chat-topo">
                <span className="whatsapp-avatar" aria-hidden="true">W</span>
                <div><strong>WXN Atendimento</strong><span><i /> assistente online</span></div>
                <button type="button" className="simulador__nova" onClick={iniciarNovaConversa}>Nova conversa</button>
              </div>
              <div className="simulador__historico" aria-live="polite" ref={historicoSimuladoRef}>
                {conversaSimulada?.mensagens?.length ? conversaSimulada.mensagens.map((mensagem) => (
                  <div className={`mensagem mensagem--${mensagem.origem.toLowerCase()}`} key={mensagem.id}>
                    <div className="mensagem__meta">
                      <strong>{ROTULO_ORIGEM[mensagem.origem] || mensagem.origem}</strong>
                      <span>{formatarHorario(mensagem.enviadaEm)}</span>
                    </div>
                    <p>{mensagem.conteudo}</p>
                  </div>
                )) : (
                  <div className="mensagem mensagem--bot simulador__saudacao">
                    <div className="mensagem__meta"><strong>Assistente WXN</strong><span>agora</span></div>
                    <p>Olá! Sou o assistente virtual da WXN. Como posso ajudar?</p>
                  </div>
                )}
                {enviandoSimulacao && (
                  <div className="mensagem mensagem--bot simulador__digitando" role="status">
                    <p>O assistente está respondendo…</p>
                  </div>
                )}
              </div>
              {!conversaSimulada && <div className="simulador__sugestoes" aria-label="Sugestões de assunto">
                {[
                  '2ª via do boleto',
                  'Dúvida sobre fatura',
                  'Problema no aplicativo',
                  'Cancelar plano',
                  'Falar com atendente',
                ].map((sugestao) => (
                  <button
                    type="button"
                    key={sugestao}
                    disabled={enviandoSimulacao}
                    onClick={() => enviarTextoSimulado(sugestao)}
                  >
                    {sugestao}
                  </button>
                ))}
              </div>}
              {conversaSimulada?.equipe && (
                <div className="simulador__encaminhamento">
                  <span>Encaminhamento</span>
                  <strong>{conversaSimulada.equipe}</strong>
                  <button type="button" onClick={() => setVisao('operacao')}>Ver fila da equipe →</button>
                </div>
              )}
              <details className="simulador__identificacao">
                <summary>Contato de demonstração <span>{telefoneSimulado}</span></summary>
                <label htmlFor="telefone-simulado">Telefone fictício com DDI</label>
                <input
                  id="telefone-simulado"
                  value={telefoneSimulado}
                  onChange={(evento) => {
                    setTelefoneSimulado(evento.target.value);
                    setConversaSimulada(null);
                  }}
                  placeholder="5581999991234"
                  inputMode="tel"
                />
              </details>
              <form className="simulador__formulario" onSubmit={enviarSimulacao}>
                <label className="sr-only" htmlFor="mensagem-simulada">Mensagem do cliente</label>
                <textarea
                  id="mensagem-simulada"
                  value={textoSimulado}
                  onChange={(evento) => setTextoSimulado(evento.target.value)}
                  onKeyDown={(evento) => {
                    if (evento.key === 'Enter' && !evento.shiftKey) {
                      evento.preventDefault();
                      evento.currentTarget.form?.requestSubmit();
                    }
                  }}
                  placeholder="Escreva uma mensagem como cliente..."
                  rows={2}
                  maxLength={2000}
                  required
                />
                <button
                  className="botao botao--primario"
                  type="submit"
                  aria-label={enviandoSimulacao ? 'Enviando mensagem' : 'Enviar mensagem'}
                  title="Enviar mensagem"
                  disabled={!textoSimulado.trim() || enviandoSimulacao}
                >
                  {enviandoSimulacao ? 'Enviando...' : 'Enviar mensagem'} <span aria-hidden="true">↗</span>
                </button>
              </form>
            </div>
          </section>
        )}

        {visao === 'chatbot' && !integracoes.simulacaoHabilitada && (
          <section id="simulador-indisponivel" className="simulador-indisponivel" role="status">
            <span className="simulador-indisponivel__icone">i</span>
            <div>
              <h2>Demonstração do chatbot pausada</h2>
              <p>
                {conexaoOk
                  ? 'A simulação de WhatsApp está desativada neste ambiente.'
                  : 'Conecte o backend para carregar o assistente e iniciar uma conversa.'}
              </p>
            </div>
            <button type="button" className="botao botao--secundario" onClick={() => sincronizar()} disabled={sincronizando}>
              {sincronizando ? 'Verificando...' : 'Verificar conexão'}
            </button>
          </section>
        )}

        {visao === 'operacao' && <div className="colunas">
          <section className="secao">
            <div className="secao__cabecalho">
              <div>
                <h2>
                  Fila de espera <span className="contador">{filaVisivel.length}</span>
                </h2>
                <p>As conversas mais antigas aparecem primeiro.</p>
              </div>
              <div className="filtros" role="group" aria-label="Filtrar por equipe">
                {equipes.map((equipe) => (
                  <button
                    type="button"
                    key={equipe}
                    className={`filtro ${equipeFiltro === equipe ? 'filtro--ativo' : ''}`}
                    onClick={() => setEquipeFiltro(equipe)}
                  >
                    {equipe}
                  </button>
                ))}
              </div>
            </div>

            {filaVisivel.length === 0 ? (
              <Vazio
                titulo="Fila zerada"
                texto="Quando o chatbot encaminhar uma conversa para humano, ela aparece aqui."
              />
            ) : (
              <div className="lista">
                {filaVisivel.map((item) => (
                  <article className="cartao-conversa" key={item.conversaId}>
                    <div className="cartao-conversa__topo">
                      <div className="pessoa">
                        <Avatar nome={item.nomeCliente} />
                        <div>
                          <h3>{item.nomeCliente}</h3>
                          <p>{item.telefoneCliente}</p>
                        </div>
                      </div>
                      <span
                        className={`espera ${
                          item.esperaEmSegundos >= 600
                            ? 'espera--critica'
                            : item.esperaEmSegundos >= 300
                              ? 'espera--atencao'
                              : ''
                        }`}
                      >
                        <span className="espera__rotulo">Espera</span>
                        {formatarEspera(item.esperaEmSegundos)}
                      </span>
                    </div>

                    <p className="cartao-conversa__assunto">
                      {item.assunto || 'Sem assunto informado'}
                    </p>

                    <div className="tags">
                      <span className="tag">{item.equipe || 'Sem equipe'}</span>
                      <span className="tag tag--suave">Aguardando humano</span>
                    </div>

                    <div className="cartao-conversa__acoes">
                      <button
                        type="button"
                        className="botao botao--texto"
                        onClick={() => abrirDetalhe(item.conversaId)}
                      >
                        Ver histórico
                      </button>
                      <button
                        type="button"
                        className="botao botao--primario"
                        onClick={() => assumirConversa(item)}
                        disabled={assumindoId !== null || !atendenteSelecionado?.disponivel}
                      >
                        {assumindoId === item.conversaId ? (
                          <>
                            <span className="spinner" aria-hidden="true" /> Assumindo...
                          </>
                        ) : (
                          'Assumir conversa'
                        )}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="secao secao--lateral">
            <div className="secao__cabecalho">
              <div>
                <h2>Meus atendimentos</h2>
                <p>
                  {atendenteSelecionado
                    ? `Conversas assumidas por ${atendenteSelecionado.nome}.`
                    : 'Selecione um atendente para ver a lista.'}
                </p>
              </div>
            </div>

            {atendimentos.length === 0 ? (
              <Vazio
                titulo="Nenhuma conversa assumida"
                texto={
                  atendenteSelecionado
                    ? 'Assuma uma conversa da fila para começar o atendimento.'
                    : 'Escolha quem está atendendo no seletor acima.'
                }
              />
            ) : (
              <div className="lista">
                {atendimentos.map((item) => (
                  <article className="cartao-atendimento" key={item.conversaId}>
                    <div className="cartao-atendimento__topo">
                      <div className="pessoa">
                        <Avatar nome={item.nomeCliente} />
                        <div>
                          <h3>{item.nomeCliente}</h3>
                          <p>{item.telefoneCliente}</p>
                        </div>
                      </div>
                      <Status status={item.status} />
                    </div>
                    <p className="cartao-atendimento__assunto">
                      {item.assunto || 'Sem assunto informado'}
                    </p>
                    <div className="tags">
                      <span className="tag">{item.equipe || 'Sem equipe'}</span>
                      <span className="tag tag--suave">Na fila desde {formatarHorario(item.entrouNaFilaEm)}</span>
                    </div>
                    <button
                      type="button"
                      className="botao botao--secundario"
                      onClick={() => abrirDetalhe(item.conversaId)}
                    >
                      Abrir conversa
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>}
      </main>

      <footer className="rodape">
        <span>WXN · {visao === 'chatbot' ? 'Assistente digital' : 'Central de atendimento'}</span>
        <span>{visao === 'operacao' ? 'Fila atualizada automaticamente a cada 15 segundos' : 'Demonstração local · mensagens não são enviadas a números reais'}</span>
      </footer>

      {detalhe && (
        <ModalDetalhe
          conversa={detalhe}
          atendenteId={atendenteSelecionado?.id}
          onFechar={() => setDetalhe(null)}
          onEnviar={enviarMensagem}
          enviando={enviandoMensagem}
        />
      )}

      {carregandoDetalhe && (
        <div className="carregando-detalhe" role="status">
          <span className="spinner" aria-hidden="true" /> Carregando histórico...
        </div>
      )}
    </div>
  );
}

export default App;
