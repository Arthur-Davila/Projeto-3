package com.wxn.backend.integracao;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.wxn.backend.fila.dominio.Chatbot;
import com.wxn.backend.fila.dominio.Cliente;
import com.wxn.backend.fila.dominio.Conversa;
import com.wxn.backend.fila.dominio.Mensagem;
import com.wxn.backend.fila.dominio.OrigemMensagem;
import com.wxn.backend.fila.repositorio.ChatbotRepository;
import com.wxn.backend.fila.repositorio.ClienteRepository;
import com.wxn.backend.fila.repositorio.ConversaRepository;
import com.wxn.backend.fila.repositorio.MensagemRepository;

@ExtendWith(MockitoExtension.class)
class ProcessadorMensagemWhatsAppTest {

	private static final String TELEFONE = "5511999990000";
	private static final String ID_WHATSAPP = "wamid.teste";

	@Mock
	private ClienteRepository clientes;

	@Mock
	private ChatbotRepository chatbots;

	@Mock
	private ConversaRepository conversas;

	@Mock
	private MensagemRepository mensagens;

	@Mock
	private GroqApiClient groq;

	@Mock
	private WhatsAppCloudApiClient whatsapp;

	private ProcessadorMensagemWhatsApp processador;

	@BeforeEach
	void criarProcessador() {
		processador = new ProcessadorMensagemWhatsApp(
				clientes, chatbots, conversas, mensagens, groq, whatsapp, "");
	}

	@Test
	void mensagemRecebidaFicaNoHistoricoMesmoQuandoOEnvioDaRespostaFalha() {
		when(mensagens.existsByWhatsappMessageId(ID_WHATSAPP)).thenReturn(false);
		when(clientes.findByTelefone(TELEFONE)).thenReturn(Optional.empty());
		when(clientes.save(any(Cliente.class))).thenAnswer(invocacao -> invocacao.getArgument(0));
		when(chatbots.findFirstByAtivoTrueOrderByIdAsc()).thenReturn(Optional.empty());
		when(chatbots.save(any(Chatbot.class))).thenAnswer(invocacao -> invocacao.getArgument(0));
		when(conversas.findFirstByCliente_TelefoneAndStatusInOrderByIdDesc(eq(TELEFONE), anyCollection()))
				.thenReturn(Optional.empty());
		when(conversas.save(any(Conversa.class))).thenAnswer(invocacao -> invocacao.getArgument(0));
		when(conversas.saveAndFlush(any(Conversa.class))).thenAnswer(invocacao -> invocacao.getArgument(0));
		when(whatsapp.sendText(eq(TELEFONE), anyString()))
				.thenThrow(new IntegracaoExternaException("token expirado", null));

		processador.processar("+55 (11) 99999-0000", "Maria", ID_WHATSAPP, "oi");

		ArgumentCaptor<Conversa> conversaSalva = ArgumentCaptor.forClass(Conversa.class);
		verify(conversas, times(2)).saveAndFlush(conversaSalva.capture());

		Conversa conversa = conversaSalva.getAllValues().get(1);
		assertEquals(2, conversa.getMensagens().size());

		Mensagem recebida = conversa.getMensagens().get(0);
		assertEquals(OrigemMensagem.CLIENTE, recebida.getOrigem());
		assertEquals(ID_WHATSAPP, recebida.getWhatsappMessageId());

		Mensagem resposta = conversa.getMensagens().get(1);
		assertEquals(OrigemMensagem.BOT, resposta.getOrigem());
		assertNull(resposta.getWhatsappMessageId());
	}
}
