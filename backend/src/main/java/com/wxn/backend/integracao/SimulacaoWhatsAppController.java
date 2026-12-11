package com.wxn.backend.integracao;

import java.util.List;
import java.util.UUID;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.wxn.backend.fila.dominio.StatusConversa;
import com.wxn.backend.fila.repositorio.ConversaRepository;
import com.wxn.backend.fila.servico.DetalheConversa;
import com.wxn.backend.fila.servico.FilaConversasService;

/** Endpoint de demonstração local; fica desligado por padrão. */
@RestController
@RequestMapping("/api/simulacao/whatsapp")
@ConditionalOnProperty(name = "wxn.whatsapp.simulacao-habilitada", havingValue = "true")
public class SimulacaoWhatsAppController {

	private static final List<StatusConversa> CONVERSAS_ABERTAS = List.of(
			StatusConversa.EM_ATENDIMENTO_BOT,
			StatusConversa.AGUARDANDO_HUMANO,
			StatusConversa.EM_ATENDIMENTO_HUMANO);

	private final ProcessadorMensagemWhatsApp processador;
	private final ConversaRepository conversas;
	private final FilaConversasService fila;

	public SimulacaoWhatsAppController(
			ProcessadorMensagemWhatsApp processador,
			ConversaRepository conversas,
			FilaConversasService fila) {
		this.processador = processador;
		this.conversas = conversas;
		this.fila = fila;
	}

	@PostMapping
	public DetalheConversa receber(@RequestBody MensagemSimulada requisicao) {
		if (requisicao == null || requisicao.texto() == null || requisicao.texto().isBlank()) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escreva uma mensagem para simular.");
		}
		String telefone = normalizarTelefone(requisicao.telefone());
		if (telefone.isBlank()) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe um telefone válido.");
		}

		processador.processar(telefone,
				requisicao.nome() == null || requisicao.nome().isBlank() ? "Cliente simulado" : requisicao.nome().trim(),
				"wamid.SIMULADO." + UUID.randomUUID(), requisicao.texto().trim(), true);

		var conversa = conversas.findFirstByCliente_TelefoneAndStatusInAndSimuladaTrueOrderByIdDesc(telefone, CONVERSAS_ABERTAS)
				.orElseThrow(() -> new ResponseStatusException(
						HttpStatus.INTERNAL_SERVER_ERROR, "Não foi possível recuperar a conversa simulada."));
		return fila.detalhar(conversa.getId());
	}

	private String normalizarTelefone(String valor) {
		return valor == null ? "" : valor.replaceAll("\\D", "");
	}

	public record MensagemSimulada(String telefone, String nome, String texto) {
	}
}
